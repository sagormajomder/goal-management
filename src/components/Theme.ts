const Fonts = {
  size: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    huge: 36,
    giant: 48,
  },
  weight: {
    light: '300' as const,
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    black: '800' as const,
  },
};

const Radius = {
  sm: 6,
  md: 12,
  lg: 18,
  xl: 24,
  round: 9999,
};

export const DarkColors = {
  background: '#0b1120',      // Calm Deep Slate
  card: '#141d31',            // Elevated Slate Card
  cardGloss: 'rgba(20, 29, 49, 0.85)', // Glassmorphic Card
  surfaceSubtle: '#1b253d',   // Subtle nested surface
  surfaceMuted: '#10182b',    // Muted input/action surface
  overlay: 'rgba(0, 0, 0, 0.7)', // Modal backdrop
  border: '#24324f',          // Soft Indigo-Slate Border
  borderGlow: '#364970',      // Active border glow
  text: '#f8fafc',            // Slate 50 (Crisp White)
  textSecondary: '#9fb0c7',   // Muted Slate (High Readability)
  textMuted: '#8294ad',       // Subtle Slate (WCAG AA on dark cards)

  // Brand & Action Colors (Indigo primary + Teal-Cyan secondary)
  primary: '#4f46e5',         // Indigo 600 (Solid CTA with crisp white text)
  primaryGlow: '#818cf8',     // Indigo 400 (Links, icons & highlights on dark)
  onPrimary: '#ffffff',       // Text/icons on primary background
  secondary: '#0891b2',       // Cyan 600 (Calm Teal-Cyan Accent)
  secondaryGlow: '#22d3ee',   // Cyan 400 (Charts & secondary highlights)
  onSecondary: '#ffffff',     // Text/icons on secondary background

  // Status colors
  success: '#047857',         // Emerald 700 (Solid success CTA with white text)
  successGlow: '#34d399',     // Emerald 400 (Success text/icons on dark)
  warning: '#f59e0b',         // Amber 500
  danger: '#e11d48',          // Rose 600 (Destructive CTA with white text)
  dangerGlow: '#fb7185',      // Rose 400 (Danger text/icons on dark)

  // Gamification Colors
  streak: '#ea580c',          // Warm Flame Orange
  streakGlow: '#fb923c',      // Soft Flame Glow

  // Priority levels
  priority: {
    low: '#34d399',           // Emerald 400
    medium: '#fbbf24',        // Amber 400
    high: '#fb7185',          // Rose 400
  },

  // Categories
  categories: {
    personal: '#a855f7',      // Purple
    work: '#3b82f6',          // Blue
    health: '#10b981',        // Emerald
    finance: '#eab308',       // Yellow
  },
};

export const LightColors: typeof DarkColors = {
  background: '#f1f5f9',      // Slate 100 (Crisp separation for white cards)
  card: '#ffffff',            // Pure White Card
  cardGloss: 'rgba(255, 255, 255, 0.92)',
  surfaceSubtle: '#f8fafc',   // Slate 50
  surfaceMuted: '#eef2f6',    // Soft Cool Surface
  overlay: 'rgba(15, 23, 42, 0.45)',
  border: '#e2e8f0',          // Slate 200
  borderGlow: '#cbd5e1',      // Slate 300
  text: '#0f172a',            // Slate 900
  textSecondary: '#475569',   // Slate 600
  textMuted: '#5c6c82',       // Slate 500/600 (WCAG AA on light surfaces)

  // Brand & Action Colors
  primary: '#4f46e5',         // Indigo 600
  primaryGlow: '#4338ca',     // Indigo 700 (High contrast on light)
  onPrimary: '#ffffff',
  secondary: '#0e7490',       // Cyan 700 (WCAG AA with white text)
  secondaryGlow: '#0284c7',   // Sky 600 (High contrast on light)
  onSecondary: '#ffffff',

  // Status colors
  success: '#047857',         // Emerald 700
  successGlow: '#059669',     // Emerald 600 (High contrast on light)
  warning: '#b45309',         // Amber 700
  danger: '#e11d48',          // Rose 600
  dangerGlow: '#be123c',      // Rose 700

  // Gamification Colors
  streak: '#ea580c',          // Orange 600
  streakGlow: '#f97316',      // Orange 500

  // Priority levels
  priority: {
    low: '#059669',           // Emerald 600
    medium: '#b45309',        // Amber 700
    high: '#e11d48',          // Rose 600
  },

  // Categories
  categories: {
    personal: '#9333ea',      // Purple 600
    work: '#2563eb',          // Blue 600
    health: '#059669',        // Emerald 600
    finance: '#a16207',       // Yellow 700 (Legible on white)
  },
};

const DarkShadows = {
  subtle: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 3,
  },
  glowIndigo: {
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 10,
    elevation: 6,
  },
  glowFlame: {
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  glowCyan: {
    shadowColor: '#0891b2',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
  },
};

const LightShadows: typeof DarkShadows = {
  subtle: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  glowIndigo: {
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  glowFlame: {
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 5,
  },
  glowCyan: {
    shadowColor: '#0891b2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
};

export const DarkTheme = {
  colors: DarkColors,
  fonts: Fonts,
  shadows: DarkShadows,
  radius: Radius,
};

export const LightTheme: typeof DarkTheme = {
  colors: LightColors,
  fonts: Fonts,
  shadows: LightShadows,
  radius: Radius,
};

export type AppTheme = typeof DarkTheme;

export const Theme = DarkTheme;
