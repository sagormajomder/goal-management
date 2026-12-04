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
        onSuccess={({ goalTitle }) => {
          showNotification({
            title: 'Goal Created!',
            message: `"${goalTitle}" has been added to your goals.`,
            variant: 'success',
            icon: 'rocket',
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
