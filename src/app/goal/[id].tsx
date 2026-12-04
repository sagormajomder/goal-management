import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Theme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';
import { ensureVisibleOnDark } from '../../utils/categoryAppearance';

export default function GoalDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    goals,
    categories,
    logRecurringCompletion,
    deleteRecurringCompletion,
  } = useGoals();

  // Find goal
  const goal = goals.find(g => g.id === id);

  if (!goal) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons
          name='alert-circle-outline'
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

  // Find category
  const category = categories.find(c => c.id === goal.category) || {
    id: 'unknown',
    label: 'Other',
    icon: 'ellipsis-horizontal-outline',
    iconType: 'ionicon' as const,
    color: Theme.colors.textMuted,
  };
  const visibleCategoryColor = ensureVisibleOnDark(category.color);

  const priorityColor = Theme.colors.priority[goal.priority];
  const completedDates = goal.completedDates || [];

  // Statistics Calculations
  const now = new Date();
  const oneDayMs = 24 * 60 * 60 * 1000;

  // 1. Weekly Completions (Last 7 Days)
  const weeklyCount = completedDates.filter(dateStr => {
    const d = new Date(dateStr);
    return now.getTime() - d.getTime() <= 7 * oneDayMs;
  }).length;

  // 2. Monthly Completions (Last 30 Days)
  const monthlyCount = completedDates.filter(dateStr => {
    const d = new Date(dateStr);
    return now.getTime() - d.getTime() <= 30 * oneDayMs;
  }).length;

  // 3. Yearly Completions (Last 365 Days)
  const yearlyCount = completedDates.filter(dateStr => {
    const d = new Date(dateStr);
    return now.getTime() - d.getTime() <= 365 * oneDayMs;
  }).length;

  const totalCompletions = completedDates.length;

  // Formatted Creation Date
  const createdDateFormatted = new Date(goal.createdAt).toLocaleDateString(
    undefined,
    {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    },
  );

  const handleLogCompletion = async () => {
    try {
      await logRecurringCompletion(goal.id);
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Failed to log completion.');
    }
  };

  const handleDeleteLog = (index: number, dateStr: string) => {
    const dateFormatted = new Date(dateStr).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    Alert.alert(
      'Remove Completion Log',
      `Delete completion recorded on ${dateFormatted}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteRecurringCompletion(goal.id, index);
            } catch (err) {
              console.error(err);
              Alert.alert('Error', 'Failed to delete completion.');
            }
          },
        },
      ],
    );
  };

  // Sort history newest to oldest for presentation
  const sortedHistory = [...completedDates]
    .map((dateStr, originalIndex) => ({ dateStr, originalIndex }))
    .sort(
      (a, b) => new Date(b.dateStr).getTime() - new Date(a.dateStr).getTime(),
    );

  return (
    <View style={styles.container}>
      {/* Custom Navigation Bar */}
      <View style={[styles.navBar, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backArrow,
            pressed && { opacity: 0.7 },
          ]}>
          <Ionicons name='chevron-back' size={24} color={Theme.colors.text} />
          <Text style={styles.navBackText}>Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Goal Details
        </Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: Math.max(insets.bottom + 24, 40) },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Core Metadata Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.cardHeader}>
            <View
              style={[
                styles.categoryBadge,
                {
                  backgroundColor: `${visibleCategoryColor}15`,
                  borderColor: visibleCategoryColor,
                },
              ]}>
              <CategoryIcon
                icon={category.icon}
                iconType={category.iconType}
                size={14}
                color={visibleCategoryColor}
              />
              <Text
                style={[styles.categoryBadgeText, { color: visibleCategoryColor }]}>
                {category.label}
              </Text>
            </View>

            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.priorityBadge,
                  {
                    backgroundColor: `${priorityColor}15`,
                    borderColor: priorityColor,
                  },
                ]}>
                <Text
                  style={[styles.priorityBadgeText, { color: priorityColor }]}>
                  {goal.priority.toUpperCase()}
                </Text>
              </View>

              {goal.isRecurring && (
                <View style={styles.recurringBadge}>
                  <Ionicons
                    name='repeat'
                    size={12}
                    color={Theme.colors.secondaryGlow}
                  />
                  <Text style={styles.recurringBadgeText}>RECURRING</Text>
                </View>
              )}
            </View>
          </View>

          <Text style={styles.goalTitle}>{goal.title}</Text>

          {goal.description ? (
            <Text style={styles.goalDesc}>{goal.description}</Text>
          ) : (
            <Text style={styles.goalDescMuted}>No description provided.</Text>
          )}

          <View style={styles.cardDivider} />

          <Text style={styles.creationDate}>
            Created on {createdDateFormatted}
          </Text>
        </View>

        {/* Analytics Section */}
        <Text style={styles.sectionTitle}>Completions Analytics</Text>

        <View style={styles.statsGrid}>
          {/* Total Box */}
          <View style={[styles.statBox, styles.statBoxTotal]}>
            <Text style={styles.statBoxNumber}>{totalCompletions}</Text>
            <Text style={styles.statBoxLabel}>All-Time Done</Text>
          </View>

          {/* Segmented Counts */}
          <View style={styles.segmentsColumn}>
            <View style={styles.segmentCard}>
              <Text style={styles.segmentLabel}>Last 7 Days (Week)</Text>
              <View style={styles.segmentRight}>
                <Text style={styles.segmentCount}>{weeklyCount}</Text>
                <Text style={styles.segmentTimes}>times</Text>
              </View>
            </View>

            <View style={styles.segmentCard}>
              <Text style={styles.segmentLabel}>Last 30 Days (Month)</Text>
              <View style={styles.segmentRight}>
                <Text style={styles.segmentCount}>{monthlyCount}</Text>
                <Text style={styles.segmentTimes}>times</Text>
              </View>
            </View>

            <View style={styles.segmentCard}>
              <Text style={styles.segmentLabel}>Last 365 Days (Year)</Text>
              <View style={styles.segmentRight}>
                <Text style={styles.segmentCount}>{yearlyCount}</Text>
                <Text style={styles.segmentTimes}>times</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Action Button: Log Completion (Only for recurring, or general logging) */}
        {goal.isRecurring && !goal.completed && (
          <Pressable
            onPress={handleLogCompletion}
            style={({ pressed }) => [
              styles.logButton,
              pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
            ]}>
            <Ionicons name='checkmark-done' size={20} color='#000' />
            <Text style={styles.logButtonText}>Log Another Completion</Text>
          </Pressable>
        )}

        {/* History Log Section */}
        <Text style={styles.sectionTitle}>Completion Logs</Text>
        <View style={styles.historyCard}>
          {sortedHistory.length > 0 ? (
            sortedHistory.map((item, index) => {
              const d = new Date(item.dateStr);
              const datePart = d.toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });
              const timePart = d.toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <View
                  key={index}
                  style={[
                    styles.historyItem,
                    index === sortedHistory.length - 1 &&
                      styles.historyItemLast,
                  ]}>
                  <View style={styles.historyLeft}>
                    <View style={styles.historyDot} />
                    <View>
                      <Text style={styles.historyDate}>{datePart}</Text>
                      <Text style={styles.historyTime}>{timePart}</Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() =>
                      handleDeleteLog(item.originalIndex, item.dateStr)
                    }
                    style={({ pressed }) => [
                      styles.historyDeleteButton,
                      pressed && { opacity: 0.5 },
                    ]}>
                    <Ionicons
                      name='trash-outline'
                      size={16}
                      color={Theme.colors.danger}
                    />
                  </Pressable>
                </View>
              );
            })
          ) : (
            <View style={styles.emptyHistory}>
              <Ionicons
                name='calendar-outline'
                size={32}
                color={Theme.colors.textMuted}
              />
              <Text style={styles.emptyHistoryText}>
                No completions recorded yet.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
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
    width: 60,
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
  scrollContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  infoCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 20,
    marginBottom: 24,
    ...Theme.shadows.subtle,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  categoryBadgeText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityBadge: {
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    justifyContent: 'center',
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
  },
  recurringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(6, 182, 212, 0.1)',
    borderColor: 'rgba(6, 182, 212, 0.3)',
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  recurringBadgeText: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.black,
    color: Theme.colors.secondaryGlow,
  },
  goalTitle: {
    fontSize: Theme.fonts.size.xxl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    lineHeight: 28,
    marginBottom: 8,
  },
  goalDesc: {
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.textSecondary,
    lineHeight: 22,
    marginBottom: 16,
  },
  goalDescMuted: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textMuted,
    fontStyle: 'italic',
    marginBottom: 16,
  },
  cardDivider: {
    height: 1,
    backgroundColor: Theme.colors.border,
    marginBottom: 12,
  },
  creationDate: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textMuted,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 14,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statBox: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...Theme.shadows.subtle,
  },
  statBoxTotal: {
    width: '35%',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  statBoxNumber: {
    fontSize: Theme.fonts.size.giant,
    fontWeight: Theme.fonts.weight.black,
    color: Theme.colors.primaryGlow,
  },
  statBoxLabel: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  segmentsColumn: {
    flex: 1,
    gap: 8,
  },
  segmentCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  segmentLabel: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
  },
  segmentRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  segmentCount: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  segmentTimes: {
    fontSize: 9,
    color: Theme.colors.textMuted,
  },
  logButton: {
    backgroundColor: Theme.colors.secondary,
    borderRadius: Theme.radius.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 28,
    ...Theme.shadows.glowCyan,
  },
  logButtonText: {
    color: '#000',
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
  historyCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 24,
    ...Theme.shadows.subtle,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  historyItemLast: {
    borderBottomWidth: 0,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: Theme.radius.round,
    backgroundColor: Theme.colors.secondaryGlow,
  },
  historyDate: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  historyTime: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  historyDeleteButton: {
    padding: 6,
  },
  emptyHistory: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyHistoryText: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textMuted,
  },
});
