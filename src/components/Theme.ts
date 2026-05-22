export const Theme = {
  colors: {
    background: '#090d16',      // Deep Space Dark
    card: '#131b2e',            // Dark Slate Card
    cardGloss: 'rgba(19, 27, 46, 0.75)', // Glassmorphic Card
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
    }
  },
  
  fonts: {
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
    }
  },
  
  shadows: {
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
    }
  },
  
  radius: {
    sm: 6,
    md: 12,
    lg: 18,
    xl: 24,
    round: 9999,
  }
};
