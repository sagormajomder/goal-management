import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppTheme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';
import { useTheme } from '../../context/ThemeContext';
import { CircularProgress } from '../../components/CircularProgress';
import { collectCompletedDateKeys, toLocalDateKey } from '../../utils/dateUtils';
import {
  formatRemindersBadgeSummary,
  isReminderExpired,
  normalizeGoalReminders,
} from '../../utils/reminderFormatting';
import {
  computeGoalRepeatStats,
  formatRepeatCompact,
} from '../../utils/repeatSchedule';

const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

export default function DashboardScreen() {
  const { goals, currentStreak, longestStreak, weekendDays, currentDateKey, toggleComplete } = useGoals();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();

  const todayStr = currentDateKey;

  const repeatStatsByGoalId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeGoalRepeatStats>>();
    for (const goal of goals) {
      if (goal.isRecurring) {
        map.set(goal.id, computeGoalRepeatStats(goal, todayStr));
      }
    }
    return map;
  }, [goals, todayStr]);

  // Dashboard counts one-time goals + Repeat goals active/scheduled today
  const activeTodayGoals = useMemo(
    () =>
      goals.filter((g) => {
        if (!g.isRecurring) return true;
        return Boolean(repeatStatsByGoalId.get(g.id)?.isActiveToday);
      }),
    [goals, repeatStatsByGoalId],
  );

  const totalGoals = activeTodayGoals.length;
  const completedGoals = activeTodayGoals.filter((g) => g.completed).length;
  const pendingGoals = totalGoals - completedGoals;
  
  const completionRate = totalGoals > 0 ? completedGoals / totalGoals : 0;
  const percentage = Math.round(completionRate * 100);

  // Get unique dates when goals were completed under V2 schema
  const completedDates = useMemo(
    () => collectCompletedDateKeys(goals),
    [goals],
  );

  // Generate last 7 days of activity
  const last7Days = useMemo(() => {
    const days: Date[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    return days;
  }, [goals, todayStr]);

  // Get today's brief focus (top 3 highest-priority pending goals active today)
  const todayFocus = useMemo(
    () =>
      activeTodayGoals
        .filter((g) => !g.completed)
        .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority])
        .slice(0, 3),
    [activeTodayGoals],
  );

  // Formatted date header
  const todayDateFormatted = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    [todayStr],
  );

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContainer}>
      {/* Welcome Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.dateText}>{todayDateFormatted}</Text>
          <Text style={styles.greetingText}>Keep Moving Forward!</Text>
        </View>
        <Pressable 
          onPress={() => router.push('/settings' as any)}
          accessibilityLabel="Open Settings"
          hitSlop={6}
          style={({ pressed }) => [styles.avatarButton, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="settings-outline" size={26} color={theme.colors.primaryGlow} />
        </Pressable>
      </View>

      {/* Gamified Streak Card */}
      <View style={styles.streakCard}>
        <View style={styles.streakHeader}>
          <View style={styles.streakTitleContainer}>
            <View style={styles.flameCircle}>
              <Ionicons 
                name="flame" 
                size={28} 
                color={currentStreak > 0 ? theme.colors.streak : theme.colors.textMuted} 
              />
            </View>
            <View style={styles.streakTitleTextWrap}>
              <Text style={styles.streakCardTitle}>Daily Streak</Text>
              <Text style={styles.streakCardSubtitle}>Complete goals daily to build your flame</Text>
            </View>
          </View>
          <View style={styles.streakCountContainer}>
            <Text style={[styles.streakNumber, currentStreak > 0 && styles.streakNumberActive]}>
              {currentStreak}
            </Text>
            <Text style={styles.streakDaysLabel}>DAYS</Text>
          </View>
        </View>

        {/* 7-Day Activity Tracker */}
        <View style={styles.weekContainer}>
          {last7Days.map((day, index) => {
            const dateStr = toLocalDateKey(day);
            const isCompleted = completedDates.has(dateStr);
            const isToday = todayStr === dateStr;
            const dayLabel = day.toLocaleDateString(undefined, { weekday: 'narrow' });

            return (
              <View key={index} style={styles.dayCol}>
                <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>
                  {dayLabel}
                </Text>
                <View 
                  style={[
                    styles.dayIndicator,
                    isCompleted && styles.dayIndicatorCompleted,
                    isToday && !isCompleted && styles.dayIndicatorToday,
                  ]}
                >
                  {isCompleted ? (
                    <Ionicons name="checkmark-sharp" size={12} color={theme.colors.onPrimary} />
                  ) : isToday ? (
                    <View style={styles.todayPulse} />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.streakFooter}>
          <Ionicons name="trophy-outline" size={14} color={theme.colors.warning} />
          <Text style={styles.longestStreakText}>
            Longest Streak: <Text style={{ fontWeight: theme.fonts.weight.bold, color: theme.colors.text }}>{longestStreak} days</Text>
          </Text>
        </View>
      </View>

      {/* Statistics Cards & Progress Ring */}
      <View style={styles.statsCard}>
        <Text style={styles.cardSectionTitle}>Analytics</Text>
        
        <View style={styles.statsRow}>
          {/* Circular Chart */}
          <View style={styles.chartContainer}>
            <CircularProgress
              size={120}
              strokeWidth={12}
              progress={completionRate}
              primaryColor={theme.colors.primaryGlow}
              backgroundColor={theme.colors.border}
            >
              <Text style={styles.chartPercentage}>{percentage}%</Text>
              <Text style={styles.chartLabel}>Done</Text>
            </CircularProgress>
          </View>

          {/* Detailed Statistics Grid */}
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: theme.colors.primaryGlow }]} />
              <View>
                <Text style={styles.statVal}>{totalGoals}</Text>
                <Text style={styles.statName}>Total Goals</Text>
              </View>
            </View>

            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: theme.colors.successGlow }]} />
              <View>
                <Text style={styles.statVal}>{completedGoals}</Text>
                <Text style={styles.statName}>Completed</Text>
              </View>
            </View>

            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: theme.colors.warning }]} />
              <View>
                <Text style={styles.statVal}>{pendingGoals}</Text>
                <Text style={styles.statName}>Pending</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* Focus Area (Today's top pending goals) */}
      <View style={styles.focusSection}>
        <View style={styles.sectionHeader}>
          <Text style={styles.cardSectionTitle}>Focus Board</Text>
          <Pressable onPress={() => router.push('/all' as any)}>
            <Text style={styles.viewAllLink}>View All</Text>
          </Pressable>
        </View>

        {todayFocus.length > 0 ? (
          todayFocus.map((goal) => {
            const priorityColor = theme.colors.priority[goal.priority];
            return (
              <View
                key={goal.id}
                style={styles.focusItem}
              >
                <Pressable
                  onPress={() => router.push(`/goal/${goal.id}` as any)}
                  style={({ pressed }) => [
                    styles.focusItemLeft,
                    pressed && { opacity: 0.7 }
                  ]}
                >
                  <View style={[styles.priorityLine, { backgroundColor: priorityColor }]} />
                  <View style={styles.focusItemTextContainer}>
                    <View style={styles.focusTitleRow}>
                      <Text style={styles.focusItemTitle} numberOfLines={1}>
                        {goal.title}
                      </Text>
                      {goal.isRecurring && (
                        <Text style={styles.recurringLabelMini}>
                          🔄{' '}
                          {(() => {
                            const stats = repeatStatsByGoalId.get(goal.id);
                            return stats
                              ? formatRepeatCompact(stats.config, weekendDays)
                              : 'Repeat';
                          })()}
                        </Text>
                      )}
                    </View>
                    {goal.description ? (
                      <Text style={styles.focusItemDesc} numberOfLines={1}>
                        {goal.description}
                      </Text>
                    ) : null}
                    {(() => {
                      const goalReminders = normalizeGoalReminders(goal);
                      if (goalReminders.length === 0) return null;
                      const allExpired = goalReminders.every(
                        (r) => !r.matchRepeatSchedule && isReminderExpired(r),
                      );
                      return (
                        <View style={styles.focusReminderRow}>
                          <Ionicons
                            name="notifications-outline"
                            size={11}
                            color={
                              allExpired
                                ? theme.colors.textMuted
                                : theme.colors.primaryGlow
                            }
                          />
                          <Text
                            style={[
                              styles.focusReminderText,
                              allExpired && styles.focusReminderTextMuted,
                            ]}
                            numberOfLines={1}
                          >
                            {formatRemindersBadgeSummary(
                              goalReminders,
                              new Date(),
                              repeatStatsByGoalId.get(goal.id)?.config,
                              weekendDays,
                            )}
                          </Text>
                        </View>
                      );
                    })()}
                  </View>
                </Pressable>
                
                <Pressable 
                  onPress={() => toggleComplete(goal.id)}
                  style={({ pressed }) => [styles.focusCheckCircle, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="square-outline" size={22} color={theme.colors.textMuted} />
                </Pressable>
              </View>
            );
          })
        ) : (
          <View style={styles.emptyFocusCard}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color={theme.colors.success} />
            <Text style={styles.emptyFocusTitle}>All Caught Up!</Text>
            <Text style={styles.emptyFocusSubtitle}>
              {goals.length === 0
                ? 'Create a goal to begin tracking your achievements.'
                : totalGoals === 0
                  ? 'No goals are scheduled for today. Check All Goals to manage your repeat schedules.'
                  : 'Awesome job! All goals scheduled for today are complete.'}
            </Text>
            <Pressable
              onPress={() => router.push(goals.length === 0 ? '/add' as any : '/all' as any)}
              style={styles.focusActionButton}
            >
              <Text style={styles.focusActionButtonText}>
                {goals.length === 0 ? 'Create New Goal' : 'Manage All Goals'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  dateText: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.medium,
  },
  greetingText: {
    fontSize: theme.fonts.size.xxl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginTop: 2,
  },
  avatarButton: {
    padding: 4,
  },
  streakCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    marginBottom: 20,
    ...theme.shadows.subtle,
  },
  streakHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 16,
  },
  streakTitleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streakTitleTextWrap: {
    flex: 1,
  },
  flameCircle: {
    width: 46,
    height: 46,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.streak}18`,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: `${theme.colors.streak}38`,
  },
  streakCardTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  streakCardSubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  streakCountContainer: {
    flexShrink: 0,
    minWidth: 44,
    alignItems: 'center',
  },
  streakNumber: {
    fontSize: theme.fonts.size.huge,
    fontWeight: theme.fonts.weight.black,
    color: theme.colors.textMuted,
    lineHeight: 40,
  },
  streakNumberActive: {
    color: theme.colors.streak,
    textShadowColor: theme.colors.streakGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  streakDaysLabel: {
    fontSize: 9,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
    letterSpacing: 1,
  },
  weekContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  dayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  dayLabel: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.medium,
  },
  dayLabelToday: {
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.bold,
  },
  dayIndicator: {
    width: 28,
    height: 28,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayIndicatorCompleted: {
    backgroundColor: theme.colors.streak,
    borderColor: theme.colors.streakGlow,
    ...theme.shadows.glowFlame,
  },
  dayIndicatorToday: {
    borderColor: theme.colors.primaryGlow,
  },
  todayPulse: {
    width: 8,
    height: 8,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.primaryGlow,
  },
  streakFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  longestStreakText: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
  },
  statsCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    marginBottom: 20,
    ...theme.shadows.subtle,
  },
  cardSectionTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  chartContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartPercentage: {
    fontSize: theme.fonts.size.xl,
    fontWeight: theme.fonts.weight.black,
    color: theme.colors.text,
  },
  chartLabel: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.medium,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  statsGrid: {
    flex: 1.2,
    gap: 12,
  },
  statBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statDot: {
    width: 8,
    height: 8,
    borderRadius: theme.radius.round,
  },
  statVal: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  statName: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  focusSection: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllLink: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.semibold,
  },
  focusItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    marginBottom: 10,
    ...theme.shadows.subtle,
  },
  focusItemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  priorityLine: {
    width: 3,
    height: 24,
    borderRadius: theme.radius.sm,
  },
  focusItemTextContainer: {
    flex: 1,
  },
  focusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recurringLabelMini: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.semibold,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: theme.radius.sm,
  },
  focusItemTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.text,
    flex: 1,
  },
  focusItemDesc: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  focusReminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  focusReminderText: {
    fontSize: 11,
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.medium,
  },
  focusReminderTextMuted: {
    color: theme.colors.textMuted,
  },
  focusCheckCircle: {
    padding: 4,
  },
  emptyFocusCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFocusTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginTop: 12,
    marginBottom: 6,
  },
  emptyFocusSubtitle: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
    paddingHorizontal: 16,
  },
  focusActionButton: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    ...theme.shadows.glowIndigo,
  },
  focusActionButtonText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.onPrimary,
  },
});
