import { useEffect, useRef, useState } from 'react';

export default function Camera({ onClose, onCapture }) {
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState('user');
  useEffect(() => {
    let cancelled = false, stream;
    setReady(false); setError('');
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera preview requires HTTPS or localhost. You can still use your device camera below.');
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        if (!cancelled) setReady(true);
      } catch (e) { if (!cancelled) setError(e.message || 'Camera unavailable.'); }
    }
    start();
    return () => { cancelled = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [facing]);
  function capture() {
    const v = video.current;
    if (!ready || !v?.videoWidth || busy) return;
    setBusy(true);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob(blob => { if (blob) onCapture(blob); else { setBusy(false); setError('Could not capture photo. Try again.'); } }, 'image/jpeg', 0.98);
  }
  return <div className="camera-modal" role="dialog" aria-modal="true" aria-label="Scan face">
    <div className="camera-card">
      <div className="camera-header"><strong>Scan face</strong><button onClick={onClose}>Close</button></div>
      <div className="camera-preview"><video ref={video} autoPlay muted playsInline style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }} /><div className="face-guide" /></div>
      <p>Center your face in the guide with even lighting. Capture to scan facial features.</p>
      {error && <p role="alert">{error}</p>}
      <div className="camera-buttons"><button className="fix" onClick={() => setFacing(f => f === 'user' ? 'environment' : 'user')} disabled={busy}>Flip camera</button><button className="primary-btn" disabled={!ready || busy} onClick={capture}>{busy ? 'Capturing…' : 'Capture & scan'}</button></div>
      <label className="camera-fallback">Use device camera<input type="file" accept="image/*" capture="user" onChange={e => { if (e.target.files?.[0]) onCapture(e.target.files[0]); }} /></label>
    </div>
  </div>;
}
