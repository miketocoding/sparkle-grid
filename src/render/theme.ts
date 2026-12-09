// Day and night color themes for everything drawn on canvas. The page's own
// colors live in styles.css under :root[data-theme].
//
// Night is meant for playing in bed with the lights low: a deep, warm
// indigo background, no bright whites, dimmer and warmer gem colors and
// softer shine, so nothing glares in a dark room.

export type ThemeName = 'day' | 'night';
type RGB = [number, number, number];

export interface Theme {
  name: ThemeName;
  /** The picture panel, as RGB (cells blend toward it) and as CSS. */
  panel: RGB;
  panelCss: string;
  /** Tray background while gems are lifted (a place they can go), and when full. */
  trayOpen: string;
  trayFull: string;
  trayDash: string;
  slot: string;
  /** Text under the picture, hint text, and the "Color complete!" text. */
  label: string;
  hint: string;
  cheer: string;
  /** Soft shadows under beads. */
  shadow: string;
  /** Bead shine: how bright the highlight and lit side are. */
  shine: number;
  /** Strength of white glows (color ripple, final reveal). */
  glow: number;
  /** Sparkle colors. */
  spark: string;
  sparkCore: string;
  /** Gallery thumbnails: unfinished cells and locked cards. */
  thumbBlend: number;
  thumbLocked: string;
  /** Recolors a picture color for this theme. */
  tint(hex: string): string;
}

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: RGB): string {
  return `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
}

const DAY: Theme = {
  name: 'day',
  panel: [240, 234, 246],
  panelCss: 'rgb(240,234,246)',
  trayOpen: 'rgb(248,244,251)',
  trayFull: 'rgba(255,226,236,0.85)',
  trayDash: 'rgba(170,130,250,0.85)',
  slot: 'rgba(204,190,230,0.5)',
  label: '#7a6a96',
  hint: '214,70,130',
  cheer: '#8a4fd0',
  shadow: '40,20,60',
  shine: 1,
  glow: 1,
  spark: '#fff6c9',
  sparkCore: '#ffffff',
  thumbBlend: 0.7,
  thumbLocked: 'rgba(201,191,224,0.55)',
  tint: (hex) => hex,
};

const NIGHT_PANEL: RGB = [33, 28, 46];
/** Night gems lean toward a warm dusk color: dimmer, warmer, less blue. */
const DUSK: RGB = [44, 30, 40];

const NIGHT: Theme = {
  name: 'night',
  panel: NIGHT_PANEL,
  panelCss: `rgb(${NIGHT_PANEL.join(',')})`,
  trayOpen: 'rgb(44,37,60)',
  trayFull: 'rgba(84,44,60,0.9)',
  trayDash: 'rgba(170,140,210,0.6)',
  slot: 'rgba(120,104,150,0.28)',
  label: '#9d8fb5',
  hint: '226,150,170',
  cheer: '#cdaee8',
  shadow: '0,0,0',
  shine: 0.55,
  glow: 0.45,
  spark: '#e9d8b4',
  sparkCore: '#f3e9d6',
  thumbBlend: 0.5,
  thumbLocked: 'rgba(120,104,150,0.35)',
  tint(hex) {
    const c = rgb(hex);
    // Pull every color 24% toward warm dusk, and trim blue a little more.
    const t = 0.24;
    const out = c.map((v, i) => v + (DUSK[i] - v) * t) as RGB;
    out[2] *= 0.92;
    return toHex(out);
  },
};

let current: Theme = DAY;
const listeners: (() => void)[] = [];

export function theme(): Theme {
  return current;
}

export function setTheme(name: ThemeName) {
  if (current.name === name) return;
  current = name === 'night' ? NIGHT : DAY;
  for (const f of listeners) f();
}

/** Run `f` whenever the theme changes. */
export function onThemeChange(f: () => void) {
  listeners.push(f);
}
