import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryIcon } from '../../components/CategoryIcon';
import { CompletionCalendar } from '../../components/CompletionCalendar';
import { Theme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { ensureVisibleOnDark } from '../../utils/categoryAppearance';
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
} from '../../utils/reminderFormatting';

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
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    goals,
    categories,
    toggleComplete,
    deleteRecurringCompletion,
  } = useGoals();
  const { showNotification } = useNotification();
  const [logViewMode, setLogViewMode] = useState<LogViewMode>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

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
  const hasRecurringView = Boolean(
    goal.isRecurring || goal.hasRecurringHistory || completedDates.length > 1,
  );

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
            color={Theme.colors.danger}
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
            color={Theme.colors.secondaryGlow}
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

        {/* Completion Status Card (Shown above analytics for all goals) */}
        {(() => {
          const todayKey = toLocalDateKey(now);
          const todayEntry = sortedHistory.find(
            item => toLocalDateKey(item.date) === todayKey,
          );

          const statusTitle = goal.isRecurring
            ? goal.completed
              ? 'Completed Today'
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
                          ? Theme.colors.successGlow
                          : Theme.colors.warning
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
                    color={goal.completed ? Theme.colors.textSecondary : '#000'}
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

        {/* Reminder Status Card */}
        {(() => {
          const reminder = goal.reminder;
          const isEnabled = Boolean(reminder?.enabled);
          const isPausedByCompletion = Boolean(
            isEnabled && !goal.isRecurring && goal.completed,
          );
          const expired = Boolean(
            isEnabled && !isPausedByCompletion && isReminderExpired(reminder),
          );
          const nextDate =
            isEnabled && !isPausedByCompletion && !expired
              ? getNextReminderDate(reminder)
              : null;

          const nextText = nextDate
            ? `${formatDateKeyLabel(toLocalDateKey(nextDate))} at ${formatTime12h(
                nextDate.getHours(),
                nextDate.getMinutes(),
              )}`
            : null;

          return (
            <>
              <Text style={styles.sectionTitle}>Reminder</Text>
              <View style={styles.reminderCard}>
                <View style={styles.reminderTopRow}>
                  <View style={styles.reminderLeft}>
                    <View
                      style={[
                        styles.reminderIconWrap,
                        isEnabled && !expired && !isPausedByCompletion
                          ? styles.reminderIconActive
                          : styles.reminderIconInactive,
                      ]}>
                      <Ionicons
                        name={
                          isEnabled
                            ? 'notifications-outline'
                            : 'notifications-off-outline'
                        }
                        size={20}
                        color={
                          isEnabled && !expired && !isPausedByCompletion
                            ? Theme.colors.secondaryGlow
                            : Theme.colors.textMuted
                        }
                      />
                    </View>
                    <View style={styles.reminderTextCol}>
                      <Text style={styles.reminderTitle}>
                        {isEnabled
                          ? formatReminderSummary(reminder)
                          : 'No Reminder Set'}
                      </Text>
                      <Text style={styles.reminderSubtitle}>
                        {!isEnabled
                          ? 'Add a reminder to receive notifications for this goal.'
                          : isPausedByCompletion
                            ? 'Paused because this goal is completed.'
                            : expired
                              ? 'This one-time reminder has already passed.'
                              : nextText
                                ? `Next alert: ${nextText}`
                                : 'Scheduled'}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => router.push(`/goal/edit/${goal.id}` as any)}
                    style={({ pressed }) => [
                      styles.reminderEditBtn,
                      pressed && { opacity: 0.75 },
                    ]}>
                    <Text style={styles.reminderEditBtnText}>
                      {isEnabled ? 'Edit' : 'Add'}
                    </Text>
                  </Pressable>
                </View>

                {isEnabled && reminder?.note ? (
                  <View style={styles.reminderNoteBox}>
                    <Ionicons
                      name='chatbubble-ellipses-outline'
                      size={13}
                      color={Theme.colors.textSecondary}
                    />
                    <Text style={styles.reminderNoteText}>
                      {reminder.note}
                    </Text>
                  </View>
                ) : null}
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

            {/* Completion Calendar (Single-goal monthly view) */}
            <CompletionCalendar completedDates={completedDates} />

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
                    color={Theme.colors.textMuted}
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
                            color={Theme.colors.textSecondary}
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
  navEditButton: {
    width: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  navEditText: {
    color: Theme.colors.secondaryGlow,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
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
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 3,
    gap: 2,
  },
  logModePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Theme.radius.sm,
  },
  logModePillActive: {
    backgroundColor: Theme.colors.secondary,
  },
  logModeText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
  },
  logModeTextActive: {
    color: '#000',
    fontWeight: Theme.fonts.weight.bold,
  },
  groupedLogsContainer: {
    gap: 12,
    marginBottom: 24,
  },
  groupCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    overflow: 'hidden',
    ...Theme.shadows.subtle,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(30, 41, 75, 0.35)',
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  groupHeaderCollapsed: {
    borderBottomWidth: 0,
  },
  groupTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  groupTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  groupSubtitle: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    marginTop: 2,
  },
  groupRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupCountBadge: {
    backgroundColor: 'rgba(6, 182, 212, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.35)',
    borderRadius: Theme.radius.round,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  groupCountText: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.secondaryGlow,
  },
  groupBody: {
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  statusCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 18,
    gap: 16,
    marginBottom: 24,
    ...Theme.shadows.subtle,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  statusIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconDone: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  statusIconPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  statusTextWrap: {
    flex: 1,
  },
  statusTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  statusSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  statusActionButton: {
    borderRadius: Theme.radius.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusActionButtonComplete: {
    backgroundColor: Theme.colors.successGlow,
  },
  statusActionButtonUndo: {
    backgroundColor: 'rgba(30, 41, 75, 0.5)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  statusActionText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: '#000',
  },
  statusActionTextUndo: {
    color: Theme.colors.textSecondary,
  },
  reminderCard: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 16,
    marginBottom: 24,
    gap: 12,
    ...Theme.shadows.subtle,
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
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderIconActive: {
    backgroundColor: 'rgba(6, 182, 212, 0.14)',
    borderColor: 'rgba(34, 211, 238, 0.4)',
  },
  reminderIconInactive: {
    backgroundColor: 'rgba(30, 41, 75, 0.45)',
    borderColor: Theme.colors.border,
  },
  reminderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  reminderTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  reminderSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  reminderEditBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.secondary,
    backgroundColor: `${Theme.colors.secondary}18`,
  },
  reminderEditBtnText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.secondaryGlow,
  },
  reminderNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Theme.radius.sm,
    backgroundColor: 'rgba(9, 13, 22, 0.45)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  reminderNoteText: {
    flex: 1,
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    fontStyle: 'italic',
  },
});
