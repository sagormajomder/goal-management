import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryIcon } from '../../components/CategoryIcon';
import { CompletionBarChart } from '../../components/CompletionBarChart';
import { CompletionCalendar } from '../../components/CompletionCalendar';
import { CompletionInsightsCard } from '../../components/CompletionInsightsCard';
import { GoalNotFoundView } from '../../components/GoalNotFoundView';
import { ReminderPermissionBanner } from '../../components/ReminderPermissionBanner';
import { AppTheme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';
import { useReminderPermissions } from '../../hooks/useReminderPermissions';
import { ensureVisibleOnSurface } from '../../utils/categoryAppearance';
import {
  formatMonthYear,
  formatWeekRange,
  getMonthKey,
  getWeekKey,
  getWeekStart,
  parseValidDate,
  toLocalDateKey,
} from '../../utils/dateUtils';
import {
  formatDateKeyLabel,
  formatReminderSummary,
  formatTime12h,
  getNextReminderDate,
  isReminderExpired,
  normalizeGoalReminders,
} from '../../utils/reminderFormatting';
import {
  computeGoalRepeatStats,
  formatRepeatSummary,
} from '../../utils/repeatSchedule';

type LogViewMode = 'all' | 'week' | 'month';

interface HistoryEntry {
  dateStr: string;
  originalIndex: number;
  date: Date;
}

interface LogGroup {
  key: string;
  title: string;
  subtitle?: string;
  items: HistoryEntry[];
}

export default function GoalDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    goals,
    categories,
    weekendDays,
    toggleComplete,
    setGoalCompletionForDate,
    toggleGoalSkipDate,
    deleteRecurringCompletion,
  } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const {
    notificationPermission,
    missingNotification,
    missingExactAlarm,
    requestingNotification,
    refreshPermissions,
    requestNotificationPermission,
    requestExactAlarmPermission,
  } = useReminderPermissions();

  useFocusEffect(
    useCallback(() => {
      refreshPermissions();
    }, [refreshPermissions]),
  );
  const [logViewMode, setLogViewMode] = useState<LogViewMode>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  const goBackOrHome = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  };

  // Find goal
  const goal = goals.find(g => g.id === id);
  const completedDates = useMemo(
    () => goal?.completedDates ?? [],
    [goal?.completedDates],
  );

  // Sort history newest to oldest for presentation (declared before early return to satisfy Rules of Hooks)
  const sortedHistory = useMemo<HistoryEntry[]>(() => {
    return completedDates
      .map((dateStr, originalIndex) => ({
        dateStr,
        originalIndex,
        date: parseValidDate(dateStr),
      }))
      .filter((item): item is HistoryEntry => item.date !== null)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [completedDates]);

  const groupedLogs = useMemo<LogGroup[]>(() => {
    if (logViewMode === 'all') return [];

    const now = new Date();
    const currentWeekKey = getWeekKey(now);
    const lastWeekDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 7,
    );
    const lastWeekKey = getWeekKey(lastWeekDate);
    const currentMonthKey = getMonthKey(now.getFullYear(), now.getMonth());

    const groupsMap = new Map<string, LogGroup>();

    for (const entry of sortedHistory) {
      if (logViewMode === 'week') {
        const weekStart = getWeekStart(entry.date);
        const key = getWeekKey(entry.date);
        const existing = groupsMap.get(key);
        if (existing) {
          existing.items.push(entry);
        } else {
          const rangeText = formatWeekRange(weekStart);
          const isCurrent = key === currentWeekKey;
          const isLast = key === lastWeekKey;
          groupsMap.set(key, {
            key,
            title: isCurrent
              ? 'This Week'
              : isLast
                ? 'Last Week'
                : rangeText,
            subtitle: isCurrent || isLast ? rangeText : undefined,
            items: [entry],
          });
        }
      } else {
        const year = entry.date.getFullYear();
        const month = entry.date.getMonth();
        const key = getMonthKey(year, month);
        const existing = groupsMap.get(key);
        if (existing) {
          existing.items.push(entry);
        } else {
          groupsMap.set(key, {
            key,
            title: formatMonthYear(year, month),
            subtitle: key === currentMonthKey ? 'Current Month' : undefined,
            items: [entry],
          });
        }
      }
    }

    return Array.from(groupsMap.values());
  }, [sortedHistory, logViewMode]);

  if (!goal) {
    return <GoalNotFoundView onBack={goBackOrHome} />;
  }

  // Find category
  const category = categories.find(c => c.id === goal.category) || {
    id: 'unknown',
    label: 'Other',
    icon: 'ellipsis-horizontal-outline',
    iconType: 'ionicon' as const,
    color: theme.colors.textMuted,
  };
  const visibleCategoryColor = ensureVisibleOnSurface(category.color, isDark);

  const priorityColor = theme.colors.priority[goal.priority];
  const hasRecurringView = Boolean(
    goal.isRecurring || goal.hasRecurringHistory || completedDates.length > 1,
  );

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const repeatStats = goal.isRecurring
    ? computeGoalRepeatStats(goal, todayKey)
    : null;

  // Statistics Calculations
  const nowMs = now.getTime();
  const oneDayMs = 24 * 60 * 60 * 1000;

  let weeklyCount = 0;
  let monthlyCount = 0;
  let yearlyCount = 0;
  for (const dateStr of completedDates) {
    const parsed = parseValidDate(dateStr);
    if (!parsed) continue;
    const ageMs = nowMs - parsed.getTime();
    if (ageMs >= 0 && ageMs <= 7 * oneDayMs) weeklyCount++;
    if (ageMs >= 0 && ageMs <= 30 * oneDayMs) monthlyCount++;
    if (ageMs >= 0 && ageMs <= 365 * oneDayMs) yearlyCount++;
  }

  const totalCompletions = completedDates.length;

  // Formatted Creation Date
  const parsedCreatedAt = parseValidDate(goal.createdAt);
  const createdDateFormatted = parsedCreatedAt
    ? parsedCreatedAt.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Unknown date';

  const handleToggleComplete = async () => {
    try {
      await toggleComplete(goal.id);
    } catch (err) {
      console.error(err);
      showNotification({
        title: 'Error',
        message: 'Failed to update goal status.',
        variant: 'error',
      });
    }
  };

  const handleToggleDateCompletion = async (
    dateKey: string,
    nextCompleted: boolean,
  ) => {
    try {
      await setGoalCompletionForDate(goal.id, dateKey, nextCompleted);
      const label = formatDateKeyLabel(dateKey, now);
      showToast({
        title: nextCompleted ? 'Day Marked Completed' : 'Completion Removed',
        message: nextCompleted
          ? `Logged completion for ${label}.`
          : `Removed completion for ${label}.`,
        variant: nextCompleted ? 'success' : 'info',
        icon: nextCompleted ? 'checkmark-circle-outline' : 'arrow-undo-outline',
      });
    } catch (err) {
      console.error(err);
      showNotification({
        title: 'Error',
        message: 'Failed to update completion date.',
        variant: 'error',
      });
    }
  };

  const handleToggleDateSkip = async (dateKey: string) => {
    const wasSkipped = Boolean(goal.skippedDates?.includes(dateKey));
    try {
      await toggleGoalSkipDate(goal.id, dateKey);
      const label = formatDateKeyLabel(dateKey, now);
      showToast({
        title: wasSkipped ? 'Day Unskipped' : 'Day Skipped',
        message: wasSkipped
          ? `${label} restored to scheduled occurrences.`
          : `${label} marked as a rest/skip day (streak preserved).`,
        variant: 'info',
        icon: 'pause-circle-outline',
      });
    } catch (err) {
      console.error(err);
      showNotification({
        title: 'Error',
        message: 'Failed to update skip status.',
        variant: 'error',
      });
    }
  };

  const handleDeleteLog = (index: number, dateStr: string) => {
    const dateFormatted = new Date(dateStr).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    showNotification({
      title: 'Remove Completion Log',
      message: `Delete completion recorded on ${dateFormatted}?`,
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteRecurringCompletion(goal.id, index);
            } catch (err) {
              console.error(err);
              showNotification({
                title: 'Error',
                message: 'Failed to delete completion.',
                variant: 'error',
              });
            }
          },
        },
      ],
    });
  };

  const toggleGroupCollapsed = (groupKey: string) => {
    setCollapsedGroups(prev => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const renderHistoryRow = (item: HistoryEntry, isLast: boolean) => {
    const datePart = item.date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const timePart = item.date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });

    return (
      <View
        key={`${item.originalIndex}-${item.dateStr}`}
        style={[styles.historyItem, isLast && styles.historyItemLast]}>
        <View style={styles.historyLeft}>
          <View style={styles.historyDot} />
          <View>
            <Text style={styles.historyDate}>{datePart}</Text>
            <Text style={styles.historyTime}>{timePart}</Text>
          </View>
        </View>

        <Pressable
          onPress={() => handleDeleteLog(item.originalIndex, item.dateStr)}
          style={({ pressed }) => [
            styles.historyDeleteButton,
            pressed && { opacity: 0.5 },
          ]}>
          <Ionicons
            name='trash-outline'
            size={16}
            color={theme.colors.danger}
          />
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Custom Navigation Bar */}
      <View style={[styles.navBar, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={goBackOrHome}
          style={({ pressed }) => [
            styles.backArrow,
            pressed && { opacity: 0.7 },
          ]}>
          <Ionicons name='chevron-back' size={24} color={theme.colors.text} />
          <Text style={styles.navBackText}>Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Goal Details
        </Text>
        <Pressable
          onPress={() => router.push(`/goal/edit/${goal.id}` as any)}
          hitSlop={8}
          style={({ pressed }) => [
            styles.navEditButton,
            pressed && { opacity: 0.7 },
          ]}>
          <Ionicons
            name='create-outline'
            size={20}
            color={theme.colors.primaryGlow}
          />
          <Text style={styles.navEditText}>Edit</Text>
        </Pressable>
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
                    color={theme.colors.secondaryGlow}
                  />
                  <Text style={styles.recurringBadgeText}>REPEAT</Text>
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

          {goal.isRecurring && repeatStats && (
            <View style={styles.repeatInfoStrip}>
              <View style={styles.repeatInfoLeft}>
                <Ionicons
                  name='repeat'
                  size={15}
                  color={theme.colors.secondaryGlow}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.repeatInfoSummary}>
                    {formatRepeatSummary(repeatStats.config, weekendDays)}
                  </Text>
                  <Text style={styles.repeatInfoSub}>
                    {repeatStats.hasEnded
                      ? repeatStats.completionTargetCount !== null
                        ? `Target reached (${repeatStats.completionsTowardTarget}/${repeatStats.completionTargetCount} completions)`
                        : repeatStats.effectiveEndDateKey
                          ? `Ended on ${formatDateKeyLabel(repeatStats.effectiveEndDateKey, now)}`
                          : 'Repeat schedule ended'
                      : repeatStats.isBeforeStart
                        ? `Starts ${formatDateKeyLabel(repeatStats.config.startDateKey, now)}`
                        : repeatStats.completionTargetCount !== null
                          ? `Progress: ${repeatStats.completionsTowardTarget}/${repeatStats.completionTargetCount} completions${
                              repeatStats.nextScheduledDateKey
                                ? ` • Next: ${formatDateKeyLabel(repeatStats.nextScheduledDateKey, now)}`
                                : ''
                            }`
                          : repeatStats.nextScheduledDateKey
                            ? `Next: ${formatDateKeyLabel(repeatStats.nextScheduledDateKey, now)}`
                            : goal.completed
                              ? 'Final occurrence completed'
                              : 'Active'}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => router.push(`/goal/edit/${goal.id}` as any)}
                hitSlop={6}
              >
                <Text style={styles.repeatInfoEdit}>Edit</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.cardDivider} />

          <Text style={styles.creationDate}>
            Created on {createdDateFormatted}
          </Text>
        </View>

        {/* Completion Status Card (Shown above analytics for all goals) */}
        {(() => {
          const todayEntry = sortedHistory.find(
            item => toLocalDateKey(item.date) === todayKey,
          );
          const isEnded = Boolean(goal.isRecurring && repeatStats?.hasEnded);
          const isOffDayToday = Boolean(
            goal.isRecurring &&
              repeatStats &&
              !repeatStats.hasEnded &&
              !repeatStats.isScheduledToday &&
              !goal.completed,
          );

          const statusTitle = goal.isRecurring
            ? goal.completed
              ? 'Completed Today'
              : isEnded
                ? 'Repeat Schedule Ended'
                : repeatStats?.isSkippedToday
                  ? 'Skipped Today'
                  : isOffDayToday
                    ? 'Not Scheduled Today'
                    : 'Pending Today'
            : goal.completed
              ? 'Completed'
              : 'Pending';

          const statusSubtitle = goal.isRecurring
            ? goal.completed
              ? todayEntry
                ? `Completed today at ${todayEntry.date.toLocaleTimeString(
                    undefined,
                    {
                      hour: '2-digit',
                      minute: '2-digit',
                    },
                  )}`
                : 'Completed for today.'
              : isEnded
                ? 'This repeat goal has reached its configured end. You can still review or edit past dates below.'
                : repeatStats?.isSkippedToday
                  ? 'Marked as skipped for today. Your goal streak is preserved.'
                  : isOffDayToday
                    ? repeatStats?.nextScheduledDateKey
                      ? `Next scheduled: ${formatDateKeyLabel(repeatStats.nextScheduledDateKey, now)}. You can still log it early if needed.`
                      : 'Not scheduled for today. You can still log it early if needed.'
                    : 'Complete today to log it on your calendar and streak.'
            : goal.completed
              ? sortedHistory[0]
                ? `Completed on ${sortedHistory[0].date.toLocaleString(
                    undefined,
                    {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    },
                  )}`
                : 'This goal has been marked as completed.'
              : hasRecurringView
                ? 'Converted to a one-time goal. Mark it complete when done.'
                : 'This is a one-time goal. Mark it complete when done.';

          const buttonLabel = goal.isRecurring
            ? goal.completed
              ? 'Mark Pending Today'
              : isOffDayToday || isEnded
                ? 'Log Completion Today'
                : 'Complete Today'
            : goal.completed
              ? 'Mark as Pending'
              : 'Mark as Completed';

          return (
            <>
              <Text style={styles.sectionTitle}>Completion Status</Text>
              <View style={styles.statusCard}>
                <View style={styles.statusRow}>
                  <View
                    style={[
                      styles.statusIconWrap,
                      goal.completed
                        ? styles.statusIconDone
                        : styles.statusIconPending,
                    ]}>
                    <Ionicons
                      name={
                        goal.completed ? 'checkmark-circle' : 'time-outline'
                      }
                      size={24}
                      color={
                        goal.completed
                          ? theme.colors.successGlow
                          : theme.colors.warning
                      }
                    />
                  </View>

                  <View style={styles.statusTextWrap}>
                    <Text style={styles.statusTitle}>{statusTitle}</Text>
                    <Text style={styles.statusSubtitle}>{statusSubtitle}</Text>
                  </View>
                </View>

                <Pressable
                  onPress={handleToggleComplete}
                  style={({ pressed }) => [
                    styles.statusActionButton,
                    goal.completed
                      ? styles.statusActionButtonUndo
                      : styles.statusActionButtonComplete,
                    pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
                  ]}>
                  <Ionicons
                    name={
                      goal.completed
                        ? 'arrow-undo-outline'
                        : 'checkmark-circle-outline'
                    }
                    size={18}
                    color={
                      goal.completed
                        ? theme.colors.textSecondary
                        : theme.colors.onPrimary
                    }
                  />
                  <Text
                    style={[
                      styles.statusActionText,
                      goal.completed && styles.statusActionTextUndo,
                    ]}>
                    {buttonLabel}
                  </Text>
                </Pressable>
              </View>
            </>
          );
        })()}

        {/* Reminders Status Card */}
        {(() => {
          const reminders = normalizeGoalReminders(goal);
          const hasAny = reminders.length > 0;
          const isPausedByCompletion = Boolean(
            hasAny && !goal.isRecurring && goal.completed,
          );
          const isPausedByRepeatEnd = Boolean(
            hasAny && goal.isRecurring && repeatStats?.hasEnded,
          );
          const hasActiveReminders = Boolean(
            hasAny &&
              !isPausedByCompletion &&
              !isPausedByRepeatEnd &&
              reminders.some(
                rem =>
                  rem.matchRepeatSchedule || !isReminderExpired(rem, now),
              ),
          );

          return (
            <>
              <View style={styles.remindersSectionHeader}>
                <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                  Reminders
                </Text>
                <Pressable
                  onPress={() => router.push(`/goal/edit/${goal.id}` as any)}
                  style={({ pressed }) => [
                    styles.reminderEditBtn,
                    pressed && { opacity: 0.75 },
                  ]}>
                  <Text style={styles.reminderEditBtnText}>
                    {hasAny ? 'Manage' : 'Add'}
                  </Text>
                </Pressable>
              </View>

              {hasActiveReminders && (
                <ReminderPermissionBanner
                  missingNotification={missingNotification}
                  missingExactAlarm={missingExactAlarm}
                  canAskNotificationAgain={
                    notificationPermission?.canAskAgain ?? true
                  }
                  requestingNotification={requestingNotification}
                  onAllowNotification={requestNotificationPermission}
                  onAllowExactAlarm={requestExactAlarmPermission}
                  compact={true}
                  style={{ marginBottom: 10 }}
                />
              )}

              <View style={styles.reminderCard}>
                {!hasAny ? (
                  <View style={styles.reminderTopRow}>
                    <View style={styles.reminderLeft}>
                      <View
                        style={[
                          styles.reminderIconWrap,
                          styles.reminderIconInactive,
                        ]}>
                        <Ionicons
                          name='notifications-off-outline'
                          size={20}
                          color={theme.colors.textMuted}
                        />
                      </View>
                      <View style={styles.reminderTextCol}>
                        <Text style={styles.reminderTitle}>No Reminders Set</Text>
                        <Text style={styles.reminderSubtitle}>
                          Add one or more reminders so you never miss this goal.
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  reminders.map((rem, idx) => {
                    const expired = Boolean(
                      !isPausedByCompletion &&
                        !isPausedByRepeatEnd &&
                        !rem.matchRepeatSchedule &&
                        isReminderExpired(rem, now),
                    );
                    const nextDate =
                      !isPausedByCompletion && !isPausedByRepeatEnd && !expired
                        ? getNextReminderDate(rem, now, {
                            repeatConfig: repeatStats?.config,
                            hasEnded: repeatStats?.hasEnded,
                          })
                        : null;
                    const nextText = nextDate
                      ? `${formatDateKeyLabel(toLocalDateKey(nextDate))} at ${formatTime12h(
                          nextDate.getHours(),
                          nextDate.getMinutes(),
                        )}`
                      : null;
                    const isActive =
                      !expired &&
                      !isPausedByCompletion &&
                      !isPausedByRepeatEnd &&
                      !missingNotification;

                    return (
                      <View
                        key={rem.id}
                        style={[
                          styles.reminderListEntry,
                          idx === reminders.length - 1 &&
                            styles.reminderListEntryLast,
                        ]}>
                        <View style={styles.reminderTopRow}>
                          <View style={styles.reminderLeft}>
                            <View
                              style={[
                                styles.reminderIconWrap,
                                isActive
                                  ? styles.reminderIconActive
                                  : styles.reminderIconInactive,
                              ]}>
                              <Ionicons
                                name='notifications-outline'
                                size={18}
                                color={
                                  isActive
                                    ? theme.colors.primaryGlow
                                    : theme.colors.textMuted
                                }
                              />
                            </View>
                            <View style={styles.reminderTextCol}>
                              <Text style={styles.reminderTitle}>
                                {formatReminderSummary(
                                  rem,
                                  now,
                                  repeatStats?.config,
                                  weekendDays,
                                )}
                              </Text>
                              <Text style={styles.reminderSubtitle}>
                                {isPausedByCompletion
                                  ? 'Paused because this goal is completed.'
                                  : isPausedByRepeatEnd
                                    ? 'Paused because the repeat schedule has ended.'
                                    : expired
                                      ? 'This one-time reminder has already passed.'
                                      : missingNotification
                                        ? nextText
                                          ? `Paused (notifications off) • ${nextText}`
                                          : 'Paused — allow notifications to deliver'
                                        : nextText
                                          ? `Next reminder: ${nextText}`
                                          : 'Scheduled'}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {rem.note ? (
                          <View style={styles.reminderNoteBox}>
                            <Ionicons
                              name='chatbubble-ellipses-outline'
                              size={13}
                              color={theme.colors.textSecondary}
                            />
                            <Text style={styles.reminderNoteText}>
                              {rem.note}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </View>
            </>
          );
        })()}

        {hasRecurringView && (
          <>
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

            {/* Per-Goal Repeat Consistency Metrics */}
            {goal.isRecurring && repeatStats && (
              <View style={styles.consistencyRow}>
                <View style={styles.consistencyCard}>
                  <Text style={styles.consistencyValue}>
                    {repeatStats.currentGoalStreak}
                  </Text>
                  <Text style={styles.consistencyLabel}>Goal Streak</Text>
                </View>
                <View style={styles.consistencyCard}>
                  <Text style={styles.consistencyValue}>
                    {repeatStats.bestGoalStreak}
                  </Text>
                  <Text style={styles.consistencyLabel}>Best Streak</Text>
                </View>
                <View style={styles.consistencyCard}>
                  <Text
                    style={[
                      styles.consistencyValue,
                      { color: theme.colors.successGlow },
                    ]}>
                    {repeatStats.adherencePercent}%
                  </Text>
                  <Text style={styles.consistencyLabel}>
                    Adherence ({repeatStats.completedScheduledCount}/
                    {repeatStats.scheduledSoFarCount})
                  </Text>
                </View>
              </View>
            )}

            {/* Interactive Period Bar Chart (Week / Month / Quarter / Year) */}
            <CompletionBarChart
              completedDates={completedDates}
              repeatConfig={repeatStats?.config ?? null}
              skippedDates={goal.skippedDates}
              createdAt={goal.createdAt}
              accentColor={visibleCategoryColor}
            />

            {/* Tabbed Visual Insights (Heatmap / Weekday Rhythm / Breakdown & Pace) */}
            <CompletionInsightsCard
              completedDates={completedDates}
              repeatConfig={repeatStats?.config ?? null}
              skippedDates={goal.skippedDates}
              completionTargetCount={repeatStats?.completionTargetCount ?? null}
            />

            {/* Completion Calendar (Single-goal monthly view with past-day toggling) */}
            <CompletionCalendar
              completedDates={completedDates}
              repeatConfig={repeatStats?.config ?? null}
              skippedDates={goal.skippedDates}
              onToggleDateCompletion={handleToggleDateCompletion}
              onToggleDateSkip={goal.isRecurring ? handleToggleDateSkip : undefined}
            />

            {/* History Log Section */}
            <View style={styles.logsHeaderRow}>
              <Text style={[styles.sectionTitle, styles.logsHeaderTitle]}>
                Completion Logs
              </Text>

              <View style={styles.logModeSwitch}>
                {(['all', 'week', 'month'] as LogViewMode[]).map(mode => {
                  const active = logViewMode === mode;
                  const label =
                    mode === 'all' ? 'All' : mode === 'week' ? 'Week' : 'Month';
                  return (
                    <Pressable
                      key={mode}
                      onPress={() => setLogViewMode(mode)}
                      style={({ pressed }) => [
                        styles.logModePill,
                        active && styles.logModePillActive,
                        pressed && !active && { opacity: 0.75 },
                      ]}>
                      <Text
                        style={[
                          styles.logModeText,
                          active && styles.logModeTextActive,
                        ]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {sortedHistory.length === 0 ? (
              <View style={styles.historyCard}>
                <View style={styles.emptyHistory}>
                  <Ionicons
                    name='calendar-outline'
                    size={32}
                    color={theme.colors.textMuted}
                  />
                  <Text style={styles.emptyHistoryText}>
                    No completions recorded yet.
                  </Text>
                </View>
              </View>
            ) : logViewMode === 'all' ? (
              <View style={styles.historyCard}>
                {sortedHistory.map((item, index) =>
                  renderHistoryRow(item, index === sortedHistory.length - 1),
                )}
              </View>
            ) : (
              <View style={styles.groupedLogsContainer}>
                {groupedLogs.map(group => {
                  const stateKey = `${logViewMode}:${group.key}`;
                  const isCollapsed = !!collapsedGroups[stateKey];
                  const count = group.items.length;

                  return (
                    <View key={stateKey} style={styles.groupCard}>
                      <Pressable
                        onPress={() => toggleGroupCollapsed(stateKey)}
                        style={({ pressed }) => [
                          styles.groupHeader,
                          isCollapsed && styles.groupHeaderCollapsed,
                          pressed && { opacity: 0.8 },
                        ]}>
                        <View style={styles.groupTitleWrap}>
                          <Text style={styles.groupTitle}>{group.title}</Text>
                          {group.subtitle && (
                            <Text style={styles.groupSubtitle}>
                              {group.subtitle}
                            </Text>
                          )}
                        </View>

                        <View style={styles.groupRight}>
                          <View style={styles.groupCountBadge}>
                            <Text style={styles.groupCountText}>
                              {count} {count === 1 ? 'log' : 'logs'}
                            </Text>
                          </View>
                          <Ionicons
                            name={
                              isCollapsed ? 'chevron-forward' : 'chevron-down'
                            }
                            size={16}
                            color={theme.colors.textSecondary}
                          />
                        </View>
                      </Pressable>

                      {!isCollapsed && (
                        <View style={styles.groupBody}>
                          {group.items.map((item, idx) =>
                            renderHistoryRow(
                              item,
                              idx === group.items.length - 1,
                            ),
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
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
    width: 60,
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
  navEditButton: {
    width: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  navEditText: {
    color: theme.colors.primaryGlow,
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
  },
  scrollContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  infoCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    marginBottom: 24,
    ...theme.shadows.subtle,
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
    borderRadius: theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  categoryBadgeText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityBadge: {
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    justifyContent: 'center',
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: theme.fonts.weight.bold,
  },
  recurringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.surfaceSubtle,
    borderColor: theme.colors.borderGlow,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  recurringBadgeText: {
    fontSize: 9,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
  },
  goalTitle: {
    fontSize: theme.fonts.size.xxl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    lineHeight: 28,
    marginBottom: 8,
  },
  goalDesc: {
    fontSize: theme.fonts.size.md,
    color: theme.colors.textSecondary,
    lineHeight: 22,
    marginBottom: 16,
  },
  goalDescMuted: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
    marginBottom: 16,
  },
  cardDivider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginBottom: 12,
  },
  creationDate: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textMuted,
  },
  repeatInfoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: `${theme.colors.secondary}12`,
    borderWidth: 1,
    borderColor: `${theme.colors.secondaryGlow}45`,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  repeatInfoLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  repeatInfoSummary: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  repeatInfoSub: {
    fontSize: 11,
    color: theme.colors.secondaryGlow,
    marginTop: 2,
  },
  repeatInfoEdit: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.secondaryGlow,
  },
  consistencyRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  consistencyCard: {
    flex: 1,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    ...theme.shadows.subtle,
  },
  consistencyValue: {
    fontSize: theme.fonts.size.xl,
    fontWeight: theme.fonts.weight.black,
    color: theme.colors.secondaryGlow,
  },
  consistencyLabel: {
    fontSize: 10,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginBottom: 14,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statBox: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.subtle,
  },
  statBoxTotal: {
    width: '35%',
    backgroundColor: `${theme.colors.primary}10`,
    borderColor: `${theme.colors.primaryGlow}45`,
  },
  statBoxNumber: {
    fontSize: theme.fonts.size.giant,
    fontWeight: theme.fonts.weight.black,
    color: theme.colors.primaryGlow,
  },
  statBoxLabel: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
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
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  segmentLabel: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  segmentRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  segmentCount: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  segmentTimes: {
    fontSize: 9,
    color: theme.colors.textMuted,
  },
  historyCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 24,
    ...theme.shadows.subtle,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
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
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.primaryGlow,
  },
  historyDate: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.text,
  },
  historyTime: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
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
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textMuted,
  },
  logsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 14,
    gap: 12,
  },
  logsHeaderTitle: {
    marginBottom: 0,
  },
  logModeSwitch: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 3,
    gap: 2,
  },
  logModePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.sm,
  },
  logModePillActive: {
    backgroundColor: theme.colors.primary,
  },
  logModeText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  logModeTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  groupedLogsContainer: {
    gap: 12,
    marginBottom: 24,
  },
  groupCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    ...theme.shadows.subtle,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.colors.surfaceSubtle,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  groupHeaderCollapsed: {
    borderBottomWidth: 0,
  },
  groupTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  groupTitle: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  groupSubtitle: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  groupRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupCountBadge: {
    backgroundColor: `${theme.colors.primary}18`,
    borderWidth: 1,
    borderColor: `${theme.colors.primaryGlow}45`,
    borderRadius: theme.radius.round,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  groupCountText: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
  },
  groupBody: {
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  statusCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 18,
    gap: 16,
    marginBottom: 24,
    ...theme.shadows.subtle,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  statusIconWrap: {
    width: 44,
    height: 44,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconDone: {
    backgroundColor: `${theme.colors.successGlow}18`,
    borderColor: `${theme.colors.successGlow}55`,
  },
  statusIconPending: {
    backgroundColor: `${theme.colors.warning}18`,
    borderColor: `${theme.colors.warning}45`,
  },
  statusTextWrap: {
    flex: 1,
  },
  statusTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  statusSubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  statusActionButton: {
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusActionButtonComplete: {
    backgroundColor: theme.colors.success,
  },
  statusActionButtonUndo: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  statusActionText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.onPrimary,
  },
  statusActionTextUndo: {
    color: theme.colors.textSecondary,
  },
  reminderCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    marginBottom: 24,
    gap: 12,
    ...theme.shadows.subtle,
  },
  remindersSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  reminderListEntry: {
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  reminderListEntryLast: {
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  reminderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  reminderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reminderIconWrap: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderIconActive: {
    backgroundColor: `${theme.colors.primary}18`,
    borderColor: `${theme.colors.primaryGlow}45`,
  },
  reminderIconInactive: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderColor: theme.colors.border,
  },
  reminderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  reminderTitle: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  reminderSubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  reminderEditBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}18`,
  },
  reminderEditBtnText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
  },
  reminderNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  reminderNoteText: {
    flex: 1,
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    fontStyle: 'italic',
  },
});
