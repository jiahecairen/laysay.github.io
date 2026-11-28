'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const TurndownService = require('/Users/rain/DevSoftware/Moonlit_Desk/node_modules/turndown');
const gfm = require('/Users/rain/DevSoftware/Moonlit_Desk/node_modules/turndown-plugin-gfm');

const projectRoot = path.resolve(__dirname, '../..');
const postsRoot = path.join(projectRoot, 'source/_posts/wp-recovered-wordpress-20261128');
const snapshotRoot = process.argv[2] || '/tmp/laysay-wayback';
const dryRun = process.argv.includes('--dry-run');
const cdxPath = '/tmp/laysay-cdx.json';
const mediaMapPath = '/Users/rain/DevSoftware/WP_Recovery/yemao-wordpress-20261128/media-map.json';

// 135 is deliberately absent: it has an unrelated local edit and must not be overwritten.
const ids = [51, 56, 85, 116, 126, 141, 169, 202, 239, 243, 273, 277, 298, 330, 333, 336, 346, 408, 435, 444, 462, 534, 585];

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-'
});
turndown.use(gfm.gfm);

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function extractPostHtml(page) {
  const opening = /<div\b[^>]*class=["'][^"']*\bmy-post\b[^"']*["'][^>]*>/i.exec(page);
  if (!opening) throw new Error('Historical page has no .my-post element');
  const start = opening.index + opening[0].length;
  const divTag = /<\/?div\b[^>]*>/ig;
  divTag.lastIndex = start;
  let depth = 1;
  let match;
  while ((match = divTag.exec(page))) {
    depth += /^<\/div/i.test(match[0]) ? -1 : 1;
    if (depth === 0) return page.slice(start, match.index);
  }
  throw new Error('Historical .my-post element is not closed');
}

function loadCaptureIndex() {
  const rows = JSON.parse(fs.readFileSync(cdxPath, 'utf8'));
  const header = rows.shift();
  const result = new Map();
  for (const row of rows) {
    const item = Object.fromEntries(header.map((key, index) => [key, row[index]]));
    const match = item.original.match(/\/archives\/(\d+)/);
    if (match) result.set(Number(match[1]), item);
  }
  return result;
}

function loadMediaPaths() {
  const source = JSON.parse(fs.readFileSync(mediaMapPath, 'utf8'));
  const result = new Map();
  for (const [url, data] of Object.entries(source)) {
    result.set(new URL(url).pathname, data.target);
  }
  return result;
}

function localizeMedia(markdown, mediaPaths) {
  return markdown.replace(/https?:\/\/[^\s)>]+\/wp-content\/uploads\/[^\s)>]+/g, (url) => {
    try {
      return mediaPaths.get(new URL(url).pathname) || url;
    } catch {
      return url;
    }
  });
}

function removeLegacyParagraphIndent(markdown) {
  // Old WordPress posts sometimes used NBSP characters to indent a normal
  // paragraph. Markdown interprets that indentation as a code block.
  return markdown.replace(/^\u00a0[\u00a0 \t]*/gm, '');
}

function separateMarkdown(source) {
  const document = /^(---\n[\s\S]*?\n---\n)([\s\S]*)$/.exec(source);
  if (!document) throw new Error('Markdown front matter is malformed');
  let body = document[2].replace(/\s+$/, '');
  let prefix = '';
  const feature = /^(<!-- wp-recovery-image:[^\n]* -->\n!\[[^\]]*\]\([^\n]+\)\n\n)/.exec(body);
  if (feature) {
    prefix = feature[1];
    body = body.slice(feature[1].length);
  }
  let suffix = '';
  const related = /(\n\n---\n\n另存的早期版本：[\s\S]*)$/.exec(body);
  if (related) {
    suffix = related[1];
    body = body.slice(0, -related[1].length);
  }
  return { frontMatter: document[1], prefix, body: body.trim(), suffix };
}

function comparableText(markdown) {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\/?caption[^\]]*\]/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\p{P}\p{S}\s]/gu, '')
    .toLowerCase();
}

function imageTargets(markdown) {
  return [...markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .sort();
}

function blockCount(markdown) {
  return markdown.trim() ? markdown.trim().split(/\n\s*\n/).length : 0;
}

const captures = loadCaptureIndex();
const mediaPaths = loadMediaPaths();
const beforeRoot = path.join(__dirname, 'before');
const historicalRoot = path.join(__dirname, 'wayback-markdown');
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((item) => !ids.includes(item.id))
  : [];

if (!dryRun) {
  fs.mkdirSync(beforeRoot, { recursive: true });
  fs.mkdirSync(historicalRoot, { recursive: true });
}

for (const id of ids) {
  const postPath = path.join(postsRoot, `wordpress-${id}.md`);
  const snapshotPath = path.join(snapshotRoot, `${id}.html`);
  if (!fs.existsSync(snapshotPath)) throw new Error(`Missing historical snapshot for ${id}: ${snapshotPath}`);
  const before = fs.readFileSync(postPath, 'utf8');
  const beforePath = path.join(beforeRoot, `wordpress-${id}.md`);
  const auditBefore = fs.existsSync(beforePath) ? fs.readFileSync(beforePath, 'utf8') : before;
  const sections = separateMarkdown(before);
  const auditSections = separateMarkdown(auditBefore);
  const historicalHtml = extractPostHtml(fs.readFileSync(snapshotPath, 'utf8'));
  const historicalMarkdown = removeLegacyParagraphIndent(
    localizeMedia(turndown.turndown(historicalHtml).trim(), mediaPaths)
  );

  if (comparableText(sections.body) !== comparableText(historicalMarkdown)) {
    throw new Error(`Text validation failed for ${id}; refusing to replace its body`);
  }
  const oldImages = JSON.stringify(imageTargets(sections.body));
  const newImages = JSON.stringify(imageTargets(historicalMarkdown));
  if (oldImages !== newImages) {
    throw new Error(`Image validation failed for ${id}; refusing to replace its body`);
  }

  const after = `${sections.frontMatter}${sections.prefix}${historicalMarkdown}${sections.suffix}\n`;
  const capture = captures.get(id);
  manifest.push({
    id,
    file: path.relative(projectRoot, postPath),
    archive_timestamp: capture?.timestamp || null,
    archive_original_url: capture?.original || null,
    archive_snapshot_url: capture ? `https://web.archive.org/web/${capture.timestamp}id_/${capture.original}` : null,
    paragraphs_before: blockCount(auditSections.body),
    paragraphs_after: blockCount(historicalMarkdown),
    sha256_before: sha256(auditBefore),
    sha256_after: sha256(after),
    text_validation: 'exact after whitespace, punctuation, links and markup are ignored',
    image_targets_preserved: true,
    recovery_method: 'Wayback Machine historical paragraph structure'
  });

  if (!dryRun) {
    if (!fs.existsSync(beforePath)) fs.writeFileSync(beforePath, before);
    fs.writeFileSync(path.join(historicalRoot, `wordpress-${id}.md`), `${historicalMarkdown}\n`);
    fs.writeFileSync(postPath, after);
  }
}

if (!dryRun) {
  manifest.sort((left, right) => left.id - right.id);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

console.log(`${dryRun ? 'Validated' : 'Restored'} ${manifest.length} WordPress articles.`);
for (const item of manifest) {
  console.log(`${item.id}: ${item.paragraphs_before} -> ${item.paragraphs_after} blocks`);
}
