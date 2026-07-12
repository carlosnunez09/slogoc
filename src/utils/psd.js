const MAX_PSD_BYTES = 40 * 1024 * 1024;
const MAX_DIMENSION = 20000;
const MAX_PIXELS = 120_000_000;
const MAX_LAYERS = 2000;

const BLEND_MODES = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color-dodge',
  'color dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'color burn': 'color-burn',
  'hard-light': 'hard-light',
  'hard light': 'hard-light',
  'soft-light': 'soft-light',
  'soft light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Could not create a PSD preview.')),
      type,
      quality,
    );
  });
}

function drawLayers(context, layers) {
  const byId = new Map(layers.map(layer => [layer.id, layer]));
  const isVisible = layer => {
    let current = layer;
    while (current) {
      if (current.visible === false) return false;
      current = current.parentId ? byId.get(current.parentId) : null;
    }
    return true;
  };

  // PSD layers are top-to-bottom; Canvas painting is bottom-to-top.
  [...layers].reverse().forEach(layer => {
    if (layer.isGroup || !layer.bitmap || !isVisible(layer)) return;
    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    context.globalCompositeOperation = BLEND_MODES[layer.blendMode] || 'source-over';
    context.drawImage(layer.bitmap, layer.left, layer.top);
    context.restore();
  });
}

function decodePsdInWorker(buffer) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/psd.worker.js', import.meta.url), { type: 'module' });
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error('PSD decoding took too long.'));
    }, 45_000);

    worker.onmessage = ({ data }) => {
      clearTimeout(timeout);
      worker.terminate();
      data.error ? reject(new Error(data.error)) : resolve(data);
    };
    worker.onerror = event => {
      clearTimeout(timeout);
      worker.terminate();
      reject(new Error(event.message || 'PSD decoder worker failed.'));
    };
    worker.postMessage(buffer, [buffer]);
  });
}

export function isPsdFile(file) {
  return file?.name?.toLowerCase().endsWith('.psd')
    || ['image/vnd.adobe.photoshop', 'image/x-photoshop', 'application/x-photoshop'].includes(file?.type);
}

export async function parsePsdFile(file) {
  if (file.size > MAX_PSD_BYTES) {
    throw new Error('PSD files must be 40 MB or smaller.');
  }

  let decoded;
  try {
    decoded = await decodePsdInWorker(await file.arrayBuffer());
  } catch (error) {
    throw new Error(`This PSD could not be read: ${error.message}`);
  }

  if (
    decoded.width > MAX_DIMENSION
    || decoded.height > MAX_DIMENSION
    || decoded.width * decoded.height > MAX_PIXELS
    || decoded.layers.length > MAX_LAYERS
  ) {
    decoded.composite.close?.();
    decoded.layers.forEach(layer => layer.bitmap?.close?.());
    throw new Error('This PSD exceeds the supported canvas dimensions or layer count.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  canvas.getContext('2d').drawImage(decoded.composite, 0, 0);
  decoded.composite.close?.();
  const previewBlob = await canvasToBlob(canvas);
  return {
    psd: {
      width: decoded.width,
      height: decoded.height,
      hasUnsupportedFeatures: decoded.hasUnsupportedFeatures,
    },
    layers: decoded.layers,
    previewBlob,
  };
}

export async function renderPsdLayers(psd, layers) {
  const canvas = document.createElement('canvas');
  canvas.width = psd.width;
  canvas.height = psd.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable in this browser.');

  context.clearRect(0, 0, canvas.width, canvas.height);
  drawLayers(context, layers);
  return canvasToBlob(canvas);
}

export function serialisePsdLayers(layers = []) {
  return layers.map(({ id, name, depth, isGroup, visible, opacity, blendMode }) => ({
    id,
    name,
    depth,
    isGroup,
    visible,
    opacity,
    blendMode,
  }));
}
