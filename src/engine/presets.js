// Global adjustments (non-destructive, applied at render time) and filter presets.

export const ADJUSTMENTS = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'fade', label: 'Fade', min: 0, max: 100 },
  { key: 'sharpen', label: 'Sharpen', min: 0, max: 100 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
  { key: 'grain', label: 'Grain', min: 0, max: 100 },
];

export const DEFAULT_ADJ = Object.fromEntries(ADJUSTMENTS.map((a) => [a.key, 0]));

// Filters are kept subtle so skin stays natural. `tone` adds split toning:
// a color pushed into the shadows (sh) and/or highlights (hl).
export const FILTER_GROUPS = ['Natural', 'Warm', 'Cool', 'Film', 'Vivid', 'B&W'];

export const FILTERS = [
  { id: 'none', name: 'Original', group: null, adj: {} },
  // Natural
  { id: 'clean', name: 'Clean', group: 'Natural', adj: { exposure: 4, contrast: 6, vibrance: 8, highlights: -6, shadows: 6 } },
  { id: 'soft', name: 'Soft', group: 'Natural', adj: { contrast: -10, highlights: -8, shadows: 10, fade: 8, vibrance: 4 } },
  { id: 'dewy', name: 'Dewy', group: 'Natural', adj: { exposure: 6, highlights: 8, contrast: -6, warmth: 4, fade: 4 } },
  { id: 'bright', name: 'Bright', group: 'Natural', adj: { exposure: 10, shadows: 12, contrast: -4, vibrance: 6 } },
  { id: 'crisp', name: 'Crisp', group: 'Natural', adj: { contrast: 12, sharpen: 25, vibrance: 6, highlights: -4 } },
  { id: 'glow', name: 'Glow', group: 'Natural', adj: { exposure: 7, contrast: -8, highlights: 10, saturation: 4, warmth: 5, fade: 6 } },
  // Warm
  { id: 'golden', name: 'Golden hour', group: 'Warm', adj: { warmth: 22, tint: 4, highlights: 6, shadows: 6 }, tone: { hl: '#ffcf8a', hlAmt: 0.25 } },
  { id: 'honey', name: 'Honey', group: 'Warm', adj: { warmth: 14, saturation: -6, fade: 10 }, tone: { sh: '#6b4a2a', shAmt: 0.22 } },
  { id: 'peach', name: 'Peach', group: 'Warm', adj: { warmth: 12, tint: 9, exposure: 4, contrast: -8, vibrance: 8 } },
  { id: 'terracotta', name: 'Terracotta', group: 'Warm', adj: { warmth: 16, saturation: 6, contrast: 8 }, tone: { sh: '#5a2e1e', shAmt: 0.2 } },
  { id: 'cozy', name: 'Cozy', group: 'Warm', adj: { warmth: 18, exposure: -3, contrast: 4, fade: 8, vignette: 12 } },
  // Cool
  { id: 'cool', name: 'Cool', group: 'Cool', adj: { warmth: -16, contrast: 6 } },
  { id: 'coastal', name: 'Coastal', group: 'Cool', adj: { warmth: -10, tint: -4, exposure: 6, fade: 8 }, tone: { hl: '#d8ecff', hlAmt: 0.2 } },
  { id: 'mist', name: 'Mist', group: 'Cool', adj: { warmth: -6, fade: 22, contrast: -14, saturation: -14 } },
  { id: 'night', name: 'Night', group: 'Cool', adj: { warmth: -12, exposure: -6, contrast: 14, saturation: -10 }, tone: { sh: '#1d2a44', shAmt: 0.3 } },
  // Film
  { id: 'film', name: 'Film', group: 'Film', adj: { fade: 18, contrast: -6, warmth: 6, grain: 18, saturation: -10 }, tone: { sh: '#23403a', shAmt: 0.2, hl: '#ffe0b0', hlAmt: 0.15 } },
  { id: 'pastel', name: 'Pastel', group: 'Film', adj: { fade: 14, saturation: -8, tint: 4, highlights: -6, grain: 10 }, tone: { hl: '#ffd8e0', hlAmt: 0.2 } },
  { id: 'faded', name: 'Faded', group: 'Film', adj: { fade: 34, contrast: -16, saturation: -12 } },
  { id: 'vintage', name: 'Vintage', group: 'Film', adj: { warmth: 16, fade: 24, saturation: -20, vignette: 18, grain: 22 }, tone: { sh: '#3a2a1a', shAmt: 0.25 } },
  { id: 'matte', name: 'Matte', group: 'Film', adj: { fade: 40, contrast: -18, saturation: -10 } },
  // Vivid
  { id: 'vivid', name: 'Vivid', group: 'Vivid', adj: { saturation: 18, vibrance: 18, contrast: 12 } },
  { id: 'pop', name: 'Pop', group: 'Vivid', adj: { vibrance: 26, contrast: 16, exposure: 4, sharpen: 15 } },
  { id: 'rose', name: 'Rosé', group: 'Vivid', adj: { tint: 14, warmth: 6, fade: 8, contrast: -4 } },
  // Black & white
  { id: 'mono', name: 'Mono', group: 'B&W', adj: { saturation: -100, contrast: 10 } },
  { id: 'silver', name: 'Silver', group: 'B&W', adj: { saturation: -100, fade: 16, contrast: -6, highlights: 6 } },
  { id: 'noir', name: 'Noir', group: 'B&W', adj: { saturation: -100, contrast: 36, vignette: 30, shadows: -10 } },
  { id: 'sepia', name: 'Sepia', group: 'B&W', adj: { saturation: -100, contrast: 6 }, tone: { sh: '#4a3018', shAmt: 0.45, hl: '#f0d8b0', hlAmt: 0.35 } },
];

const RANGE = Object.fromEntries(ADJUSTMENTS.map((a) => [a.key, a]));

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

export function effectiveAdjustments(adj, filter) {
  const preset = FILTERS.find((f) => f.id === filter?.id) || FILTERS[0];
  const k = (filter?.intensity ?? 100) / 100;
  const out = {};
  for (const a of ADJUSTMENTS) {
    const v = (adj[a.key] || 0) + (preset.adj[a.key] || 0) * k;
    out[a.key] = Math.max(RANGE[a.key].min, Math.min(RANGE[a.key].max, v));
  }
  const t = preset.tone;
  out._split = t
    ? {
        sh: t.sh ? hex(t.sh) : null,
        shAmt: (t.shAmt || 0) * k,
        hl: t.hl ? hex(t.hl) : null,
        hlAmt: (t.hlAmt || 0) * k,
      }
    : null;
  return out;
}

export function isNeutral(a) {
  const sp = a._split;
  if (sp && (sp.shAmt > 0.001 || sp.hlAmt > 0.001)) return false;
  return ADJUSTMENTS.every((d) => Math.abs(a[d.key] || 0) < 0.01);
}
