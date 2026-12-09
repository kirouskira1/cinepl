export const DEFAULT_BRAND_COLOR = '#2553eb';

export function hexToRgb(hex: string): [number, number, number] {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [37, 83, 235];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) {
      h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    } else if (max === gn) {
      h = ((bn - rn) / d + 2) / 6;
    } else {
      h = ((rn - gn) / d + 4) / 6;
    }
  }
  return [h * 360, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = h / 360;
  let r: number;
  let g: number;
  let b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, hn + 1 / 3);
    g = hue2rgb(p, q, hn);
    b = hue2rgb(p, q, hn - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function generateBrandScale(hex: string): Record<string, string> {
  const [r, g, b] = hexToRgb(hex);
  const [h, s] = rgbToHsl(r, g, b);
  const lightnessMap: Record<string, number> = {
    50: 0.96,
    100: 0.92,
    200: 0.84,
    300: 0.72,
    400: 0.58,
    500: 0.48,
    600: 0.4,
    700: 0.33,
    800: 0.27,
    900: 0.22,
    950: 0.14,
  };
  const scale: Record<string, string> = {};
  for (const [shade, lightness] of Object.entries(lightnessMap)) {
    const sat = lightness > 0.6 ? s * 0.7 : lightness > 0.4 ? s : Math.min(1, s * 1.1);
    const [nr, ng, nb] = hslToRgb(h, sat, lightness);
    scale[shade] = rgbToHex(nr, ng, nb);
  }
  return scale;
}

export function applyBrandTheme(hex: string): void {
  if (typeof document === 'undefined') return;
  const scale = generateBrandScale(hex || DEFAULT_BRAND_COLOR);
  const root = document.documentElement;
  for (const [shade, color] of Object.entries(scale)) {
    const [r, g, b] = hexToRgb(color);
    root.style.setProperty(`--color-brand-${shade}`, color);
    root.style.setProperty(`--color-brand-${shade}-rgb`, `${r} ${g} ${b}`);
  }
  root.style.setProperty('--color-brand', scale['600']);
}
