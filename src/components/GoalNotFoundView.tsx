import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';

interface GoalNotFoundViewProps {
  onBack: () => void;
}

/**
 * Fallback screen shown when a goal route ID cannot be resolved.
 */
export const GoalNotFoundView: React.FC<GoalNotFoundViewProps> = ({
  onBack,
}) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <Ionicons
        name="alert-circle-outline"
        size={48}
        color={theme.colors.danger}
      />
      <Text style={styles.errorText}>Goal not found</Text>
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backButtonText}>Go Back</Text>
      </Pressable>
    </View>
  );
};

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    errorText: {
      fontSize: theme.fonts.size.lg,
      color: theme.colors.textSecondary,
      fontWeight: theme.fonts.weight.bold,
      marginTop: 12,
      marginBottom: 20,
    },
    backButton: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
    },
    backButtonText: {
      color: theme.colors.onPrimary,
      fontWeight: theme.fonts.weight.bold,
      fontSize: theme.fonts.size.md,
    },
  });
