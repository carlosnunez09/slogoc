import { readPsd } from 'ag-psd';

const MAX_PSD_BYTES = 75 * 1024 * 1024;
const MAX_DECODE_MEMORY = 384 * 1024 * 1024;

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

function flattenLayers(children = [], depth = 0, parentPath = '') {
  return children.flatMap((layer, index) => {
    const id = `${parentPath}${index}`;
    const entry = {
      id,
      name: layer.name?.trim() || `Layer ${index + 1}`,
      depth,
      isGroup: Boolean(layer.children?.length),
      visible: !layer.hidden,
      opacity: Math.round((layer.opacity ?? 1) * 100),
      blendMode: layer.blendMode || 'normal',
      layer,
    };
    return [entry, ...flattenLayers(layer.children, depth + 1, `${id}.`)];
  });
}

function drawLayers(context, children, entriesByLayer, parentVisible = true) {
  // PSD children are ordered top-to-bottom; Canvas needs bottom-to-top painting.
  [...(children || [])].reverse().forEach(layer => {
    const entry = entriesByLayer.get(layer);
    const visible = parentVisible && entry?.visible !== false;
    if (!visible) return;

    if (layer.children?.length) {
      drawLayers(context, layer.children, entriesByLayer, visible);
      return;
    }
    if (!layer.canvas) return;

    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
    context.globalCompositeOperation = BLEND_MODES[layer.blendMode] || 'source-over';
    context.drawImage(layer.canvas, layer.left || 0, layer.top || 0);
    context.restore();
  });
}

export function isPsdFile(file) {
  return file?.name?.toLowerCase().endsWith('.psd')
    || ['image/vnd.adobe.photoshop', 'image/x-photoshop', 'application/x-photoshop'].includes(file?.type);
}

export async function parsePsdFile(file) {
  if (file.size > MAX_PSD_BYTES) {
    throw new Error('PSD files must be 75 MB or smaller.');
  }

  let psd;
  try {
    psd = readPsd(await file.arrayBuffer(), {
      skipThumbnail: true,
      skipLinkedFilesData: true,
      totalMemoryLimit: MAX_DECODE_MEMORY,
    });
  } catch (error) {
    throw new Error(`This PSD could not be read: ${error.message}`);
  }

  if (!psd.canvas) {
    throw new Error('This PSD does not contain a renderable composite preview.');
  }

  const layers = flattenLayers(psd.children);
  const previewBlob = await canvasToBlob(psd.canvas);
  return { psd, layers, previewBlob };
}

export async function renderPsdLayers(psd, layers) {
  const canvas = document.createElement('canvas');
  canvas.width = psd.width;
  canvas.height = psd.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable in this browser.');

  context.clearRect(0, 0, canvas.width, canvas.height);
  drawLayers(context, psd.children, new Map(layers.map(entry => [entry.layer, entry])));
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
