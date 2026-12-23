// Parses every inline <script> in the given HTML files, so a syntax error
// cannot reach the published page. Run: node scripts/check-html.mjs app/index.html
import { readFileSync } from 'node:fs';

let failed = false;
for (const file of process.argv.slice(2)) {
  const html = readFileSync(file, 'utf8');
  const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  if (!blocks.length) { console.error(`${file}: no inline script found`); failed = true; continue; }
  blocks.forEach(([, code], i) => {
    try { new Function(code); console.log(`${file} script ${i}: ok`); }
    catch (e) { console.error(`${file} script ${i}: ${e.message}`); failed = true; }
  });
}
process.exit(failed ? 1 : 0);
