#!/usr/bin/env node
// Builds a portable, self-contained COPY of the simulator for hosting from any subfolder of
// another site. Writes vlbi-react/embed-dist/ and vlbi-react/embed-dist.zip: the app, the repo's
// assets/, and every third-party dependency vendored locally, with all paths relative. The live
// source stays the source of truth; only the copies are rewritten, and this script never writes
// outside those two outputs. Every step fails loudly: a build that cannot prove itself complete
// exits non-zero rather than shipping a copy that silently degrades.
//
// Run: node vlbi-react/tools/build-embed.mjs   (Node 18+, system `zip`; no npm dependencies)

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REACT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = path.resolve(REACT_ROOT, '..');
const DIST = path.join(REACT_ROOT, 'embed-dist');
const ZIP = path.join(REACT_ROOT, 'embed-dist.zip');
const SNIPPETS = path.join(REACT_ROOT, 'tools', 'wordpress-embed.html');

const JSDELIVR = 'https://cdn.jsdelivr.net';
const ESM_SH = 'https://esm.sh';
const FETCH_TIMEOUT_MS = 60_000;
const CHROME_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// react is deliberately NOT ?bundle: esm.sh serves react.bundle.mjs for that, while react-dom
// imports react.mjs, so bundling both would load two Reacts and break every hook.
const ESM_ENTRIES = {
  'react': 'react@18.3.1?target=es2022',
  'react-dom-client': 'react-dom@18.3.1/client?bundle&target=es2022',
  'htm': 'htm@3.1.1?bundle&target=es2022',
  'topojson-client': 'topojson-client@3.1.0?bundle&target=es2022',
};

const FONT_CSS_URL = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700'
  + '&family=JetBrains+Mono:wght@400;500;600&display=swap';

const THREE_BASE = `${JSDELIVR}/npm/three@0.163.0`;
const KATEX_BASE = `${JSDELIVR}/npm/katex@0.16.10/dist`;
const GLOBE_BASE = `${JSDELIVR}/npm/three-globe@2.41.12/example/img`;

const LOCAL_DIFFUSE = './vendor/textures/earth-blue-marble.jpg';
const LOCAL_BUMP = './vendor/textures/earth-topology.png';
const LOCAL_COUNTRIES = './vendor/data/countries-110m.json';

// Each source URL in globeHelpers.js must appear exactly once. The third diffuse URL 404s on the
// CDN, so it cannot be vendored; it points at the same local file as the other two.
const GLOBE_URL_REWRITES = [
  ['https://unpkg.com/three-globe@2.41.12/example/img/earth-blue-marble.jpg', LOCAL_DIFFUSE],
  ['https://cdn.jsdelivr.net/npm/three-globe@2.41.12/example/img/earth-blue-marble.jpg', LOCAL_DIFFUSE],
  ['https://cdn.jsdelivr.net/npm/three@0.163.0/examples/textures/planets/earth_atmos_2048.jpg', LOCAL_DIFFUSE],
  ['https://cdn.jsdelivr.net/npm/three-globe@2.41.12/example/img/earth-topology.png', LOCAL_BUMP],
  ['https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json', LOCAL_COUNTRIES],
];

const ASSET_REWRITE_COUNTS = {
  'useSimulation.js': 5,
  'sceneC.js': 1,
  'sceneD.js': 2,
  'tourActs.js': 1,
};

// The reconstruction is a pure function of these; a copy that changes one is not the same science.
const RECONSTRUCTION_INPUTS = [
  ['js/worker.js', 'js/worker.js'],
  ['js/uvCompute.js', 'js/uvCompute.js'],
  ['js/simCore.js', 'js/simCore.js'],
  ['js/simRender.js', 'js/simRender.js'],
  ['js/constants.js', 'js/constants.js'],
  ['../assets/black-hole.png', 'assets/black-hole.png'],
];

// URLs the app copies may still contain: the citation text and the SVG favicon namespace.
const ALLOWED_APP_URL_HOSTS = new Set(['ilanbenamaro-cyber.github.io', 'www.w3.org']);

const LICENSES = [
  ['React', `${JSDELIVR}/npm/react@18.3.1/LICENSE`],
  ['React DOM', `${JSDELIVR}/npm/react-dom@18.3.1/LICENSE`],
  ['htm', `${JSDELIVR}/npm/htm@3.1.1/LICENSE`],
  ['topojson-client', `${JSDELIVR}/npm/topojson-client@3.1.0/LICENSE`],
  ['three.js', `${JSDELIVR}/npm/three@0.163.0/LICENSE`],
  ['KaTeX', `${JSDELIVR}/npm/katex@0.16.10/LICENSE`],
  ['three-globe (textures)', `${JSDELIVR}/npm/three-globe@2.41.12/LICENSE`],
  ['world-atlas (country data)', `${JSDELIVR}/npm/world-atlas@2.0.2/LICENSE`],
  ['Inter font', `${JSDELIVR}/gh/rsms/inter@v4.0/LICENSE.txt`],
  ['JetBrains Mono font', `${JSDELIVR}/gh/JetBrains/JetBrainsMono@v2.304/OFL.txt`],
];

function fail(message) {
  throw new Error(`build-embed: ${message}`);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function git(...args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
}

async function download(url, headers = {}) {
  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (err) {
    fail(`download failed for ${url}: ${err.message}`);
  }
  if (!response.ok) fail(`HTTP ${response.status} for ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) fail(`empty response for ${url}`);
  return bytes;
}

async function writeDist(relativePath, data) {
  const target = path.join(DIST, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
}

async function vendorFile(url, relativePath) {
  await writeDist(relativePath, await download(url));
}

function stripSourceMapComment(source) {
  return source.replace(/^\/\/# sourceMappingURL=.*$/gm, '');
}

function replaceExact(source, from, to, label) {
  const hits = source.split(from).length - 1;
  if (hits !== 1) fail(`expected exactly 1 occurrence of ${from} in ${label}, found ${hits}`);
  return source.replace(from, () => to);
}

const ESM_SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"'\n]+)\2/g;

// .mjs is never written: many Apache setups serve it as application/octet-stream, and browsers
// refuse a module with that type.
function esmLocalPath(pathname) {
  const clean = pathname.replace(/^\//, '').replace(/[?^&=]/g, '_').replace(/\.mjs$/, '');
  return `vendor/esm/${clean}.js`;
}

function relativeSpecifier(fromFile, toFile) {
  const relative = path.posix.relative(path.posix.dirname(fromFile), toFile);
  return relative.startsWith('.') ? relative : `./${relative}`;
}

// Follows every import from each esm.sh entry and rewrites it to a relative path, because esm.sh
// emits root-absolute specifiers that would resolve to the host's domain root, and ?bundle does
// not inline react into react-dom.
async function vendorEsmGraph() {
  const seen = new Map();

  async function vendorModule(url, localPath) {
    if (seen.has(url)) return seen.get(url);
    seen.set(url, localPath);
    const source = (await download(url)).toString('utf8');
    const specifiers = new Set([...source.matchAll(ESM_SPECIFIER)].map((match) => match[3]));
    const rewrites = new Map();
    for (const specifier of specifiers) {
      if (!specifier.startsWith('/') && !specifier.startsWith('.')) {
        fail(`unexpected bare or absolute import "${specifier}" in ${url}`);
      }
      const resolved = new URL(specifier, url);
      const dependencyPath = esmLocalPath(`${resolved.pathname}${resolved.search}`);
      await vendorModule(resolved.href, dependencyPath);
      rewrites.set(specifier, relativeSpecifier(localPath, dependencyPath));
    }
    const rewritten = source.replace(ESM_SPECIFIER, (whole, prefix, quote, specifier) =>
      `${prefix}${quote}${rewrites.get(specifier)}${quote}`);
    await writeDist(localPath, stripSourceMapComment(rewritten));
    return localPath;
  }

  const entryPaths = {};
  for (const [name, spec] of Object.entries(ESM_ENTRIES)) {
    entryPaths[name] = await vendorModule(`${ESM_SH}/${spec}`, `vendor/esm/${name}.js`);
  }

  const reactFiles = [...seen.values()].filter((file) => /\/react@[^/]+\/.*react(\.bundle)?\.js$/.test(file));
  if (reactFiles.length !== 1) fail(`expected one React module, found: ${reactFiles.join(', ')}`);
  return { entryPaths, moduleCount: seen.size };
}

async function listThreeAddons() {
  const addons = new Set();
  for (const file of await readdir(path.join(REACT_ROOT, 'js'))) {
    if (!file.endsWith('.js')) continue;
    const source = await readFile(path.join(REACT_ROOT, 'js', file), 'utf8');
    for (const match of source.matchAll(/from\s+['"]three\/addons\/([^'"]+)['"]/g)) addons.add(match[1]);
  }
  if (addons.size === 0) fail('no three/addons imports found; the scan is broken');
  return addons;
}

async function vendorThree() {
  await vendorFile(`${THREE_BASE}/build/three.module.js`, 'vendor/three/build/three.module.js');
  const queue = [...await listThreeAddons()];
  const done = new Set();
  while (queue.length > 0) {
    const addon = queue.pop();
    if (done.has(addon)) continue;
    done.add(addon);
    const bytes = await download(`${THREE_BASE}/examples/jsm/${addon}`);
    await writeDist(`vendor/three/examples/jsm/${addon}`, bytes);
    const importPattern = /^\s*(?:import|export|\})[^'"\n]*from\s*['"]([^'"]+)['"]/gm;
    for (const match of bytes.toString('utf8').matchAll(importPattern)) {
      if (match[1] === 'three') continue;
      if (!match[1].startsWith('.')) fail(`unexpected import "${match[1]}" in three addon ${addon}`);
      queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(addon), match[1])));
    }
  }
  return done.size;
}

async function vendorKatex() {
  await vendorFile(`${KATEX_BASE}/katex.min.js`, 'vendor/katex/katex.min.js');
  const css = (await download(`${KATEX_BASE}/katex.min.css`)).toString('utf8');
  await writeDist('vendor/katex/katex.min.css', css);
  const fonts = new Set([...css.matchAll(/url\((fonts\/[^)?#]+)/g)].map((match) => match[1]));
  if (fonts.size === 0) fail('no fonts found in katex.min.css');
  for (const font of fonts) await vendorFile(`${KATEX_BASE}/${font}`, `vendor/katex/${font}`);
  return fonts.size;
}

async function vendorGoogleFonts() {
  const css = (await download(FONT_CSS_URL, { 'User-Agent': CHROME_UA })).toString('utf8');
  const fontUrls = new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) ?? []);
  if (fontUrls.size === 0) fail('no font files found in the Google Fonts stylesheet');
  let localCss = css;
  for (const url of fontUrls) {
    if (!url.endsWith('.woff2')) fail(`expected woff2 from Google Fonts, got ${url}`);
    const { pathname } = new URL(url);
    const family = pathname.split('/')[2];
    const fileName = `${family}-${path.posix.basename(pathname)}`;
    await vendorFile(url, `vendor/fonts/${fileName}`);
    localCss = localCss.split(url).join(`./${fileName}`);
  }
  await writeDist('vendor/fonts/fonts.css', localCss);
  return fontUrls.size;
}

async function vendorTexturesAndData() {
  await vendorFile(`${GLOBE_BASE}/earth-blue-marble.jpg`, LOCAL_DIFFUSE);
  await vendorFile(`${GLOBE_BASE}/earth-topology.png`, LOCAL_BUMP);
  const countries = await download(`${JSDELIVR}/npm/world-atlas@2.0.2/countries-110m.json`);
  if (!JSON.parse(countries.toString('utf8')).objects?.countries) fail('country data has no countries object');
  await writeDist(LOCAL_COUNTRIES, countries);
}

async function vendorLicenses() {
  const sections = [
    'Third-party software and data included in this folder, with their license texts.',
    'The Earth imagery derives from NASA Blue Marble (public domain, courtesy NASA Visible Earth).',
  ];
  for (const [name, url] of LICENSES) {
    sections.push(`${'='.repeat(72)}\n${name}\n${'='.repeat(72)}\n${(await download(url)).toString('utf8')}`);
  }
  await writeDist('vendor/THIRD-PARTY-LICENSES.txt', `${sections.join('\n\n')}\n`);
}

async function rewriteAppCopies() {
  for (const [file, expected] of Object.entries(ASSET_REWRITE_COUNTS)) {
    const relativePath = `js/${file}`;
    const source = await readFile(path.join(DIST, relativePath), 'utf8');
    const hits = source.split('../assets/').length - 1;
    if (hits !== expected) fail(`expected ${expected} ../assets/ paths in ${file}, found ${hits}`);
    await writeDist(relativePath, source.split('../assets/').join('./assets/'));
  }

  let globe = await readFile(path.join(DIST, 'js/globeHelpers.js'), 'utf8');
  for (const [url, local] of GLOBE_URL_REWRITES) globe = replaceExact(globe, url, local, 'globeHelpers.js');
  await writeDist('js/globeHelpers.js', globe);
}

async function rewriteIndexHtml(entryPaths) {
  let html = await readFile(path.join(DIST, 'index.html'), 'utf8');
  const rewrites = [
    ['  <link rel="preconnect" href="https://fonts.googleapis.com" />\n', ''],
    ['  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n', ''],
    [FONT_CSS_URL, './vendor/fonts/fonts.css'],
    ['https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css', './vendor/katex/katex.min.css'],
    ['https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.js', './vendor/katex/katex.min.js'],
    ['"https://esm.sh/react@18.3.1"', `"./${entryPaths['react']}"`],
    ['"https://esm.sh/react-dom@18.3.1/client"', `"./${entryPaths['react-dom-client']}"`],
    ['"https://esm.sh/htm@3.1.1"', `"./${entryPaths['htm']}"`],
    ['"https://cdn.jsdelivr.net/npm/three@0.163.0/build/three.module.js"', '"./vendor/three/build/three.module.js"'],
    ['"https://cdn.jsdelivr.net/npm/three@0.163.0/examples/jsm/"', '"./vendor/three/examples/jsm/"'],
    ['"https://esm.sh/topojson-client@3.1.0"', `"./${entryPaths['topojson-client']}"`],
  ];
  for (const [from, to] of rewrites) html = replaceExact(html, from, to, 'index.html');
  await writeDist('index.html', html);
  return html;
}

async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

async function requireDistPath(relativeUrl, context) {
  if (!relativeUrl.startsWith('./')) fail(`${context} is not relative: ${relativeUrl}`);
  if (!await exists(path.join(DIST, relativeUrl))) fail(`${context} points at a missing file: ${relativeUrl}`);
}

async function assertAppCopiesAreLocal(html) {
  const appFiles = [
    path.join(DIST, 'index.html'),
    ...await walk(path.join(DIST, 'js')),
    ...await walk(path.join(DIST, 'css')),
  ];
  for (const file of appFiles) {
    const source = await readFile(file, 'utf8');
    for (const [url] of source.matchAll(/https?:\/\/[^\s'"`)<>%]+/g)) {
      const { hostname } = new URL(url);
      if (!ALLOWED_APP_URL_HOSTS.has(hostname)) fail(`external URL left in ${path.relative(DIST, file)}: ${url}`);
    }
    if (source.includes('../assets/')) fail(`../assets/ left in ${path.relative(DIST, file)}`);
    for (const [asset] of source.matchAll(/\.\/assets\/[A-Za-z0-9._-]+/g)) {
      await requireDistPath(asset, `asset path in ${path.basename(file)}`);
    }
  }

  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? 'null');
  if (!importMap) fail('import map not found in index.html');
  for (const [name, target] of Object.entries(importMap.imports)) {
    await requireDistPath(target, `import map entry ${name}`);
  }
  for (const [, url] of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
    await requireDistPath(url, 'index.html reference');
  }
  for (const [, local] of GLOBE_URL_REWRITES) await requireDistPath(local, 'globe texture or data');

  const bareImports = new Set();
  for (const file of await walk(path.join(DIST, 'js'))) {
    const source = await readFile(file, 'utf8');
    for (const [, specifier] of source.matchAll(/^import\b[^'"\n]*['"]([^'"./][^'"]*)['"]/gm)) {
      bareImports.add(specifier);
    }
  }
  for (const specifier of bareImports) {
    const mapped = importMap.imports[specifier]
      ?? (specifier.startsWith('three/addons/') ? importMap.imports['three/addons/'] : undefined);
    if (!mapped) fail(`bare import "${specifier}" is not in the import map`);
  }
}

// A guard is only worth having if it checks something real, so this resolves every vendored
// module import and stylesheet url() to a file on disk rather than pattern-matching for bad ones.
async function assertVendorIsClosed() {
  const files = await walk(path.join(DIST, 'vendor'));
  const scripts = files.filter((file) => /\/vendor\/(esm|three\/examples)\//.test(file) && file.endsWith('.js'));
  if (scripts.length === 0) fail('no vendored modules found; the closure check is broken');
  for (const file of scripts) {
    const source = await readFile(file, 'utf8');
    const isEsm = file.includes('/vendor/esm/');
    const pattern = isEsm ? ESM_SPECIFIER : /^\s*(?:import|export|\})[^'"\n]*from\s*(['"])([^'"]+)\1/gm;
    for (const match of source.matchAll(pattern)) {
      const specifier = isEsm ? match[3] : match[2];
      if (specifier === 'three' && !isEsm) continue;
      if (!specifier.startsWith('.')) fail(`non-relative import "${specifier}" in ${path.relative(DIST, file)}`);
      const target = path.resolve(path.dirname(file), specifier);
      if (!await exists(target)) fail(`broken import "${specifier}" in ${path.relative(DIST, file)}`);
    }
  }
  for (const file of files.filter((candidate) => candidate.endsWith('.css'))) {
    const source = await readFile(file, 'utf8');
    const urls = [...source.matchAll(/url\(['"]?([^)'"?#]+)/g)].map((match) => match[1]);
    if (urls.length === 0) fail(`no url() found in ${path.relative(DIST, file)}; the closure check is broken`);
    for (const url of urls) {
      if (/^[a-z]+:/i.test(url) || url.startsWith('/')) fail(`non-relative url(${url}) in ${path.relative(DIST, file)}`);
      if (!await exists(path.resolve(path.dirname(file), url))) fail(`missing url(${url}) in ${path.relative(DIST, file)}`);
    }
  }
  const everything = await walk(DIST);
  const mjs = everything.filter((file) => file.endsWith('.mjs'));
  if (mjs.length > 0) fail(`.mjs output found: ${mjs.join(', ')}`);
}

async function hashReconstructionInputs() {
  const hashes = [];
  for (const [sourcePath, distPath] of RECONSTRUCTION_INPUTS) {
    const sourceHash = sha256(await readFile(path.join(REACT_ROOT, sourcePath)));
    const distHash = sha256(await readFile(path.join(DIST, distPath)));
    if (sourceHash !== distHash) fail(`${distPath} differs from source; the reconstruction would change`);
    hashes.push([distPath, distHash]);
  }
  return hashes;
}

function gitVersion() {
  const status = git('status', '--porcelain', '--', 'vlbi-react', 'assets');
  return {
    commit: git('rev-parse', 'HEAD'),
    branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
    dirty: status.length > 0,
    builtAt: `${new Date().toISOString().slice(0, 19)}Z`,
  };
}

function versionText(version, hashes) {
  return [
    `commit: ${version.commit}`,
    `branch: ${version.branch}`,
    `dirty: ${version.dirty}`,
    `built: ${version.builtAt}`,
    '',
    'sha256 of the reconstruction inputs:',
    ...hashes.map(([file, hash]) => `${hash}  ${file}`),
    '',
  ].join('\n');
}

async function readSnippets() {
  const source = await readFile(SNIPPETS, 'utf8');
  const extract = (name) => {
    const match = source.match(new RegExp(`<!-- SNIPPET ${name} START -->\\n([\\s\\S]*?)\\n<!-- SNIPPET ${name} END -->`));
    if (!match) fail(`snippet ${name} not found in ${SNIPPETS}`);
    return match[1];
  };
  return { selfHosted: extract('B'), fallback: extract('A') };
}

function readmeText(snippets, version) {
  return `VLBI INTERFEROMETRY SIMULATOR: SELF-HOSTED COPY
================================================

What this folder is
-------------------
A complete copy of the VLBI simulator. It is static files only: no database, no PHP,
no server-side code, and nothing is loaded from any other website. Visitors' browsers
do all of the computing.

The web server must send .js files as text/javascript, which nearly all servers do by
default. There are no .mjs files here; if a future build adds any, they need the same
type. The folder must be opened through the web server, not from a local disk.


How to put it on the website
----------------------------
You need the hosting control panel's file manager or SFTP. wp-admin will not work: the
WordPress media library rejects .js and .html files. Do not use a WordPress file-manager
plugin.

  1. Upload embed-dist.zip to the web root, the folder that contains wp-admin/ and
     wp-config.php.

  2. Extract it. This creates a folder called embed-dist. Rename that folder to
     vlbi-simulator, then delete the zip.

     Open https://<site>/vlbi-simulator/ in a browser and check that it loads before
     adding it to a page. Replace <site> with the website's address.

  3. Paste snippet B (below) into a Custom HTML block on a WordPress page.

  4. To update later: replace the whole folder with a new build. Do not merge files
     into the old folder, because old files can break the new version.

No rewrite rules need changing. WordPress's default .htaccess rules (!-f / !-d) already
serve a real /vlbi-simulator/ folder directly.

Wordfence may list these files as "unknown files" in a scan. They are expected and can
be ignored.


Snippet B: default (this self-hosted copy)
------------------------------------------
Paste into a Custom HTML block (block editor / Kubio):

${snippets.selfHosted}


Snippet A: fallback (the copy on GitHub Pages)
----------------------------------------------
Use this only if the folder cannot be hosted on this website. Paste into a Custom HTML
block (block editor / Kubio):

${snippets.fallback}


Size
----
The snippets are full content width and 900 pixels tall, shrinking to fit shorter windows
but never below 720. Any content width from 1101 pixels up gets the full desktop layout with
every header button clear; on narrower desktop widths the title text wraps onto more lines.
At 1100 pixels and narrower, the panels stack and scroll inside the frame.


Troubleshooting
---------------
- The iframe disappears when the page is saved: the account lacks the unfiltered_html
  permission (multisite, or a non-administrator role).
- A "not found" or directory listing at /vlbi-simulator/: the server is not treating
  index.html as a directory index. Try /vlbi-simulator/index.html, and if that works,
  use that address in the snippet.
- The address works on its own but the frame on the page is blank: a Content-Security-Policy
  (frame-src), X-Frame-Options header or Wordfence rule is blocking the frame.

Third-party licenses are in vendor/THIRD-PARTY-LICENSES.txt.


build ${version.commit.slice(0, 7)}, ${version.builtAt}
`;
}

function zipDist(fileCount) {
  execFileSync('zip', ['-r', '-X', '-q', path.basename(ZIP), path.basename(DIST), '-x', '*.DS_Store'], {
    cwd: REACT_ROOT,
    stdio: 'inherit',
  });
  const listing = execFileSync('unzip', ['-Z1', ZIP], { encoding: 'utf8' }).split('\n');
  const zippedFiles = listing.filter((line) => line && !line.endsWith('/'));
  if (zippedFiles.length !== fileCount) fail(`zip holds ${zippedFiles.length} files, expected ${fileCount}`);
  const strays = zippedFiles.filter((line) => !line.startsWith('embed-dist/'));
  if (strays.length > 0) fail(`zip has files outside embed-dist/: ${strays.join(', ')}`);
}

async function main() {
  await rm(DIST, { recursive: true, force: true });
  await rm(ZIP, { force: true });
  await mkdir(DIST, { recursive: true });

  await cp(path.join(REACT_ROOT, 'index.html'), path.join(DIST, 'index.html'));
  await cp(path.join(REACT_ROOT, 'css'), path.join(DIST, 'css'), { recursive: true });
  await cp(path.join(REACT_ROOT, 'js'), path.join(DIST, 'js'), { recursive: true });
  await cp(path.join(REPO_ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  const { entryPaths, moduleCount } = await vendorEsmGraph();
  const addonCount = await vendorThree();
  const katexFontCount = await vendorKatex();
  const googleFontCount = await vendorGoogleFonts();
  await vendorTexturesAndData();
  await vendorLicenses();

  await rewriteAppCopies();
  const html = await rewriteIndexHtml(entryPaths);

  await assertAppCopiesAreLocal(html);
  await assertVendorIsClosed();
  const hashes = await hashReconstructionInputs();

  const version = gitVersion();
  if (version.dirty) console.warn('WARNING: uncommitted changes under vlbi-react/ or assets/; VERSION.txt records dirty: true');
  await writeDist('VERSION.txt', versionText(version, hashes));
  await writeDist('README.txt', readmeText(await readSnippets(), version));

  const files = (await walk(DIST)).filter((file) => path.basename(file) !== '.DS_Store');
  zipDist(files.length);
  const { size } = await stat(ZIP);
  console.log(`esm modules: ${moduleCount}, three addons: ${addonCount}, KaTeX fonts: ${katexFontCount}, `
    + `Google fonts: ${googleFontCount}`);
  console.log(`${files.length} files, zip ${(size / 1024 / 1024).toFixed(2)} MB: ${ZIP}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
