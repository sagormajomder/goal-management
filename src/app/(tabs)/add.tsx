import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GoalForm } from '../../components/GoalForm';
import { AppTheme } from '../../components/Theme';
import { useNotification } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';

export default function AddGoalScreen() {
  const router = useRouter();
  const { showNotification } = useNotification();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <GoalForm
        mode="add"
        onSuccess={({ goalTitle, reminderSummary, permissionDenied }) => {
          const message = permissionDenied
            ? `"${goalTitle}" was created, but notification permission is disabled. Enable notifications in device settings to receive reminders.`
            : reminderSummary
              ? `"${goalTitle}" has been added with ${reminderSummary.includes('reminders') ? reminderSummary : `a reminder (${reminderSummary})`}.`
              : `"${goalTitle}" has been added to your goals.`;

          showNotification({
            title: permissionDenied ? 'Goal Created (Reminders Off)' : 'Goal Created!',
            message,
            variant: permissionDenied ? 'warning' : 'success',
            icon: permissionDenied ? 'notifications-off-outline' : 'rocket',
            actions: [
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
