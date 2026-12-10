// 0.25.0: makes `site/`, the folder the hosted copy serves (deploy/cloudflare/wrangler.jsonc). Run it from anywhere:
//
//   node scripts/site.mjs
//
// It copies only what the app needs in the browser: the page, its styles and scripts, the libraries and fonts in lib/, the service worker,
// the manifest, the icons, the headers file and robots.txt. Docs, tests, the local start files, package files and node_modules never go
// in. It checks that every file the page or the scripts load is there, so a deploy can never be missing a piece. Nothing is fetched.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'site';
// Single files at the top of the repository, then whole folders. Paths are the same inside site/.
export const TOP = ['index.html', 'app.css', 'sw.js', 'manifest.webmanifest', 'icon-32.png', 'icon-192.png', 'icon-512.png', '_headers', 'robots.txt', 'LICENSE'];
export const DIRS = ['js', 'lib'];
// Never served, even if someone drops such a file into js/ or lib/ later.
const NEVER = /(^|\/)(\.|node_modules\/|tests?\/|docs\/)|\.(md|py|bat|command|map|zip)$/i;

const walk = (root, d) => readdirSync(join(root, d)).flatMap((n) => {
  const p = d + '/' + n;
  return statSync(join(root, p)).isDirectory() ? walk(root, p) : [p];
});

export function siteFiles(root = ROOT) {
  const files = TOP.concat(...DIRS.map((d) => walk(root, d))).filter((f) => !NEVER.test(f));
  return [...new Set(files)].sort();
}

// What the page and the scripts load from this address: script and link tags in index.html, icons in the manifest, and the
// 'lib/...' files the scripts load later. Returns paths like js/01-state.js.
export function referenced(root = ROOT) {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const out = new Set();
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"#?:]+)"/g)) out.add(m[1].replace(/^\.\//, ''));
  const man = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  for (const i of man.icons || []) out.add(String(i.src).replace(/^\.\//, ''));
  for (const f of readdirSync(join(root, 'js'))) {
    const t = readFileSync(join(root, 'js', f), 'utf8');
    for (const m of t.matchAll(/['"](lib\/[A-Za-z0-9._/-]+)['"]/g)) out.add(m[1]);
  }
  out.add('sw.js');
  const css = readFileSync(join(root, 'app.css'), 'utf8');
  for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) if (!/^(data:|https?:|#)/.test(m[1])) out.add(m[1].replace(/^\.\//, ''));
  return [...out].sort();
}

// Problems that stop a deploy (empty means fine).
export function problems(root = ROOT) {
  const have = new Set(siteFiles(root)), out = [];
  for (const f of TOP) if (!existsSync(join(root, f))) out.push(f + ' is missing');
  for (const f of referenced(root)) if (!have.has(f)) out.push(f + ' is loaded by the app but would not be served');
  return out;
}

export function makeSite(root = ROOT, outDir = join(root, OUT)) {
  const bad = problems(root);
  if (bad.length) throw new Error('Cannot make site/: ' + bad.join('; '));
  if (relative(root, outDir).split(sep)[0] === '..' || outDir === root) throw new Error('site/ must be inside the repository folder');
  rmSync(outDir, { recursive: true, force: true });
  const files = siteFiles(root);
  for (const f of files) {
    mkdirSync(dirname(join(outDir, f)), { recursive: true });
    writeFileSync(join(outDir, f), readFileSync(join(root, f)));
  }
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const files = makeSite();
    process.stdout.write('Made ' + OUT + '/ with ' + files.length + ' files\n');
  } catch (e) { process.stderr.write(e.message + '\n'); process.exit(1); }
}
