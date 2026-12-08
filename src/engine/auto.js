// Sample the actual image to choose moderate exposure and tonal corrections.
export function autoAdjust(data) {
  const hist = new Uint32Array(256);
  let count = 0;
  const stride = Math.max(1, Math.floor(data.length / 4 / 50000)) * 4;
  for (let i = 0; i < data.length; i += stride) {
    if (data[i + 3] < 128) continue;
    hist[Math.round(.299 * data[i] + .587 * data[i+1] + .114 * data[i+2])]++;
    count++;
  }
  const quantile = q => { let n = 0; for (let i = 0; i < 256; i++) { n += hist[i]; if (n >= count * q) return i; } return 255; };
  if (!count) return {};
  const clamp = (n,a,b) => Math.round(Math.max(a,Math.min(b,n)));
  const low = quantile(.1), mid = quantile(.5), high = quantile(.95);
  return { exposure: clamp((125-mid)*.18,-15,18), shadows: clamp((45-low)*.35,0,18), highlights: clamp((230-high)*.45,-16,10), contrast: clamp((175-(high-low))*.13,-8,14), vibrance: 8, sharpen: 8 };
}
