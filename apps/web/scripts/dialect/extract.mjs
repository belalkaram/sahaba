/**
 * Dialect catalog tooling (ADR-015). Saudi Arabic in the source is the key; Egyptian lives in a catalog.
 *
 *   node scripts/dialect/extract.mjs extract <workDir> <chunks>   # every Arabic UI string, split for translation
 *   node scripts/dialect/extract.mjs apply <workDir>              # writes the catalogs and Saudi fixes to the source
 *   node scripts/dialect/extract.mjs missing                      # strings without a reviewed Egyptian wording (exit 1 if any)
 *   node scripts/dialect/extract.mjs add <file.json>              # {"Saudi text": "Egyptian text", or null when both say the same}
 *
 * A translator answers one JSON object per line, only for strings that need a change:
 *   {"id":12,"eg":"…"}              Egyptian wording of a Saudi string
 *   {"id":13,"sa":"…","eg":"…"}     the source was not Saudi: `sa` replaces it in the source
 * Placeholders {0}, {1}… stand for values inside a template and must be kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const API = path.resolve(WEB, '../api');
const ARABIC = /[\u0621-\u064A]/;
const norm = (s) => s.replace(/\s+/g, ' ').trim();

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['i18n', 'node_modules', 'components-showcase'].includes(entry.name)) walk(full, ext, out);
    } else if (ext.test(entry.name)) out.push(full);
  }
  return out;
}

/** Adds the Egyptian wording of new strings to the catalogs. Every key must be a string that is still missing. */
function add(answers) {
  const file = (p) => path.join(WEB, p);
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const [webFile, apiFile, reviewedFile] = [file('src/i18n/eg.json'), path.join(API, 'resources/dialect/eg.json'), file('scripts/dialect/reviewed.json')];
  const reviewed = new Set(read(reviewedFile));
  const { web, api } = scanAll();
  const known = new Set([...web, ...api].map((e) => e.text));
  const fromApi = new Set(api.map((e) => e.text));
  const holes = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join();
  const bad = Object.entries(answers).filter(([sa, eg]) => !known.has(sa) || (eg !== null && holes(eg) !== holes(sa)));
  if (bad.length) {
    console.error(`not in the source, or other placeholders:\n${bad.map(([sa]) => sa).join('\n')}`);
    process.exit(1);
  }
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'ar')));
  const worded = Object.entries(answers).filter(([sa, eg]) => eg && eg !== sa);
  const apiCatalog = sorted({ ...read(apiFile), ...Object.fromEntries(worded.filter(([sa]) => fromApi.has(sa))) });
  const webCatalog = { ...apiCatalog, ...sorted({ ...read(webFile), ...Object.fromEntries(worded) }), ...read(file('scripts/dialect/extra.json')) };
  const write = (p, text) => fs.writeFileSync(p, `${text}\n`);
  write(apiFile, JSON.stringify(apiCatalog, null, 1));
  write(webFile, JSON.stringify(webCatalog, null, 1));
  write(reviewedFile, JSON.stringify([...new Set([...reviewed, ...Object.keys(answers)])].sort()));
  console.log(`${Object.keys(answers).length} strings reviewed, ${worded.length} with their own Egyptian wording`);
}

const decode = (s) =>
  s.replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'");

/** Every Arabic string of one TS/TSX file, with the node position needed to rewrite it. */
function scanTs(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const add = (node, kind, text, exprs = []) => {
    if (ARABIC.test(text)) found.push({ file, kind, text: norm(text), start: node.getStart(sf), end: node.getEnd(), exprs, src });
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) add(node, 'jsx', decode(node.text));
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      add(node, node.parent && ts.isJsxAttribute(node.parent) ? 'attr' : 'str', node.text);
    } else if (ts.isTemplateExpression(node)) {
      let text = node.head.text;
      const exprs = [];
      node.templateSpans.forEach((span, i) => {
        exprs.push(span.expression.getText(sf));
        text += `{${i}}${span.literal.text}`;
      });
      add(node, 'tpl', text, exprs);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** Quoted PHP strings; comment lines are dropped first. `{$var}` and `$var` become placeholders. */
function scanPhp(file) {
  const src = fs.readFileSync(file, 'utf8');
  const found = [];
  const re = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g;
  for (let m; (m = re.exec(src)); ) {
    const raw = m[1] ?? m[2];
    if (raw === undefined || !ARABIC.test(raw)) continue;
    let text = raw.replace(/\\(['"\\])/g, '$1');
    const exprs = [];
    if (m[2] !== undefined) {
      text = text.replace(/\{\$[^}]+\}|\$\w+(->\w+)*/g, (x) => `{${exprs.push(x) - 1}}`);
    }
    found.push({ file, kind: m[1] !== undefined ? 'php1' : 'php2', text: norm(text), start: m.index, end: m.index + m[0].length, exprs, src });
  }
  return found;
}

function scanAll() {
  const web = walk(path.join(WEB, 'src'), /\.tsx?$/)
    .filter((f) => !/lib[\\/]dialect\.ts$|dialect-context|app[\\/]components[\\/]/.test(f))
    .flatMap(scanTs);
  const api = ['app', 'config', 'lang', 'resources/views']
    .flatMap((d) => walk(path.join(API, d), /\.php$/))
    .filter((f) => !/Dialect\.php$|SeedE2e|Demo/.test(f))
    .flatMap(scanPhp);
  return { web, api };
}

const rel = (f) => path.relative(path.resolve(WEB, '..'), f).replace(/\\/g, '/');

function unique(found) {
  const byText = new Map();
  for (const item of found) if (!byText.has(item.text)) byText.set(item.text, rel(item.file));
  return [...byText].map(([text, file]) => ({ text, file }));
}

const [cmd, workDir, chunkCount] = process.argv.slice(2);

if (cmd === 'extract') {
  const { web, api } = scanAll();
  const all = unique([...web, ...api]).sort((a, b) => a.file.localeCompare(b.file)).map((e, id) => ({ id, ...e }));
  fs.mkdirSync(workDir, { recursive: true });
  fs.writeFileSync(path.join(workDir, 'strings.json'), JSON.stringify(all));
  const chunks = Number(chunkCount || 3);
  const size = Math.ceil(all.length / chunks);
  for (let i = 0; i < chunks; i++) {
    let last = '';
    const lines = [];
    for (const e of all.slice(i * size, (i + 1) * size)) {
      if (e.file !== last) lines.push(`## ${(last = e.file)}`);
      lines.push(`${e.id}\t${e.text}`);
    }
    fs.writeFileSync(path.join(workDir, `chunk-${i + 1}.tsv`), `${lines.join('\n')}\n`);
  }
  console.log(`${all.length} unique strings in ${chunks} chunks (web ${web.length}, api ${api.length} occurrences)`);
} else if (cmd === 'apply') {
  const strings = JSON.parse(fs.readFileSync(path.join(workDir, 'strings.json'), 'utf8'));
  const answers = new Map();
  const problems = [];
  for (const name of fs.readdirSync(workDir).filter((n) => /^answer-.*\.jsonl$/.test(n))) {
    for (const [i, line] of fs.readFileSync(path.join(workDir, name), 'utf8').split('\n').entries()) {
      if (!line.trim()) continue;
      try {
        const a = JSON.parse(line);
        const source = strings[a.id]?.text;
        const holes = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join();
        if (source === undefined || (a.eg !== undefined && holes(a.eg) !== holes(source)) || (a.sa !== undefined && holes(a.sa) !== holes(source))) {
          problems.push(`${name}:${i + 1} placeholders or id: ${line}`);
        } else answers.set(source, a);
      } catch {
        problems.push(`${name}:${i + 1} not JSON: ${line}`);
      }
    }
  }

  const { web, api } = scanAll();
  const fill = (text, exprs) => text.replace(/\{(\d+)\}/g, (_, n) => `\${${exprs[n]}}`);
  const render = (item, wording) => {
    // Spaces at either end of a literal join it to what surrounds it; the translator never sees them.
    const inner = item.src.slice(item.start + 1, item.end - 1);
    const sa = item.kind === 'jsx' ? wording : /^\s*/.exec(inner)[0] + wording.trim() + /\s*$/.exec(inner)[0];
    if (item.kind === 'jsx') {
      const raw = item.src.slice(item.start, item.end);
      const escaped = /[<>{}]/.test(sa) ? `{${JSON.stringify(sa)}}` : sa;
      return raw.match(/^\s*/)[0] + escaped + raw.match(/\s*$/)[0];
    }
    if (item.kind === 'attr') return `"${sa.replace(/"/g, '&quot;')}"`;
    if (item.kind === 'str') return `'${sa.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    if (item.kind === 'tpl') return `\`${fill(sa.replace(/[`\\]/g, '\\$&'), item.exprs)}\``;
    if (item.kind === 'php1') return `'${sa.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    return `"${sa.replace(/["\\]/g, '\\$&').replace(/\{(\d+)\}/g, (_, n) => item.exprs[n])}"`;
  };

  const edits = new Map();
  for (const item of [...web, ...api]) {
    const sa = answers.get(item.text)?.sa;
    if (sa && norm(sa) !== item.text) {
      if (!edits.has(item.file)) edits.set(item.file, []);
      edits.get(item.file).push({ ...item, out: render(item, sa) });
    }
  }
  for (const [file, list] of edits) {
    let src = fs.readFileSync(file, 'utf8');
    for (const e of list.sort((a, b) => b.start - a.start)) src = src.slice(0, e.start) + e.out + src.slice(e.end);
    fs.writeFileSync(file, src);
  }

  // Merged over what is already there, so translating only the new strings keeps the rest.
  const read = (file, empty) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : empty);
  const webFile = path.join(WEB, 'src/i18n/eg.json');
  const apiFile = path.join(API, 'resources/dialect/eg.json');
  const reviewedFile = path.join(WEB, 'scripts/dialect/reviewed.json');
  // Values composed at run time («هذي الأكاديمية»), which no scan of the source can find.
  const extra = read(path.join(WEB, 'scripts/dialect/extra.json'), {});
  const before = { ...read(apiFile, {}), ...read(webFile, {}) };
  const catalog = (found) => {
    const out = {};
    for (const { text } of unique(found)) {
      const a = answers.get(text);
      const key = norm(a?.sa ?? text);
      const eg = a?.eg ?? before[key];
      if (eg && norm(eg) !== key) out[key] = norm(eg);
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b, 'ar')));
  };
  const apiCatalog = catalog(api);
  const webCatalog = { ...apiCatalog, ...catalog(web), ...extra };
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
  };
  write(webFile, webCatalog);
  write(apiFile, apiCatalog);
  // Everything a translator has reviewed, so `missing` only reports strings added later.
  write(reviewedFile, [...new Set([...read(reviewedFile, []), ...strings.map((s) => norm(answers.get(s.text)?.sa ?? s.text))])].sort());
  console.log(`catalog: web ${Object.keys(webCatalog).length}, api ${Object.keys(apiCatalog).length}; Saudi fixes in ${edits.size} files`);
  if (problems.length) console.log(`${problems.length} rejected answers:\n${problems.join('\n')}`);
} else if (cmd === 'missing') {
  const reviewed = new Set(JSON.parse(fs.readFileSync(path.join(WEB, 'scripts/dialect/reviewed.json'), 'utf8')));
  const { web, api } = scanAll();
  const missing = unique([...web, ...api]).filter((e) => !reviewed.has(e.text));
  for (const m of missing) console.log(`${m.file}\t${m.text}`);
  console.log(`${missing.length} strings not reviewed`);
  if (missing.length) process.exitCode = 1;
} else if (cmd === 'add') {
  add(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')));
} else {
  console.error('usage: extract <dir> <chunks> | apply <dir> | missing | add <file.json>');
  process.exit(1);
}
