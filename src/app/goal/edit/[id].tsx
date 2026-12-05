import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalForm } from '../../../components/GoalForm';
import { AppTheme } from '../../../components/Theme';
import { useGoals } from '../../../context/GoalContext';
import { useNotification } from '../../../context/NotificationContext';
import { useTheme } from '../../../context/ThemeContext';

export default function EditGoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { goals, deleteGoal } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const goal = goals.find((g) => g.id === id);

  const handleBack = useCallback(() => {
    if (!hasUnsavedChanges) {
      router.back();
      return true;
    }

    showNotification({
      title: 'Discard Changes?',
      message: 'You have unsaved edits. Are you sure you want to leave without saving?',
      variant: 'warning',
      icon: 'alert-circle-outline',
      actions: [
        { text: 'Keep Editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => router.back(),
        },
      ],
    });
    return true;
  }, [hasUnsavedChanges, router, showNotification]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBack,
    );
    return () => subscription.remove();
  }, [handleBack]);

  const handleDeleteGoal = () => {
    if (!goal) return;
    showNotification({
      title: 'Delete Goal',
      message: `Are you sure you want to permanently delete "${goal.title}"?`,
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteGoal(goal.id);
            showToast({
              title: 'Goal Deleted',
              message: `"${goal.title}" was removed.`,
              variant: 'info',
              icon: 'trash-outline',
            });
            router.replace('/all' as any);
          },
        },
      ],
    });
  };

  if (!goal) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons
          name="alert-circle-outline"
          size={48}
          color={theme.colors.danger}
        />
        <Text style={styles.errorText}>Goal not found</Text>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Custom Navigation Bar */}
      <View style={[styles.navBar, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backArrow,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
          <Text style={styles.navBackText}>Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Edit Goal
        </Text>
        <Pressable
          onPress={handleDeleteGoal}
          hitSlop={8}
          style={({ pressed }) => [
            styles.deleteAction,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons
            name="trash-outline"
            size={20}
            color={theme.colors.danger}
          />
        </Pressable>
      </View>

      <GoalForm
        mode="edit"
        initialGoal={goal}
        bottomPadding={Math.max(insets.bottom + 24, 40)}
        onDirtyChange={setHasUnsavedChanges}
        onSuccess={({ goalTitle, reminderSummary, permissionDenied }) => {
          router.back();
          if (permissionDenied) {
            showToast({
              title: 'Saved (Notifications Off)',
              message: `Changes saved for "${goalTitle}", but notification permission is disabled.`,
              variant: 'warning',
              icon: 'notifications-off-outline',
            });
            return;
          }
          showToast({
            title: 'Goal Updated',
            message: reminderSummary
              ? `"${goalTitle}" saved • Reminder: ${reminderSummary}`
              : `Changes to "${goalTitle}" have been saved.`,
            variant: 'success',
          });
        }}
      />
    </View>
  );
}

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  backArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 68,
  },
  navBackText: {
    color: theme.colors.text,
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.medium,
  },
  navTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    textAlign: 'center',
    flex: 1,
  },
  deleteAction: {
    width: 68,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  errorContainer: {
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
    backgroundColor: theme.colors.secondary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
  },
  backButtonText: {
    color: isDark ? '#000' : '#fff',
    fontWeight: theme.fonts.weight.bold,
    fontSize: theme.fonts.size.md,
  },
});
