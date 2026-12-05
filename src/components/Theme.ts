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
  background: '#090d16',      // Deep Space Dark
  card: '#131b2e',            // Dark Slate Card
  cardGloss: 'rgba(19, 27, 46, 0.75)', // Glassmorphic Card
  surfaceSubtle: 'rgba(30, 41, 75, 0.4)', // Subtle nested surface
  surfaceMuted: 'rgba(9, 13, 22, 0.5)',  // Muted input/action surface
  overlay: 'rgba(0, 0, 0, 0.7)',          // Modal backdrop
  border: '#1e294b',          // Deep Indigo Border
  borderGlow: '#2e3c75',      // Active border glow
  text: '#f8fafc',            // Slate 50 (Brilliant White)
  textSecondary: '#94a3b8',   // Slate 400 (Muted Grey)
  textMuted: '#64748b',       // Slate 500 (Subtle Grey)

  // Glowing Action Colors
  primary: '#6366f1',         // Indigo 500 (Primary Brand)
  primaryGlow: '#818cf8',     // Indigo 400
  secondary: '#06b6d4',       // Cyan 500 (Vibrant Action)
  secondaryGlow: '#22d3ee',   // Cyan 400

  // Status colors
  success: '#10b981',         // Emerald 500
  successGlow: '#34d399',     // Emerald 400
  warning: '#f59e0b',         // Amber 500
  danger: '#f43f5e',          // Rose 500

  // Gamification Colors
  streak: '#ff6b00',          // Intense Flame Orange
  streakGlow: '#ff9e00',      // Glowing Yellow-Orange

  // Priority levels
  priority: {
    low: '#10b981',           // Emerald
    medium: '#f59e0b',        // Amber
    high: '#f43f5e',          // Rose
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
  background: '#f8fafc',      // Slate 50
  card: '#ffffff',            // Pure White Card
  cardGloss: 'rgba(255, 255, 255, 0.9)',
  surfaceSubtle: '#f1f5f9',   // Slate 100
  surfaceMuted: '#f1f5f9',    // Slate 100
  overlay: 'rgba(15, 23, 42, 0.45)',
  border: '#e2e8f0',          // Slate 200
  borderGlow: '#cbd5e1',      // Slate 300
  text: '#0f172a',            // Slate 900
  textSecondary: '#475569',   // Slate 600
  textMuted: '#94a3b8',       // Slate 400

  // Action Colors
  primary: '#4f46e5',         // Indigo 600
  primaryGlow: '#6366f1',     // Indigo 500
  secondary: '#0891b2',       // Cyan 600
  secondaryGlow: '#0284c7',   // Sky 600 (high contrast on light)

  // Status colors
  success: '#059669',         // Emerald 600
  successGlow: '#10b981',     // Emerald 500
  warning: '#d97706',         // Amber 600
  danger: '#e11d48',          // Rose 600

  // Gamification Colors
  streak: '#ea580c',          // Orange 600
  streakGlow: '#f97316',      // Orange 500

  // Priority levels
  priority: {
    low: '#059669',           // Emerald 600
    medium: '#d97706',        // Amber 600
    high: '#e11d48',          // Rose 600
  },

  // Categories
  categories: {
    personal: '#9333ea',      // Purple 600
    work: '#2563eb',          // Blue 600
    health: '#059669',        // Emerald 600
    finance: '#ca8a04',       // Yellow 600
  },
};

const DarkShadows = {
  subtle: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  glowIndigo: {
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  glowFlame: {
    shadowColor: '#ff6b00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  glowCyan: {
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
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
