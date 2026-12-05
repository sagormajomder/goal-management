import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalForm } from '../../../components/GoalForm';
import { Theme } from '../../../components/Theme';
import { useGoals } from '../../../context/GoalContext';
import { useNotification } from '../../../context/NotificationContext';

export default function EditGoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { goals } = useGoals();
  const { showToast } = useNotification();

  const goal = goals.find((g) => g.id === id);

  if (!goal) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons
          name="alert-circle-outline"
          size={48}
          color={Theme.colors.danger}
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
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backArrow,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={Theme.colors.text} />
          <Text style={styles.navBackText}>Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Edit Goal
        </Text>
        <View style={styles.navRightSpacer} />
      </View>

      <GoalForm
        mode="edit"
        initialGoal={goal}
        bottomPadding={Math.max(insets.bottom + 24, 40)}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    backgroundColor: Theme.colors.background,
  },
  backArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 68,
  },
  navBackText: {
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
  },
  navTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    textAlign: 'center',
    flex: 1,
  },
  navRightSpacer: {
    width: 68,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: Theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: Theme.fonts.size.lg,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.bold,
    marginTop: 12,
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: Theme.colors.secondary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: Theme.radius.md,
  },
  backButtonText: {
    color: '#000',
    fontWeight: Theme.fonts.weight.bold,
    fontSize: Theme.fonts.size.md,
  },
});
