import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { CategoryBuilderModal } from '../../components/CategoryBuilderModal';
import { CategoryIcon } from '../../components/CategoryIcon';
import { AppTheme } from '../../components/Theme';
import { Category, useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { ThemePreference, useTheme } from '../../context/ThemeContext';
import {
  ensureVisibleOnSurface,
  getContrastTextColor,
} from '../../utils/categoryAppearance';
import {
  ensureNotificationPermissionsAsync,
  getNotificationPermissionStatusAsync,
  PermissionCheckResult,
} from '../../utils/reminderNotifications';

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { categories, goals, deleteCategory } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, themePreference, setThemePreference, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const appVersion = Constants.expoConfig?.version ?? '2.0.0';
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<PermissionCheckResult | null>(null);
  const [requestingPermission, setRequestingPermission] = useState(false);

  const refreshPermissions = useCallback(async () => {
    const status = await getNotificationPermissionStatusAsync();
    setNotificationPermission(status);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshPermissions();
    }, [refreshPermissions]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshPermissions();
      }
    });
    return () => subscription.remove();
  }, [refreshPermissions]);

  const handleEnableNotifications = async () => {
    if (requestingPermission) return;

    if (notificationPermission && !notificationPermission.canAskAgain) {
      try {
        await Linking.openSettings();
      } catch {
        showNotification({
          title: 'Cannot Open Settings',
          message:
            'Please open your device settings manually and enable notifications for Goal Management.',
          variant: 'warning',
          icon: 'settings-outline',
        });
      }
      return;
    }

    setRequestingPermission(true);
    try {
      const result = await ensureNotificationPermissionsAsync();
      setNotificationPermission(result);
      if (result.granted) {
        showToast({
          title: 'Notifications Enabled',
          message: 'You will now receive scheduled goal reminders.',
          variant: 'success',
          icon: 'notifications-outline',
        });
      } else if (!result.canAskAgain) {
        showNotification({
          title: 'Permission Required',
          message:
            'Notification permission is disabled in system settings. Tap "Open Settings" to enable it.',
          variant: 'warning',
          icon: 'notifications-off-outline',
        });
      }
    } finally {
      setRequestingPermission(false);
    }
  };

  const showMissingNotificationPermission =
    notificationPermission !== null &&
    !notificationPermission.granted &&
    !notificationPermission.unsupportedWeb;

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
    const visibleColor = ensureVisibleOnSurface(cat.color, isDark);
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
                color={theme.colors.danger}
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
        {/* Missing Permissions Section */}
        {showMissingNotificationPermission && (
          <View style={styles.permissionsSection}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleWrap}>
                <Text style={styles.sectionTitle}>Permissions Needed</Text>
                <Text style={styles.sectionSubtitle}>
                  Enable these permissions for full app functionality
                </Text>
              </View>
            </View>

            <View style={[styles.card, styles.permissionCard]}>
              <View style={styles.permissionRow}>
                <View style={styles.categoryLeft}>
                  <View style={styles.permissionIconWrap}>
                    <Ionicons
                      name="notifications-off-outline"
                      size={18}
                      color={theme.colors.warning}
                    />
                  </View>
                  <View style={styles.categoryMeta}>
                    <Text style={styles.categoryLabel}>Notifications</Text>
                    <Text style={styles.categoryCount}>
                      Required for scheduled goal and habit reminders
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={handleEnableNotifications}
                  disabled={requestingPermission}
                  style={({ pressed }) => [
                    styles.permissionActionBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={styles.permissionActionText}>
                    {notificationPermission?.canAskAgain
                      ? 'Allow'
                      : 'Open Settings'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* Appearance / Theme Section */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Appearance</Text>
            <Text style={styles.sectionSubtitle}>
              Choose how Goal Management looks on your device
            </Text>
          </View>
        </View>

        <View style={[styles.card, styles.themeCard]}>
          <View style={styles.themeOptionsRow}>
            {THEME_OPTIONS.map((option) => {
              const isSelected = themePreference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setThemePreference(option.value)}
                  style={({ pressed }) => [
                    styles.themeOption,
                    isSelected && styles.themeOptionActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={18}
                    color={
                      isSelected
                        ? theme.colors.onPrimary
                        : theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      isSelected && styles.themeOptionTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Custom Categories Section */}
        <View style={[styles.sectionHeader, styles.categoriesSectionHeader]}>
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
            <Ionicons name="add" size={16} color={theme.colors.onPrimary} />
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
                  color={theme.colors.primaryGlow}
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
                  color={theme.colors.primaryGlow}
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

        {/* App Guide / Welcome Tour Section */}
        <Text style={styles.groupLabel}>Guide & Overview</Text>
        <Pressable
          onPress={() => router.push('/welcome' as any)}
          style={({ pressed }) => [
            styles.card,
            styles.guideRow,
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={styles.categoryLeft}>
            <View style={styles.guideIconWrap}>
              <Ionicons
                name="sparkles-outline"
                size={18}
                color={theme.colors.secondaryGlow}
              />
            </View>
            <View style={styles.categoryMeta}>
              <Text style={styles.categoryLabel}>Welcome & Feature Guide</Text>
              <Text style={styles.categoryCount}>
                Explore streaks, calendars, reminders & custom categories
              </Text>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={theme.colors.textMuted}
          />
        </Pressable>

        {/* About & Local-First Privacy Section */}
        <Text style={styles.groupLabel}>About & Privacy</Text>
        <View style={[styles.card, styles.aboutCard]}>
          <View style={styles.aboutRow}>
            <View style={styles.aboutIconWrap}>
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={theme.colors.successGlow}
              />
            </View>
            <View style={styles.categoryMeta}>
              <Text style={styles.categoryLabel}>100% Local-First Privacy</Text>
              <Text style={styles.categoryCount}>
                No accounts, ads, or cloud tracking. Your goals, logs, and reminders stay privately on your device.
              </Text>
            </View>
          </View>
          <View style={styles.aboutFooter}>
            <Text style={styles.aboutVersionLabel}>Goal Management</Text>
            <Text style={styles.aboutVersionValue}>Version {appVersion}</Text>
          </View>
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

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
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
  categoriesSectionHeader: {
    marginTop: 24,
  },
  sectionTitleWrap: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  sectionSubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  themeCard: {
    padding: 10,
  },
  themeOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  themeOptionActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  themeOptionText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  themeOptionTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
    ...theme.shadows.glowIndigo,
  },
  addButtonText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.onPrimary,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    ...theme.shadows.subtle,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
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
    borderRadius: theme.radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryMeta: {
    flex: 1,
  },
  categoryLabel: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.text,
  },
  categoryCount: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textMuted,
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
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActionBtn: {
    borderColor: `${theme.colors.danger}40`,
    backgroundColor: `${theme.colors.danger}10`,
  },
  defaultBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  defaultBadgeText: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.medium,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.primary}15`,
    borderWidth: 1,
    borderColor: theme.colors.borderGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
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
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}12`,
  },
  emptyButtonText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
  },
  groupLabel: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
    marginTop: 24,
    marginBottom: 10,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  guideIconWrap: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.secondary}18`,
    borderWidth: 1,
    borderColor: `${theme.colors.secondary}40`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionsSection: {
    marginBottom: 24,
  },
  permissionCard: {
    borderColor: `${theme.colors.warning}50`,
  },
  permissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 10,
  },
  permissionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.warning}18`,
    borderWidth: 1,
    borderColor: `${theme.colors.warning}45`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.warning,
  },
  permissionActionText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: '#ffffff',
  },
  aboutCard: {
    paddingVertical: 14,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  aboutIconWrap: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.successGlow}18`,
    borderWidth: 1,
    borderColor: `${theme.colors.successGlow}45`,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  aboutFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  aboutVersionLabel: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  aboutVersionValue: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
  },
});
