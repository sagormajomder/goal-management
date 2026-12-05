import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CategoryBuilderModal } from '../../components/CategoryBuilderModal';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Theme } from '../../components/Theme';
import { Category, useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import {
  ensureVisibleOnDark,
  getContrastTextColor,
} from '../../utils/categoryAppearance';

export default function SettingsScreen() {
  const { categories, goals, deleteCategory } = useGoals();
  const { showNotification, showToast } = useNotification();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const customCategories = useMemo(
    () => categories.filter((c) => c.isCustom),
    [categories],
  );
  const defaultCategories = useMemo(
    () => categories.filter((c) => !c.isCustom),
    [categories],
  );

  const goalCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const goal of goals) {
      counts[goal.category] = (counts[goal.category] ?? 0) + 1;
    }
    return counts;
  }, [goals]);

  const openCreateModal = () => {
    setEditingCategory(null);
    setModalVisible(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);
    setModalVisible(true);
  };

  const handleDeleteCategory = (category: Category) => {
    const usageCount = goalCountByCategory[category.id] ?? 0;
    const usageNote =
      usageCount > 0
        ? ` ${usageCount} ${usageCount === 1 ? 'goal' : 'goals'} using it will move to Personal.`
        : '';

    showNotification({
      title: 'Delete Category',
      message: `Delete "${category.label}"?${usageNote}`,
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(category.id);
            showToast({
              title: 'Category Deleted',
              message: `"${category.label}" was removed.`,
              variant: 'info',
              icon: 'trash-outline',
            });
          },
        },
      ],
    });
  };

  const renderCategoryRow = (cat: Category, isLast: boolean) => {
    const count = goalCountByCategory[cat.id] ?? 0;
    const visibleColor = ensureVisibleOnDark(cat.color);
    const iconColor = getContrastTextColor(cat.color);

    return (
      <View
        key={cat.id}
        style={[styles.categoryRow, isLast && styles.categoryRowLast]}
      >
        <View style={styles.categoryLeft}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: cat.color },
            ]}
          >
            <CategoryIcon
              icon={cat.icon}
              iconType={cat.iconType}
              size={18}
              color={iconColor}
            />
          </View>
          <View style={styles.categoryMeta}>
            <Text style={styles.categoryLabel} numberOfLines={1}>
              {cat.label}
            </Text>
            <Text style={styles.categoryCount}>
              {count} {count === 1 ? 'goal' : 'goals'}
            </Text>
          </View>
        </View>

        {cat.isCustom ? (
          <View style={styles.rowActions}>
            <Pressable
              onPress={() => openEditModal(cat)}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconActionBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons
                name="pencil-outline"
                size={16}
                color={visibleColor}
              />
            </Pressable>
            <Pressable
              onPress={() => handleDeleteCategory(cat)}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconActionBtn,
                styles.deleteActionBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={16}
                color={Theme.colors.danger}
              />
            </Pressable>
          </View>
        ) : (
          <View style={styles.defaultBadge}>
            <Text style={styles.defaultBadgeText}>Default</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Custom Categories Section */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Custom Categories</Text>
            <Text style={styles.sectionSubtitle}>
              Add, edit, or remove categories for your goals
            </Text>
          </View>
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [
              styles.addButton,
              pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
            ]}
          >
            <Ionicons name="add" size={16} color="#000" />
            <Text style={styles.addButtonText}>New</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          {customCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <Ionicons
                  name="pricetags-outline"
                  size={24}
                  color={Theme.colors.secondaryGlow}
                />
              </View>
              <Text style={styles.emptyTitle}>No Custom Categories Yet</Text>
              <Text style={styles.emptySubtitle}>
                Create custom categories with your favorite colors, icons, or
                emojis.
              </Text>
              <Pressable
                onPress={openCreateModal}
                style={({ pressed }) => [
                  styles.emptyButton,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={16}
                  color={Theme.colors.secondaryGlow}
                />
                <Text style={styles.emptyButtonText}>Create Category</Text>
              </Pressable>
            </View>
          ) : (
            customCategories.map((cat, idx) =>
              renderCategoryRow(cat, idx === customCategories.length - 1),
            )
          )}
        </View>

        {/* Built-in Default Categories Section */}
        <Text style={styles.groupLabel}>Built-in Categories</Text>
        <View style={styles.card}>
          {defaultCategories.map((cat, idx) =>
            renderCategoryRow(cat, idx === defaultCategories.length - 1),
          )}
        </View>
      </ScrollView>

      <CategoryBuilderModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
          setEditingCategory(null);
        }}
        initialCategory={editingCategory}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  sectionTitleWrap: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  sectionSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.radius.md,
    ...Theme.shadows.glowCyan,
  },
  addButtonText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
    color: '#000',
  },
  card: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 14,
    ...Theme.shadows.subtle,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  categoryRowLast: {
    borderBottomWidth: 0,
  },
  categoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingRight: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: Theme.radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryMeta: {
    flex: 1,
  },
  categoryLabel: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  categoryCount: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textMuted,
    marginTop: 2,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: 'rgba(9, 13, 22, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActionBtn: {
    borderColor: `${Theme.colors.danger}40`,
    backgroundColor: `${Theme.colors.danger}10`,
  },
  defaultBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(30, 41, 75, 0.5)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  defaultBadgeText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    fontWeight: Theme.fonts.weight.medium,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: Theme.radius.round,
    backgroundColor: `${Theme.colors.secondary}15`,
    borderWidth: 1,
    borderColor: Theme.colors.borderGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.secondaryGlow,
    backgroundColor: `${Theme.colors.secondary}12`,
  },
  emptyButtonText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.secondaryGlow,
  },
  groupLabel: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
    marginTop: 24,
    marginBottom: 10,
  },
});
