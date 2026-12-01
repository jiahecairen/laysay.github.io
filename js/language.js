(() => {
  const selector = document.getElementById('site-language');
  const root = document.documentElement;
  const title = document.querySelector('title[data-title-zh]');
  const englishTitle = document.title;
  const fields = document.querySelectorAll('[data-placeholder-zh]');
  const englishLabels = Array.from(fields, field =>
    field.tagName === 'OPTION' ? field.textContent : field.placeholder);
  const translations = document.querySelectorAll('.site-chinese-version');
  const languageEntry = /^\/(cn|en)(?:\/|\/index.html)?$/.exec(location.pathname);
  const explicitLanguage = languageEntry ? (languageEntry[1] === 'cn' ? 'zh-CN' : 'en') : null;
  let preference = explicitLanguage || readStorage('localStorage', 'laysay-language');
  if (explicitLanguage) storeLanguage('localStorage', 'laysay-language', explicitLanguage);

  function readStorage(storage, key) {
    try {
      const value = window[storage].getItem(key);
      return value === 'en' || value === 'zh-CN' ? value : null;
    } catch {
      return null;
    }
  }

  function storeLanguage(storage, key, language) {
    try {
      if (language) window[storage].setItem(key, language);
      else window[storage].removeItem(key);
    } catch {
      // Language switching still works for the current document.
    }
  }

  function show(language) {
    const chinese = language === 'zh-CN';
    const wasChinese = root.dataset.articleLanguage === 'zh-CN';
    root.lang = language;
    root.dataset.articleLanguage = language;
    if (title) {
      const moon = document.title.match(/Lay([🌑🌒🌓🌔🌕🌖🌗🌘])Say/u)?.[1] || '🌓';
      document.title = (chinese ? title.dataset.titleZh : englishTitle)
        .replace(/(Lay)[🌑🌒🌓🌔🌕🌖🌗🌘](Say)/u, '$1' + moon + '$2');
    }
    fields.forEach((field, index) => {
      const label = chinese ? field.dataset.placeholderZh : englishLabels[index];
      if (field.tagName === 'OPTION') field.textContent = label;
      else field.placeholder = label;
    });
    if (chinese || wasChinese) {
      translations.forEach(translation => { translation.open = chinese; });
    }
  }

  // Chinese is the default; a reader's own choice (selector or /en/ entry) is remembered.
  show(preference || 'zh-CN');
  if (selector) {
    selector.value = preference || 'zh-CN';
    selector.addEventListener('change', () => {
      preference = selector.value;
      storeLanguage('localStorage', 'laysay-language', preference);
      show(preference);
    });
  }
})();
