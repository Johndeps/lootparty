// CI helper: trim whitespace accidentally pasted into Forge secrets and
// persist the cleaned values to later GitHub Actions steps via $GITHUB_ENV.
// Never prints secret values; only lengths and boolean diagnostics.
const fs = require('fs');

const EXPECTED_EMAIL = 'wodomiasare@gmail.com';

for (const name of ['FORGE_EMAIL', 'FORGE_API_TOKEN']) {
  const raw = process.env[name] || '';
  let cleaned = raw.trim();
  if (name === 'FORGE_EMAIL') cleaned = cleaned.toLowerCase();
  const changed = cleaned !== raw;
  console.log(
    `[ci-env] ${name}: present=${raw.length > 0} rawLength=${raw.length} ` +
      `cleanLength=${cleaned.length} whitespaceTrimmed=${changed}` +
      (name === 'FORGE_EMAIL'
        ? ` matchesExpectedEmail=${cleaned === EXPECTED_EMAIL}`
        : '')
  );
  if (changed && process.env.GITHUB_ENV && cleaned.length > 0) {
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
