import { useEffect, useState } from 'react';
import Slider from './Slider.jsx';
import Icon from './Icons.jsx';
import { ADJUSTMENTS, FILTERS, FILTER_GROUPS } from '../engine/presets.js';
import { MAKEUP_ITEMS, LOOKS, HAIR_COLORS } from '../engine/makeup.js';
import { SHAPE_SLIDERS } from '../engine/faceShape.js';
import { BODY_SLIDERS } from '../engine/bodyShape.js';

const HINTS = {
  smooth: 'Brush over skin. Fine texture softens while eyes, lips and hair stay sharp.',
  heal: 'Tap or gently brush over a blemish. Keep the circle close to the spot.',
  whiten: 'Brush over teeth or the whites of the eyes.',
  restore: 'Brush to bring back the original photo in that area.',
  blur: 'Brush over anything you want to blur, like the background.',
  erase: 'Paint over a blemish, stray hair or small object. It disappears when you lift your finger.',
  details: 'Brush over eyes, lashes, hair or jewelry to make fine details sharper.',
  matte: 'Brush over shiny skin or glare to take the shine away.',
};

const LIGHT_MODES = [
  { id: 'brighten', label: 'Brighten' },
  { id: 'darken', label: 'Darken' },
];

const RESHAPE_MODES = [
  { id: 'push', label: 'Push' },
  { id: 'enlarge', label: 'Enlarge' },
  { id: 'shrink', label: 'Shrink' },
];

export function BrushPanel({ tool, brush, setBrush }) {
  return (
    <div className="panel">
      {tool === 'light' && (
        <div className="segmented">
          {LIGHT_MODES.map((m) => (
            <button key={m.id} className={(brush.mode || 'brighten') === m.id ? 'on' : ''} onClick={() => setBrush({ mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
      )}
      {tool === 'reshape' && (
        <div className="segmented">
          {RESHAPE_MODES.map((m) => (
            <button key={m.id} className={brush.mode === m.id ? 'on' : ''} onClick={() => setBrush({ mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
      )}
      <div className="slider-row">
        <Slider label="Size" min={1} max={100} value={brush.size} onChange={(v) => setBrush({ size: v })} />
        {tool !== 'heal' && tool !== 'erase' && (
          <Slider label="Strength" min={1} max={100} value={brush.strength} onChange={(v) => setBrush({ strength: v })} />
        )}
      </div>
      {!['heal', 'erase', 'reshape'].includes(tool) && <div className="slider-row"><Slider label="Softness" min={1} max={100} value={brush.softness ?? 55} onChange={(v) => setBrush({ softness: v })} /></div>}
      <p className="hint">
        {tool === 'light'
          ? (brush.mode || 'brighten') === 'brighten'
            ? 'Brush to add light: under eyes, face, or a dark corner.'
            : 'Brush to add shadow or depth.'
          : tool === 'reshape'
          ? brush.mode === 'push'
            ? 'Drag to nudge features. Use small, gentle moves.'
            : `Tap or brush to ${brush.mode} an area.`
          : HINTS[tool]}
      </p>
    </div>
  );
}

export function AdjustPanel({ adj, onChange, onCommit, onReset }) {
  const [active, setActive] = useState('exposure');
  const def = ADJUSTMENTS.find((a) => a.key === active);
  const anyChanged = ADJUSTMENTS.some((a) => adj[a.key] !== 0);
  return (
    <div className="panel">
      <div className="chips">
        {ADJUSTMENTS.map((a) => (
          <button key={a.key} className={`chip ${active === a.key ? 'on' : ''}`} onClick={() => setActive(a.key)}>
            {a.label}
            {adj[a.key] !== 0 && <i className="dot" />}
          </button>
        ))}
      </div>
      <div className="slider-row single">
        <Slider
          label={def.label}
          min={def.min}
          max={def.max}
          value={adj[active]}
          onChange={(v) => onChange(active, v)}
          onCommit={onCommit}
        />
        <button className="ghost-btn" disabled={!anyChanged} onClick={onReset}>
          Reset
        </button>
      </div>
    </div>
  );
}

export function FiltersPanel({ editor, filter, onPick, onIntensity, onCommit, rev }) {
  const [thumbs, setThumbs] = useState({});
  useEffect(() => {
    // Build previews after the panel has painted.
    const id = setTimeout(() => setThumbs(editor.filterThumbs()), 30);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, rev]);

  const [group, setGroup] = useState('All');
  const shown = FILTERS.filter((f) => group === 'All' || f.group === group || f.id === 'none');
  return (
    <div className="panel">
      <div className="chips">
        {['All', ...FILTER_GROUPS].map((g) => (
          <button key={g} className={`chip ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="filters">
        {shown.map((f) => (
          <button key={f.id} className={`filter ${filter.id === f.id ? 'on' : ''}`} onClick={() => onPick(f.id)}>
            <span className="thumb">{thumbs[f.id] ? <img src={thumbs[f.id]} alt="" /> : null}</span>
            <span className="filter-name">{f.name}</span>
          </button>
        ))}
      </div>
      {filter.id !== 'none' && (
        <div className="slider-row single">
          <Slider label="Intensity" min={0} max={100} value={filter.intensity} onChange={onIntensity} onCommit={onCommit} />
        </div>
      )}
    </div>
  );
}

const ASPECTS = [
  { label: '1:1', v: 1 },
  { label: '4:5', v: 4 / 5 },
  { label: '3:4', v: 3 / 4 },
  { label: '9:16', v: 9 / 16 },
  { label: '16:9', v: 16 / 9 },
];

export function CropPanel({ onRotate, onFlip, onAspect, onRevert }) {
  return (
    <div className="panel">
      <div className="crop-row">
        <button className="tile" onClick={onRotate}>
          <Icon name="rotate" /> Rotate
        </button>
        <button className="tile" onClick={onFlip}>
          <Icon name="flip" /> Flip
        </button>
        {ASPECTS.map((a) => (
          <button key={a.label} className="tile" onClick={() => onAspect(a.v)}>
            <span className="aspect-box" style={{ aspectRatio: String(a.v) }} />
            {a.label}
          </button>
        ))}
        <button className="tile danger" onClick={onRevert}>
          <Icon name="revert" /> Revert all
        </button>
      </div>
      <p className="hint">Crops are centered. Everything here can be undone.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ face tools */


export function FaceStatus({ state, onRetry, what = 'face' }) {
  if (state === 'ok') return null;
  const msg = {
    detecting: `Finding your ${what}…`,
    none:
      what === 'face'
        ? 'No face found. Try a clear, front-facing photo with good light.'
        : what === 'hair'
          ? 'No hair found in this photo.'
          : 'No body found. Try a photo that shows from the shoulders to at least the hips.',
    error: `Couldn't load ${what} detection. It needs internet the first time.`,
    idle: `Finding your ${what}…`,
  }[state];
  return (
    <div className="panel face-status">
      {state === 'detecting' || state === 'idle' ? <span className="spinner" /> : null}
      <p>{msg}</p>
      {(state === 'error' || state === 'none') && (
        <button className="ghost-btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function MakeupPanel({ makeup, active, setActive, onChange, onCommit }) {
  const item = MAKEUP_ITEMS.find((m) => m.key === active);
  const s = makeup[active];
  return (
    <div className="panel">
      <div className="chips">
        {MAKEUP_ITEMS.map((m) => (
          <button key={m.key} className={`chip ${active === m.key ? 'on' : ''}`} onClick={() => setActive(m.key)}>
            {m.label}
            {makeup[m.key].amount > 0 && <i className="dot" />}
          </button>
        ))}
      </div>
      <div className="swatches">
        {item.colors.map((c) => (
          <button
            key={c}
            className={`swatch ${s.color === c ? 'on' : ''}`}
            style={{ background: c }}
            aria-label={c}
            onClick={() => {
<<<<<<< HEAD
              onChange(active, { color: c, amount: s.amount || 50 });
=======
              onChange(active, { color: c, amount: s.amount || 10 });
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
              onCommit();
            }}
          />
        ))}
        <label className="swatch custom" title="Custom color">
          <input
            type="color"
            value={s.color}
<<<<<<< HEAD
            onChange={(e) => onChange(active, { color: e.target.value, amount: s.amount || 50 })}
=======
            onChange={(e) => onChange(active, { color: e.target.value, amount: s.amount || 10 })}
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
            onBlur={onCommit}
          />
        </label>
      </div>
      <div className="slider-row single">
<<<<<<< HEAD
        <Slider label="Amount" min={0} max={100} value={s.amount} onChange={(v) => onChange(active, { amount: v })} onCommit={onCommit} />
=======
        <Slider label={`${item.label} amount (%)`} min={0} max={100} value={s.amount} onChange={(v) => onChange(active, { amount: v })} onCommit={onCommit} />
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      </div>
      <p className="hint">Tap your lips, cheeks, eyelids or brows. Slide left or right to make it lighter or stronger.</p>
    </div>
  );
}

const TOUCH_MODES = [
  { id: 'push', label: 'Push' },
  { id: 'enlarge', label: 'Bigger' },
  { id: 'shrink', label: 'Smaller' },
];

function TouchReshape({ brush, setBrush, what }) {
  return (
    <>
      <div className="segmented">
        {TOUCH_MODES.map((m) => (
          <button key={m.id} className={brush.mode === m.id ? 'on' : ''} onClick={() => setBrush({ mode: m.id })}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="slider-row">
        <Slider label="Size" min={1} max={100} value={brush.size} onChange={(v) => setBrush({ size: v })} />
        <Slider label="Strength" min={1} max={100} value={brush.strength} onChange={(v) => setBrush({ strength: v })} />
      </div>
      <p className="hint">
        {brush.mode === 'push'
          ? `Put your finger on your ${what} and push. Only you move; the background stays put.`
          : `Tap or brush over a part of your ${what} to make it ${brush.mode === 'enlarge' ? 'bigger' : 'smaller'}. The background stays put.`}
      </p>
    </>
  );
}

export function FacePanel({ values, onShape, onCommitShape, onFix, brush, setBrush, sliders, setSliders }) {
  const [active, setActive] = useState('slim');
  const def = SHAPE_SLIDERS.find((s) => s.key === active);
  return (
    <div className="panel">
      <div className="quickfix">
        <button className="fix" onClick={() => onFix('skin')}>
          <Icon name="smooth" size={18} /> Smooth skin
        </button>
        <button className="fix" onClick={() => onFix('teeth')}>
          <Icon name="whiten" size={18} /> Whiten teeth
        </button>
        <button className="fix" onClick={() => onFix('eyes')}>
          <Icon name="face" size={18} /> Brighten eyes
        </button>
      </div>
      {sliders ? (
        <>
          <div className="chips">
            {SHAPE_SLIDERS.map((s) => (
              <button key={s.key} className={`chip ${active === s.key ? 'on' : ''}`} onClick={() => setActive(s.key)}>
                {s.label}
                {values[s.key] !== 0 && <i className="dot" />}
              </button>
            ))}
          </div>
          <div className="slider-row single">
            <Slider label={def.label} min={-100} max={100} value={values[active]} onChange={(v) => onShape(active, v)} onCommit={onCommitShape} />
          </div>
        </>
      ) : (
        <TouchReshape brush={brush} setBrush={setBrush} what="face" />
      )}
      <button className="toggle-link" onClick={() => setSliders(!sliders)}>
        {sliders ? 'Edit with your finger' : 'Use sliders instead'}
      </button>
    </div>
  );
}

export function LooksPanel({ current, onPick }) {
  return (
    <div className="panel">
      <div className="looks">
        {LOOKS.map((l) => {
          const colors = Object.values(l.makeup)
            .filter((m) => m.amount > 0)
            .map((m) => m.color)
            .slice(0, 4);
          return (
            <button key={l.id} className={`look ${current === l.id ? 'on' : ''}`} onClick={() => onPick(l)}>
              <span className="look-dots">
                {colors.length ? colors.map((c, i) => <i key={i} style={{ background: c }} />) : <i className="empty-dot" />}
              </span>
              {l.name}
            </button>
          );
        })}
      </div>
      <p className="hint">A look sets makeup and a filter. Fine-tune it in Makeup or Filters.</p>
    </div>
  );
}

export function BodyPanel({ values, onShape, onCommit, onBlurBg, hasMask, brush, setBrush, sliders, setSliders }) {
  const [active, setActive] = useState('waist');
  const def = BODY_SLIDERS.find((s) => s.key === active);
  return (
    <div className="panel">
      <div className="quickfix">
        <button className="fix" disabled={!hasMask} onClick={onBlurBg}>
          <Icon name="blur" size={18} /> Blur background
        </button>
      </div>
      {sliders ? (
        <>
          <div className="chips">
<<<<<<< HEAD
            {BODY_SLIDERS.map((s) => (
=======
            {BODY_SLIDERS.filter(s => s.key !== 'legs').map((s) => (
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
              <button key={s.key} className={`chip ${active === s.key ? 'on' : ''}`} onClick={() => setActive(s.key)}>
                {s.label}
                {values[s.key] !== 0 && <i className="dot" />}
              </button>
            ))}
          </div>
          <div className="slider-row single">
            <Slider label={def.label} min={def.min} max={def.max} value={values[active]} onChange={(v) => onShape(active, v)} onCommit={onCommit} />
          </div>
          <p className="hint">{def.hint}</p>
        </>
      ) : (
        <TouchReshape brush={brush} setBrush={setBrush} what="body" />
      )}
      <button className="toggle-link" onClick={() => setSliders(!sliders)}>
        {sliders ? 'Edit with your finger' : 'Use sliders instead'}
      </button>
    </div>
  );
}

export function HairPanel({ hair, onChange, onCommit, source }) {
  return (
    <div className="panel">
      <div className="swatches">
        {HAIR_COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${hair.color === c ? 'on' : ''}`}
            style={{ background: c }}
            aria-label={c}
            onClick={() => {
              onChange({ color: c, amount: hair.amount || 60 });
              onCommit();
            }}
          />
        ))}
        <label className="swatch custom" title="Custom color">
          <input type="color" value={hair.color} onChange={(e) => onChange({ color: e.target.value, amount: hair.amount || 60 })} onBlur={onCommit} />
        </label>
      </div>
      <div className="slider-row single">
        <Slider label="Amount" min={0} max={100} value={hair.amount} onChange={(v) => onChange({ amount: v })} onCommit={onCommit} />
      </div>
      <p className="hint">
        Tap your hair to color it. Slide left or right on it to change the strength.
        {source === 'estimate' && ' (Using a quick hair estimate. Touch up edges with Restore.)'}
      </p>
    </div>
  );
}

const BG_COLORS = ['#ffffff', '#000000', '#e6e6e6', '#8c8c8c', '#f3e3d3', '#d8e6f3', '#f6d6de'];

export function BackgroundPanel({ choice, onPick, onPhoto }) {
  const mode = choice.mode;
  return (
    <div className="panel">
      <div className="crop-row">
        <button className={`tile ${mode === 'original' ? 'on' : ''}`} onClick={() => onPick({ mode: 'original' })}>
          <Icon name="image" /> Original
        </button>
        <button className={`tile ${mode === 'blur' ? 'on' : ''}`} onClick={() => onPick({ mode: 'blur' })}>
          <Icon name="blur" /> Blur
        </button>
        <button className={`tile ${mode === 'remove' ? 'on' : ''}`} onClick={() => onPick({ mode: 'remove' })}>
          <span className="checker" /> Remove
        </button>
        <label className={`tile ${mode === 'image' ? 'on' : ''}`}>
          <Icon name="background" /> Photo
          <input type="file" accept="image/*" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <div className="swatches bg-swatches">
        {BG_COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${mode === 'color' && choice.color === c ? 'on' : ''}`}
            style={{ background: c }}
            aria-label={c}
            onClick={() => onPick({ mode: 'color', color: c })}
          />
        ))}
        <label className="swatch custom" title="Custom color">
          <input type="color" defaultValue="#ffffff" onChange={(e) => onPick({ mode: 'color', color: e.target.value })} />
        </label>
      </div>
      <p className="hint">Only the background changes. Save as PNG to keep a removed background transparent.</p>
    </div>
  );
}
