const IONICON_NAME_REGEX = /^[a-z0-9-]+$/;
const EMOJI_GRAPHEME_REGEX = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|\u20E3/u;
const HEX_COLOR_REGEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export type CategoryIconType = 'ionicon' | 'emoji';

/**
 * Determines whether a stored category icon represents an emoji rather than an Ionicons name.
 * Falls back to character inspection for categories saved before `iconType` existed.
 */
export function isEmojiIcon(icon: string, iconType?: CategoryIconType): boolean {
  if (iconType === 'emoji') return true;
  if (iconType === 'ionicon') return false;
  if (!icon) return false;
  return !IONICON_NAME_REGEX.test(icon);
}

/**
 * Splits text into visual grapheme clusters so multi-codepoint emojis (ZWJ, skin tones, flags) stay intact.
 */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const IntlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      options?: { granularity: 'grapheme' | 'word' | 'sentence' }
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };

  if (typeof Intl !== 'undefined' && typeof IntlWithSegmenter.Segmenter === 'function') {
    const segmenter = new IntlWithSegmenter.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (item) => item.segment);
  }

  return Array.from(text);
}

/**
 * Extracts the latest valid emoji grapheme from text input, or returns null when no emoji is present at the end.
 */
export function extractLatestEmoji(input: string): string | null {
  const cleaned = input.trim().replace(/\u200D+$/g, '');
  if (!cleaned) return null;

  const graphemes = splitGraphemes(cleaned);
  const lastGrapheme = graphemes[graphemes.length - 1];
  if (!lastGrapheme || !EMOJI_GRAPHEME_REGEX.test(lastGrapheme)) {
    return null;
  }

  return lastGrapheme;
}

/**
 * Normalizes a 3-digit or 6-digit hex string (with or without leading '#') into `#rrggbb`.
 */
export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim();
  const match = HEX_COLOR_REGEX.exec(trimmed);
  if (!match) return null;

  const raw = match[1].toLowerCase();
  const expanded =
    raw.length === 3
      ? raw
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : raw;

  return `#${expanded}`;
}

/**
 * Parses a valid `#rrggbb` or `#rgb` hex color into RGB byte values `[0..255]`.
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;

  const value = normalized.slice(1);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

/**
 * Converts HSL (`h` in [0, 360], `s` and `l` in [0, 100]) to a lowercase `#rrggbb` hex string.
 */
export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - chroma / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hue < 60) {
    rPrime = chroma;
    gPrime = x;
  } else if (hue < 120) {
    rPrime = x;
    gPrime = chroma;
  } else if (hue < 180) {
    gPrime = chroma;
    bPrime = x;
  } else if (hue < 240) {
    gPrime = x;
    bPrime = chroma;
  } else if (hue < 300) {
    rPrime = x;
    bPrime = chroma;
  } else {
    rPrime = chroma;
    bPrime = x;
  }

  const toHex = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
}

/**
 * Converts a hex color to HSL (`h` in [0, 360], `s` and `l` in [0, 100]).
 */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { h: 270, s: 90, l: 65 };

  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === r) {
      h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      h = ((b - r) / delta + 2) * 60;
    } else {
      h = ((r - g) / delta + 4) * 60;
    }
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

/**
 * Computes WCAG relative luminance [0..1] for contrast calculations.
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;

  const linearize = (value: number) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

/**
 * Returns black or white foreground color for readable text/icons on top of `backgroundColor`.
 */
export function getContrastTextColor(backgroundColor: string): '#000000' | '#ffffff' {
  return getRelativeLuminance(backgroundColor) > 0.36 ? '#000000' : '#ffffff';
}

/**
 * Ensures very dark custom colors remain legible when used as badge text/borders on dark cards.
 */
export function ensureVisibleOnDark(hex: string): string {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return hex;
  if (getRelativeLuminance(normalized) >= 0.08) return normalized;

  const { h, s } = hexToHsl(normalized);
  return hslToHex(h, s, 60);
}

/**
 * Ensures custom category colors remain legible on either dark or light card surfaces.
 */
export function ensureVisibleOnSurface(hex: string, isDark: boolean): string {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return hex;
  if (isDark) {
    return ensureVisibleOnDark(normalized);
  }
  if (getRelativeLuminance(normalized) <= 0.65) return normalized;

  const { h, s } = hexToHsl(normalized);
  return hslToHex(h, s, 38);
}
