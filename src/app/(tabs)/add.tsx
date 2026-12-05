import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GoalForm } from '../../components/GoalForm';
import { Theme } from '../../components/Theme';
import { useNotification } from '../../context/NotificationContext';

export default function AddGoalScreen() {
  const router = useRouter();
  const { showNotification } = useNotification();

  return (
    <View style={styles.container}>
      <GoalForm
        mode="add"
        onSuccess={({ goalTitle, reminderSummary, permissionDenied }) => {
          const message = permissionDenied
            ? `"${goalTitle}" was created, but notification permission is disabled. Enable notifications in device settings to receive reminders.`
            : reminderSummary
              ? `"${goalTitle}" has been added with a reminder (${reminderSummary}).`
              : `"${goalTitle}" has been added to your goals.`;

          showNotification({
            title: permissionDenied ? 'Goal Created (Alerts Off)' : 'Goal Created!',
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
});
