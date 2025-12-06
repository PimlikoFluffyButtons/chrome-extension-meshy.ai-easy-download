(function() {
  'use strict';

  const DEBUG_MODE = false;

  function log(...args) {
    if (DEBUG_MODE) console.log('[meshy-dl]', ...args);
  }

  log('loaded');

  // --- helpers ---
  function findDownloadButton() {
    // anchor on the download icon SVG path - this is stable
    const downloadPath = document.querySelector('path[d^="M4.933 6.272h1.06V2.938"]');
    if (!downloadPath) return null;
    return downloadPath.closest('button');
  }

  function slugify(text) {
    return text.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '-').substring(0, 50);
  }

  // --- download ---
  function downloadBuffer(buffer, filename) {
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadGLB(url, filename) {
    const res = await fetch(url);
    const buffer = await res.arrayBuffer();
    downloadBuffer(buffer, filename);
  }

  async function downloadSTL(url, filename) {
    try {
      const stlBuffer = await window.glb2stl(url);
      downloadBuffer(stlBuffer, filename);
    } catch (e) {
      log('stl conversion failed:', e.message);
      alert('STL conversion failed: ' + e.message);
    }
  }

  // --- button ---
  function createButton(format, model, taskId, safeName) {
    const sizeText = model.size ? ` ${model.size}` : '';
    const filename = `${safeName}_${taskId}.${format}`;
    const isSTL = format === 'stl';

    const btn = document.createElement('a');
    btn.href = '#';
    btn.className = 'meshy-dl-btn';
    btn.dataset.taskId = taskId;
    btn.dataset.format = format;
    btn.style.textDecoration = 'none';
    btn.innerHTML = `
      <button type="button" style="background: linear-gradient(135deg, ${isSTL ? '#EC4899' : '#8B5CF6'} 0%, ${isSTL ? '#F472B6' : '#A855F7'} 100%); border: none;" class="group/button inline-flex items-center justify-center font-medium whitespace-nowrap transition duration-100 ease-out select-none px-3 h-7 rounded-lg gap-1.5 text-xs active:opacity-70 text-white hover:opacity-90 cursor-pointer">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M4.933 6.272h1.06V2.938c0-.366.3-.666.667-.666h2.667c.366 0 .666.3.666.666v3.334h1.06c.594 0 .894.72.474 1.14l-3.06 3.06a.665.665 0 0 1-.94 0l-3.06-3.06c-.42-.42-.127-1.14.466-1.14Zm-1.6 6.395c0 .366.3.666.667.666h8c.367 0 .667-.3.667-.666 0-.367-.3-.667-.667-.667H4c-.367 0-.667.3-.667.667Z" fill="white"/>
        </svg>
        <span>.${format}${isSTL ? '' : sizeText}</span>
      </button>
    `;

    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isSTL) {
        downloadSTL(model.url, filename);
      } else {
        downloadGLB(model.url, filename);
      }
    };

    return btn;
  }

  // --- main ---
  function injectButtons(taskId, model, retries = 5) {
    const downloadBtn = findDownloadButton();
    if (!downloadBtn) {
      if (retries > 0) {
        log('download button not found, retrying...', retries);
        setTimeout(() => injectButtons(taskId, model, retries - 1), 500);
      } else {
        log('download button not found after retries');
      }
      return;
    }

    // check if already injected for this task
    const existing = document.querySelector(`.meshy-dl-btn[data-task-id="${taskId}"]`);
    if (existing) return;

    // remove old buttons
    document.querySelectorAll('.meshy-dl-btn').forEach(b => b.remove());

    // walk up to find the wrapper div.relative.inline-flex
    const wrapper = downloadBtn.closest('div.relative.inline-flex');
    if (!wrapper || !wrapper.parentNode) {
      log('wrapper container not found');
      return;
    }

    const safeName = slugify(model.name || 'model');
    const glbBtn = createButton('glb', model, taskId, safeName);
    const stlBtn = createButton('stl', model, taskId, safeName);

    stlBtn.style.marginLeft = '8px';
    wrapper.parentNode.insertBefore(glbBtn, wrapper.nextSibling);
    wrapper.parentNode.insertBefore(stlBtn, glbBtn.nextSibling);

    log('buttons inserted for:', taskId, model.size);
  }

  // --- init ---
  function init() {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.action === 'refresh' && msg.taskId && msg.model) {
        injectButtons(msg.taskId, msg.model);
      }
    });
  }

  init();
})();
