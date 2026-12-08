export default function Slider({ label, value, min = 0, max = 100, onChange, onCommit, hint }) {
  const bipolar = min < 0;
  const pct = ((value - min) / (max - min)) * 100;
  const zero = bipolar ? ((0 - min) / (max - min)) * 100 : 0;
  const lo = Math.min(pct, zero);
  const hi = Math.max(pct, zero);
  const style = {
    background: `linear-gradient(90deg, var(--track) ${lo}%, var(--accent) ${lo}%, var(--accent-2) ${hi}%, var(--track) ${hi}%)`,
  };
  const commit = () => onCommit && onCommit();
  return (
    <label className="slider">
      <span className="slider-head">
        <span>{label}</span>
        <span className="slider-val">{bipolar && value > 0 ? '+' : ''}{Math.round(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step="1"
        value={value}
        style={style}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        onDoubleClick={() => {
          onChange(bipolar ? 0 : min);
          commit();
        }}
      />
      {hint && <span className="slider-hint">{hint}</span>}
    </label>
  );
}
