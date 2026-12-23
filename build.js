// Copies the static site into public/ (Vercel's output directory), so only the
// app's own files are served — not node_modules, api/ sources, schema.sql, etc.
// The API lives in api/ and is deployed as Vercel Functions.
import { cpSync, rmSync, mkdirSync } from 'node:fs';

const OUT = 'public';
const STATIC = ['index.html', 'src', 'styles', 'assets'];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const path of STATIC) cpSync(path, `${OUT}/${path}`, { recursive: true });

console.log(`Static site copied to ${OUT}/`);
