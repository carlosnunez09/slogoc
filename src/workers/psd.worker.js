import { initializeCanvas, readPsd } from 'ag-psd';

initializeCanvas((width, height) => new OffscreenCanvas(width, height));

const SUPPORTED_BLEND_MODES = new Set([
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color dodge', 'color-dodge', 'color burn', 'color-burn',
  'hard light', 'hard-light', 'soft light', 'soft-light',
  'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
]);

function extractLayers(children = [], depth = 0, parentId = null, parentPath = '', transfer = []) {
  return children.flatMap((layer, index) => {
    const id = `${parentPath}${index}`;
    const isGroup = Boolean(layer.children?.length);
    let bitmap = null;
    if (layer.canvas?.transferToImageBitmap) {
      bitmap = layer.canvas.transferToImageBitmap();
      transfer.push(bitmap);
    }

    const unsupported = Boolean(
      layer.mask
      || layer.realMask
      || layer.vectorMask
      || layer.effects
      || layer.effectsInfo
      || layer.clipping
      || (!isGroup && !bitmap)
      || !SUPPORTED_BLEND_MODES.has(layer.blendMode || 'normal')
      || (isGroup && ((layer.opacity ?? 1) !== 1 || (layer.blendMode && layer.blendMode !== 'normal' && layer.blendMode !== 'pass through')))
    );

    const entry = {
      id,
      parentId,
      name: layer.name?.trim() || `Layer ${index + 1}`,
      depth,
      isGroup,
      visible: !layer.hidden,
      opacity: Math.round((layer.opacity ?? 1) * 100),
      blendMode: layer.blendMode || 'normal',
      left: layer.left || 0,
      top: layer.top || 0,
      bitmap,
      unsupported,
    };
    return [
      entry,
      ...extractLayers(layer.children, depth + 1, id, `${id}.`, transfer),
    ];
  });
}

self.onmessage = ({ data }) => {
  try {
    const psd = readPsd(data, {
      skipThumbnail: true,
      skipLinkedFilesData: true,
      totalMemoryLimit: 256 * 1024 * 1024,
    });
    if (!psd.canvas?.transferToImageBitmap) {
      throw new Error('This browser cannot create a PSD composite preview.');
    }

    const transfer = [];
    const layers = extractLayers(psd.children, 0, null, '', transfer);
    const composite = psd.canvas.transferToImageBitmap();
    transfer.push(composite);
    self.postMessage({
      width: psd.width,
      height: psd.height,
      layers,
      composite,
      hasUnsupportedFeatures: layers.some(layer => layer.unsupported),
    }, transfer);
  } catch (error) {
    self.postMessage({ error: error.message || 'PSD decoding failed.' });
  }
};
