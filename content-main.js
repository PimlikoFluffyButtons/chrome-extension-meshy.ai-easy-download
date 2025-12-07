// runs in MAIN world (page context) - intercepts fetch calls
(function() {
  const DEBUG_MODE = true;

  function log(...args) {
    if (DEBUG_MODE) console.log('[meshy-dl-main]', ...args);
  }

  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const response = await originalFetch.apply(this, args);
    const url = typeof args[0] === 'string' ? args[0] : args[0]?.url;

    // log ALL api.meshy.ai calls
    if (url && url.includes('api.meshy.ai')) {
      log('fetch call:', url);
    }

    // intercept task api calls
    if (url && url.match(/api\.meshy\.ai\/web\/v2\/tasks\/([a-f0-9-]+)/)) {
      const taskId = url.match(/\/tasks\/([a-f0-9-]+)/)[1];
      log('matched task api regex!', taskId);
      const clone = response.clone();

      clone.json().then(data => {
        log('response data:', data);
        const result = data?.result;
        const modelUrl = result?.result?.generate?.modelUrl;

        if (modelUrl) {
          log('intercepted task api:', taskId, modelUrl);
          // send to content script via postMessage
          window.postMessage({
            type: 'MESHY_TASK_INTERCEPTED',
            taskId,
            modelUrl,
            name: result?.name || result?.args?.draft?.prompt || 'model'
          }, '*');
        } else {
          log('no modelUrl found in response, result:', result);
        }
      }).catch(e => {
        log('parse error:', e.message);
      });
    }

    return response;
  };

  log('fetch interceptor installed');

  // also intercept XMLHttpRequest
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function(method, url) {
    this._url = url;
    return originalXHROpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function() {
    if (this._url && this._url.includes('api.meshy.ai')) {
      log('xhr call:', this._url);

      this.addEventListener('load', function() {
        const url = this._url;
        if (url && url.match(/api\.meshy\.ai\/web\/v2\/tasks\/([a-f0-9-]+)$/)) {
          const taskId = url.match(/\/tasks\/([a-f0-9-]+)$/)[1];
          log('matched xhr task api!', taskId);

          try {
            const data = JSON.parse(this.responseText);
            log('xhr response data:', data);
            const result = data?.result;
            const modelUrl = result?.result?.generate?.modelUrl;

            if (modelUrl) {
              log('intercepted xhr task api:', taskId, modelUrl);
              window.postMessage({
                type: 'MESHY_TASK_INTERCEPTED',
                taskId,
                modelUrl,
                name: result?.args?.draft?.prompt || result?.name || 'model'
              }, '*');
            } else {
              log('no modelUrl in xhr response, result:', result);
            }
          } catch (e) {
            log('xhr parse error:', e.message);
          }
        }
      });
    }

    return originalXHRSend.apply(this, arguments);
  };

  log('xhr interceptor installed');
})();
