'use strict';

const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '../..');
const postsRoot = path.join(projectRoot, 'source/_posts/wp-recovered-20261128');
const draftsRoot = path.join(projectRoot, 'source/_drafts/wp-recovered-20261128');
const reviewedAt = '2026-11-28';
const baselineCommit = 'a2b254e';

const repostIds = new Set([
  10, 13, 14, 15, 16, 17, 18, 19, 24, 30, 31, 34, 35, 38, 46, 49, 51,
  54, 60, 61, 62, 66, 68, 74, 75, 78, 79, 80, 81, 82, 83, 84, 86, 88,
  89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 103, 104, 105, 106,
  107, 110
]);

const personalIds = new Set([
  2, 4, 29, 32, 40, 43, 48, 52, 57, 59, 64, 65, 67, 69, 70, 71, 73,
  76, 77, 85, 87, 102, 112
]);

const directAttributionIds = new Set([
  10, 17, 18, 35, 49, 75, 81, 92, 93, 95, 97, 98, 99, 104, 105, 110
]);

const webEvidence = new Map([
  [24, ['https://www.gafei.com/kafeibiji-39367']],
  [35, ['https://m.xinli001.com/index.php/info/100010021']],
  [49, ['https://montahuang.blogspot.com/2013/10/blog-post_1161.html']]
]);

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function classify(id) {
  if (repostIds.has(id)) {
    if (webEvidence.has(id)) {
      return {
        status: 'repost',
        confidence: 'high',
        reason: 'Distinctive text matched an independently published page; the recovered article is an external copy or adaptation.'
      };
    }
    if (directAttributionIds.has(id)) {
      return {
        status: 'repost',
        confidence: 'high',
        reason: 'The recovered body directly names an external source, publication, author, translator, or states that it was reposted.'
      };
    }
    return {
      status: 'repost',
      confidence: 'high',
      reason: 'The article is an externally authored news, science, tutorial, or translated feature retained with imported publication formatting.'
    };
  }
  if (personalIds.has(id)) {
    return {
      status: 'original_or_personal',
      confidence: 'high',
      reason: 'Personal voice or experience, shop/site operations writing, or a user-confirmed micro-expression article.'
    };
  }
  return {
    status: 'review',
    confidence: 'low',
    reason: 'No conclusive repost evidence; kept published for manual review rather than hidden automatically.'
  };
}

function setFrontMatter(source, values) {
  const match = /^(---\n)([\s\S]*?)(\n---\n)([\s\S]*)$/.exec(source);
  if (!match) throw new Error('Malformed front matter');
  const removeKeys = new Set(Object.keys(values));
  const lines = match[2].split('\n').filter((line) => {
    const key = /^([A-Za-z0-9_]+):/.exec(line)?.[1];
    return !removeKeys.has(key);
  });
  for (const [key, value] of Object.entries(values)) {
    lines.push(`${key}: ${JSON.stringify(value)}`);
  }
  return `${match[1]}${lines.join('\n')}${match[3]}${match[4]}`;
}

fs.mkdirSync(draftsRoot, { recursive: true });
const manifest = [];

const files = [...new Set([
  ...fs.readdirSync(postsRoot),
  ...fs.readdirSync(draftsRoot)
])]
  .filter((name) => /^yemao-zblog-\d+\.md$/.test(name))
  .sort((left, right) => Number(left.match(/\d+/)[0]) - Number(right.match(/\d+/)[0]));

for (const name of files) {
  const id = Number(name.match(/\d+/)[0]);
  const publishedPath = path.join(postsRoot, name);
  const draftPath = path.join(draftsRoot, name);
  const sourcePath = fs.existsSync(publishedPath) ? publishedPath : draftPath;
  const before = fs.readFileSync(sourcePath, 'utf8');
  const originalPath = `source/_posts/wp-recovered-20261128/${name}`;
  const baseline = childProcess.execFileSync(
    'git', ['show', `${baselineCommit}:${originalPath}`],
    { cwd: projectRoot, encoding: 'utf8' }
  );
  const result = classify(id);
  const fields = {
    recovery_authorship_status: result.status,
    recovery_authorship_confidence: result.confidence,
    recovery_authorship_reason: result.reason,
    recovery_authorship_reviewed_at: reviewedAt
  };
  if (result.status === 'repost') fields.published = false;
  const after = setFrontMatter(before, fields);
  const destinationPath = result.status === 'repost'
    ? draftPath
    : publishedPath;

  fs.writeFileSync(destinationPath, after);
  if (destinationPath !== sourcePath) fs.unlinkSync(sourcePath);

  manifest.push({
    id,
    title: JSON.parse(/^title:\s*(.+)$/m.exec(before)[1]),
    status: result.status,
    confidence: result.confidence,
    reason: result.reason,
    original_path: originalPath,
    current_path: path.relative(projectRoot, destinationPath),
    sha256_before: sha256(baseline),
    sha256_after: sha256(after),
    web_evidence: webEvidence.get(id) || []
  });
}

fs.writeFileSync(
  path.join(__dirname, 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`
);

const counts = Object.groupBy(manifest, (item) => item.status);
console.log(`Classified ${manifest.length} recovered Z-Blog articles.`);
for (const [status, items] of Object.entries(counts)) console.log(`${status}: ${items.length}`);
