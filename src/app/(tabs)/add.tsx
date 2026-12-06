import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GoalForm } from '../../components/GoalForm';
import { AppTheme } from '../../components/Theme';
import { useNotification } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';
import { useReminderPermissions } from '../../hooks/useReminderPermissions';

export default function AddGoalScreen() {
  const router = useRouter();
  const { showNotification } = useNotification();
  const { theme } = useTheme();
  const { notificationPermission, requestNotificationPermission } =
    useReminderPermissions();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <GoalForm
        mode="add"
        onSuccess={({ goalTitle, reminderSummary, permissionDenied }) => {
          const message = permissionDenied
            ? `"${goalTitle}" was created, but notification permission is disabled. Allow notifications to receive reminders.`
            : reminderSummary
              ? `"${goalTitle}" has been added with ${reminderSummary.includes('reminders') ? reminderSummary : `a reminder (${reminderSummary})`}.`
              : `"${goalTitle}" has been added to your goals.`;

          showNotification({
            title: permissionDenied ? 'Goal Created (Reminders Off)' : 'Goal Created!',
            message,
            variant: permissionDenied ? 'warning' : 'success',
            icon: permissionDenied ? 'notifications-off-outline' : 'rocket',
            actions: permissionDenied
              ? [
                  {
                    text: 'View All',
                    style: 'default',
                    onPress: () => router.push('/all' as any),
                  },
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
                ]
              : [
                  {
                    text: 'View All',
                    style: 'default',
                    onPress: () => router.push('/all' as any),
                  },
                  {
                    text: 'Dashboard',
                    style: 'primary',
                    onPress: () => router.push('/' as any),
                  },
                ],
          });
        }}
      />
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
