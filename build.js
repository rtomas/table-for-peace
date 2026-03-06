// Generates src/config.js from environment variables at build time.
// Run automatically by Vercel via the buildCommand in vercel.json.
const fs = require('fs');

// Load .env.local if present (local dev)
if (fs.existsSync('.env.local')) {
  const lines = fs.readFileSync('.env.local', 'utf8').split('\n');
  for (const line of lines) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, '');
  }
}

const url  = process.env.SUPABASE_URL  || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anon) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_ANON_KEY must be set (in env or .env.local).');
  process.exit(1);
}

fs.writeFileSync(
  'src/config.js',
  `// Auto-generated at build time — do not edit manually.\nexport const SUPABASE_URL  = '${url}';\nexport const SUPABASE_ANON = '${anon}';\n`
);

console.log('src/config.js generated from environment variables.');
