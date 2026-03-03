// Generates src/config.js from environment variables at build time.
// Run automatically by Vercel via the buildCommand in vercel.json.
const fs = require('fs');

const url  = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;

if (!url || !anon) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_ANON environment variables must be set.');
  process.exit(1);
}

fs.writeFileSync(
  'src/config.js',
  `// Auto-generated at build time — do not edit manually.\nexport const SUPABASE_URL  = '${url}';\nexport const SUPABASE_ANON = '${anon}';\n`
);

console.log('src/config.js generated from environment variables.');
