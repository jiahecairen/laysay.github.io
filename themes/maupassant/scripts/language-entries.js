// Reuse the generated homepage so language entry URLs have the same content.
hexo.extend.generator.register('language_entries', function () {
  return ['cn', 'en'].map(language => ({
    path: language + '/index.html',
    data: async () => {
      const homepage = hexo.route.get('index.html');
      if (!homepage) throw new Error('Cannot generate language entries without a homepage.');
      return homepage;
    }
  }));
});
