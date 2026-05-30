// ─── Commission Pipeline Definitions ─────────────────────────────────────────
// Three art styles, each with a fixed stage sequence.
// W (waiting) nodes are internal holds — no client notifications fire on them.
//
// Used by both the admin dashboard (to show progress + drive the "next stage"
// button) and the backend (to decide whether a status transition triggers a
// client email). Each pipeline is a *linear* state machine — the admin always
// moves a commission forward through these steps in order.
//
// `waiting: true` stages mean "I'm waiting on the client" (e.g. for sketch
// approval) — the UI shows them grayed out, and emails are suppressed.

export const PIPELINES = {
  // Lineart: sketch → lining → done. No coloring/rendering steps.
  lineart: [
    { id: 'pending',   label: 'Pending',   waiting: false },
    { id: 'accepted',  label: 'Accepted',  waiting: false },
    { id: 'sketching', label: 'Sketching', waiting: false },
    { id: 'w_sketch',  label: 'W',         waiting: true  },
    { id: 'lining',    label: 'Lining',    waiting: false },
    { id: 'w_lining',  label: 'W',         waiting: true  },
    { id: 'finished',  label: 'Finished',  waiting: false },
  ],
  // Flat color: sketch → flat colors (labeled "Clean Up") → done.
  flat_color: [
    { id: 'pending',    label: 'Pending',   waiting: false },
    { id: 'accepted',   label: 'Accepted',  waiting: false },
    { id: 'sketching',  label: 'Sketching', waiting: false },
    { id: 'w_sketch',   label: 'W',         waiting: true  },
    { id: 'coloring',   label: 'Clean Up', waiting: false },
    { id: 'w_coloring', label: 'W',         waiting: true  },
    { id: 'finished',   label: 'Finished',  waiting: false },
  ],
  // Full render: sketch → flat colors → full render/shading → done.
  full_render: [
    { id: 'pending',     label: 'Pending',   waiting: false },
    { id: 'accepted',    label: 'Accepted',  waiting: false },
    { id: 'sketching',   label: 'Sketching', waiting: false },
    { id: 'w_sketch',    label: 'W',         waiting: true  },
    { id: 'coloring',    label: 'Clean Up', waiting: false },
    { id: 'w_coloring',  label: 'W',         waiting: true  },
    { id: 'rendering',   label: 'Rendering', waiting: false },
    { id: 'w_rendering', label: 'W',         waiting: true  },
    { id: 'finished',    label: 'Finished',  waiting: false },
  ],
};

// Human-readable style names used in UI dropdowns + emails.
export const STYLE_LABELS = {
  lineart:    'Line Art',
  flat_color: 'Flats',
  full_render: 'Full Color',
};

// Fast lookup for "is this stage a waiting hold?" — used to suppress emails.
export const WAITING_STAGES = new Set(['w_sketch', 'w_lining', 'w_coloring', 'w_rendering']);

// Stages that should appear in the "Active" admin tab.
// Includes legacy `in_progress` for commissions created before the new pipeline existed.
export const ACTIVE_STAGES = new Set([
  'pending', 'accepted', 'in_progress',
  'sketching', 'w_sketch', 'lining', 'w_lining',
  'coloring', 'w_coloring', 'rendering', 'w_rendering',
]);

// Stages that should appear in the "Finished" admin tab.
// `completed` is a legacy alias for `finished`; `declined` is a terminal "no" state.
export const FINISHED_STAGES = new Set(['finished', 'completed', 'declined']);

// True if this stage means "waiting on the client" (no email sent on entry).
export function isWaiting(stage) {
  return WAITING_STAGES.has(stage);
}

// Returns the full stage array for a given style, or null if the style is unknown.
export function getPipeline(style) {
  return PIPELINES[style] || null;
}

// Returns the 0-based index of `stageId` within the pipeline for `style`,
// or -1 if either the style or the stage isn't found. Used by the admin
// dashboard to render the progress bar / step indicator.
export function getStageIndex(style, stageId) {
  const p = getPipeline(style);
  return p ? p.findIndex(s => s.id === stageId) : -1;
}

// Returns the stage object that follows `currentStageId` in the pipeline.
// Returns null if the style is unknown, the stage isn't in it, or the
// commission is already at the final stage (`finished`).
export function getNextStage(style, currentStageId) {
  const p = getPipeline(style);
  if (!p) return null;
  const idx = p.findIndex(s => s.id === currentStageId);
  if (idx < 0 || idx >= p.length - 1) return null;
  return p[idx + 1];
}
