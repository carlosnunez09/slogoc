// ─── Commission Pipeline Definitions ─────────────────────────────────────────
// Three art styles, each with a fixed stage sequence.
// W (waiting) nodes are internal holds — no client notifications fire on them.

export const PIPELINES = {
  lineart: [
    { id: 'pending',   label: 'Pending',   waiting: false },
    { id: 'accepted',  label: 'Accepted',  waiting: false },
    { id: 'sketching', label: 'Sketching', waiting: false },
    { id: 'w_sketch',  label: 'W',         waiting: true  },
    { id: 'lining',    label: 'Lining',    waiting: false },
    { id: 'w_lining',  label: 'W',         waiting: true  },
    { id: 'finished',  label: 'Finished',  waiting: false },
  ],
  flat_color: [
    { id: 'pending',    label: 'Pending',   waiting: false },
    { id: 'accepted',   label: 'Accepted',  waiting: false },
    { id: 'sketching',  label: 'Sketching', waiting: false },
    { id: 'w_sketch',   label: 'W',         waiting: true  },
    { id: 'coloring',   label: 'Cleaning Up', waiting: false },
    { id: 'w_coloring', label: 'W',         waiting: true  },
    { id: 'finished',   label: 'Finished',  waiting: false },
  ],
  full_render: [
    { id: 'pending',     label: 'Pending',   waiting: false },
    { id: 'accepted',    label: 'Accepted',  waiting: false },
    { id: 'sketching',   label: 'Sketching', waiting: false },
    { id: 'w_sketch',    label: 'W',         waiting: true  },
    { id: 'coloring',    label: 'Coloring',  waiting: false },
    { id: 'w_coloring',  label: 'W',         waiting: true  },
    { id: 'rendering',   label: 'Rendering', waiting: false },
    { id: 'w_rendering', label: 'W',         waiting: true  },
    { id: 'finished',    label: 'Finished',  waiting: false },
  ],
};

export const STYLE_LABELS = {
  lineart:    'Line Art',
  flat_color: 'Flats',
  full_render: 'Full Color',
};

export const WAITING_STAGES = new Set(['w_sketch', 'w_lining', 'w_coloring', 'w_rendering']);

export const ACTIVE_STAGES = new Set([
  'pending', 'accepted', 'in_progress',
  'sketching', 'w_sketch', 'lining', 'w_lining',
  'coloring', 'w_coloring', 'rendering', 'w_rendering',
]);

export const FINISHED_STAGES = new Set(['finished', 'completed', 'declined']);

export function isWaiting(stage) {
  return WAITING_STAGES.has(stage);
}

export function getPipeline(style) {
  return PIPELINES[style] || null;
}

export function getStageIndex(style, stageId) {
  const p = getPipeline(style);
  return p ? p.findIndex(s => s.id === stageId) : -1;
}

export function getNextStage(style, currentStageId) {
  const p = getPipeline(style);
  if (!p) return null;
  const idx = p.findIndex(s => s.id === currentStageId);
  if (idx < 0 || idx >= p.length - 1) return null;
  return p[idx + 1];
}
