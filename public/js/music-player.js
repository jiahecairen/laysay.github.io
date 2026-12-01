// NetEase has separate player addresses for phones and computers. Asking for the wrong one
// redirects to http://, which an https page blocks, so ask for the matching one directly.
(() => {
  const mobile = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
  const player = /^(?:https?:)?\/\/music\.163\.com\/(?:m\/)?outchain\/player/i;
  const address = 'https://music.163.com/' + (mobile ? 'm/' : '') + 'outchain/player';
  for (const frame of document.querySelectorAll('iframe[src*="music.163.com"]')) {
    const current = frame.getAttribute('src');
    const wanted = current.replace(player, address);
    if (wanted !== current) frame.setAttribute('src', wanted);
  }
})();
