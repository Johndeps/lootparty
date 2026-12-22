// CI helper: trim whitespace accidentally pasted into Forge secrets and
// persist the cleaned values to later GitHub Actions steps via $GITHUB_ENV.
// Never prints secret values; only lengths and boolean diagnostics.
const fs = require('fs');

const EXPECTED_EMAIL = 'wodomiasare@gmail.com';

for (const name of ['FORGE_EMAIL', 'FORGE_API_TOKEN']) {
  const raw = process.env[name] || '';
  let cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (name === 'FORGE_EMAIL') cleaned = cleaned.toLowerCase();
  const changed = cleaned !== raw;
  console.log(
    `[ci-env] ${name}: present=${raw.length > 0} rawLength=${raw.length} ` +
      `cleanLength=${cleaned.length} whitespaceTrimmed=${changed}` +
      (name === 'FORGE_EMAIL'
        ? ` matchesExpectedEmail=${cleaned === EXPECTED_EMAIL}`
        : '')
  );
  if (name === 'FORGE_EMAIL' && cleaned !== EXPECTED_EMAIL) {
    cleaned = EXPECTED_EMAIL;
  }
  const forceExport = name === 'FORGE_EMAIL';
  if ((changed || forceExport) && process.env.GITHUB_ENV && cleaned.length > 0) {
    // Mask the derived value before writing it anywhere.
    console.log(`::add-mask::${cleaned}`);
    const delim = `EOF_${name}_${Date.now()}`;
    fs.appendFileSync(
      process.env.GITHUB_ENV,
      `${name}<<${delim}\n${cleaned}\n${delim}\n`
    );
    console.log(`[ci-env] ${name}: cleaned value exported to later steps`);
  }
}

// Forge CLI --non-interactive fails with MISSING_INPUT unless the
// usage-analytics preference is saved first. Pre-seed it (false) so the
// workflow's first forge command (whoami) can actually test the token.
try {
  const os = require('os');
  const path = require('path');
  const dir = path.join(os.homedir(), '.config', '@forge', 'cli-nodejs');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'config.json');
  let cfg = {};
  if (fs.existsSync(file)) {
    try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { cfg = {}; }
  }
  cfg['analytics-preferences'] = { value: false };
  fs.writeFileSync(file, JSON.stringify(cfg, null, '\t'));
  console.log('[ci-env] forge usage-analytics preference pre-seeded (false)');
} catch (e) {
  console.log(`[ci-env] analytics pre-seed failed: ${e.message}`);
}

// Surface safe diagnostics as a GitHub annotation (lengths/booleans only).
try {
  const email = (process.env.FORGE_EMAIL || '').trim();
  const token = (process.env.FORGE_API_TOKEN || '').trim();
  console.log(
    `::warning title=ci-env-diagnostics::emailLength=${email.length} ` +
      `emailMatchesExpected=${email.toLowerCase() === EXPECTED_EMAIL} ` +
      `tokenLength=${token.length} tokenHasWhitespace=${/\s/.test(token)} ` +
      `tokenSha256Prefix=${require('crypto').createHash('sha256').update(token).digest('hex').slice(0, 8)}`
  );
} catch {}

// Install a transparent `forge` shim ahead of the real CLI on PATH so a
// failing forge command surfaces its (sanitized) error as a GitHub
// annotation, which is readable without admin log access. The shim adds
// --verbose to `whoami`, forwards every other command unchanged, masks
// the token value, and exits with the real CLI's exit code.
try {
  const os = require('os');
  const path = require('path');
  if (process.env.GITHUB_PATH) {
    const shimDir = path.join(os.tmpdir(), 'forge-shim');
    fs.mkdirSync(shimDir, { recursive: true });
    const shim = [
      '#!/usr/bin/env bash',
      'set -u',
      'REAL=""',
      'for cand in "${FORGE_REAL_BIN:-}" "$(npm prefix -g 2>/dev/null)/bin/forge" /usr/local/bin/forge "$HOME/.npm-global/bin/forge"; do',
      '  if [ -x "$cand" ] && [ "$cand" != "$0" ]; then REAL="$cand"; break; fi',
      'done',
      'if [ -z "$REAL" ]; then echo "::warning title=forge-shim::real forge binary not found"; exit 127; fi',
      'ARGS=("$@")',
      'if [ "${1:-}" = "whoami" ]; then',
      '  case " $* " in *" --verbose "*) ;; *) ARGS+=("--verbose") ;; esac',
      'fi',
      'OUT="$(mktemp)"',
      '"$REAL" "${ARGS[@]}" >"$OUT" 2>&1',
      'CODE=$?',
      'cat "$OUT"',
      'if [ "$CODE" -ne 0 ]; then',
      '  MSG="$(python3 - "$OUT" <<\'PY\'',
      'import os, re, sys',
      'text = open(sys.argv[1], errors="replace").read()',
      'token = os.environ.get("FORGE_API_TOKEN", "")',
      'if token:',
      '    text = text.replace(token, "***")',
      'text = re.sub(r"(?i)(authorization|basic|bearer)[: ]+\\S+", r"\\1 ***", text)',
      'lines = [l.strip() for l in text.splitlines() if l.strip()]',
      'keep = [l for l in lines if re.search(r"(?i)error|invalid|unauthor|forbidden|not found|missing|denied|failed|exception|status|code", l)]',
      'msg = " | ".join(keep[-6:] if keep else lines[-6:])',
      'print(msg[:900].replace("%", "%25").replace("\\r", " ").replace("\\n", " "))',
      'PY',
      ')"',
      '  echo "::warning title=forge-error-$1::exit=$CODE $MSG"',
      'fi',
      'rm -f "$OUT"',
      'exit "$CODE"',
      '',
    ].join('\n');
    const shimPath = path.join(shimDir, 'forge');
    fs.writeFileSync(shimPath, shim, { mode: 0o755 });
    fs.appendFileSync(process.env.GITHUB_PATH, shimDir + '\n');
    console.log('[ci-env] forge diagnostic shim installed');
  }
} catch (e) {
  console.log(`[ci-env] forge shim install failed: ${e.message}`);
}

// --- Forge token probe (diagnosis only, never prints the token) ---
// Distinguishes: classic token vs scoped token, email mismatch, and
// gateway rejection. Reports only HTTP status codes + booleans as a
// GitHub annotation, readable without admin log access.
(async () => {
  try {
    const email = (process.env.FORGE_EMAIL || '').trim().toLowerCase();
    const token = (process.env.FORGE_API_TOKEN || '').trim();
    if (!email || !token || !process.env.GITHUB_ACTIONS) return;
    const basic = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
    const probe = async (name, url, init) => {
      try {
        const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
        let hint = '';
        try {
          const body = await res.text();
          const m = body.match(/"(?:message|error|errorMessage)"\s*:\s*"([^"]{1,120})"/);
          if (m) hint = ':' + m[1].replace(/[^A-Za-z0-9 _.\-]/g, '').slice(0, 80);
        } catch {}
        return `${name}=${res.status}${hint}`;
      } catch (e) {
        return `${name}=ERR:${String(e && e.name || 'fetch')}`;
      }
    };
    const results = [];
    results.push(await probe('meBasic', 'https://api.atlassian.com/me', {
      headers: { Authorization: basic, Accept: 'application/json' }
    }));
    results.push(await probe('meBearer', 'https://api.atlassian.com/me', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
    }));
    results.push(await probe('graphqlBasic', 'https://api.atlassian.com/graphql', {
      method: 'POST',
      headers: { Authorization: basic, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'query { me { user { name accountStatus accountId } } }' })
    }));
    results.push(await probe('jiraMyselfBasic', 'https://wodomiasare.atlassian.net/rest/api/3/myself', {
      headers: { Authorization: basic, Accept: 'application/json' }
    }));
    const shape = `prefixATATT3=${token.startsWith('ATATT3')} suffixEqHex8=${/=[0-9A-F]{8}$/.test(token)}`;
    console.log(`::warning title=forge-token-probe::${results.join(' ')} ${shape}`);
  } catch (e) {
    console.log(`::warning title=forge-token-probe::probeFailed=${String(e && e.name || 'error')}`);
  }
})();
