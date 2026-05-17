// MAIN world. Finds three.js scene in memory, exports as GLB or STL using bundled
// THREE exporters. Talks to the isolated content script via window.postMessage.

(function () {
  const TAG = '[meshy-dl-main]';
  function log(...a) { console.log(TAG, ...a); }

  let exporterUrls = { glb: null, stl: null };
  let exporterCache = {};

  async function loadExporter(format) {
    if (exporterCache[format]) return exporterCache[format];
    const url = exporterUrls[format];
    if (!url) throw new Error('exporter url not provided yet for ' + format);
    const mod = await import(url);
    const cls = format === 'glb' ? (mod.GLTFExporter || mod.default?.GLTFExporter)
                                 : (mod.STLExporter || mod.default?.STLExporter);
    if (!cls) throw new Error('exporter class not found in ' + url);
    exporterCache[format] = cls;
    return cls;
  }

  // ---------- scene discovery ----------

  function deepFindScenes(root) {
    const seen = new WeakSet();
    const scenes = [];
    const meshes = [];
    (function walk(node, depth, path) {
      if (!node || typeof node !== 'object' || seen.has(node) || depth > 18) return;
      seen.add(node);
      if (node.isScene) scenes.push({ path, node });
      else if (node.isObject3D && Array.isArray(node.children) && node.children.length > 0) {
        scenes.push({ path: path + '(O3D)', node });
      }
      if (node.isMesh) meshes.push({ path, node });
      let keys;
      try { keys = Object.keys(node); } catch { return; }
      for (const k of keys) {
        if (k === 'parent') continue;
        try { walk(node[k], depth + 1, path + '.' + k); } catch {}
      }
    })(root, 0, '');
    return { scenes, meshes };
  }

  function findActiveScene() {
    const canvases = [...document.querySelectorAll('canvas')]
      .filter(c => c.width > 200)
      .sort((a, b) => (b.width * b.height) - (a.width * a.height));
    for (const c of canvases) {
      const r = deepFindScenes(c);
      if (r.scenes.length || r.meshes.length) {
        let best = null, bestCount = -1;
        for (const s of r.scenes) {
          let n = 0;
          try { s.node.traverse(x => { if (x.isMesh) n++; }); } catch {}
          if (n > bestCount) { bestCount = n; best = s.node; }
        }
        if (best && bestCount > 0) {
          return { scene: best, meshCount: bestCount, canvas: c };
        }
        if (r.meshes.length) {
          const root = {
            isObject3D: true,
            children: r.meshes.map(m => m.node),
            traverse(cb) { cb(this); for (const ch of this.children) ch.traverse?.(cb); },
          };
          return { scene: root, meshCount: r.meshes.length, canvas: c };
        }
      }
    }
    return null;
  }

  // Build a clean export root that contains only meshes from the user's model.
  // Meshy's viewer scene includes lights, helpers, ground plane, etc. — we filter
  // by isolating Object3D-subgraphs that look like the actual model.
  function buildExportRoot(scene) {
    // Heuristic: keep meshes that have geometry with positions and a non-default name.
    // Simplest correct approach: clone scene then strip lights/helpers/grids.
    // Even simpler: return scene as-is; GLTFExporter and STLExporter both skip non-mesh
    // automatically. So this stub is fine. If filtering ever needed, do it here.
    return scene;
  }

  // ---------- export ----------

  async function exportAs(format) {
    const found = findActiveScene();
    if (!found) throw new Error('three.js scene not found');
    log('exporting', format, 'mesh count:', found.meshCount);
    const root = buildExportRoot(found.scene);

    const ExporterCls = await loadExporter(format);
    const exp = new ExporterCls();

    if (format === 'glb') {
      return new Promise((resolve, reject) => {
        exp.parse(
          root,
          (result) => {
            if (result instanceof ArrayBuffer) resolve({ kind: 'glb', data: result });
            else resolve({ kind: 'gltf', data: result });
          },
          (err) => reject(err),
          { binary: true, embedImages: true, onlyVisible: false, includeCustomExtensions: true }
        );
      });
    }

    // STL — synchronous. parse() returns string (ascii) or DataView (binary).
    const stl = exp.parse(root, { binary: true });
    let buf;
    if (stl instanceof DataView) buf = stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength);
    else if (stl instanceof ArrayBuffer) buf = stl;
    else if (typeof stl === 'string') buf = new TextEncoder().encode(stl).buffer;
    else if (stl && stl.buffer instanceof ArrayBuffer) buf = stl.buffer;
    else throw new Error('STLExporter returned unexpected type: ' + (typeof stl));
    return { kind: 'stl', data: buf };
  }

  function arrayBufferToBase64(buf) {
    const u8 = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  // ---------- message bridge ----------

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window) return;
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'MESHY_DL_SETUP') {
      exporterUrls = msg.exporterUrls || exporterUrls;
      log('exporter urls received');
      const found = findActiveScene();
      window.postMessage({ type: 'MESHY_DL_STATUS', hasScene: !!found, meshCount: found?.meshCount || 0 }, '*');
      return;
    }

    if (msg.type === 'MESHY_DL_PROBE') {
      const found = findActiveScene();
      window.postMessage({ type: 'MESHY_DL_STATUS', hasScene: !!found, meshCount: found?.meshCount || 0 }, '*');
      return;
    }

    if (msg.type === 'MESHY_DL_EXPORT') {
      const fmt = (msg.format === 'stl') ? 'stl' : 'glb';
      try {
        const r = await exportAs(fmt);
        const payload = {
          type: 'MESHY_DL_RESULT',
          requestId: msg.requestId,
          ok: true,
          kind: r.kind,
        };
        if (r.kind === 'gltf') {
          payload.json = JSON.stringify(r.data);
        } else {
          payload.base64 = arrayBufferToBase64(r.data);
          payload.size = r.data.byteLength;
        }
        window.postMessage(payload, '*');
      } catch (e) {
        log('export error:', e);
        window.postMessage({
          type: 'MESHY_DL_RESULT',
          requestId: msg.requestId,
          ok: false,
          error: e?.message || String(e),
        }, '*');
      }
    }
  });

  log('MAIN-world bridge ready');
})();
