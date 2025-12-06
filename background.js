(function() {
  'use strict';

  const DEBUG_MODE = false;

  function log(...args) {
    if (DEBUG_MODE) console.log('[meshy-dl]', ...args);
  }

  log('background loaded');

  const MAX_MODELS = 50;

  // --- storage ---
  async function getModels() {
    const storage = await chrome.storage.local.get('models');
    return storage.models || {};
  }

  async function saveModel(taskId, data) {
    let models = await getModels();

    const keys = Object.keys(models);
    if (keys.length >= MAX_MODELS) {
      delete models[keys[0]];
    }

    models[taskId] = data;
    await chrome.storage.local.set({ models });
  }

  // --- file size ---
  function formatSize(bytes) {
    if (bytes > 1024 * 1024) {
      return (bytes / (1024 * 1024)).toFixed(1) + 'MB';
    } else if (bytes > 1024) {
      return Math.round(bytes / 1024) + 'KB';
    }
    return '';
  }

  async function getFileSize(url) {
    try {
      const response = await fetch(url, { method: 'HEAD' });
      const bytes = parseInt(response.headers.get('content-length') || '0');
      return formatSize(bytes);
    } catch (e) {}
    return '';
  }

  // --- url parsing ---
  function extractTaskId(url) {
    const match = url.match(/api\.meshy\.ai\/web\/v2\/tasks\/([a-f0-9-]+)$/);
    return match ? match[1] : null;
  }

  // --- messaging ---
  function notifyTabs(taskId, model) {
    chrome.tabs.query({ url: 'https://www.meshy.ai/*' }, (tabs) => {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, { action: 'refresh', taskId, model }).catch(() => {});
      });
    });
  }

  // --- main handler ---
  async function handleTaskApiRequest(details) {
    const taskId = extractTaskId(details.url);
    if (!taskId) return;

    log('task api called:', taskId);

    // check if already cached
    const models = await getModels();
    if (models[taskId]) {
      log('already cached:', taskId);
      notifyTabs(taskId, models[taskId]);
      return;
    }

    // refetch to get response body (webRequest can't read it)
    try {
      const response = await fetch(details.url);
      const data = await response.json();

      const result = data?.result;
      const modelUrl = result?.result?.generate?.modelUrl;
      if (!modelUrl) {
        log('no modelUrl in response');
        return;
      }

      const name = result?.name || result?.args?.draft?.prompt || 'model';
      const size = await getFileSize(modelUrl);

      const model = { url: modelUrl, name, size };
      await saveModel(taskId, model);

      log('cached:', taskId, size);
      notifyTabs(taskId, model);

    } catch (e) {
      log('fetch error:', e.message);
    }
  }

  // --- init ---
  function init() {
    chrome.webRequest.onCompleted.addListener(
      handleTaskApiRequest,
      { urls: ['https://api.meshy.ai/web/v2/tasks/*'] }
    );
  }

  init();
})();
