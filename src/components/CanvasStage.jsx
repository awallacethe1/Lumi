import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icons.jsx';

const BRUSH_TOOLS = new Set(['smooth', 'heal', 'erase', 'details', 'matte', 'light', 'blur', 'whiten', 'reshape', 'restore']);
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 10;

/**
 * Shows the canvas, handles zoom / pan (wheel, pinch, space-drag, one finger on
 * non-brush tools) and turns pointer input into editor strokes.
 */
export default function CanvasStage({
  editor,
  canvasRef,
  tool,
  brush,
  spaceRef,
  onStroke,
  onStrokeEnd,
  onStrokeCancel,
  rev,
  handles = [],
  brushMode,
  onHandle,
  onTouch,
}) {
  const stageRef = useRef(null);
  const cursorRef = useRef(null);
  const loupeRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const [fit, setFit] = useState(1);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [activeHandle, setActiveHandle] = useState(null);
  const handleDrag = useRef(null);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const isBrush = brushMode || BRUSH_TOOLS.has(tool);
  const scale = fit * view.zoom;
  const radius = editor.loaded ? Math.min(tool === 'heal' ? 80 : Infinity, editor.brushRadius(brush.size)) : 0;

  // Fit photo to the available space.
  const measure = useCallback(() => {
    const el = stageRef.current;
    if (!el || !editor.loaded) return;
    setStageSize({ w: el.clientWidth, h: el.clientHeight });
    if (handleDrag.current) return; // keep the zoom steady while dragging (Longer legs changes the size)
    const pad = 24;
    const f = Math.min((el.clientWidth - pad * 2) / editor.w, (el.clientHeight - pad * 2) / editor.h);
    setFit(Math.max(0.01, f));
  }, [editor]);

  useLayoutEffect(() => {
    measure();
  }, [measure, rev, editor.w, editor.h]);

  useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [measure]);

  const resetView = () => setView({ zoom: 1, x: 0, y: 0 });
  useEffect(resetView, [editor.w, editor.h]);

  // Zoom keeping the point under (mx, my) — relative to stage center — fixed.
  const zoomAt = useCallback((mx, my, nextZoom) => {
    setView((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
      const k = z / v.zoom;
      return { zoom: z, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
    });
  }, []);

  // Wheel / trackpad zoom (needs a non-passive listener).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left - r.width / 2;
      const my = e.clientY - r.top - r.height / 2;
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      zoomAt(mx, my, viewRef.current.zoom * factor);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const toImage = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * editor.w, y: ((e.clientY - r.top) / r.height) * editor.h };
  };

  const moveCursor = (e) => {
    const c = cursorRef.current;
    const st = stageRef.current;
    if (!c || !st) return;
    const r = st.getBoundingClientRect();
    c.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
  };

  const showCursor = (on) => {
    if (cursorRef.current) cursorRef.current.style.opacity = on ? '1' : '0';
  };

  const finishStroke = () => {
    if (gesture.current?.type === 'draw') onStrokeEnd();
  };

  const pinchInfo = () => {
    const [a, b] = [...pointers.current.values()];
    const r = stageRef.current.getBoundingClientRect();
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      mx: (a.x + b.x) / 2 - r.left - r.width / 2,
      my: (a.y + b.y) / 2 - r.top - r.height / 2,
    };
  };

  const onPointerDown = (e) => {
    if (!editor.loaded) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    stageRef.current.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moveCursor(e);

    if (pointers.current.size === 2) {
      // two fingers = zoom / move around, never an edit
      if (gesture.current?.type === 'draw') onStrokeCancel ? onStrokeCancel() : finishStroke();
      hideLoupe();
      if (gesture.current?.type === 'handle') endHandle();
      const p = pinchInfo();
      gesture.current = { type: 'pinch', start: p, view: { ...viewRef.current } };
      showCursor(false);
      return;
    }
    if (pointers.current.size > 2) return;

    // Face / Body: press anywhere near a feature and drag it (no need to hit the dot exactly).
    if (handles.length && !spaceRef.current && e.button !== 1) {
      const st = stageRef.current.getBoundingClientRect();
      const px = e.clientX - st.left, py = e.clientY - st.top;
      let best = null, bd = Infinity;
      for (const hd of handles) {
        const p = toScreen(hd.pos);
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bd) {
          bd = d;
          best = hd;
        }
      }
      if (best && bd <= Math.max(48, Math.min(st.width, st.height) * 0.12)) {
        handleDrag.current = { key: best.key, sx: e.clientX, sy: e.clientY, start: best.value, hd: best, scale };
        setActiveHandle(best.key);
        onHandle(best.key, best.value, 'begin');
        gesture.current = { type: 'handle' };
        return;
      }
    }
    if (!isBrush && !spaceRef.current && e.button !== 1 && onTouch && onTouch('begin', toImage(e))) {
      gesture.current = { type: 'touch', sx: e.clientX, sy: e.clientY };
      return;
    }
    const pan = e.button === 1 || spaceRef.current || !isBrush;
    if (pan) {
      gesture.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view: { ...viewRef.current } };
      return;
    }
    const p = toImage(e);
    if (p.x < 0 || p.y < 0 || p.x >= editor.w || p.y >= editor.h) {
      gesture.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view: { ...viewRef.current } };
      return;
    }
    gesture.current = { type: 'draw' };
    showCursor(true);
    onStroke('begin', p.x, p.y);
  };

  // Magnifier bubble: shows what's under your finger while you edit with touch.
  const LOUPE = 128;
  const drawLoupe = (e) => {
    const lc = loupeRef.current;
    const src = canvasRef.current;
    const st = stageRef.current;
    if (!lc || !src || !st) return;
    const r = src.getBoundingClientRect();
    const sr = st.getBoundingClientRect();
    const k = r.width / editor.w; // screen px per image px
    const zoom = 2; // twice the current view
    const span = LOUPE / (k * zoom); // image px shown
    const ix = ((e.clientX - r.left) / r.width) * editor.w;
    const iy = ((e.clientY - r.top) / r.height) * editor.h;
    const ctx = lc.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, LOUPE, LOUPE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, ix - span / 2, iy - span / 2, span, span, 0, 0, LOUPE, LOUPE);
    // brush ring
    const rr = radius * k * zoom;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(LOUPE / 2, LOUPE / 2, Math.min(rr, LOUPE / 2 - 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // move the bubble away from the finger
    const fingerLeft = e.clientX - sr.left < sr.width / 2;
    const fingerTop = e.clientY - sr.top < LOUPE + 40;
    lc.style.left = fingerLeft && fingerTop ? 'auto' : '12px';
    lc.style.right = fingerLeft && fingerTop ? '12px' : 'auto';
    lc.style.display = 'block';
  };
  const hideLoupe = () => {
    if (loupeRef.current) loupeRef.current.style.display = 'none';
  };

  const onPointerMove = (e) => {
    moveCursor(e);
    if (e.pointerType === 'mouse' && isBrush && !gesture.current) showCursor(true);
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;

    if (g.type === 'draw') {
      const events = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [];
      const list = events.length ? events : [e];
      for (const ev of list) {
        const p = toImage(ev);
        p.x = Math.max(0, Math.min(editor.w - 1, p.x));
        p.y = Math.max(0, Math.min(editor.h - 1, p.y));
        onStroke('move', p.x, p.y);
      }
<<<<<<< HEAD
      if (e.pointerType !== 'mouse') requestAnimationFrame(() => drawLoupe(e));
=======
      // A plain outline is sufficient; no moving magnified photo overlay.
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    } else if (g.type === 'handle') {
      moveHandle(e);
    } else if (g.type === 'touch') {
      onTouch('move', toImage(e), { dx: e.clientX - g.sx, dy: e.clientY - g.sy });
    } else if (g.type === 'pan') {
      setView({ ...g.view, x: g.view.x + e.clientX - g.sx, y: g.view.y + e.clientY - g.sy });
    } else if (g.type === 'pinch' && pointers.current.size === 2) {
      const p = pinchInfo();
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, g.view.zoom * (p.dist / Math.max(1, g.start.dist))));
      const k = z / g.view.zoom;
      setView({
        zoom: z,
        x: p.mx - (g.start.mx - g.view.x) * k,
        y: p.my - (g.start.my - g.view.y) * k,
      });
    }
  };

  const onPointerUp = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    if (gesture.current?.type === 'draw') {
      if (e.type === 'pointercancel' || e.type === 'lostpointercapture') onStrokeCancel?.();
      else finishStroke();
    }
    hideLoupe();
    if (gesture.current?.type === 'touch') onTouch('end');
    if (gesture.current?.type === 'handle') endHandle();
    if (pointers.current.size === 0) gesture.current = null;
    else if (gesture.current?.type === 'pinch') gesture.current = null; // lifting one finger ends the pinch
    if (e.pointerType !== 'mouse') showCursor(false);
  };

  const cursorSize = radius * 2 * scale;

  // image -> stage coordinates
  const toScreen = (p) => ({
    x: stageSize.w / 2 + view.x + (p.x - editor.w / 2) * scale,
    y: stageSize.h / 2 + view.y + (p.y - editor.h / 2) * scale,
  });

  const startHandle = (e, hd) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    handleDrag.current = { key: hd.key, sx: e.clientX, sy: e.clientY, start: hd.value, hd, scale };
    setActiveHandle(hd.key);
    onHandle(hd.key, hd.value, 'begin');
  };
  const moveHandle = (e) => {
    const d = handleDrag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / d.scale, dy = (e.clientY - d.sy) / d.scale;
    const along = dx * d.hd.dir.x + dy * d.hd.dir.y;
    const v = Math.round(Math.min(d.hd.max, Math.max(d.hd.min, d.start + (along / d.hd.scale) * 100)));
    onHandle(d.key, v, 'move');
  };
  const endHandle = () => {
    const d = handleDrag.current;
    if (!d) return;
    handleDrag.current = null;
    setActiveHandle(null);
    onHandle(d.key, null, 'end');
    measure();
  };

  return (
    <div
      ref={stageRef}
      className={`stage ${isBrush ? 'is-brush' : 'is-pan'}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onPointerLeave={(e) => e.pointerType === 'mouse' && showCursor(false)}
      onDoubleClick={() => !isBrush && resetView()}
    >
      <canvas
        ref={canvasRef}
        className="photo"
        style={{
          width: editor.w * scale,
          height: editor.h * scale,
          transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))`,
        }}
      />
      <canvas ref={loupeRef} className="loupe" width={LOUPE} height={LOUPE} style={{ display: 'none' }} />
      {isBrush && (
        <div ref={cursorRef} className="brush-cursor" style={{ opacity: 0 }}>
          <div style={{ width: cursorSize, height: cursorSize }} />
        </div>
      )}
      {handles.map((hd, i) => {
        const p = toScreen(hd.pos);
        return (
          <div
            key={i}
            className={`handle ${activeHandle === hd.key ? 'active' : ''} ${activeHandle && activeHandle !== hd.key ? 'dim' : ''}`}
            style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
            onPointerDown={(e) => startHandle(e, hd)}
            onPointerMove={moveHandle}
            onPointerUp={endHandle}
            onPointerCancel={endHandle}
            title={hd.label}
          >
            <span />
          </div>
        );
      })}
      {(view.zoom !== 1 || view.x !== 0 || view.y !== 0) && (
        <button className="zoom-chip" onPointerDown={(e) => e.stopPropagation()} onClick={resetView}>
          <Icon name="fit" size={15} /> {Math.round(view.zoom * 100)}%
        </button>
      )}
    </div>
  );
}
