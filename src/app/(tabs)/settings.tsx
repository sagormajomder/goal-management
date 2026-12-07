import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BatteryOptimizationTipCard } from '../../components/BatteryOptimizationTipCard';
import { CategoryBuilderModal } from '../../components/CategoryBuilderModal';
import { CategoryIcon } from '../../components/CategoryIcon';
import { GoogleSyncCard } from '../../components/GoogleSyncCard';
import {
  ImportBackupModal,
  PendingBackupPreview,
} from '../../components/ImportBackupModal';
import { AppTheme } from '../../components/Theme';
import { Category, ImportDataMode, useGoals } from '../../context/GoalContext';
import { useNotification } from '../../context/NotificationContext';
import { ThemePreference, useTheme } from '../../context/ThemeContext';
import { WEEKDAY_OPTIONS } from '../../types/reminder';
import {
  ensureVisibleOnSurface,
  getContrastTextColor,
} from '../../utils/categoryAppearance';
import {
  createBackupPayload,
  exportBackupToDeviceAsync,
  getBackupFilename,
  GoalBackupPayload,
  pickBackupFileAsync,
  shareBackupToAppsAsync,
} from '../../utils/dataBackup';
import { useReminderPermissions } from '../../hooks/useReminderPermissions';
import { getWeekdayDaysFromWeekends } from '../../utils/repeatSchedule';

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

const WEEKEND_PRESETS: { label: string; days: number[] }[] = [
  { label: 'Sat & Sun', days: [1, 7] },
  { label: 'Fri & Sat', days: [6, 7] },
  { label: 'Fri Only', days: [6] },
  { label: 'Sat Only', days: [7] },
  { label: 'Sun Only', days: [1] },
];

export default function SettingsScreen() {
  const router = useRouter();
  const {
    categories,
    goals,
    weekendDays,
    setWeekendDays,
    longestStreak,
    deleteCategory,
    importBackupData,
  } = useGoals();
  const { showNotification, showToast } = useNotification();
  const { theme, themePreference, setThemePreference, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const appVersion = Constants.expoConfig?.version ?? '2.1.2';
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const {
    notificationPermission,
    batteryStatus,
    missingNotification: showMissingNotificationPermission,
    missingExactAlarm: showMissingExactAlarmPermission,
    hasAnyMissingPermission: showPermissionsSection,
    requestingNotification: requestingPermission,
    refreshPermissions,
    requestNotificationPermission,
    requestExactAlarmPermission,
    openBatterySettings,
  } = useReminderPermissions();
  const [backupBusy, setBackupBusy] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importModalMode, setImportModalMode] = useState<'paste' | 'preview'>(
    'preview',
  );
  const [pendingBackup, setPendingBackup] =
    useState<PendingBackupPreview | null>(null);
  const [importingData, setImportingData] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshPermissions();
    }, [refreshPermissions]),
  );

  const handleEnableNotifications = async () => {
    if (requestingPermission) return;

    const wasBlocked = Boolean(
      notificationPermission && !notificationPermission.canAskAgain,
    );
    const result = await requestNotificationPermission();
    if (wasBlocked) return;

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
  };

  const customCategories = useMemo(
    () => categories.filter(c => c.isCustom),
    [categories],
  );
  const defaultCategories = useMemo(
    () => categories.filter(c => !c.isCustom),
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

  const buildCurrentBackup = () => {
    const jsonContent = createBackupPayload({
      goals,
      categories,
      longestStreak,
      appVersion,
      themePreference,
      weekendDays,
    });
    const filename = getBackupFilename();
    return { jsonContent, filename };
  };

  const handleSaveToDevice = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const { jsonContent, filename } = buildCurrentBackup();
      const result = await exportBackupToDeviceAsync(jsonContent, filename);
      if (result.status === 'saved') {
        showToast({
          title: 'Backup Saved',
          message: `Saved ${result.filename} to ${result.locationLabel}.`,
          variant: 'success',
          icon: 'checkmark-circle-outline',
        });
      }
    } catch (error) {
      showNotification({
        title: 'Export Failed',
        message:
          error instanceof Error
            ? error.message
            : 'Could not save the backup file to your device.',
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleShareBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const { jsonContent, filename } = buildCurrentBackup();
      const result = await shareBackupToAppsAsync(jsonContent, filename);
      if (result.status === 'downloaded') {
        showToast({
          title: 'Backup Downloaded',
          message: `Downloaded ${result.filename}.`,
          variant: 'success',
          icon: 'download-outline',
        });
      } else if (result.status === 'unavailable') {
        showNotification({
          title: 'Sharing Unavailable',
          message:
            'System sharing is not available on this device. Use "Save to Device" instead.',
          variant: 'warning',
          icon: 'share-social-outline',
        });
      }
    } catch (error) {
      showNotification({
        title: 'Share Failed',
        message:
          error instanceof Error
            ? error.message
            : 'Could not share the backup file.',
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handlePickImportFile = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await pickBackupFileAsync();
      if (result.status === 'cancelled') return;
      if (result.status === 'error') {
        showNotification({
          title: 'Invalid Backup File',
          message: result.error,
          variant: 'warning',
          icon: 'alert-circle-outline',
        });
        return;
      }

      setPendingBackup({
        sourceLabel: result.filename,
        payload: result.payload,
        summary: result.summary,
      });
      setImportModalMode('preview');
      setImportModalVisible(true);
    } catch (error) {
      showNotification({
        title: 'Import Failed',
        message:
          error instanceof Error
            ? error.message
            : 'Could not read the selected backup file.',
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleOpenPasteImport = () => {
    setPendingBackup(null);
    setImportModalMode('paste');
    setImportModalVisible(true);
  };

  const handleConfirmImport = async (
    payload: GoalBackupPayload,
    mode: ImportDataMode,
  ) => {
    if (importingData) return;
    setImportingData(true);
    try {
      const result = await importBackupData(payload, mode);
      if (mode === 'replace' && payload.data.themePreference) {
        await setThemePreference(payload.data.themePreference);
      }

      setImportModalVisible(false);
      setPendingBackup(null);

      const summaryParts: string[] = [];
      if (mode === 'replace') {
        summaryParts.push(
          `Restored ${result.totalGoals} ${result.totalGoals === 1 ? 'goal' : 'goals'}`,
        );
      } else {
        summaryParts.push(
          `Added ${result.goalsAdded} ${result.goalsAdded === 1 ? 'goal' : 'goals'}`,
        );
        if (result.goalsSkipped > 0) {
          summaryParts.push(`${result.goalsSkipped} duplicates skipped`);
        }
      }
      if (result.categoriesAdded > 0) {
        summaryParts.push(
          `${result.categoriesAdded} ${result.categoriesAdded === 1 ? 'category' : 'categories'}`,
        );
      }

      if (result.permissionDenied) {
        await refreshPermissions();
        showNotification({
          title:
            mode === 'replace'
              ? 'Backup Restored (Reminders Off)'
              : 'Data Imported (Reminders Off)',
          message: `${summaryParts.join(' • ')}. Enable notifications so your imported reminders can fire.`,
          variant: 'warning',
          icon: 'notifications-off-outline',
          actions: [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Allow Notifications',
              style: 'primary',
              onPress: () => {
                handleEnableNotifications();
              },
            },
          ],
        });
      } else {
        showToast({
          title: mode === 'replace' ? 'Backup Restored' : 'Data Imported',
          message: summaryParts.join(' • '),
          variant: 'success',
          icon: 'checkmark-circle-outline',
        });
      }
    } catch (error) {
      showNotification({
        title: 'Import Failed',
        message:
          error instanceof Error
            ? error.message
            : 'An error occurred while importing your backup.',
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
    } finally {
      setImportingData(false);
    }
  };

  const renderCategoryRow = (cat: Category, isLast: boolean) => {
    const count = goalCountByCategory[cat.id] ?? 0;
    const visibleColor = ensureVisibleOnSurface(cat.color, isDark);
    const iconColor = getContrastTextColor(cat.color);

    return (
      <View
        key={cat.id}
        style={[styles.categoryRow, isLast && styles.categoryRowLast]}>
        <View style={styles.categoryLeft}>
          <View style={[styles.iconCircle, { backgroundColor: cat.color }]}>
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
              ]}>
              <Ionicons name='pencil-outline' size={16} color={visibleColor} />
            </Pressable>
            <Pressable
              onPress={() => handleDeleteCategory(cat)}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconActionBtn,
                styles.deleteActionBtn,
                pressed && { opacity: 0.7 },
              ]}>
              <Ionicons
                name='trash-outline'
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
        showsVerticalScrollIndicator={false}>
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
            {THEME_OPTIONS.map(option => {
              const isSelected = themePreference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setThemePreference(option.value)}
                  style={({ pressed }) => [
                    styles.themeOption,
                    isSelected && styles.themeOptionActive,
                    pressed && { opacity: 0.85 },
                  ]}>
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
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Conditional Permissions Needed (below Account & Appearance for calm top UX, grouped above Schedule/Weekends) */}
        {showPermissionsSection && (
          <View style={styles.permissionsSection}>
            <View style={[styles.sectionHeader, styles.categoriesSectionHeader]}>
              <View style={styles.sectionTitleWrap}>
                <Text style={styles.sectionTitle}>Permissions Needed</Text>
                <Text style={styles.sectionSubtitle}>
                  Enable these permissions for reliable reminder delivery
                </Text>
              </View>
            </View>

            <View style={[styles.card, styles.permissionCard]}>
              {showMissingNotificationPermission && (
                <View
                  style={[
                    styles.permissionRow,
                    showMissingExactAlarmPermission &&
                      styles.permissionRowDivider,
                  ]}>
                  <View style={styles.categoryLeft}>
                    <View style={styles.permissionIconWrap}>
                      <Ionicons
                        name='notifications-off-outline'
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
                    ]}>
                    <Text style={styles.permissionActionText}>
                      {notificationPermission?.canAskAgain
                        ? 'Allow'
                        : 'Open Settings'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {showMissingExactAlarmPermission && (
                <View style={styles.permissionRow}>
                  <View style={styles.categoryLeft}>
                    <View style={styles.permissionIconWrap}>
                      <Ionicons
                        name='alarm-outline'
                        size={18}
                        color={theme.colors.warning}
                      />
                    </View>
                    <View style={styles.categoryMeta}>
                      <Text style={styles.categoryLabel}>
                        Exact Reminder Timing
                      </Text>
                      <Text style={styles.categoryCount}>
                        Allow Alarms & reminders so Android delivers on time
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={requestExactAlarmPermission}
                    style={({ pressed }) => [
                      styles.permissionActionBtn,
                      pressed && { opacity: 0.85 },
                    ]}>
                    <Text style={styles.permissionActionText}>Allow</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Weekends & Weekdays Configuration Section */}
        <View style={[styles.sectionHeader, styles.categoriesSectionHeader]}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Weekends & Weekdays</Text>
            <Text style={styles.sectionSubtitle}>
              Match your country’s weekend days for Repeat & Reminder presets
            </Text>
          </View>
        </View>

        <View style={[styles.card, styles.weekendCard]}>
          <ScrollView
            horizontal={true}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.weekendPresetRow}>
            {WEEKEND_PRESETS.map(preset => {
              const sortedCurrent = [...weekendDays].sort((a, b) => a - b);
              const sortedPreset = [...preset.days].sort((a, b) => a - b);
              const active =
                sortedCurrent.length === sortedPreset.length &&
                sortedCurrent.every((d, i) => d === sortedPreset[i]);

              return (
                <Pressable
                  key={preset.label}
                  onPress={() => setWeekendDays(preset.days)}
                  style={({ pressed }) => [
                    styles.weekendPresetChip,
                    active && styles.weekendPresetChipActive,
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Text
                    style={[
                      styles.weekendPresetText,
                      active && styles.weekendPresetTextActive,
                    ]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={styles.weekendPickerHint}>
            Tap days to mark as Weekend (selected) vs Weekday:
          </Text>

          <View style={styles.weekendDaysRow}>
            {WEEKDAY_OPTIONS.map(day => {
              const isWeekend = weekendDays.includes(day.value);
              return (
                <Pressable
                  key={day.value}
                  onPress={() => {
                    if (isWeekend) {
                      setWeekendDays(weekendDays.filter(d => d !== day.value));
                    } else {
                      if (weekendDays.length >= 6) {
                        showToast({
                          title: 'Keep at least 1 Weekday',
                          message: 'At least one day must remain a weekday.',
                          variant: 'warning',
                        });
                        return;
                      }
                      setWeekendDays([...weekendDays, day.value]);
                    }
                  }}
                  style={[
                    styles.weekendDayPill,
                    isWeekend && styles.weekendDayPillActive,
                  ]}>
                  <Text
                    style={[
                      styles.weekendDayText,
                      isWeekend && styles.weekendDayTextActive,
                    ]}>
                    {day.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.weekendSummaryBox}>
            <Text style={styles.weekendSummaryText}>
              <Text style={styles.weekendSummaryBold}>Weekends: </Text>
              {weekendDays.length > 0
                ? weekendDays
                    .map(
                      d =>
                        WEEKDAY_OPTIONS.find(opt => opt.value === d)
                          ?.shortLabel ?? '',
                    )
                    .filter(Boolean)
                    .join(', ')
                : 'None'}
              {'   •   '}
              <Text style={styles.weekendSummaryBold}>Weekdays: </Text>
              {getWeekdayDaysFromWeekends(weekendDays)
                .map(
                  d =>
                    WEEKDAY_OPTIONS.find(opt => opt.value === d)?.shortLabel ??
                    '',
                )
                .filter(Boolean)
                .join(', ')}
            </Text>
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
            ]}>
            <Ionicons name='add' size={16} color={theme.colors.onPrimary} />
            <Text style={styles.addButtonText}>New</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          {customCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <Ionicons
                  name='pricetags-outline'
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
                ]}>
                <Ionicons
                  name='add-circle-outline'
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

        {/* Data Backup & Restore Section */}
        <View style={[styles.sectionHeader, styles.categoriesSectionHeader]}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Data Backup & Restore</Text>
            <Text style={styles.sectionSubtitle}>
              Sync via Google Drive or export and import JSON backups anytime
            </Text>
          </View>
        </View>

        <View style={styles.cloudSyncWrap}>
          <GoogleSyncCard />
        </View>

        <View style={styles.card}>
          {[
            {
              key: 'save',
              title: 'Save Backup to Device',
              subtitle: 'Save a .json file to your phone storage or Downloads',
              icon: 'download-outline' as const,
              iconColor: theme.colors.primaryGlow,
              wrapStyle: styles.exportIconWrap,
              onPress: handleSaveToDevice,
            },
            {
              key: 'share',
              title: 'Share Backup',
              subtitle:
                'Send via WhatsApp, Telegram, Gmail, Drive & other apps',
              icon: 'share-social-outline' as const,
              iconColor: theme.colors.secondaryGlow,
              wrapStyle: styles.shareIconWrap,
              onPress: handleShareBackup,
            },
            {
              key: 'import',
              title: 'Import from Backup File',
              subtitle: 'Choose a .json backup file to merge or restore',
              icon: 'folder-open-outline' as const,
              iconColor: theme.colors.successGlow,
              wrapStyle: styles.importIconWrap,
              onPress: handlePickImportFile,
            },
            {
              key: 'paste',
              title: 'Paste Backup JSON',
              subtitle: 'Restore directly from copied backup JSON text',
              icon: 'clipboard-outline' as const,
              iconColor: theme.colors.warning,
              wrapStyle: styles.pasteIconWrap,
              onPress: handleOpenPasteImport,
            },
          ].map((item, idx, list) => (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              disabled={backupBusy}
              style={({ pressed }) => [
                styles.actionRow,
                idx === list.length - 1 && styles.categoryRowLast,
                pressed && { opacity: 0.75 },
              ]}>
              <View style={styles.categoryLeft}>
                <View style={[styles.actionIconWrap, item.wrapStyle]}>
                  <Ionicons name={item.icon} size={18} color={item.iconColor} />
                </View>
                <View style={styles.categoryMeta}>
                  <Text style={styles.categoryLabel}>{item.title}</Text>
                  <Text style={styles.categoryCount}>{item.subtitle}</Text>
                </View>
              </View>
              <Ionicons
                name='chevron-forward'
                size={18}
                color={theme.colors.textMuted}
              />
            </Pressable>
          ))}
        </View>

        {/* App Guide / Welcome Tour Section */}
        <Text style={styles.groupLabel}>Guide & Overview</Text>
        <Pressable
          onPress={() => router.push('/welcome' as any)}
          style={({ pressed }) => [
            styles.card,
            styles.guideRow,
            pressed && { opacity: 0.85 },
          ]}>
          <View style={styles.categoryLeft}>
            <View style={styles.guideIconWrap}>
              <Ionicons
                name='sparkles-outline'
                size={18}
                color={theme.colors.secondaryGlow}
              />
            </View>
            <View style={styles.categoryMeta}>
              <Text style={styles.categoryLabel}>Welcome & Feature Guide</Text>
              <Text style={styles.categoryCount}>
                Explore streaks, calendars, reminders, cloud sync & guest mode
              </Text>
            </View>
          </View>
          <Ionicons
            name='chevron-forward'
            size={18}
            color={theme.colors.textMuted}
          />
        </Pressable>

        {/* Background Battery Optimization Tips Card (Android only, below Guide & Overview) */}
        <BatteryOptimizationTipCard
          batteryStatus={batteryStatus}
          onOpenBatterySettings={openBatterySettings}
        />

        {/* About & Local-First Privacy Section */}
        <Text style={styles.groupLabel}>About & Privacy</Text>
        <Pressable
          onPress={() => router.push('/privacy-policy' as any)}
          accessibilityRole='button'
          accessibilityLabel='Read full privacy policy'
          style={({ pressed }) => [
            styles.card,
            styles.aboutCard,
            pressed && { opacity: 0.85 },
          ]}>
          <View style={styles.aboutRow}>
            <View style={styles.aboutIconWrap}>
              <Ionicons
                name='shield-checkmark-outline'
                size={18}
                color={theme.colors.successGlow}
              />
            </View>
            <View style={styles.categoryMeta}>
              <Text style={styles.categoryLabel}>Local-First Privacy</Text>
              <Text style={styles.categoryCount}>
                No ads or tracking. Data stays on your device, with optional private Google Drive App Data backup.
              </Text>
            </View>
            <Ionicons
              name='chevron-forward'
              size={18}
              color={theme.colors.textMuted}
            />
          </View>
          <View style={styles.aboutFooter}>
            <Text style={styles.aboutVersionLabel}>Goal Management</Text>
            <Text style={styles.aboutVersionValue}>Version {appVersion}</Text>
          </View>
        </Pressable>
      </ScrollView>

      <CategoryBuilderModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
          setEditingCategory(null);
        }}
        initialCategory={editingCategory}
      />

      <ImportBackupModal
        visible={importModalVisible}
        mode={importModalMode}
        initialPreview={pendingBackup}
        importing={importingData}
        onClose={() => {
          if (!importingData) {
            setImportModalVisible(false);
            setPendingBackup(null);
          }
        }}
        onConfirmImport={handleConfirmImport}
      />
    </View>
  );
}

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },
    cloudSyncWrap: {
      marginBottom: 12,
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
    weekendCard: {
      padding: 14,
      gap: 12,
    },
    weekendPresetRow: {
      gap: 8,
    },
    weekendPresetChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
    },
    weekendPresetChipActive: {
      borderColor: theme.colors.secondaryGlow,
      backgroundColor: `${theme.colors.secondary}20`,
    },
    weekendPresetText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    weekendPresetTextActive: {
      color: theme.colors.secondaryGlow,
    },
    weekendPickerHint: {
      fontSize: 11,
      color: theme.colors.textMuted,
    },
    weekendDaysRow: {
      flexDirection: 'row',
      gap: 5,
    },
    weekendDayPill: {
      flex: 1,
      height: 36,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    weekendDayPillActive: {
      borderColor: theme.colors.secondaryGlow,
      backgroundColor: `${theme.colors.secondary}24`,
    },
    weekendDayText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    weekendDayTextActive: {
      color: theme.colors.secondaryGlow,
      fontWeight: theme.fonts.weight.bold,
    },
    weekendSummaryBox: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surfaceMuted,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    weekendSummaryText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      lineHeight: 16,
    },
    weekendSummaryBold: {
      color: theme.colors.text,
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
      marginBottom: 4,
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
    permissionRowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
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
      color: getContrastTextColor(theme.colors.warning),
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
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    actionIconWrap: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    exportIconWrap: {
      backgroundColor: `${theme.colors.primary}18`,
      borderColor: theme.colors.borderGlow,
    },
    shareIconWrap: {
      backgroundColor: `${theme.colors.secondary}18`,
      borderColor: `${theme.colors.secondary}40`,
    },
    importIconWrap: {
      backgroundColor: `${theme.colors.successGlow}18`,
      borderColor: `${theme.colors.successGlow}45`,
    },
    pasteIconWrap: {
      backgroundColor: `${theme.colors.warning}18`,
      borderColor: `${theme.colors.warning}45`,
    },
  });
