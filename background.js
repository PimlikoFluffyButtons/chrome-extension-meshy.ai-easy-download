// minimal background script for manifest v3
// actual logic is in content.js using fetch interceptor

const DEBUG_MODE = true;

function log(...args) {
  if (DEBUG_MODE) console.log('[meshy-dl-bg]', ...args);
}

log('background service worker loaded');

// keep service worker alive
chrome.runtime.onInstalled.addListener(() => {
  log('extension installed/updated');
});

// listen for messages from content script (for future features)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  log('received message:', message);
  return true;
});
