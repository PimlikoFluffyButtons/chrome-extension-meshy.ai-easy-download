// dev loader - fetches actual content.js from local server for hot reload
(async function() {
  const DEV_SERVER = 'http://localhost:8765';

  console.log('[dev] fetching content.js from local server...');

  try {
    const response = await fetch(`${DEV_SERVER}/content.js`);
    const code = await response.text();

    // eval in content script context
    eval(code);

    console.log('[dev] loaded content.js from dev server');
  } catch (e) {
    console.error('[dev] failed to load from dev server:', e.message);
  }
})();
