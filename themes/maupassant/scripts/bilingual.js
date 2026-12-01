const { escapeHTML, stripHTML, unescapeHTML } = require('hexo-util');

const names = {
  Cookbook: ['Cookbook', '菜谱'],
  Diray: ['Diary', '日记'],
  Thinks: ['Thinks', '随想'],
  公务员考试: ['Civil Service Exam', '公务员考试'],
  想法の闪现: ['Fleeting Thoughts', '灵感闪现'],
  文艺: ['Arts & Culture', '文艺'],
  偏见: ['Opinions', '观点'],
  百科: ['Knowledge', '百科'],
  杂烩: ['Miscellany', '杂烩'],
  脚印: ['Footprints', '足迹'],
  创业: ['Entrepreneurship', '创业'],
  闲扯: ['Essays', '随笔'],
  隐秘的角落: ['Hidden Corner', '隐秘的角落'],
  '烤羊排 菜谱 烤箱': ['Lamb chops, recipes, oven', '烤羊排 菜谱 烤箱'],
  辣子鸡: ['Chili Chicken', '辣子鸡'],
  川菜: ['Sichuan Cooking', '川菜'],
  writing: ['Writing', '写作'],
  随笔: ['Essays', '随笔'],
  出国留学: ['Studying Abroad', '出国留学'],
  人生选择: ['Life Choices', '人生选择'],
  旅行: ['Travel', '旅行'],
  英语学习: ['Learning English', '英语学习'],
  社会观察: ['Social Observations', '社会观察'],
  独立思考: ['Independent Thinking', '独立思考'],
  故乡: ['Hometown', '故乡'],
  情感: ['Feelings', '情感'],
  action: ['Action', '行动'],
  preparation: ['Preparation', '准备'],
  energy: ['Energy', '精力'],
  sleeping: ['Sleep', '睡眠'],
  公务员: ['Civil Service', '公务员'],
  永生: ['Living Forever', '永生'],
  画画: ['Drawing', '画画'],
  音乐: ['Music', '音乐'],
  分享: ['Sharing', '分享'],
  吐槽: ['Rants', '吐槽'],
  Perfectist: ['Perfectionism', '完美主义']
};
Object.assign(names, require('../data/tag-translations.json'));
const terms = name => Object.hasOwn(names, name) ? names[name] : [name, name];

function bilingual(english, chinese) {
  const en = escapeHTML(String(english ?? ''));
  if (!chinese || english === chinese) return en;
  return `<span lang="en" data-site-lang="en">${en}</span><span lang="zh-CN" data-site-lang="zh-CN">${escapeHTML(String(chinese))}</span>`;
}

function splitArticle(content) {
  const html = content || '';
  const english = /<details>\s*<summary>English version<\/summary>([\s\S]*?)<\/details>(\s*(?:<!--[\s\S]*?-->\s*)*)$/i.exec(html);
  if (english) return { en: english[1], zh: html.slice(0, english.index), tail: english[2] };
  const translation = /<details>\s*<summary>Chinese version<\/summary>([\s\S]*?)<\/details>(\s*(?:<!--[\s\S]*?-->\s*)*)$/i.exec(html);
  return translation
    ? { en: html.slice(0, translation.index), zh: translation[1], tail: translation[2] }
    : { en: html, zh: null };
}

function preview(html, length) {
  const text = unescapeHTML(stripHTML(html.replace(/<\/(?:p|li|h[1-6])>|<br\s*\/?>/gi, ' ')))
    .replace(/\s+/g, ' ').trim();
  return text.length > length ? text.slice(0, length) + '…' : text;
}

// <iframe data-shared …> is shown once above the text, whatever the language, so switching
// languages does not hide it or stop the music. The mark is on the iframe itself so that it
// survives editing in a rich-text editor. A copy of the same address in both languages shows once.
function sharedPlayers(content) {
  const players = new Map();
  const rest = String(content || '')
    .replace(/<iframe\b[^>]*?\sdata-shared(?=[\s=>\/])[^>]*>[\s\S]*?<\/iframe>/gi, frame => {
      const src = /\ssrc\s*=\s*["']([^"']*)["']/i.exec(frame)?.[1] || frame;
      if (!players.has(src)) players.set(src, frame);
      return '';
    })
    .replace(/<p>\s*<\/p>/g, '');
  return { players: [...players.values()].join('\n'), rest };
}
hexo.extend.helper.register('site_shared', sharedPlayers);

hexo.extend.helper.register('bilingual_text', bilingual);
hexo.extend.helper.register('site_terms', terms);
hexo.extend.helper.register('site_keywords', page => {
  const words = [hexo.config.keywords, 'personal blog', 'bilingual blog', '个人博客', '双语博客'];
  if (page.title) words.push(page.title, page.title_zh);
  if (page.tag) words.push(...terms(page.tag));
  if (page.category) words.push(...terms(page.category));
  for (const field of ['tags', 'categories']) {
    if (page[field]?.toArray) page[field].toArray().forEach(item => words.push(...terms(item.name)));
  }
  if (page.keywords) words.push(...(Array.isArray(page.keywords) ? page.keywords : [page.keywords]));
  return [...new Set(words.filter(Boolean).flatMap(word => String(word).split(/[,，]/)).map(word => word.trim()).filter(Boolean))].join(', ');
});
hexo.extend.helper.register('site_label', function (key, ...args) {
  return bilingual(hexo.theme.i18n.__('en')(key, ...args), hexo.theme.i18n.__('zh-CN')(key, ...args));
});
hexo.extend.helper.register('site_zh_label', (key, ...args) => hexo.theme.i18n.__('zh-CN')(key, ...args));
hexo.extend.helper.register('site_parts', splitArticle);
function postTitle(post, language = 'en') {
  return post.primary_language === 'zh-CN' || language === 'zh-CN' ? post.title_zh || post.title : post.title;
}
hexo.extend.helper.register('site_post_title_text', postTitle);
hexo.extend.helper.register('site_post_title', post => post.primary_language === 'zh-CN'
  ? escapeHTML(String(postTitle(post))) : bilingual(post.title, post.title_zh));
hexo.extend.helper.register('site_preview', function (post, length) {
  const parts = splitArticle(post.content);
  if (post.primary_language === 'zh-CN' && parts.zh) return escapeHTML(preview(parts.zh, length));
  const english = post.description || post.excerpt || parts.en;
  return bilingual(preview(english, length), parts.zh && preview(parts.zh, length));
});

hexo.extend.generator.register('bilingual_search', function (locals) {
  const posts = locals.posts.toArray().filter(post => !post.hidden).map(post => {
    const parts = splitArticle(post.content);
    const primaryChinese = post.primary_language === 'zh-CN';
    return {
      path: post.path,
      tags: [...new Set(post.tags.map(tag => terms(tag.name)).flat())],
      categories: post.categories.map(category => category.name),
      en: { title: postTitle(post), text: preview(primaryChinese ? parts.zh || parts.en : parts.en, Infinity) },
      zh: { title: post.title_zh || post.title, text: preview(parts.zh || parts.en, Infinity) }
    };
  });
  return { path: 'search-bilingual.json', data: JSON.stringify(posts) };
});
