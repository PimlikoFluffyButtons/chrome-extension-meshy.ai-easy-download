// loader script that fetches content.js from local dev server
(async function() {
  const DEV_MODE = true;
  const DEV_SERVER = 'http://localhost:8765';

  if (DEV_MODE) {
    try {
      const response = await fetch(`${DEV_SERVER}/content.js`);
      const code = await response.text();

      // execute the fetched code
      const script = document.createElement('script');
      script.textContent = code;
      (document.head || document.documentElement).appendChild(script);
      script.remove();

      console.log('[loader] loaded content.js from dev server');
    } catch (e) {
      console.error('[loader] failed to load from dev server:', e.message);
      console.error('[loader] falling back to bundled content.js');
    }
  }
})();
