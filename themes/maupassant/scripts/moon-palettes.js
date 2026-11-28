const fs = require('node:fs');
const path = require('node:path');
const palettes = JSON.parse(fs.readFileSync(path.join(__dirname, '../moon-palettes.json'), 'utf8'));

hexo.extend.helper.register('moon_palettes', () => palettes);
hexo.extend.helper.register('moon_critical_css', () => Object.entries(palettes).map(([id, palette]) =>
  `html[data-moon-theme="${id}"] { background-color: ${palette.background}; color-scheme: ${palette.dark ? 'dark' : 'light'}; }`
).join('\n'));
hexo.extend.generator.register('moon_palettes', () => ({
  path: 'css/moon-palettes.css',
  data: Object.entries(palettes).map(([id, palette]) => {
    const colors = ['background', 'surface', 'text', 'muted', 'link', 'heading', 'border', 'accent'];
    return `html[data-moon-theme="${id}"] { ${colors.map(key => `--moon-${key}: ${palette[key]};`).join(' ')} }`;
  }).join('\n')
}));
