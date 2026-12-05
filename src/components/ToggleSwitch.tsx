import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';

interface ToggleSwitchProps {
  value: boolean;
  onValueChange: () => void;
  accessibilityLabel?: string;
}

/**
 * Reusable themed pill switch used across forms and reminder settings.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  value,
  onValueChange,
  accessibilityLabel,
}) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Pressable
      onPress={onValueChange}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      style={[styles.switchBase, value && styles.switchBaseActive]}
    >
      <View style={[styles.switchThumb, value && styles.switchThumbActive]} />
    </Pressable>
  );
};

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    switchBase: {
      width: 48,
      height: 26,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.surfaceMuted,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 2,
      justifyContent: 'center',
    },
    switchBaseActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primaryGlow,
    },
    switchThumb: {
      width: 20,
      height: 20,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.textSecondary,
    },
    switchThumbActive: {
      backgroundColor: theme.colors.onPrimary,
      transform: [{ translateX: 22 }],
    },
  });
