// Builds one self-contained HTML file (no internet needed):
//   app/dist/index.html  and  custom_components/gunsmoke_3d/www/index.html
import { build } from 'esbuild';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
execFileSync(process.execPath, ['tools/check-plan.mjs'], { stdio: 'inherit' });   // refuse to build a broken plan

const r = await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020', legalComments: 'none', logLevel: 'warning' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*BUNDLE*/', () => js);
for (const o of ['dist/index.html', '../custom_components/gunsmoke_3d/www/index.html']) {
  fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, html);
  console.log(`${o}  ${(html.length / 1024).toFixed(0)} KB`);
}
