import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CategoryIcon } from '../../components/CategoryIcon';
import { AppTheme } from '../../components/Theme';
import { Goal, useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';
import { ensureVisibleOnSurface } from '../../utils/categoryAppearance';
import { getLatestValidDate } from '../../utils/dateUtils';
import {
  formatDateKeyLabel,
  formatRemindersBadgeSummary,
  isReminderExpired,
  normalizeGoalReminders,
} from '../../utils/reminderFormatting';
import {
  computeGoalRepeatStats,
  formatRepeatCompact,
} from '../../utils/repeatSchedule';

type FilterType = 'all' | 'pending' | 'completed';
type GoalTypeFilter = 'all' | 'normal' | 'repeat';
type SortType = 'newest' | 'priority';

export default function AllGoalsScreen() {
  const { goals, toggleComplete, deleteGoal, categories, weekendDays, currentDateKey } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [typeFilter, setTypeFilter] = useState<GoalTypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortType>('newest');

  // Handle deletions
  const handleDelete = (id: string, title: string) => {
    showNotification({
      title: 'Delete Goal',
      message: `Are you sure you want to permanently delete "${title}"?`,
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteGoal(id);
            showToast({
              title: 'Goal Deleted',
              message: `"${title}" was removed.`,
              variant: 'info',
              icon: 'trash-outline',
            });
          },
        },
      ],
    });
  };

  // Navigate to static edit goal screen
  const handleEdit = (goal: Goal) => {
    router.push(`/goal/edit/${goal.id}` as any);
  };

  const categoryMap = useMemo(
    () => new Map(categories.map(c => [c.id, c])),
    [categories],
  );

  const todayKey = currentDateKey;

  const repeatStatsByGoalId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeGoalRepeatStats>>();
    for (const goal of goals) {
      if (goal.isRecurring) {
        map.set(goal.id, computeGoalRepeatStats(goal, todayKey));
      }
    }
    return map;
  }, [goals, todayKey]);

  // Filter & Sort goals
  const processedGoals = useMemo(() => {
    const query = search.trim().toLowerCase();
    const priorityWeight = { high: 3, medium: 2, low: 1 };

    return goals
      .filter(goal => {
        const matchesSearch =
          !query ||
          goal.title.toLowerCase().includes(query) ||
          goal.description.toLowerCase().includes(query);
        if (!matchesSearch) return false;

        if (typeFilter === 'normal' && goal.isRecurring) return false;
        if (typeFilter === 'repeat' && !goal.isRecurring) return false;

        const stats = goal.isRecurring
          ? repeatStatsByGoalId.get(goal.id)
          : undefined;

        if (filter === 'completed') {
          return goal.isRecurring
            ? Boolean(goal.completed || stats?.hasEnded)
            : goal.completed;
        }
        if (filter === 'pending') {
          return goal.isRecurring
            ? Boolean(!goal.completed && stats?.isScheduledToday && !stats?.isSkippedToday)
            : !goal.completed;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
        return priorityWeight[b.priority] - priorityWeight[a.priority];
      });
  }, [goals, search, filter, typeFilter, sortBy, repeatStatsByGoalId]);

  // Render Goal Card
  const renderGoalItem = ({ item }: { item: Goal }) => {
    const priorityColor = theme.colors.priority[item.priority];
    const cat = categoryMap.get(item.category) ||
      categories[0] || {
        label: 'Personal',
        icon: 'person-outline',
        iconType: 'ionicon' as const,
        color: '#a855f7',
      };
    const categoryColor = ensureVisibleOnSurface(cat.color, isDark);
    const categoryIcon = cat.icon;
    const categoryIconType = cat.iconType;
    const categoryLabel = cat.label;
    const singleLineTitle = item.title.replace(/\s+/g, ' ').trim();
    const singleLineDesc = item.description
      ? item.description.replace(/\s+/g, ' ').trim()
      : '';
    const repeatStats = item.isRecurring
      ? repeatStatsByGoalId.get(item.id)
      : undefined;

    return (
      <View
        style={[styles.goalCard, item.completed && styles.goalCardCompleted]}>
        {/* Toggle Circle */}
        <Pressable
          onPress={() => toggleComplete(item.id)}
          style={({ pressed }) => [
            styles.toggleCircle,
            item.completed && {
              borderColor: theme.colors.successGlow,
              backgroundColor: `${theme.colors.successGlow}18`,
            },
            pressed && { opacity: 0.7 },
          ]}>
          {item.completed && (
            <Ionicons name='checkmark' size={16} color={theme.colors.successGlow} />
          )}
        </Pressable>

        {/* Content Section */}
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Pressable
              onPress={() => router.push(`/goal/${item.id}` as any)}
              style={styles.titlePressable}>
              <Text
                style={[
                  styles.goalTitle,
                  item.completed && styles.goalTitleCompleted,
                ]}
                numberOfLines={1}
                ellipsizeMode='tail'>
                {singleLineTitle}
              </Text>
            </Pressable>

            {/* Action Panel */}
            <View style={styles.actionsContainer}>
              <Pressable
                onPress={() => handleEdit(item)}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && { opacity: 0.6 },
                ]}>
                <Ionicons
                  name='pencil-outline'
                  size={18}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
              <Pressable
                onPress={() => handleDelete(item.id, item.title)}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && { opacity: 0.6 },
                ]}>
                <Ionicons
                  name='trash-outline'
                  size={18}
                  color={theme.colors.danger}
                />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={() => router.push(`/goal/${item.id}` as any)}
            style={styles.cardBodyPressable}>
            {singleLineDesc ? (
              <Text
                style={[
                  styles.goalDesc,
                  item.completed && styles.goalDescCompleted,
                ]}
                numberOfLines={1}
                ellipsizeMode='tail'>
                {singleLineDesc}
              </Text>
            ) : null}

            {/* Footer details */}
            <View style={styles.cardFooter}>
              <View style={styles.footerLeft}>
                <View style={styles.categoryBadge}>
                  <CategoryIcon
                    icon={categoryIcon}
                    iconType={categoryIconType}
                    size={12}
                    color={categoryColor}
                  />
                  <Text
                    style={[styles.categoryBadgeText, { color: categoryColor }]}
                    numberOfLines={1}>
                    {categoryLabel}
                  </Text>
                </View>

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
                    {item.priority}
                  </Text>
                </View>

                {item.isRecurring && (
                  <View
                    style={[
                      styles.recurringBadge,
                      {
                        backgroundColor: theme.colors.surfaceSubtle,
                        borderColor: repeatStats?.hasEnded
                          ? theme.colors.border
                          : theme.colors.borderGlow,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.recurringBadgeText,
                        {
                          color: repeatStats?.hasEnded
                            ? theme.colors.textMuted
                            : theme.colors.textSecondary,
                        },
                      ]}>
                      {repeatStats
                        ? repeatStats.hasEnded
                          ? 'Repeat • Ended'
                          : `Repeat • ${formatRepeatCompact(repeatStats.config, weekendDays)}`
                        : 'Repeat 🔄'}
                    </Text>
                  </View>
                )}

                {item.isRecurring &&
                  repeatStats &&
                  !repeatStats.hasEnded &&
                  !repeatStats.isScheduledToday &&
                  !item.completed &&
                  repeatStats.nextScheduledDateKey && (
                    <View style={styles.nextScheduleBadge}>
                      <Text style={styles.nextScheduleBadgeText}>
                        Next: {formatDateKeyLabel(repeatStats.nextScheduledDateKey)}
                      </Text>
                    </View>
                  )}

                {(() => {
                  const goalReminders = normalizeGoalReminders(item);
                  if (goalReminders.length === 0) return null;
                  const allExpired = goalReminders.every(
                    (r) => !r.matchRepeatSchedule && isReminderExpired(r),
                  );
                  const isMuted =
                    (item.completed && !item.isRecurring) ||
                    Boolean(repeatStats?.hasEnded) ||
                    allExpired;
                  return (
                    <View
                      style={[
                        styles.reminderBadge,
                        isMuted ? styles.reminderBadgeMuted : null,
                      ]}>
                      <Ionicons
                        name='notifications-outline'
                        size={11}
                        color={
                          isMuted
                            ? theme.colors.textMuted
                            : theme.colors.primaryGlow
                        }
                      />
                      <Text
                        style={[
                          styles.reminderBadgeText,
                          isMuted && styles.reminderBadgeTextMuted,
                        ]}
                        numberOfLines={1}>
                        {formatRemindersBadgeSummary(
                          goalReminders,
                          new Date(),
                          repeatStats?.config,
                          weekendDays,
                        )}
                      </Text>
                    </View>
                  );
                })()}
              </View>

              <View style={styles.footerRight}>
                {item.isRecurring &&
                  item.completedDates &&
                  item.completedDates.length > 0 && (
                    <Text style={styles.completionsCount}>
                      Done {item.completedDates.length}x
                    </Text>
                  )}

                {!item.isRecurring &&
                  item.completedDates &&
                  item.completedDates.length > 0 && (() => {
                    const lastDate = getLatestValidDate(item.completedDates);
                    if (!lastDate) return null;
                    return (
                      <Text style={styles.completedDate}>
                        Done:{' '}
                        {lastDate.toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    );
                  })()}
              </View>
            </View>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Search Input */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons
            name='search'
            size={20}
            color={theme.colors.textMuted}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder='Search goals...'
            placeholderTextColor={theme.colors.textMuted}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} style={styles.clearIcon}>
              <Ionicons
                name='close-circle'
                size={18}
                color={theme.colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterTabsRow}>
        {(['pending', 'completed', 'all'] as FilterType[]).map(tab => {
          const isActive = filter === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setFilter(tab)}
              style={[styles.filterTab, isActive && styles.filterTabActive]}>
              <Text
                style={[
                  styles.filterTabText,
                  isActive && styles.filterTabTextActive,
                ]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Goal Type Chips (Normal / Repeat) & Sorting Control */}
      <View style={styles.controlsRow}>
        <View style={styles.typeFilterGroup}>
          {(
            [
              { value: 'all', label: 'All Types' },
              { value: 'normal', label: 'Normal' },
              { value: 'repeat', label: 'Repeat' },
            ] as { value: GoalTypeFilter; label: string }[]
          ).map(item => {
            const active = typeFilter === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => setTypeFilter(item.value)}
                style={[styles.typeChip, active && styles.typeChipActive]}>
                <Text
                  style={[
                    styles.typeChipText,
                    active && styles.typeChipTextActive,
                  ]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sortContainer}>
          <Text style={styles.sortLabel}>Sort:</Text>
          <Pressable
            onPress={() => setSortBy(sortBy === 'newest' ? 'priority' : 'newest')}
            style={styles.sortButton}>
            <Ionicons
              name={
                sortBy === 'newest' ? 'calendar-outline' : 'trending-up-outline'
              }
              size={14}
              color={theme.colors.primaryGlow}
            />
            <Text style={styles.sortButtonText}>
              {sortBy === 'newest' ? 'Newest' : 'Priority'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Goals List */}
      <FlatList
        data={processedGoals}
        renderItem={renderGoalItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name='albums-outline'
                size={48}
                color={theme.colors.textMuted}
              />
            </View>
            <Text style={styles.emptyTitle}>No Goals Found</Text>
            <Text style={styles.emptySubtitle}>
              {search
                ? 'Try revising your search keyword'
                : filter === 'pending' && goals.length > 0
                  ? 'No goals are pending for today. Switch to All to view upcoming repeat goals.'
                  : filter !== 'all'
                    ? `You have no ${filter} goals yet.`
                    : typeFilter !== 'all'
                      ? `You have no ${typeFilter} goals yet.`
                      : 'Start your productivity journey by adding your first goal!'}
            </Text>
            {filter === 'all' && typeFilter === 'all' && !search && (
              <Pressable
                onPress={() => router.push('/add' as any)}
                style={styles.emptyAddButton}>
                <Text style={styles.emptyAddButtonText}>Create Goal</Text>
                <Ionicons name='add' size={16} color={theme.colors.onPrimary} />
              </Pressable>
            )}
          </View>
        }
      />
    </View>
  );
}

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    color: theme.colors.text,
    fontSize: theme.fonts.size.md,
  },
  clearIcon: {
    padding: 4,
  },
  filterTabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterTabActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  filterTabText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.medium,
  },
  filterTabTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
  },
  typeFilterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  typeChipActive: {
    backgroundColor: `${theme.colors.secondary}20`,
    borderColor: theme.colors.secondaryGlow,
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  typeChipTextActive: {
    color: theme.colors.secondaryGlow,
    fontWeight: theme.fonts.weight.bold,
  },
  sortContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortLabel: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textMuted,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${theme.colors.primary}12`,
    borderColor: `${theme.colors.primaryGlow}38`,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  sortButtonText: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.semibold,
  },
  listContainer: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 32,
  },
  goalCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    marginBottom: 12,
    alignItems: 'flex-start',
    ...theme.shadows.subtle,
  },
  goalCardCompleted: {
    borderColor: `${theme.colors.success}30`,
    backgroundColor: theme.colors.cardGloss,
  },
  toggleCircle: {
    width: 24,
    height: 24,
    borderRadius: theme.radius.round,
    borderWidth: 2,
    borderColor: theme.colors.borderGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
  },
  cardContent: {
    flex: 1,
    minWidth: 0,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  titlePressable: {
    flex: 1,
    minWidth: 0,
  },
  cardBodyPressable: {
    width: '100%',
  },
  goalTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.text,
    lineHeight: 20,
  },
  goalTitleCompleted: {
    color: theme.colors.textMuted,
    textDecorationLine: 'line-through',
  },
  priorityBadge: {
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: theme.fonts.weight.bold,
  },
  goalDesc: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textSecondary,
    marginBottom: 8,
    lineHeight: 18,
  },
  goalDescCompleted: {
    color: theme.colors.textMuted,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 130,
  },
  categoryBadgeText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.medium,
  },
  completedDate: {
    fontSize: 11,
    color: theme.colors.successGlow,
    fontWeight: theme.fonts.weight.medium,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 2,
  },
  actionButton: {
    padding: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: theme.fonts.size.xl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  emptyAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    ...theme.shadows.glowIndigo,
  },
  emptyAddButtonText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.onPrimary,
  },
  recurringBadge: {
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  recurringBadgeText: {
    fontSize: 9,
    fontWeight: theme.fonts.weight.bold,
  },
  nextScheduleBadge: {
    borderWidth: 1,
    borderColor: `${theme.colors.secondaryGlow}45`,
    backgroundColor: `${theme.colors.secondary}12`,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  nextScheduleBadgeText: {
    fontSize: 9,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.secondaryGlow,
  },
  completionsCount: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.medium,
    backgroundColor: `${theme.colors.textSecondary}10`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
  },
  reminderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${theme.colors.primary}12`,
    borderColor: `${theme.colors.primaryGlow}38`,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 180,
    flexShrink: 1,
  },
  reminderBadgeMuted: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderColor: theme.colors.border,
  },
  reminderBadgeText: {
    fontSize: 9,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
    flexShrink: 1,
  },
  reminderBadgeTextMuted: {
    color: theme.colors.textMuted,
  },
});
