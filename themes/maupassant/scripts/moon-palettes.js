const fs = require('node:fs');
const path = require('node:path');
const palettes = JSON.parse(fs.readFileSync(path.join(__dirname, '../moon-palettes.json'), 'utf8'));
const colors = ['background', 'surface', 'text', 'muted', 'link', 'heading', 'border', 'accent'];
const variables = palette => colors.map(key => `--moon-${key}: ${palette[key]};`).join(' ');

hexo.extend.helper.register('moon_palettes', () => palettes);
hexo.extend.helper.register('moon_critical_css', () => Object.entries(palettes).map(([id, palette]) =>
  // The colour variables are in the page itself: if the separate stylesheet is slow or fails,
  // backgrounds that use them would turn transparent and the sticky header would show through.
  `html[data-moon-theme="${id}"] { ${variables(palette)} background-color: ${palette.background}; color-scheme: ${palette.dark ? 'dark' : 'light'}; }`
).join('\n'));
hexo.extend.generator.register('moon_palettes', () => ({
  path: 'css/moon-palettes.css',
  data: Object.entries(palettes).map(([id, palette]) => {
    return `html[data-moon-theme="${id}"] { ${variables(palette)} }`;
  }).join('\n')
}));
