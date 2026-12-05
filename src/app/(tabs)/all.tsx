import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Theme } from '../../components/Theme';
import { Goal, useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { ensureVisibleOnDark } from '../../utils/categoryAppearance';
import {
  formatReminderCompact,
  isReminderExpired,
} from '../../utils/reminderFormatting';

type FilterType = 'all' | 'pending' | 'completed';
type SortType = 'newest' | 'priority';

export default function AllGoalsScreen() {
  const { goals, toggleComplete, deleteGoal, categories } = useGoals();
  const { showNotification, showToast } = useNotification();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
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

  // Filter & Sort goals
  const processedGoals = goals
    .filter(goal => {
      // 1. Search Query filter
      const matchesSearch =
        goal.title.toLowerCase().includes(search.toLowerCase()) ||
        goal.description.toLowerCase().includes(search.toLowerCase());

      // 2. Status filter
      if (filter === 'completed') return matchesSearch && goal.completed;
      if (filter === 'pending') return matchesSearch && !goal.completed;
      return matchesSearch;
    })
    .sort((a, b) => {
      // 3. Sorting
      if (sortBy === 'newest') {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      } else {
        // Priority high > medium > low
        const priorityWeight = { high: 3, medium: 2, low: 1 };
        return priorityWeight[b.priority] - priorityWeight[a.priority];
      }
    });

  // Render Goal Card
  const renderGoalItem = ({ item }: { item: Goal }) => {
    const priorityColor = Theme.colors.priority[item.priority];
    const cat = categories.find(c => c.id === item.category) ||
      categories[0] || {
        label: 'Personal',
        icon: 'person-outline',
        iconType: 'ionicon' as const,
        color: '#a855f7',
      };
    const categoryColor = ensureVisibleOnDark(cat.color);
    const categoryIcon = cat.icon;
    const categoryIconType = cat.iconType;
    const categoryLabel = cat.label;
    const singleLineTitle = item.title.replace(/\s+/g, ' ').trim();
    const singleLineDesc = item.description
      ? item.description.replace(/\s+/g, ' ').trim()
      : '';

    return (
      <View
        style={[styles.goalCard, item.completed && styles.goalCardCompleted]}>
        {/* Toggle Circle */}
        <Pressable
          onPress={() => toggleComplete(item.id)}
          style={({ pressed }) => [
            styles.toggleCircle,
            item.completed && {
              borderColor: Theme.colors.success,
              backgroundColor: `${Theme.colors.success}15`,
            },
            pressed && { opacity: 0.7 },
          ]}>
          {item.completed && (
            <Ionicons name='checkmark' size={16} color={Theme.colors.success} />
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
                  color={Theme.colors.textSecondary}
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
                  color={Theme.colors.danger}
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
                        backgroundColor: `${Theme.colors.secondaryGlow}15`,
                        borderColor: Theme.colors.secondaryGlow,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.recurringBadgeText,
                        { color: Theme.colors.secondaryGlow },
                      ]}>
                      Recurring 🔄
                    </Text>
                  </View>
                )}

                {item.reminder?.enabled && (
                  <View
                    style={[
                      styles.reminderBadge,
                      (item.completed && !item.isRecurring) ||
                      isReminderExpired(item.reminder)
                        ? styles.reminderBadgeMuted
                        : null,
                    ]}>
                    <Ionicons
                      name='notifications-outline'
                      size={11}
                      color={
                        (item.completed && !item.isRecurring) ||
                        isReminderExpired(item.reminder)
                          ? Theme.colors.textMuted
                          : Theme.colors.primaryGlow
                      }
                    />
                    <Text
                      style={[
                        styles.reminderBadgeText,
                        ((item.completed && !item.isRecurring) ||
                          isReminderExpired(item.reminder)) &&
                          styles.reminderBadgeTextMuted,
                      ]}
                      numberOfLines={1}>
                      {formatReminderCompact(item.reminder)}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.footerRight}>
                {item.isRecurring &&
                  item.completedDates &&
                  item.completedDates.length > 0 && (
                    <Text style={styles.completionsCount}>
                      Done {item.completedDates.length}x
                    </Text>
                  )}

                {item.completed &&
                  item.completedDates &&
                  item.completedDates.length > 0 && (
                    <Text style={styles.completedDate}>
                      Done:{' '}
                      {new Date(
                        item.completedDates[item.completedDates.length - 1],
                      ).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                  )}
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
            color={Theme.colors.textMuted}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder='Search goals...'
            placeholderTextColor={Theme.colors.textMuted}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} style={styles.clearIcon}>
              <Ionicons
                name='close-circle'
                size={18}
                color={Theme.colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterTabsRow}>
        {(['all', 'pending', 'completed'] as FilterType[]).map(tab => {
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

      {/* Sorting Control */}
      <View style={styles.sortContainer}>
        <Text style={styles.sortLabel}>Sort by:</Text>
        <Pressable
          onPress={() => setSortBy(sortBy === 'newest' ? 'priority' : 'newest')}
          style={styles.sortButton}>
          <Ionicons
            name={
              sortBy === 'newest' ? 'calendar-outline' : 'trending-up-outline'
            }
            size={14}
            color={Theme.colors.secondaryGlow}
          />
          <Text style={styles.sortButtonText}>
            {sortBy === 'newest' ? 'Newest' : 'Priority'}
          </Text>
        </Pressable>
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
                color={Theme.colors.textMuted}
              />
            </View>
            <Text style={styles.emptyTitle}>No Goals Found</Text>
            <Text style={styles.emptySubtitle}>
              {search
                ? 'Try revising your search keyword'
                : filter !== 'all'
                  ? `You have no ${filter} goals yet.`
                  : 'Start your productivity journey by adding your first goal!'}
            </Text>
            {filter === 'all' && !search && (
              <Pressable
                onPress={() => router.push('/add' as any)}
                style={styles.emptyAddButton}>
                <Text style={styles.emptyAddButtonText}>Create Goal</Text>
                <Ionicons name='add' size={16} color='#000' />
              </Pressable>
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.card,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.md,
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
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(19, 27, 46, 0.4)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  filterTabActive: {
    backgroundColor: Theme.colors.secondary,
    borderColor: Theme.colors.secondary,
  },
  filterTabText: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
  },
  filterTabTextActive: {
    color: '#000',
    fontWeight: Theme.fonts.weight.bold,
  },
  sortContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 6,
  },
  sortLabel: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textMuted,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${Theme.colors.secondary}10`,
    borderColor: `${Theme.colors.secondary}30`,
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  sortButtonText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.semibold,
  },
  listContainer: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 32,
  },
  goalCard: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 16,
    marginBottom: 12,
    alignItems: 'flex-start',
    ...Theme.shadows.subtle,
  },
  goalCardCompleted: {
    borderColor: `${Theme.colors.success}30`,
    backgroundColor: 'rgba(19, 27, 46, 0.5)',
  },
  toggleCircle: {
    width: 24,
    height: 24,
    borderRadius: Theme.radius.round,
    borderWidth: 2,
    borderColor: Theme.colors.borderGlow,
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
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
    lineHeight: 20,
  },
  goalTitleCompleted: {
    color: Theme.colors.textMuted,
    textDecorationLine: 'line-through',
  },
  priorityBadge: {
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
  },
  goalDesc: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    marginBottom: 8,
    lineHeight: 18,
  },
  goalDescCompleted: {
    color: Theme.colors.textMuted,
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
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.medium,
  },
  completedDate: {
    fontSize: 11,
    color: Theme.colors.successGlow,
    fontWeight: Theme.fonts.weight.medium,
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
    borderRadius: Theme.radius.round,
    backgroundColor: `${Theme.colors.card}50`,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: Theme.fonts.size.xl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  emptyAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.secondary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Theme.radius.md,
    ...Theme.shadows.glowCyan,
  },
  emptyAddButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: '#000',
  },
  recurringBadge: {
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  recurringBadgeText: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
  },
  completionsCount: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.medium,
    backgroundColor: `${Theme.colors.textSecondary}10`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Theme.radius.sm,
  },
  reminderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${Theme.colors.primary}18`,
    borderColor: `${Theme.colors.primaryGlow}55`,
    borderWidth: 1,
    borderRadius: Theme.radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 180,
    flexShrink: 1,
  },
  reminderBadgeMuted: {
    backgroundColor: 'rgba(100, 116, 139, 0.1)',
    borderColor: Theme.colors.border,
  },
  reminderBadgeText: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primaryGlow,
    flexShrink: 1,
  },
  reminderBadgeTextMuted: {
    color: Theme.colors.textMuted,
  },
});
