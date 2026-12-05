import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';
import { CircularProgress } from '../../components/CircularProgress';
import { formatReminderCompact } from '../../utils/reminderFormatting';

export default function DashboardScreen() {
  const { goals, currentStreak, longestStreak, toggleComplete } = useGoals();
  const router = useRouter();

  const totalGoals = goals.length;
  const completedGoals = goals.filter((g) => g.completed).length;
  const pendingGoals = totalGoals - completedGoals;
  
  const completionRate = totalGoals > 0 ? completedGoals / totalGoals : 0;
  const percentage = Math.round(completionRate * 100);

  // Get local date YYYY-MM-DD
  const getLocalDateString = (date: Date) => {
    const offset = date.getTimezoneOffset();
    const localDate = new Date(date.getTime() - (offset * 60 * 1000));
    return localDate.toISOString().split('T')[0];
  };

  // Get unique dates when goals were completed under V2 schema
  const completedDates = new Set<string>();
  goals.forEach(g => {
    if (g.completedDates) {
      g.completedDates.forEach(d => {
        completedDates.add(getLocalDateString(new Date(d)));
      });
    }
  });

  // Generate last 7 days of activity
  const getLast7Days = () => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    return days;
  };

  const last7Days = getLast7Days();

  // Get today's brief focus (top 3 pending goals)
  const todayFocus = goals
    .filter((g) => !g.completed)
    .slice(0, 3);

  // Formatted date header
  const todayDateFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContainer}>
      {/* Welcome Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.dateText}>{todayDateFormatted}</Text>
          <Text style={styles.greetingText}>Keep Moving Forward!</Text>
        </View>
        <Pressable 
          onPress={() => router.push('/all' as any)}
          style={({ pressed }) => [styles.avatarButton, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="person-circle-outline" size={36} color={Theme.colors.secondaryGlow} />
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
                color={currentStreak > 0 ? Theme.colors.streak : Theme.colors.textMuted} 
              />
            </View>
            <View>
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
            const dateStr = getLocalDateString(day);
            const isCompleted = completedDates.has(dateStr);
            const isToday = getLocalDateString(new Date()) === dateStr;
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
                    <Ionicons name="checkmark-sharp" size={12} color="#000" />
                  ) : isToday ? (
                    <View style={styles.todayPulse} />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.streakFooter}>
          <Ionicons name="trophy-outline" size={14} color={Theme.colors.warning} />
          <Text style={styles.longestStreakText}>
            Longest Streak: <Text style={{ fontWeight: Theme.fonts.weight.bold, color: Theme.colors.text }}>{longestStreak} days</Text>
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
              primaryColor={Theme.colors.secondaryGlow}
              backgroundColor={Theme.colors.border}
            >
              <Text style={styles.chartPercentage}>{percentage}%</Text>
              <Text style={styles.chartLabel}>Done</Text>
            </CircularProgress>
          </View>

          {/* Detailed Statistics Grid */}
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: Theme.colors.secondary }]} />
              <View>
                <Text style={styles.statVal}>{totalGoals}</Text>
                <Text style={styles.statName}>Total Goals</Text>
              </View>
            </View>

            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: Theme.colors.success }]} />
              <View>
                <Text style={styles.statVal}>{completedGoals}</Text>
                <Text style={styles.statName}>Completed</Text>
              </View>
            </View>

            <View style={styles.statBox}>
              <View style={[styles.statDot, { backgroundColor: Theme.colors.warning }]} />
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
            const priorityColor = Theme.colors.priority[goal.priority];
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
                        <Text style={styles.recurringLabelMini}>🔄 Recurring</Text>
                      )}
                    </View>
                    {goal.description ? (
                      <Text style={styles.focusItemDesc} numberOfLines={1}>
                        {goal.description}
                      </Text>
                    ) : null}
                    {goal.reminder?.enabled ? (
                      <View style={styles.focusReminderRow}>
                        <Ionicons
                          name="notifications-outline"
                          size={11}
                          color={Theme.colors.primaryGlow}
                        />
                        <Text style={styles.focusReminderText} numberOfLines={1}>
                          {formatReminderCompact(goal.reminder)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
                
                <Pressable 
                  onPress={() => toggleComplete(goal.id)}
                  style={({ pressed }) => [styles.focusCheckCircle, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="square-outline" size={22} color={Theme.colors.textMuted} />
                </Pressable>
              </View>
            );
          })
        ) : (
          <View style={styles.emptyFocusCard}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color={Theme.colors.success} />
            <Text style={styles.emptyFocusTitle}>All Caught Up!</Text>
            <Text style={styles.emptyFocusSubtitle}>
              {totalGoals === 0 
                ? 'Create a goal to begin tracking your achievements.' 
                : 'Awesome job! All goals on your focus list are complete.'}
            </Text>
            <Pressable
              onPress={() => router.push(totalGoals === 0 ? '/add' as any : '/all' as any)}
              style={styles.focusActionButton}
            >
              <Text style={styles.focusActionButtonText}>
                {totalGoals === 0 ? 'Create New Goal' : 'Manage All Goals'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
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
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.medium,
  },
  greetingText: {
    fontSize: Theme.fonts.size.xxl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginTop: 2,
  },
  avatarButton: {
    padding: 4,
  },
  streakCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 20,
    marginBottom: 20,
    ...Theme.shadows.subtle,
  },
  streakHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    paddingBottom: 16,
  },
  streakTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flameCircle: {
    width: 46,
    height: 46,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(255, 107, 0, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 0, 0.2)',
  },
  streakCardTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  streakCardSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  streakCountContainer: {
    alignItems: 'center',
  },
  streakNumber: {
    fontSize: Theme.fonts.size.huge,
    fontWeight: Theme.fonts.weight.black,
    color: Theme.colors.textMuted,
  },
  streakNumberActive: {
    color: Theme.colors.streak,
    textShadowColor: Theme.colors.streakGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  streakDaysLabel: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
    letterSpacing: 1,
  },
  weekContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  dayCol: {
    alignItems: 'center',
    gap: 8,
  },
  dayLabel: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textMuted,
    fontWeight: Theme.fonts.weight.medium,
  },
  dayLabelToday: {
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.bold,
  },
  dayIndicator: {
    width: 28,
    height: 28,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(30, 41, 75, 0.4)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayIndicatorCompleted: {
    backgroundColor: Theme.colors.streak,
    borderColor: Theme.colors.streakGlow,
    ...Theme.shadows.glowFlame,
  },
  dayIndicatorToday: {
    borderColor: Theme.colors.secondaryGlow,
  },
  todayPulse: {
    width: 8,
    height: 8,
    borderRadius: Theme.radius.round,
    backgroundColor: Theme.colors.secondaryGlow,
  },
  streakFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(30, 41, 75, 0.4)',
  },
  longestStreakText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
  },
  statsCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 20,
    marginBottom: 20,
    ...Theme.shadows.subtle,
  },
  cardSectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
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
    fontSize: Theme.fonts.size.xl,
    fontWeight: Theme.fonts.weight.black,
    color: Theme.colors.text,
  },
  chartLabel: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.medium,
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
    borderRadius: Theme.radius.round,
  },
  statVal: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  statName: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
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
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.semibold,
  },
  focusItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 14,
    marginBottom: 10,
    ...Theme.shadows.subtle,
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
    borderRadius: Theme.radius.sm,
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
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.semibold,
    backgroundColor: `${Theme.colors.secondary}15`,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: Theme.radius.sm,
  },
  focusItemTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
    flex: 1,
  },
  focusItemDesc: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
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
    color: Theme.colors.primaryGlow,
    fontWeight: Theme.fonts.weight.medium,
  },
  focusCheckCircle: {
    padding: 4,
  },
  emptyFocusCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFocusTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginTop: 12,
    marginBottom: 6,
  },
  emptyFocusSubtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
    paddingHorizontal: 16,
  },
  focusActionButton: {
    backgroundColor: `${Theme.colors.secondary}15`,
    borderColor: Theme.colors.secondary,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Theme.radius.md,
  },
  focusActionButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.secondaryGlow,
  },
});
