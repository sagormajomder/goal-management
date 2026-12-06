import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalForm } from '../../../components/GoalForm';
import { GoalNotFoundView } from '../../../components/GoalNotFoundView';
import { AppTheme } from '../../../components/Theme';
import { useGoals } from '../../../context/GoalContext';
import { useNotification } from '../../../context/NotificationContext';
import { useTheme } from '../../../context/ThemeContext';
import { useReminderPermissions } from '../../../hooks/useReminderPermissions';

export default function EditGoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { goals, deleteGoal } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, isDark } = useTheme();
  const { notificationPermission, requestNotificationPermission } =
    useReminderPermissions();
  const styles = React.useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const goal = goals.find((g) => g.id === id);

  const goBackOrHome = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  }, [router]);

  const handleBack = useCallback(() => {
    if (!hasUnsavedChanges) {
      goBackOrHome();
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
          onPress: goBackOrHome,
        },
      ],
    });
    return true;
  }, [hasUnsavedChanges, goBackOrHome, showNotification]);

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
    return <GoalNotFoundView onBack={goBackOrHome} />;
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
        key={goal.id}
        mode="edit"
        initialGoal={goal}
        bottomPadding={Math.max(insets.bottom + 24, 40)}
        onDirtyChange={setHasUnsavedChanges}
        onSuccess={({ goalTitle, reminderSummary, permissionDenied }) => {
          goBackOrHome();
          if (permissionDenied) {
            showNotification({
              title: 'Saved (Reminders Off)',
              message: `Changes saved for "${goalTitle}", but notification permission is disabled. Allow notifications to receive reminders.`,
              variant: 'warning',
              icon: 'notifications-off-outline',
              actions: [
                { text: 'Later', style: 'cancel' },
                {
                  text:
                    notificationPermission?.canAskAgain === false
                      ? 'Open Settings'
                      : 'Allow Notifications',
                  style: 'primary',
                  onPress: async () => {
                    await requestNotificationPermission();
                  },
                },
              ],
            });
            return;
          }
          showToast({
            title: 'Goal Updated',
            message: reminderSummary
              ? `"${goalTitle}" saved • ${reminderSummary}`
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
});
