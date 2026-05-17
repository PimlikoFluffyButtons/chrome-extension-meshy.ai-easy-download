// Isolated content script: UI + bridge to MAIN world.
// Injects GLB/STL buttons inside Meshy's viewer-bottom-bar (next to the native
// download button). Falls back to a floating panel if the bar isn't found.

(function () {
  'use strict';
  const TAG = '[meshy-dl]';
  function log(...a) { console.log(TAG, ...a); }
  log('loaded');

  const exporterUrls = {
    glb: chrome.runtime.getURL('vendor/gltf-exporter.js'),
    stl: chrome.runtime.getURL('vendor/stl-exporter.js'),
  };

  window.postMessage({ type: 'MESHY_DL_SETUP', exporterUrls }, '*');

  let hasScene = false;
  let meshCount = 0;
  const pending = new Map();

  // ---------- bridge ----------

  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const m = ev.data;
    if (!m || typeof m !== 'object') return;

    if (m.type === 'MESHY_DL_STATUS') {
      hasScene = !!m.hasScene;
      meshCount = m.meshCount || 0;
      updateUI();
    }

    if (m.type === 'MESHY_DL_RESULT') {
      const p = pending.get(m.requestId);
      if (!p) return;
      pending.delete(m.requestId);
      if (m.ok) p.resolve(m);
      else p.reject(new Error(m.error || 'export failed'));
    }
  });

  function probeScene() {
    window.postMessage({ type: 'MESHY_DL_PROBE' }, '*');
  }

  function requestExport(format) {
    const requestId = 'r' + Date.now() + Math.random().toString(36).slice(2, 6);
    return new Promise((resolve, reject) => {
      pending.set(requestId, { resolve, reject });
      window.postMessage({ type: 'MESHY_DL_EXPORT', requestId, format }, '*');
      setTimeout(() => {
        if (pending.has(requestId)) {
          pending.delete(requestId);
          reject(new Error('export timeout (60s)'));
        }
      }, 60000);
    });
  }

  // ---------- helpers ----------

  function slugify(text) {
    if (!text) return 'model';
    return (text + '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s+/g, '-')
      .substring(0, 60) || 'model';
  }

  function readFromSelector(sel) {
    const el = document.querySelector(sel);
    if (!el) return null;
    const t = (el.textContent || '').trim();
    return t || null;
  }

  function guessFilenameBase() {
    const path = location.pathname;

    // /workspace* → имя модели в info-панели вьюпорта.
    // Структурный признак: внутри #viewport есть строка-флекс
    // (.flex.justify-between.gap-4) с .text-xs > .text-label-base — это и есть
    // название. Сначала ищем по этому "якорю", потом более общие fallback'и.
    if (/\/workspace(\/|$)/.test(path)) {
      const candidates = [
        '#viewport .flex.justify-between.gap-4 .text-xs > .text-label-base',
        '#viewport .text-xs > .text-label-base',
        '#viewport .text-label-base',
      ];
      for (const sel of candidates) {
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          const t = (el.textContent || '').trim();
          // фильтруем пустые/служебные подписи
          if (t && t.length >= 2 && t.length <= 200) return slugify(t);
        }
      }
    }

    // /3d-models/* → берём из h1.text-label-title
    if (/\/3d-models(\/|$)/.test(path)) {
      const name = readFromSelector('h1.text-label-title');
      if (name) return slugify(name);
    }

    // fallback: page title
    const titleText = (document.title || '').replace(/\s*[\|\-—].*$/, '').trim();
    if (titleText && titleText.length > 2 && !/^meshy/i.test(titleText)) {
      return slugify(titleText);
    }
    const idMatch = path.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (idMatch) return 'meshy_' + idMatch[1].slice(0, 8);
    const last = path.split('/').filter(Boolean).pop();
    return slugify(last || 'meshy_model');
  }

  function downloadBuffer(buffer, filename, mime) {
    const blob = new Blob([buffer], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const buf = new ArrayBuffer(bin.length);
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return buf;
  }

  // ---------- actions ----------

  async function doDownload(format) {
    const base = guessFilenameBase();
    setBusy(format, true);
    setStatus('экспорт ' + format.toUpperCase() + '…', 'busy');
    try {
      const res = await requestExport(format);
      if (res.kind === 'gltf') {
        downloadBuffer(new TextEncoder().encode(res.json), base + '.gltf', 'model/gltf+json');
        setStatus('✓ GLTF сохранён', 'ok');
      } else if (res.kind === 'stl') {
        const buf = base64ToArrayBuffer(res.base64);
        downloadBuffer(buf, base + '.stl', 'model/stl');
        setStatus('✓ STL сохранён (' + (buf.byteLength >> 10) + ' KB)', 'ok');
      } else {
        const buf = base64ToArrayBuffer(res.base64);
        downloadBuffer(buf, base + '.glb', 'model/gltf-binary');
        setStatus('✓ GLB сохранён (' + (buf.byteLength >> 10) + ' KB)', 'ok');
      }
    } catch (e) {
      log('download error:', e);
      setStatus('✗ ' + e.message, 'err');
    } finally {
      setBusy(format, false);
    }
  }

  // ---------- UI: inline buttons in viewer-bottom-bar + floating fallback ----------

  const BTN_CLASS = 'meshy-dl-btn';
  let statusEl = null;
  let floatingPanel = null;

  function buildInlineGroup() {
    const wrap = document.createElement('div');
    wrap.className = 'border-bg-translucent flex items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-[#2E2E2E] to-[#262626] gap-2 p-2';
    wrap.dataset.meshyDl = 'inline';

    wrap.appendChild(makeInlineBtn('glb', 'GLB', '#8B5CF6', '#A855F7'));
    wrap.appendChild(makeDivider());
    wrap.appendChild(makeInlineBtn('stl', 'STL', '#EC4899', '#F472B6'));
    return wrap;
  }

  function makeInlineBtn(format, label, c1, c2) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = BTN_CLASS + ' group/button inline-flex items-center justify-center font-medium whitespace-nowrap transition duration-100 ease-out select-none px-3 h-7 rounded-lg gap-1.5 text-xs active:opacity-70 text-white border-0 cursor-pointer';
    b.dataset.format = format;
    b.style.background = 'linear-gradient(135deg,' + c1 + ' 0%,' + c2 + ' 100%)';

    // download icon (reuse Meshy's path so it looks native)
    b.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M4.933 6.272h1.06V2.938c0-.366.3-.666.667-.666h2.667c.366 0 .666.3.666.666v3.334h1.06c.594 0 .894.72.474 1.14l-3.06 3.06a.665.665 0 0 1-.94 0l-3.06-3.06c-.42-.42-.127-1.14.466-1.14Zm-1.6 6.395c0 .366.3.666.667.666h8c.367 0 .667-.3.667-.666 0-.367-.3-.667-.667-.667H4c-.367 0-.667.3-.667.667Z" fill="white"/>' +
      '</svg>' +
      '<span>' + label + '</span>';

    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); doDownload(format); };
    return b;
  }

  function makeDivider() {
    const d = document.createElement('div');
    d.className = 'toolbar-divider border-bg-border h-3 rounded-full border-l-2';
    return d;
  }

  function findViewerBar() {
    return document.querySelector('[data-testid="viewer-bottom-bar"]');
  }

  function injectIntoViewerBar() {
    const bar = findViewerBar();
    if (!bar) return false;
    // remove our previous inline group if any
    bar.querySelectorAll('[data-meshy-dl="inline"]').forEach(n => n.remove());
    const group = buildInlineGroup();
    bar.appendChild(group);
    log('buttons inserted into viewer-bottom-bar');
    return true;
  }

  function ensureFloatingPanel() {
    if (floatingPanel) return;
    floatingPanel = document.createElement('div');
    floatingPanel.id = 'meshy-dl-floating';
    floatingPanel.style.cssText = [
      'position:fixed', 'right:16px', 'bottom:16px', 'z-index:2147483647',
      'display:flex', 'flex-direction:column', 'gap:6px', 'min-width:180px',
      'background:rgba(20,20,24,0.92)', 'color:#fff',
      'padding:10px 12px', 'border-radius:12px',
      'box-shadow:0 6px 20px rgba(0,0,0,0.5)',
      'font:12px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    ].join(';');

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:center';
    row.appendChild(makeInlineBtn('glb', 'GLB', '#8B5CF6', '#A855F7'));
    row.appendChild(makeInlineBtn('stl', 'STL', '#EC4899', '#F472B6'));
    const close = document.createElement('span');
    close.textContent = '✕';
    close.title = 'скрыть';
    close.style.cssText = 'margin-left:auto;cursor:pointer;opacity:0.6;padding:0 4px';
    close.onclick = () => { floatingPanel.remove(); floatingPanel = null; statusEl = null; };
    row.appendChild(close);
    floatingPanel.appendChild(row);

    const s = document.createElement('div');
    s.style.cssText = 'min-height:14px;opacity:0.85;font-size:11px';
    floatingPanel.appendChild(s);
    statusEl = s;
    document.body.appendChild(floatingPanel);
  }

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.style.color = kind === 'err' ? '#fca5a5'
                         : kind === 'warn' ? '#fcd34d'
                         : kind === 'ok' ? '#86efac'
                         : kind === 'busy' ? '#93c5fd'
                         : '#fff';
    if (kind === 'ok' || kind === 'err') {
      setTimeout(() => { if (statusEl && statusEl.textContent === text) statusEl.textContent = ''; }, 6000);
    }
  }

  function setBusy(format, busy) {
    document.querySelectorAll('.' + BTN_CLASS + '[data-format="' + format + '"]').forEach(b => {
      b.disabled = busy;
      b.style.opacity = busy ? '0.5' : '1';
      b.style.cursor = busy ? 'wait' : 'pointer';
    });
  }

  function updateUI() {
    if (!hasScene || meshCount === 0) return;
    const inlineOk = injectIntoViewerBar();
    if (!inlineOk) {
      ensureFloatingPanel();
      if (statusEl && !statusEl.textContent) {
        setStatus('модель готова (' + meshCount + ' mesh)', 'ok');
      }
    }
  }

  // re-inject if Meshy re-renders the bar (SPA navigation, viewer remount)
  const obs = new MutationObserver(() => {
    if (!hasScene) return;
    const bar = findViewerBar();
    if (bar && !bar.querySelector('[data-meshy-dl="inline"]')) {
      injectIntoViewerBar();
    }
  });
  obs.observe(document.documentElement, { subtree: true, childList: true });

  // probing
  let probeTimer = null;
  function startProbing() {
    if (probeTimer) return;
    let ticks = 0;
    probeTimer = setInterval(() => {
      probeScene();
      ticks++;
      if (ticks > 60) { clearInterval(probeTimer); probeTimer = null; }
    }, 1000);
  }

  // SPA url watcher
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      log('url changed:', lastUrl);
      hasScene = false; meshCount = 0;
      document.querySelectorAll('[data-meshy-dl="inline"]').forEach(n => n.remove());
      if (floatingPanel) { floatingPanel.remove(); floatingPanel = null; statusEl = null; }
      startProbing();
    }
  }).observe(document, { subtree: true, childList: true });

  setTimeout(startProbing, 1500);
})();
