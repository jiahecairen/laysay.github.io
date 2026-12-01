'use strict';

const { pinyin } = require('pinyin-pro');
const { escapeHTML } = require('hexo-util');
const originalPermalink = require('hexo/lib/plugins/filter/post_permalink');

function articleSlug(post) {
  const title = post.title_en || post.title || post.title_zh || '';
  return pinyin(title, { toneType: 'none', nonZh: 'consecutive' })
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    || 'post-' + post._id;
}

// Keep the existing date/directory prefix and replace only the article name.
hexo.extend.filter.unregister('post_permalink', originalPermalink);
hexo.extend.filter.register('post_permalink', function (post) {
  const oldPath = originalPermalink.call(this, post);
  return oldPath.replace(/[^/]+\/?$/, articleSlug(post) + '/');
});

// Existing bookmarks and links inside old articles continue to work.
hexo.extend.generator.register('article_url_redirects', function (locals) {
  const posts = locals.posts.toArray();
  // Compare without case: on a case-insensitive disk (macOS) a redirect at "My-Post/" would
  // overwrite the article at "my-post/" and redirect it to itself forever.
  const key = path => path.replace(/^\//, '').toLowerCase();
  const activePaths = new Set(posts.map(post => key(post.path)));
  return posts.flatMap(post => {
    const oldPath = originalPermalink.call(hexo, post).replace(/^\//, '');
    if (activePaths.has(key(oldPath))) return [];
    const target = '/' + post.path.replace(/^\//, '');
    return [{ path: oldPath + 'index.html', data: '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta http-equiv="refresh" content="0;url=' + escapeHTML(target) + '"><link rel="canonical" href="' + escapeHTML(target) + '"><a href="' + escapeHTML(target) + '">Continue / 继续阅读</a>' }];
  });
});
