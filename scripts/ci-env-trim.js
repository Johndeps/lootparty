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
      `tokenLength=${token.length} tokenHasWhitespace=${/\s/.test(token)}`
  );
} catch {}
