import { useCallback, useEffect, useRef, useState } from 'react';
import { Editor } from './engine/editor.js';
import { fileToImage, unionRect } from './engine/imageOps.js';
import { autoAdjust } from './engine/auto.js';
import Slider from './components/Slider.jsx';
<<<<<<< HEAD
=======
import Camera from './components/Camera.jsx';
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
import { DEFAULT_ADJ } from './engine/presets.js';
import { bodyHandles, faceHandles, handlePosition, makeupAt } from './engine/handles.js';
import { SHAPE_SLIDERS } from './engine/faceShape.js';
import { BODY_SLIDERS } from './engine/bodyShape.js';
import { MAKEUP_ITEMS } from './engine/makeup.js';
import CanvasStage from './components/CanvasStage.jsx';
import Icon from './components/Icons.jsx';
import {
  AdjustPanel,
  BackgroundPanel,
  BodyPanel,
  BrushPanel,
  HairPanel,
  CropPanel,
  FacePanel,
  FaceStatus,
  FiltersPanel,
  LooksPanel,
  MakeupPanel,
} from './components/Panels.jsx';

<<<<<<< HEAD
=======
const PROTECTED_TOOLS = new Set(['smooth','heal','whiten','details','matte','light','reshape','face','body','looks','makeup']);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
const FACE_TOOLS = new Set(['looks', 'makeup', 'face']);

const TOOLS = [
  { id: 'enhance', label: 'Enhance', icon: 'looks' },
  { id: 'looks', label: 'AI Looks', icon: 'looks' },
  { id: 'smooth', label: 'Smooth', icon: 'smooth' },
  { id: 'reshape', label: 'Reshape', icon: 'reshape' },
  { id: 'heal', label: 'Heal', icon: 'heal' },

  { id: 'makeup', label: 'Makeup', icon: 'makeup' },
  { id: 'face', label: 'Face', icon: 'face' },
  { id: 'hair', label: 'Hair', icon: 'hair' },
  { id: 'body', label: 'Body', icon: 'body' },
  { id: 'background', label: 'Backdrop', icon: 'background' },


  { id: 'erase', label: 'Erase', icon: 'erase' },
  { id: 'details', label: 'Details', icon: 'details' },
  { id: 'matte', label: 'Matte', icon: 'matte' },
  { id: 'light', label: 'Light', icon: 'light' },
  { id: 'blur', label: 'Blur', icon: 'blur' },
  { id: 'whiten', label: 'Whiten', icon: 'whiten' },

  { id: 'restore', label: 'Restore', icon: 'restore' },
  { id: 'adjust', label: 'Adjust', icon: 'adjust' },
  { id: 'filters', label: 'Filters', icon: 'filters' },
  { id: 'crop', label: 'Crop', icon: 'crop' },

];

const DEFAULT_BRUSHES = {
<<<<<<< HEAD
  smooth: { size: 30, strength: 70 },
  heal: { size: 8, strength: 100 },
  whiten: { size: 14, strength: 60 },
  reshape: { size: 35, strength: 70, mode: 'push' },
=======
  smooth: { size: 24, strength: 35 },
  heal: { size: 8, strength: 100 },
  whiten: { size: 14, strength: 60 },
  reshape: { size: 25, strength: 45, mode: 'push' },
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  restore: { size: 30, strength: 100 },
  blur: { size: 40, strength: 100 },
  erase: { size: 10, strength: 100 },
  details: { size: 20, strength: 60 },
  matte: { size: 25, strength: 70 },
  light: { size: 35, strength: 40, mode: 'brighten' },
  face: { size: 10, strength: 80, mode: 'push' },
  body: { size: 22, strength: 80, mode: 'push' },
};

const BRUSH_TOOLS = ['smooth', 'heal', 'erase', 'details', 'matte', 'light', 'blur', 'whiten', 'reshape', 'restore'];

export default function App() {
  const editorRef = useRef(null);
  if (!editorRef.current) editorRef.current = new Editor();
  const editor = editorRef.current;

  const canvasRef = useRef(null);
  const fileRef = useRef(null);
  const spaceRef = useRef(false);
  const comparingRef = useRef(false);

  const [rev, setRev] = useState(0); // bump to re-render after editor changes
  const [tool, setTool] = useState('enhance');
  const [brushes, setBrushes] = useState(DEFAULT_BRUSHES);
  const [comparing, setComparing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const toastTimer = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState('');
  const [faceState, setFaceState] = useState('idle'); // idle | detecting | ok | none | error
  const [lookId, setLookId] = useState('none');
<<<<<<< HEAD
  const [lookStrength, setLookStrength] = useState(70);
=======
  const [lookStrength, setLookStrength] = useState(25);
  const [cameraOpen, setCameraOpen] = useState(false);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const activeLook = useRef(null);
  const [prepared, setPrepared] = useState(null);
  const [bodyState, setBodyState] = useState('idle');
  const [hairState, setHairState] = useState('idle');
  const [faceSliders, setFaceSliders] = useState(false);
  const [bodySliders, setBodySliders] = useState(false);
  const [makeupActive, setMakeupActive] = useState('lips');
  const [liveLabel, setLiveLabel] = useState('');

  const bump = () => setRev((r) => r + 1);

  const detectSeq = useRef(0);
  const runDetect = useCallback(async () => {
    if (!editor.loaded) return;
    const seq = ++detectSeq.current;
    setFaceState('detecting');
    try {
      const faces = await editor.detect();
      if (seq !== detectSeq.current) return;
      setFaceState(faces.length ? 'ok' : 'none');
      setRev((r) => r + 1);
    } catch (e) {
      console.warn('Face detection failed', e);
      if (seq === detectSeq.current) setFaceState('error');
    }
  }, [editor]);

  const bodySeq = useRef(0);
  const runBodyDetect = useCallback(async () => {
    if (!editor.loaded) return;
    const seq = ++bodySeq.current;
    setBodyState('detecting');
    try {
      const body = await editor.detectBody();
      if (seq !== bodySeq.current) return;
      setBodyState(body.bodies.length ? 'ok' : 'none');
      setRev((r) => r + 1);
    } catch (e) {
      console.warn('Body detection failed', e);
      if (seq === bodySeq.current) setBodyState('error');
    }
  }, [editor]);

  useEffect(() => {
    if (editor.loaded && FACE_TOOLS.has(tool) && editor.faces === null && faceState !== 'detecting' && faceState !== 'error') runDetect();
    else if (editor.faces && FACE_TOOLS.has(tool)) setFaceState(editor.faces.length ? 'ok' : 'none');
  }, [tool, rev, editor, runDetect, faceState]);

  // Body detection loads when Face or Body is opened (Face uses its person mask to keep the background still).
  useEffect(() => {
<<<<<<< HEAD
    if (!['body', 'face', 'background', 'hair'].includes(tool) || !editor.loaded) return;
=======
    if (!['background','body'].includes(tool) || !editor.loaded) return;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    if (editor.body === null && bodyState !== 'detecting' && bodyState !== 'error') runBodyDetect();
    else if (editor.body) setBodyState(editor.body.bodies.length ? 'ok' : 'none');
  }, [tool, rev, editor, runBodyDetect]);

  // Hair needs the face and the person outline first (for its fallback), then the hair model.
  const hairSeq = useRef(0);
  const runHairDetect = useCallback(async () => {
    if (!editor.loaded) return;
    const seq = ++hairSeq.current;
    setHairState('detecting');
    try {
<<<<<<< HEAD
      if (editor.faces === null) await editor.detect().catch(() => {});
      if (editor.body === null) await editor.detectBody().catch(() => {});
      const hair = await editor.detectHair();
=======
      let hair = await editor.detectHair();
      if (!hair.person && !editor.personMask) {
        if (editor.body === null) await editor.detectBody().catch(() => {});
        if (editor.faces === null) await editor.detect().catch(() => {});
        hair = await editor.detectHair();
      }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      if (seq !== hairSeq.current) return;
      let any = false;
      for (let i = 0; i < hair.mask.length; i += 7) if (hair.mask[i] > 0.4) { any = true; break; }
      setHairState(any ? 'ok' : 'none');
      setRev((r) => r + 1);
    } catch (e) {
      console.warn('Hair detection failed', e);
      if (seq === hairSeq.current) setHairState('error');
    }
  }, [editor]);

  // Hair tool, and Backdrop (the same model gives a cleaner person outline).
  useEffect(() => {
<<<<<<< HEAD
    if (!['hair', 'background', 'face', 'body'].includes(tool) || !editor.loaded) return;
=======
    if (!(['hair','background'].includes(tool) || PROTECTED_TOOLS.has(tool)) || !editor.loaded) return;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    if (editor.hair === null && hairState !== 'detecting' && hairState !== 'error') runHairDetect();
    else if (editor.hair) setHairState('ok');
  }, [tool, rev, editor, runHairDetect]);

  /* -------------------------------------------------------- drawing loop */

  const pending = useRef(null);
  const rafId = useRef(0);

  const requestDraw = useCallback(
    (rect) => {
      pending.current = rect && pending.current !== 'full' ? unionRect(pending.current, rect) : 'full';
      if (rafId.current) return;
      rafId.current = requestAnimationFrame(() => {
        rafId.current = 0;
        const c = canvasRef.current;
        const p = pending.current;
        pending.current = null;
        if (!c || !editor.loaded) return;
        let full = p === 'full';
        if (c.width !== editor.w || c.height !== editor.h) {
          c.width = editor.w;
          c.height = editor.h;
          full = true;
        }
        editor.draw(c.getContext('2d', { willReadFrequently: true }), full ? null : p, comparingRef.current);
      });
    },
    [editor],
  );

  useEffect(() => {
    comparingRef.current = comparing;
    requestDraw();
  }, [comparing, requestDraw]);

  // First paint once the canvas has mounted.
  useEffect(() => { if (editor.loaded) requestDraw(); }, [faceState, hairState, bodyState, requestDraw, editor]);
  const loaded = editor.loaded;
  useEffect(() => {
    if (loaded) requestDraw();
  }, [loaded, requestDraw]);

  /* -------------------------------------------------------- open / export */

<<<<<<< HEAD
  const openFile = async (file) => {
=======
  const openFile = async (file, scan = false) => {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    if (!file || saveLock.current) return;
    if (file.type && !file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const img = await fileToImage(file);
      detectSeq.current++; bodySeq.current++; hairSeq.current++;
      editor.load(img);
<<<<<<< HEAD
      setTool('enhance');
=======
      setTool(scan ? 'looks' : 'enhance');
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      setComparing(false);
      setFaceState('idle');
      setBodyState('idle');
      setHairState('idle');
      setLookId('none');
<<<<<<< HEAD
=======
      setLookStrength(25);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      activeLook.current = null;
      setPrepared(null);
      bump();
      requestDraw();
      if (img.w !== img.originalW || img.h !== img.originalH) flash(`Photo resized to ${img.w} × ${img.h} for device memory`);
    } catch (e) {
      setError(e.message || 'Could not open that photo.');
    } finally {
      setLoading(false);
    }
  };

  const flash = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  };

  const exportAs = async (type, shareFile = false) => {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setExportOpen(false);
    setError('');
    try {
      const blob = await editor.exportBlob(type, 0.98);
      bump();
      requestDraw();
      const ext = type === 'image/png' ? 'png' : 'jpg';
      const name = `lumi-${Date.now()}.${ext}`;
      const file = new File([blob], name, { type });
      if (shareFile && navigator.canShare?.({ files: [file] })) {
        setPrepared(file);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      flash(`Download started · ${editor.w} × ${editor.h}`);
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message || 'Could not save. Try PNG or a smaller photo.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare;
  const share = () => exportAs('image/jpeg', true);
  const sharePrepared = async () => {
    try { await navigator.share({ files: [prepared] }); setPrepared(null); }
    catch (e) { if (e.name !== 'AbortError') setError(e.message || 'Sharing failed. Use Save as JPG.'); }
  };

  /* -------------------------------------------------------- history */

  const afterHistory = useCallback(() => {
    activeLook.current = null; setLookId('none');
    setRev((r) => r + 1);
    requestDraw();
    if (editor.faces === null && FACE_TOOLS.has(tool)) runDetect();
    else if (editor.faces) setFaceState(editor.faces.length ? 'ok' : 'none');
  }, [editor, requestDraw, runDetect, tool]);

  const undo = useCallback(() => {
    if (editor.undo()) afterHistory();
  }, [editor, afterHistory]);

  const redo = useCallback(() => {
    if (editor.redo()) afterHistory();
  }, [editor, afterHistory]);

  /* -------------------------------------------------------- strokes */

  const brush = brushes[tool] || DEFAULT_BRUSHES.smooth;
  const setBrush = (patch) => setBrushes((b) => ({ ...b, [tool]: { ...b[tool], ...patch } }));

  const onStroke = (phase, x, y) => {
    let rect;
    if (phase === 'begin') {
<<<<<<< HEAD
=======
      if (PROTECTED_TOOLS.has(tool) && !editor.personMask) { flash('Scan the subject before editing'); return; }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      rect = editor.beginStroke(tool, x, y, {
        radius: editor.brushRadius(brush.size),
        strength: brush.strength / 100,
        mode: brush.mode,
        softness: (brush.softness ?? 55) / 100,
      });
    } else {
      rect = editor.moveStroke(x, y);
    }
    if (rect) requestDraw(rect);
  };

  const onStrokeEnd = () => {
    if (editor.endStroke()) {
      bump();
      requestDraw(); // Erase swaps its preview for the filled result here
      if (editor.faces === null && FACE_TOOLS.has(tool)) runDetect();
    }
  };

  /* -------------------------------------------------------- adjustments & filters */

  const setAdj = (key, v) => {
    editor.adj = { ...editor.adj, [key]: v };
    bump();
    requestDraw();
  };
  const commitSettings = (label) => {
    if (editor.commitSettings(label)) bump();
  };
  const resetAdj = () => {
    editor.adj = { ...DEFAULT_ADJ };
    commitSettings('Reset adjustments');
    bump();
    requestDraw();
  };
  const pickFilter = (id) => {
    editor.filter = { id, intensity: 80 };
    commitSettings('Filter');
    bump();
    requestDraw();
  };
  const setIntensity = (v) => {
    editor.filter = { ...editor.filter, intensity: v };
    bump();
    requestDraw();
  };

  const geometry = (fn) => {
    fn();
    bump();
    requestDraw();
    if (editor.faces === null && FACE_TOOLS.has(tool)) runDetect();
  };

  /* -------------------------------------------------------- face tools */

  const setMakeupItem = (key, patch) => {
    editor.setMakeup({ ...editor.makeup, [key]: { ...editor.makeup[key], ...patch } });
    bump();
    requestDraw();
  };
  const applyLook = (look, strength) => {
    const makeup = structuredClone(look.makeup);
    // A look changes facial cosmetics, not previously selected hair color.
    if (editor.makeup.hair) makeup.hair = structuredClone(editor.makeup.hair);
<<<<<<< HEAD
    for (const [key, item] of Object.entries(makeup)) if (key !== 'hair' && typeof item.amount === 'number') item.amount = Math.round(item.amount * strength / 100);
    editor.setMakeup(makeup);
    editor.filter = { ...look.filter, intensity: Math.round(look.filter.intensity * strength / 100) };
=======
    for (const [key, item] of Object.entries(makeup)) if (key !== 'hair' && typeof item.amount === 'number') item.amount = item.amount * strength / 100;
    editor.setMakeup(makeup);
    // Portrait looks do not change the background or overwrite the user's filter.
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    bump(); requestDraw();
  };
  const pickLook = (look) => {
    activeLook.current = look; setLookId(look.id);
<<<<<<< HEAD
    applyLook(look, lookStrength); commitSettings('Look');
=======
    const strength = look.id === 'barely' ? 15 : 25;
    setLookStrength(strength);
    applyLook(look, strength); commitSettings('Look');
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  };
  const enhance = () => {
    editor.adj = { ...DEFAULT_ADJ, ...autoAdjust(editor.work) };
    commitSettings('Auto enhance'); bump(); requestDraw();
  };
  const setShape = (key, v) => {
    const r = editor.setShape(key, v);
    if (r) {
      bump();
      requestDraw(r === true ? undefined : r);
    }
  };
  const commitShape = () => {
    if (editor.commitShape()) {
      bump();
      runDetect(); // the face moved, so find it again for makeup
    }
  };
  const setBodyShape = (key, v) => {
    const r = editor.setBodyShape(key, v);
    if (r) {
      bump();
      requestDraw(r === true ? undefined : r);
    }
  };
  const commitBody = () => {
    if (editor.commitBody()) {
      bump();
      requestDraw();
      runDetect();
      runBodyDetect();
    }
  };
  const blurBackground = () => {
    if (editor.blurBackground()) {
      bump();
      requestDraw();
      flash('Background blurred');
    }
  };
  /* -------------------------------------------------------- touch editing */

  const LABEL = { ...Object.fromEntries([...SHAPE_SLIDERS, ...BODY_SLIDERS, ...MAKEUP_ITEMS].map((x) => [x.key, x.label])), hair: 'Hair color' };
  const signed = (v) => `${v > 0 ? '+' : ''}${v}`;

  // Face and Body support manual touch reshaping.
  const handles = [];
  const fingerReshape = (tool === 'face' && faceState === 'ok' && !faceSliders) || (tool === 'body' && bodyState === 'ok' && !bodySliders);

  const onHandle = (key, v, phase) => {
    if (phase === 'begin') {
      const vals = tool === 'body' ? editor.bodyValues : editor.shapeValues;
      setLiveLabel(`${LABEL[key]} ${signed(vals[key])}`);
    } else if (phase === 'move') {
      if (tool === 'body') setBodyShape(key, v);
      else setShape(key, v);
      setLiveLabel(`${LABEL[key]} ${signed(v)}`);
    } else {
      setLiveLabel('');
      if (tool === 'body') commitBody();
      else commitShape();
    }
  };

  // Makeup: tap a feature to apply, slide left/right to change the amount.
  const touch = useRef(null);
  const onTouch = (phase, p, d) => {
    // More than one person: tap someone else to edit them instead.
    if (phase === 'begin' && (tool === 'face' || tool === 'makeup' || tool === 'body')) {
      if (editor.selectAt(tool === 'body' ? 'body' : 'face', p.x, p.y)) {
        bump();
        requestDraw();
        flash('Editing this person');
        return true;
      }
    }
    const hairMode = tool === 'hair' && hairState === 'ok';
    if (!hairMode && (tool !== 'makeup' || faceState !== 'ok')) return false;
    if (phase === 'begin') {
      const key = hairMode ? (editor.hairAt(p.x, p.y) ? 'hair' : null) : makeupAt(editor.selectedFace ? [editor.selectedFace] : editor.faces, p);
      if (!key) return false;
      if (!hairMode) setMakeupActive(key);
      touch.current = { key, start: editor.makeup[key].amount, moved: false };
      setLiveLabel(`${LABEL[key]} ${editor.makeup[key].amount}`);
      return true;
    }
    const t = touch.current;
    if (!t) return false;
    if (phase === 'move') {
      if (Math.abs(d.dx) > 6) t.moved = true;
      if (!t.moved) return true;
      const amount = Math.round(Math.min(100, Math.max(0, (t.start || 0) + d.dx * 0.4)));
      setMakeupItem(t.key, { amount });
      setLiveLabel(`${LABEL[t.key]} ${amount}`);
    } else {
<<<<<<< HEAD
      if (!t.moved && t.start === 0) setMakeupItem(t.key, { amount: t.key === 'hair' ? 60 : 55 });
=======
      if (!t.moved && t.start === 0) setMakeupItem(t.key, { amount: t.key === 'hair' ? 30 : 10 });
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      commitSettings('Makeup');
      touch.current = null;
      setLiveLabel('');
    }
    return true;
  };

  const setHair = (patch) => {
    editor.setMakeup({ ...editor.makeup, hair: { ...editor.makeup.hair, ...patch } });
    bump();
    requestDraw();
  };

  const pickBackground = (choice) => {
    if (editor.setBackground(choice)) {
      bump();
      requestDraw();
    }
  };
  const backgroundPhoto = async (file) => {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      URL.revokeObjectURL(url);
      pickBackground({ mode: 'image', image: editor.coverImage(img) });
    } catch {
      flash('Could not open that picture');
    }
  };

  const quickFix = (kind) => {
<<<<<<< HEAD
=======
    if (!editor.personMask) { flash('Scan the subject before retouching'); return; }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    if (editor.quickFix(kind)) {
      bump();
      requestDraw();
      flash({ skin: 'Skin smoothed', teeth: 'Teeth whitened', eyes: 'Eyes brightened' }[kind]);
    }
  };

  useEffect(() => {
    if (!exportOpen) return;
    const close = (e) => {
      if (!e.target.closest('.export-wrap')) setExportOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [exportOpen]);

  /* -------------------------------------------------------- keyboard, paste, drop */

  useEffect(() => {
    const down = (e) => {
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.code === 'Space') {
        spaceRef.current = true;
        if (e.target === document.body) e.preventDefault();
      } else if (e.key === '\\' && editor.loaded) {
        setComparing(true);
      } else if (e.key === '[' || e.key === ']') {
        setBrushes((b) => {
          if (!b[tool]) return b;
          const size = Math.min(100, Math.max(1, b[tool].size + (e.key === ']' ? 3 : -3)));
          return { ...b, [tool]: { ...b[tool], size } };
        });
      }
    };
    const up = (e) => {
      if (e.code === 'Space') spaceRef.current = false;
      if (e.key === '\\') setComparing(false);
    };
    const paste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (item) openFile(item.getAsFile());
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('paste', paste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, redo, tool, editor]);

  const dropProps = {
    onDragOver: (e) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: () => setDragOver(false),
    onDrop: (e) => {
      e.preventDefault();
      setDragOver(false);
      openFile(e.dataTransfer.files?.[0]);
    },
  };

  /* -------------------------------------------------------- render */

  const hasImage = editor.loaded;
  const history = hasImage ? editor.current : null;

  return (
    <div className={`app ${dragOver ? 'drag' : ''}`} {...dropProps}>
      <header className="topbar">
        <div className="brand">
          <span className="logo-dot" />
          lumi
        </div>
        {hasImage && (
          <div className="top-actions">
<<<<<<< HEAD
=======
            <button className="scan-btn" onClick={() => setCameraOpen(true)}>Scan face</button>
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
            <button className="icon-btn" title="Open another photo" onClick={() => fileRef.current.click()}>
              <Icon name="image" />
            </button>
            <button className="icon-btn" title="Undo (Ctrl+Z)" disabled={!editor.canUndo} onClick={undo}>
              <Icon name="undo" />
            </button>
            <button className="icon-btn" title="Redo (Ctrl+Shift+Z)" disabled={!editor.canRedo} onClick={redo}>
              <Icon name="redo" />
            </button>
            <button
              className={`icon-btn ${comparing ? 'active' : ''}`}
              title="Hold to see the original (or hold \)"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setComparing(true); }}
              onPointerUp={() => setComparing(false)}
              onPointerCancel={() => setComparing(false)}
              onLostPointerCapture={() => setComparing(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Icon name="compare" />
            </button>
            <div className="export-wrap">
              <button className="primary-btn" disabled={saving} onClick={() => setExportOpen((o) => !o)}>
                <Icon name="download" size={18} /> {saving ? 'Saving…' : 'Save'}
              </button>
              {exportOpen && (
                <div className="menu">
                  <p className="export-size">{editor.w} × {editor.h} pixels</p>
                  <button onClick={() => exportAs('image/jpeg')}>Save as JPG</button>
                  <button onClick={() => exportAs('image/png')}>Save as PNG</button>
                  {canShare && (
                    <button onClick={share}>
                      <Icon name="share" size={16} /> Save to Photos / Share…
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="workspace">
        {hasImage ? (
          <>
            <CanvasStage
              editor={editor}
              canvasRef={canvasRef}
              tool={tool}
              brush={brush}
              spaceRef={spaceRef}
              onStroke={onStroke}
              onStrokeEnd={onStrokeEnd}
              onStrokeCancel={() => {
                if (editor.cancelStroke()) requestDraw();
              }}
              rev={rev}
              handles={handles}
              brushMode={fingerReshape}
              onHandle={onHandle}
              onTouch={onTouch}
            />
            {liveLabel && <div className="live-label">{liveLabel}</div>}
            {comparing && <div className="badge">Original</div>}
            {!comparing && history && editor.index > 0 && <div className="badge subtle">{history.label}</div>}
          </>
        ) : (
          <div className="empty">
            <div className="empty-card">
              <h1>Retouch your photos</h1>
              <p>Smooth skin, heal blemishes, whiten teeth, reshape, filters and more. Your photo never leaves this device.</p>
              <button className="primary-btn big" onClick={() => fileRef.current.click()} disabled={loading}>
                <Icon name="image" size={20} /> {loading ? 'Opening…' : 'Choose a photo'}
              </button>
<<<<<<< HEAD
=======
              <div className="camera-entry"><button className="fix" disabled={loading} onClick={() => setCameraOpen(true)}>Scan face / camera</button></div>
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
              <p className="small">or drop / paste an image here</p>
              {error && <p className="error">{error}</p>}
            </div>
          </div>
        )}
        {toast && <div className="toast" role="status">{toast}</div>}
        {prepared && <div className="save-error" role="status">Photo ready. <button onClick={sharePrepared}>Share / Save to Photos</button> <button onClick={() => setPrepared(null)}>Cancel</button></div>}
        {hasImage && error && <div className="save-error" role="alert">{error} <button onClick={() => setError('')}>Dismiss</button></div>}
      </main>

      {hasImage && (
        <footer className="dock">
          <div className="panel-wrap">
            {FACE_TOOLS.has(tool) && faceState !== 'ok' && <FaceStatus state={faceState} onRetry={runDetect} />}
<<<<<<< HEAD
            {tool === 'enhance' && <div className="panel"><div className="quickfix"><button className="fix" onClick={enhance}>Auto enhance</button><button className="fix" onClick={() => setTool('looks')}>Portrait looks</button><button className="fix" onClick={() => setTool('face')}>Skin retouch</button></div><p className="hint">Auto enhance analyzes the photo for exposure, shadows and color.</p></div>}
            {FACE_TOOLS.has(tool) && faceState === 'ok' && tool === 'looks' && <><LooksPanel current={lookId} onPick={pickLook} /><div className="panel"><Slider label="Look intensity" value={lookStrength} onChange={v => {setLookStrength(v); if (activeLook.current) applyLook(activeLook.current,v);}} onCommit={() => commitSettings('Look intensity')} /><div className="quickfix"><button className="fix" onClick={() => quickFix('skin')}>Smooth skin</button><button className="fix" onClick={() => quickFix('teeth')}>Whiten teeth</button></div></div></>}
=======
            {tool === 'enhance' && <div className="panel"><div className="quickfix"><button className="fix" onClick={() => {setTool('looks'); runDetect();}}>Scan this photo</button><button className="fix" onClick={enhance}>Auto enhance</button><button className="fix" onClick={() => setTool('looks')}>Portrait looks</button><button className="fix" onClick={() => setTool('face')}>Skin retouch</button></div><p className="hint">Auto enhance analyzes the photo for exposure, shadows and color.</p></div>}
            {FACE_TOOLS.has(tool) && faceState === 'ok' && tool === 'looks' && <div className="look-stack"><LooksPanel current={lookId} onPick={pickLook} /><div className="panel"><Slider label="Look intensity (%)" value={lookStrength} onChange={v => {setLookStrength(v); if (activeLook.current) applyLook(activeLook.current,v);}} onCommit={() => commitSettings('Look intensity')} /><div className="intensity-presets">{[0, 5, 10, 25, 50, 75, 100].map(v => <button key={v} className={lookStrength === v ? 'on' : ''} onClick={() => {setLookStrength(v); if (activeLook.current) {applyLook(activeLook.current, v); commitSettings('Look intensity');}}}>{v}%</button>)}</div><div className="look-components">{MAKEUP_ITEMS.filter(m => m.key !== 'iris').map(m => <Slider key={m.key} label={m.label} min={0} max={100} value={editor.makeup[m.key].amount} onChange={v => setMakeupItem(m.key, {amount:v})} onCommit={() => commitSettings('Look detail')} />)}</div><div className="quickfix"><button className="fix" onClick={() => quickFix('skin')}>Smooth skin</button><button className="fix" onClick={() => quickFix('teeth')}>Whiten teeth</button></div></div></div>}
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
            {FACE_TOOLS.has(tool) && faceState === 'ok' && tool === 'makeup' && (
              <MakeupPanel
                makeup={editor.makeup}
                active={makeupActive}
                setActive={setMakeupActive}
                onChange={setMakeupItem}
                onCommit={() => commitSettings('Makeup')}
              />
            )}
            {FACE_TOOLS.has(tool) && faceState === 'ok' && tool === 'face' && (
              <FacePanel
                values={editor.shapeValues}
                onShape={setShape}
                onCommitShape={commitShape}
                onFix={quickFix}
                brush={brushes.face}
                setBrush={(patch) => setBrushes((b) => ({ ...b, face: { ...b.face, ...patch } }))}
                sliders={faceSliders}
                setSliders={setFaceSliders}
              />
            )}
            {tool === 'hair' && hairState !== 'ok' && <FaceStatus what="hair" state={hairState} onRetry={runHairDetect} />}
            {tool === 'hair' && hairState === 'ok' && (
              <HairPanel hair={editor.makeup.hair} source={editor.hair?.source} onChange={setHair} onCommit={() => commitSettings('Hair color')} />
            )}
            {tool === 'background' && bodyState !== 'ok' && bodyState !== 'none' && (
              <FaceStatus what="body" state={bodyState} onRetry={runBodyDetect} />
            )}
            {tool === 'background' && bodyState === 'none' && (
              <div className="panel face-status">
                <p>No person found to keep in front. Try a photo with a person in it.</p>
              </div>
            )}
            {tool === 'background' && bodyState === 'ok' && (
              <BackgroundPanel choice={editor.bgChoice} onPick={pickBackground} onPhoto={backgroundPhoto} />
            )}
            {tool === 'body' && bodyState !== 'ok' && <FaceStatus what="body" state={bodyState} onRetry={runBodyDetect} />}
            {tool === 'body' && bodyState === 'ok' && (
              <BodyPanel
                values={editor.bodyValues}
                onShape={setBodyShape}
                onCommit={commitBody}
                onBlurBg={blurBackground}
                hasMask={!!editor.body?.mask}
                brush={brushes.body}
                setBrush={(patch) => setBrushes((b) => ({ ...b, body: { ...b.body, ...patch } }))}
                sliders={bodySliders}
                setSliders={setBodySliders}
              />
            )}
<<<<<<< HEAD
=======
            {PROTECTED_TOOLS.has(tool) && <p className="hint">{editor.personMask ? 'Background protection on · subject edges locked' : 'Background protection: scanning subject. Editing is locked until a mask is available.'} {!editor.personMask && (hairState === 'error' || hairState === 'none' || hairState === 'ok') && <button className="fix" onClick={runHairDetect}>Retry scan</button>}</p>}
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
            {BRUSH_TOOLS.includes(tool) && (
              <BrushPanel tool={tool} brush={brush} setBrush={setBrush} />
            )}
            {tool === 'adjust' && (
              <AdjustPanel adj={editor.adj} onChange={setAdj} onCommit={() => commitSettings('Adjust')} onReset={resetAdj} />
            )}
            {tool === 'filters' && (
              <FiltersPanel
                editor={editor}
                filter={editor.filter}
                onPick={pickFilter}
                onIntensity={setIntensity}
                onCommit={() => commitSettings('Filter')}
                rev={history ? history.work : 0}
              />
            )}
            {tool === 'crop' && (
              <CropPanel
                onRotate={() => geometry(() => editor.rotate())}
                onFlip={() => geometry(() => editor.flip())}
                onAspect={(a) => geometry(() => editor.cropToAspect(a))}
                onRevert={() => geometry(() => editor.resetAll())}
              />
            )}
          </div>
          <nav className="tools">
            {TOOLS.map((t) => (
              <button key={t.id} className={`tool ${tool === t.id ? 'on' : ''}`} onClick={() => { editor.endStroke(); editor.commitSettings('Adjustments'); setTool(t.id); setLiveLabel(''); bump(); requestDraw(); }}>
                <Icon name={t.icon} />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </footer>
      )}

<<<<<<< HEAD
=======
      {cameraOpen && <Camera onClose={() => setCameraOpen(false)} onCapture={file => {setCameraOpen(false); openFile(file, true);}} />}
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          openFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
