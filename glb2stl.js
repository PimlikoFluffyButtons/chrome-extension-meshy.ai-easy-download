// lightweight GLB to STL converter - no dependencies
(function() {
  'use strict';

  function parseGLB(buffer) {
    const view = new DataView(buffer);

    // glb header: magic(4) + version(4) + length(4)
    const magic = view.getUint32(0, true);
    if (magic !== 0x46546C67) throw new Error('not a valid GLB');

    // first chunk: JSON
    const jsonLength = view.getUint32(12, true);
    const jsonData = new Uint8Array(buffer, 20, jsonLength);
    const json = JSON.parse(new TextDecoder().decode(jsonData));

    // second chunk: binary buffer
    const binOffset = 20 + jsonLength + 8;
    const binData = new Uint8Array(buffer, binOffset);

    return { json, bin: binData };
  }

  function extractMeshData(json, bin) {
    const positions = [];
    const indices = [];

    for (const mesh of json.meshes || []) {
      for (const prim of mesh.primitives || []) {
        // get position accessor
        const posAccessor = json.accessors[prim.attributes.POSITION];
        const posView = json.bufferViews[posAccessor.bufferView];
        const posOffset = (posView.byteOffset || 0) + (posAccessor.byteOffset || 0);
        const posCount = posAccessor.count;

        const posData = new Float32Array(bin.buffer, bin.byteOffset + posOffset, posCount * 3);
        const baseIndex = positions.length / 3;

        for (let i = 0; i < posData.length; i++) {
          positions.push(posData[i]);
        }

        // get indices if present
        if (prim.indices !== undefined) {
          const idxAccessor = json.accessors[prim.indices];
          const idxView = json.bufferViews[idxAccessor.bufferView];
          const idxOffset = (idxView.byteOffset || 0) + (idxAccessor.byteOffset || 0);
          const idxCount = idxAccessor.count;

          let idxData;
          if (idxAccessor.componentType === 5123) { // UNSIGNED_SHORT
            idxData = new Uint16Array(bin.buffer, bin.byteOffset + idxOffset, idxCount);
          } else if (idxAccessor.componentType === 5125) { // UNSIGNED_INT
            idxData = new Uint32Array(bin.buffer, bin.byteOffset + idxOffset, idxCount);
          } else { // UNSIGNED_BYTE
            idxData = new Uint8Array(bin.buffer, bin.byteOffset + idxOffset, idxCount);
          }

          for (let i = 0; i < idxData.length; i++) {
            indices.push(idxData[i] + baseIndex);
          }
        } else {
          // no indices - sequential triangles
          for (let i = 0; i < posCount; i++) {
            indices.push(baseIndex + i);
          }
        }
      }
    }

    return { positions: new Float32Array(positions), indices };
  }

  function calculateNormal(v0, v1, v2) {
    const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2];
    const bx = v2[0] - v0[0], by = v2[1] - v0[1], bz = v2[2] - v0[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    return [nx / len, ny / len, nz / len];
  }

  function createSTL(positions, indices) {
    const triangleCount = indices.length / 3;
    // stl binary: 80 header + 4 count + (50 bytes per triangle)
    const bufferSize = 84 + triangleCount * 50;
    const buffer = new ArrayBuffer(bufferSize);
    const view = new DataView(buffer);
    const header = new Uint8Array(buffer, 0, 80);

    // header
    const headerText = 'binary stl - meshy easy download';
    for (let i = 0; i < headerText.length; i++) {
      header[i] = headerText.charCodeAt(i);
    }

    // triangle count
    view.setUint32(80, triangleCount, true);

    let offset = 84;
    for (let i = 0; i < indices.length; i += 3) {
      const i0 = indices[i] * 3, i1 = indices[i + 1] * 3, i2 = indices[i + 2] * 3;

      const v0 = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
      const v1 = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
      const v2 = [positions[i2], positions[i2 + 1], positions[i2 + 2]];

      const normal = calculateNormal(v0, v1, v2);

      // normal
      view.setFloat32(offset, normal[0], true); offset += 4;
      view.setFloat32(offset, normal[1], true); offset += 4;
      view.setFloat32(offset, normal[2], true); offset += 4;

      // vertices
      view.setFloat32(offset, v0[0], true); offset += 4;
      view.setFloat32(offset, v0[1], true); offset += 4;
      view.setFloat32(offset, v0[2], true); offset += 4;

      view.setFloat32(offset, v1[0], true); offset += 4;
      view.setFloat32(offset, v1[1], true); offset += 4;
      view.setFloat32(offset, v1[2], true); offset += 4;

      view.setFloat32(offset, v2[0], true); offset += 4;
      view.setFloat32(offset, v2[1], true); offset += 4;
      view.setFloat32(offset, v2[2], true); offset += 4;

      // attribute byte count (unused)
      view.setUint16(offset, 0, true); offset += 2;
    }

    return buffer;
  }

  window.glb2stl = async function(source) {
    let buffer;
    if (source instanceof ArrayBuffer) {
      buffer = source;
    } else if (typeof source === 'string') {
      const response = await fetch(source);
      buffer = await response.arrayBuffer();
    } else if (source && source.buffer instanceof ArrayBuffer) {
      buffer = source.buffer;
    } else {
      throw new Error('glb2stl: expected URL string or ArrayBuffer');
    }
    const { json, bin } = parseGLB(buffer);
    const { positions, indices } = extractMeshData(json, bin);
    return createSTL(positions, indices);
  };
})();
