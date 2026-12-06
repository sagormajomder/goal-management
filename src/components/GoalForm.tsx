import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppTheme } from './Theme';
import { CategoryIcon } from './CategoryIcon';
import { CategoryBuilderModal } from './CategoryBuilderModal';
import { ReminderModal } from './ReminderModal';
import { ReminderPermissionBanner } from './ReminderPermissionBanner';
import { RepeatConfigModal } from './RepeatConfigModal';
import { ToggleSwitch } from './ToggleSwitch';
import { Goal, useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import { useReminderPermissions } from '../hooks/useReminderPermissions';
import { GoalReminder, MAX_REMINDERS_PER_GOAL } from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import { parseValidDate } from '../utils/dateUtils';
import {
  createDefaultRepeatConfig,
  formatRepeatSummary,
  normalizeRepeatConfig,
} from '../utils/repeatSchedule';
import {
  createDistinctDefaultReminder,
  deduplicateReminders,
  formatReminderSummary,
  getReminderSignature,
  isReminderExpired,
  normalizeGoalReminders,
} from '../utils/reminderFormatting';
import { getContrastTextColor } from '../utils/categoryAppearance';

const PRIORITIES: Goal['priority'][] = ['low', 'medium', 'high'];

const normalizeRemindersForCompare = (
  reminders: ReadonlyArray<GoalReminder>,
  isRecurring: boolean,
) =>
  reminders
    .filter((r) => r.enabled)
    .map((r) => ({
      sig: getReminderSignature({
        ...r,
        matchRepeatSchedule: isRecurring ? r.matchRepeatSchedule : false,
        offsetDays: isRecurring && r.matchRepeatSchedule ? r.offsetDays : 0,
      }),
      note: r.note?.trim() || '',
    }))
    .sort((a, b) => a.sig.localeCompare(b.sig));

interface GoalFormProps {
  mode: 'add' | 'edit';
  initialGoal?: Goal;
  bottomPadding?: number;
  onDirtyChange?: (isDirty: boolean) => void;
  onSuccess?: (result: {
    goalTitle: string;
    reminderSummary?: string;
    permissionDenied?: boolean;
  }) => void;
}

/**
 * Shared goal creation and editing form with modal-based reminder & custom category builders.
 */
export const GoalForm: React.FC<GoalFormProps> = ({
  mode,
  initialGoal,
  bottomPadding = 40,
  onDirtyChange,
  onSuccess,
}) => {
  const { categories, weekendDays, addGoal, editGoal } = useGoals();
  const { showNotification } = useNotification();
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

  const isEdit = mode === 'edit';

  // Form State
  const [title, setTitle] = useState(initialGoal?.title ?? '');
  const [description, setDescription] = useState(
    initialGoal?.description ?? '',
  );
  const [priority, setPriority] = useState<Goal['priority']>(
    initialGoal?.priority ?? 'medium',
  );
  const [categoryId, setCategoryId] = useState(
    initialGoal?.category ?? 'personal',
  );
  const [isRecurring, setIsRecurring] = useState(
    Boolean(initialGoal?.isRecurring),
  );
  const [repeatConfig, setRepeatConfig] = useState<RepeatConfig>(() => {
    const anchor = initialGoal?.createdAt
      ? (parseValidDate(initialGoal.createdAt) ?? new Date())
      : new Date();
    return initialGoal?.repeatConfig
      ? normalizeRepeatConfig(initialGoal.repeatConfig, anchor)
      : createDefaultRepeatConfig(anchor);
  });
  const [reminders, setReminders] = useState<GoalReminder[]>(() =>
    initialGoal ? normalizeGoalReminders(initialGoal) : [],
  );
  const [originalExpiredIds] = useState<Set<string>>(() => {
    if (!initialGoal) return new Set();
    return new Set(
      normalizeGoalReminders(initialGoal)
        .filter((r) => isReminderExpired(r))
        .map((r) => r.id),
    );
  });
  const [touchedReminderIds, setTouchedReminderIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [reminderError, setReminderError] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Triggers
  const [showRepeatModal, setShowRepeatModal] = useState(false);
  const [reminderModalState, setReminderModalState] = useState<{
    visible: boolean;
    mode: 'add' | 'edit';
    draft: GoalReminder;
  }>(() => ({
    visible: false,
    mode: 'add',
    draft: createDistinctDefaultReminder(Boolean(initialGoal?.isRecurring), []),
  }));
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  // Sync form fields when opening or switching target goal in edit mode
  useEffect(() => {
    if (isEdit && initialGoal) {
      setTitle(initialGoal.title);
      setDescription(initialGoal.description);
      setPriority(initialGoal.priority);
      setCategoryId(initialGoal.category);
      setIsRecurring(Boolean(initialGoal.isRecurring));
      const anchor = parseValidDate(initialGoal.createdAt) ?? new Date();
      setRepeatConfig(
        initialGoal.repeatConfig
          ? normalizeRepeatConfig(initialGoal.repeatConfig, anchor)
          : createDefaultRepeatConfig(anchor),
      );
      setReminders(normalizeGoalReminders(initialGoal));
      setTouchedReminderIds(new Set());
      setReminderError('');
      setError('');
    }
    // Intentionally keyed on goal id so editing isn't overwritten on category updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, initialGoal?.id]);

  // Fall back to personal if the currently selected category was deleted
  useEffect(() => {
    if (!categories.some((c) => c.id === categoryId)) {
      setCategoryId('personal');
    }
  }, [categories, categoryId]);

  const isDirty = useMemo(() => {
    if (!isEdit || !initialGoal) return true;

    const currentReminders = JSON.stringify(
      normalizeRemindersForCompare(reminders, isRecurring),
    );
    const originalReminders = JSON.stringify(
      normalizeRemindersForCompare(
        normalizeGoalReminders(initialGoal),
        Boolean(initialGoal.isRecurring),
      ),
    );

    const anchor = parseValidDate(initialGoal.createdAt) ?? new Date();
    const originalRepeat = initialGoal.isRecurring
      ? JSON.stringify(
          initialGoal.repeatConfig
            ? normalizeRepeatConfig(initialGoal.repeatConfig, anchor)
            : createDefaultRepeatConfig(anchor),
        )
      : '';
    const currentRepeat = isRecurring
      ? JSON.stringify(normalizeRepeatConfig(repeatConfig, anchor))
      : '';

    return (
      title.trim() !== initialGoal.title.trim() ||
      description.trim() !== initialGoal.description.trim() ||
      priority !== initialGoal.priority ||
      categoryId !== initialGoal.category ||
      isRecurring !== Boolean(initialGoal.isRecurring) ||
      currentRepeat !== originalRepeat ||
      currentReminders !== originalReminders
    );
  }, [
    isEdit,
    initialGoal,
    title,
    description,
    priority,
    categoryId,
    isRecurring,
    repeatConfig,
    reminders,
  ]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const openAddReminderModal = () => {
    if (reminders.length >= MAX_REMINDERS_PER_GOAL) return;
    setReminderModalState({
      visible: true,
      mode: 'add',
      draft: createDistinctDefaultReminder(isRecurring, reminders),
    });
  };

  const openEditReminderModal = (target: GoalReminder) => {
    setReminderModalState({
      visible: true,
      mode: 'edit',
      draft: { ...target },
    });
  };

  const handleSaveReminder = (next: GoalReminder) => {
    setReminders((prev) => {
      const exists = prev.some((item) => item.id === next.id);
      const updated = exists
        ? prev.map((item) => (item.id === next.id ? next : item))
        : [...prev, next];
      return deduplicateReminders(updated);
    });
    setTouchedReminderIds((prev) => new Set(prev).add(next.id));
    if (reminderError) setReminderError('');
  };

  const handleRemoveReminder = (id: string) => {
    setReminders((prev) => prev.filter((item) => item.id !== id));
    if (reminderError) setReminderError('');
  };

  const handleSubmit = async () => {
    if (isSubmitting || (isEdit && !isDirty)) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please provide a title for your goal.');
      return;
    }

    const hasInvalidExpiredOnce = reminders.some((rem) => {
      if (rem.matchRepeatSchedule || rem.frequency !== 'once') return false;
      if (!isReminderExpired(rem)) return false;
      const wasOriginallyExpired = isEdit && originalExpiredIds.has(rem.id);
      return !wasOriginallyExpired || touchedReminderIds.has(rem.id);
    });
    if (hasInvalidExpiredOnce) {
      setReminderError(
        'One or more one-time reminders are in the past. Tap to reschedule or remove them.',
      );
      return;
    }

    const reminderSummary =
      reminders.length === 0
        ? undefined
        : reminders.length === 1
          ? formatReminderSummary(
              reminders[0],
              new Date(),
              isRecurring ? repeatConfig : null,
              weekendDays,
            )
          : `${reminders.length} reminders`;

    setIsSubmitting(true);
    try {
      if (isEdit && initialGoal) {
        const result = await editGoal(
          initialGoal.id,
          trimmedTitle,
          description,
          priority,
          categoryId,
          isRecurring,
          reminders,
          isRecurring ? repeatConfig : undefined,
        );
        onSuccess?.({
          goalTitle: trimmedTitle,
          reminderSummary,
          permissionDenied: result?.notificationStatus?.permissionDenied,
        });
        return;
      }

      const result = await addGoal(
        trimmedTitle,
        description,
        priority,
        categoryId,
        isRecurring,
        reminders,
        isRecurring ? repeatConfig : undefined,
      );

      // Reset form after creation
      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategoryId('personal');
      setIsRecurring(false);
      setRepeatConfig(createDefaultRepeatConfig());
      setReminders([]);
      setTouchedReminderIds(new Set());
      setReminderError('');
      setError('');

      onSuccess?.({
        goalTitle: trimmedTitle,
        reminderSummary,
        permissionDenied: result.notificationStatus?.permissionDenied,
      });
    } catch (e) {
      console.error(e);
      showNotification({
        title: isEdit ? 'Update Failed' : 'Creation Failed',
        message: isEdit
          ? 'Could not save changes to your goal. Please try again.'
          : 'Failed to create goal. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  const editCreatedDate = initialGoal
    ? new Date(initialGoal.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';
  const completionsCount = initialGoal?.completedDates?.length ?? 0;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      style={styles.keyboardContainer}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: bottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        nestedScrollEnabled={true}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <Text style={styles.title}>
            {isEdit ? 'Update Goal Details' : 'Define a New Goal'}
          </Text>
          <Text style={styles.subtitle}>
            {isEdit
              ? 'Refine your goal title, priority, schedule, or category.'
              : 'Success starts with clear, measurable achievements.'}
          </Text>

          {/* Edit Mode Context Strip */}
          {isEdit && initialGoal && (
            <View style={styles.contextStrip}>
              <View style={styles.contextItem}>
                <Ionicons
                  name="calendar-outline"
                  size={13}
                  color={theme.colors.textMuted}
                />
                <Text style={styles.contextText}>Created {editCreatedDate}</Text>
              </View>
              <View
                style={[
                  styles.statusPill,
                  initialGoal.completed
                    ? styles.statusPillDone
                    : styles.statusPillPending,
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    initialGoal.completed
                      ? styles.statusPillTextDone
                      : styles.statusPillTextPending,
                  ]}
                >
                  {initialGoal.isRecurring
                    ? `${completionsCount} completions`
                    : initialGoal.completed
                      ? 'Completed'
                      : 'Pending'}
                </Text>
              </View>
            </View>
          )}

          {/* Title Input */}
          <Text style={styles.label}>Goal Title</Text>
          <TextInput
            style={[styles.input, error ? styles.inputError : null]}
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              if (error) setError('');
            }}
            placeholder="e.g. Daily Coding Practice"
            placeholderTextColor={theme.colors.textMuted}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {/* Description Input */}
          <Text style={styles.label}>Description / Sub-tasks</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="e.g. Write code for 30 minutes, solve 2 algorithm puzzles..."
            placeholderTextColor={theme.colors.textMuted}
            multiline={true}
            numberOfLines={3}
            textAlignVertical="top"
            scrollEnabled={false}
          />

          {/* Priority Selector */}
          <Text style={styles.label}>Priority Level</Text>
          <View style={styles.priorityContainer}>
            {PRIORITIES.map((p) => {
              const isSelected = priority === p;
              const priorityColor = theme.colors.priority[p];
              return (
                <Pressable
                  key={p}
                  onPress={() => setPriority(p)}
                  style={[
                    styles.priorityChip,
                    { borderColor: priorityColor },
                    isSelected && { backgroundColor: priorityColor },
                  ]}
                >
                  <Text
                    style={[
                      styles.priorityText,
                      { color: isSelected ? getContrastTextColor(priorityColor) : priorityColor },
                      isSelected && { fontWeight: theme.fonts.weight.bold },
                    ]}
                  >
                    {p.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Repeat Goal Switch Toggle */}
          <View style={styles.recurringRow}>
            <View style={styles.recurringLeft}>
              <Text style={styles.recurringTitle}>Repeat Goal 🔄</Text>
              <Text style={styles.recurringSubtitle}>
                {isEdit
                  ? 'Switching mode keeps your past completion history'
                  : 'Repeat on a custom schedule and track past progress'}
              </Text>
            </View>
            <ToggleSwitch
              value={isRecurring}
              accessibilityLabel="Repeat Goal"
              onValueChange={() => {
                const nextRecurring = !isRecurring;
                setIsRecurring(nextRecurring);
                if (!nextRecurring) {
                  setReminders((prev) =>
                    deduplicateReminders(
                      prev.map((rem) =>
                        rem.matchRepeatSchedule
                          ? { ...rem, matchRepeatSchedule: false, offsetDays: undefined }
                          : rem,
                      ),
                    ),
                  );
                }
              }}
            />
          </View>

          {/* Repeat Schedule Configuration Trigger Row */}
          {isRecurring && (
            <Pressable
              onPress={() => setShowRepeatModal(true)}
              style={({ pressed }) => [
                styles.repeatConfigRow,
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={styles.reminderLeft}>
                <View style={styles.repeatIconBadge}>
                  <Ionicons
                    name="repeat"
                    size={18}
                    color={theme.colors.secondaryGlow}
                  />
                </View>
                <View style={styles.reminderTextCol}>
                  <Text style={styles.reminderTitle}>Repeat Schedule</Text>
                  <Text style={styles.repeatConfigSubtitle} numberOfLines={2}>
                    {formatRepeatSummary(repeatConfig, weekendDays)}
                  </Text>
                </View>
              </View>
              <View style={styles.reminderRight}>
                <Text style={styles.repeatActionText}>Configure</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={theme.colors.textMuted}
                />
              </View>
            </Pressable>
          )}

          {/* Google Calendar-style Multi-Reminder Section */}
          <View style={styles.remindersSection}>
            <View style={styles.remindersHeaderRow}>
              <Text style={styles.sectionHeaderLabel}>Reminders</Text>
              {reminders.length > 0 && (
                <Text style={styles.remindersCountText}>
                  {reminders.length}/{MAX_REMINDERS_PER_GOAL}
                </Text>
              )}
            </View>

            {reminders.length > 0 && (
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
                style={styles.reminderPermissionBanner}
              />
            )}

            <View
              style={[
                styles.remindersCard,
                reminderError ? styles.reminderRowError : null,
              ]}
            >
              {reminders.map((rem) => {
                const expired = Boolean(
                  !rem.matchRepeatSchedule && isReminderExpired(rem),
                );
                const summary = formatReminderSummary(
                  rem,
                  new Date(),
                  isRecurring ? repeatConfig : null,
                  weekendDays,
                );
                return (
                  <View key={rem.id} style={styles.reminderItemRow}>
                    <Pressable
                      onPress={() => openEditReminderModal(rem)}
                      style={({ pressed }) => [
                        styles.reminderItemMain,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <View
                        style={[
                          styles.reminderIconBadge,
                          expired
                            ? styles.reminderIconBadgeWarning
                            : styles.reminderIconBadgeActive,
                        ]}
                      >
                        <Ionicons
                          name="notifications"
                          size={16}
                          color={
                            expired
                              ? theme.colors.warning
                              : theme.colors.primaryGlow
                          }
                        />
                      </View>
                      <View style={styles.reminderTextCol}>
                        <Text
                          style={[
                            styles.reminderItemTitle,
                            expired && styles.reminderSubtitleWarning,
                          ]}
                          numberOfLines={1}
                        >
                          {expired ? `Expired • ${summary}` : summary}
                        </Text>
                        {rem.note ? (
                          <Text style={styles.reminderNotePreview} numberOfLines={1}>
                            {rem.note}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>

                    <Pressable
                      onPress={() => handleRemoveReminder(rem.id)}
                      hitSlop={8}
                      accessibilityLabel="Remove reminder"
                      style={({ pressed }) => [
                        styles.removeReminderBtn,
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <Ionicons
                        name="close"
                        size={16}
                        color={theme.colors.textMuted}
                      />
                    </Pressable>
                  </View>
                );
              })}

              {reminders.length < MAX_REMINDERS_PER_GOAL && (
                <Pressable
                  onPress={openAddReminderModal}
                  style={({ pressed }) => [
                    styles.addReminderRow,
                    reminders.length > 0 && styles.addReminderRowBorder,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <View style={styles.addReminderIcon}>
                    <Ionicons
                      name="add"
                      size={18}
                      color={theme.colors.primaryGlow}
                    />
                  </View>
                  <Text style={styles.addReminderText}>
                    {reminders.length === 0 ? 'Add reminder' : 'Add another reminder'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
          {reminderError ? (
            <Text style={styles.errorText}>{reminderError}</Text>
          ) : null}

          {/* Category Grid Section */}
          <View style={styles.categoryHeader}>
            <Text style={styles.label}>Category</Text>
            <Pressable
              onPress={() => setShowCategoryModal(true)}
              hitSlop={8}
              style={styles.addCategoryLink}
            >
              <Ionicons
                name="add"
                size={14}
                color={theme.colors.primaryGlow}
              />
              <Text style={styles.addCategoryLinkText}>New</Text>
            </Pressable>
          </View>

          <View style={styles.categoryGrid}>
            {categories.map((cat) => {
              const isSelected = categoryId === cat.id;
              const catColor = cat.color;
              const activeIconColor = getContrastTextColor(catColor);
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[
                    styles.categoryCard,
                    isSelected && {
                      backgroundColor: `${catColor}15`,
                      borderColor: catColor,
                    },
                  ]}
                >
                  <View style={styles.categoryCardLeft}>
                    <View
                      style={[
                        styles.categoryIconCircle,
                        {
                          backgroundColor: isSelected
                            ? catColor
                            : theme.colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <CategoryIcon
                        icon={cat.icon}
                        iconType={cat.iconType}
                        size={18}
                        color={
                          isSelected
                            ? activeIconColor
                            : theme.colors.textSecondary
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.categoryText,
                        {
                          color: isSelected
                            ? theme.colors.text
                            : theme.colors.textSecondary,
                        },
                        isSelected && {
                          fontWeight: theme.fonts.weight.semibold,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {cat.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Submit Button */}
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting || (isEdit && !isDirty)}
            style={({ pressed }) => [
              styles.submitButton,
              (isSubmitting || (isEdit && !isDirty)) && styles.submitButtonDisabled,
              pressed &&
                !(isSubmitting || (isEdit && !isDirty)) && {
                  opacity: 0.9,
                  transform: [{ scale: 0.98 }],
                },
            ]}
          >
            <Text
              style={[
                styles.submitButtonText,
                (isSubmitting || (isEdit && !isDirty)) && styles.submitButtonTextDisabled,
              ]}
            >
              {isSubmitting
                ? isEdit
                  ? 'Saving...'
                  : 'Creating...'
                : isEdit
                  ? isDirty
                    ? 'Save Changes'
                    : 'No Changes'
                  : 'Create Goal'}
            </Text>
            <Ionicons
              name={isEdit ? 'checkmark-done' : 'arrow-forward'}
              size={18}
              color={
                isSubmitting || (isEdit && !isDirty)
                  ? theme.colors.textMuted
                  : theme.colors.onPrimary
              }
            />
          </Pressable>
        </View>
      </ScrollView>

      {/* Modals */}
      <RepeatConfigModal
        visible={showRepeatModal}
        onClose={() => setShowRepeatModal(false)}
        value={repeatConfig}
        onSave={setRepeatConfig}
      />

      <ReminderModal
        visible={reminderModalState.visible}
        mode={reminderModalState.mode}
        onClose={() => {
          setReminderModalState((prev) => ({ ...prev, visible: false }));
          refreshPermissions();
        }}
        value={reminderModalState.draft}
        existingReminders={reminders}
        onSave={handleSaveReminder}
        onDelete={
          reminderModalState.mode === 'edit'
            ? () => handleRemoveReminder(reminderModalState.draft.id)
            : undefined
        }
        isRecurring={isRecurring}
        repeatConfig={isRecurring ? repeatConfig : null}
      />

      <CategoryBuilderModal
        visible={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        onSaved={(created) => setCategoryId(created.id)}
      />
    </KeyboardAvoidingView>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    padding: 16,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    ...theme.shadows.subtle,
  },
  title: {
    fontSize: theme.fonts.size.xxl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.textSecondary,
    marginBottom: 14,
    lineHeight: 20,
  },
  contextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  contextItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contextText: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.round,
    borderWidth: 1,
  },
  statusPillDone: {
    backgroundColor: `${theme.colors.success}18`,
    borderColor: theme.colors.success,
  },
  statusPillPending: {
    backgroundColor: `${theme.colors.warning}15`,
    borderColor: theme.colors.warning,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.semibold,
  },
  statusPillTextDone: {
    color: theme.colors.successGlow,
  },
  statusPillTextPending: {
    color: theme.colors.warning,
  },
  label: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    padding: 12,
    color: theme.colors.text,
    fontSize: theme.fonts.size.md,
  },
  inputError: {
    borderColor: theme.colors.danger,
  },
  textArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  errorText: {
    color: theme.colors.danger,
    fontSize: theme.fonts.size.xs,
    marginTop: 4,
  },
  priorityContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  priorityChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    marginHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.bold,
  },
  recurringRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    marginTop: 20,
  },
  recurringLeft: {
    flex: 1,
    paddingRight: 10,
  },
  recurringTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  recurringSubtitle: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  repeatConfigRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${theme.colors.secondary}10`,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: `${theme.colors.secondaryGlow}55`,
    padding: 12,
    marginTop: 10,
  },
  repeatIconBadge: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.secondary}22`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatConfigSubtitle: {
    fontSize: 11,
    color: theme.colors.secondaryGlow,
    fontWeight: theme.fonts.weight.medium,
    marginTop: 2,
  },
  repeatActionText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.secondaryGlow,
  },
  reminderRowError: {
    borderColor: theme.colors.danger,
  },
  reminderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
    paddingRight: 8,
  },
  reminderIconBadge: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderIconBadgeActive: {
    backgroundColor: `${theme.colors.primary}20`,
  },
  reminderIconBadgeWarning: {
    backgroundColor: `${theme.colors.warning}22`,
  },
  reminderTextCol: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  reminderSubtitleWarning: {
    color: theme.colors.warning,
  },
  reminderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  remindersSection: {
    marginTop: 16,
  },
  reminderPermissionBanner: {
    marginBottom: 10,
  },
  remindersHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionHeaderLabel: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  remindersCountText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.primaryGlow,
  },
  remindersCard: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  reminderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  reminderItemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 8,
  },
  reminderItemTitle: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.text,
  },
  reminderNotePreview: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  removeReminderBtn: {
    width: 30,
    height: 30,
    borderRadius: theme.radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addReminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  addReminderRowBorder: {
    backgroundColor: `${theme.colors.primary}06`,
  },
  addReminderIcon: {
    width: 30,
    height: 30,
    borderRadius: theme.radius.round,
    backgroundColor: `${theme.colors.primary}18`,
    borderWidth: 1,
    borderColor: `${theme.colors.primaryGlow}40`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addReminderText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.primaryGlow,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  addCategoryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 4,
  },
  addCategoryLinkText: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.bold,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  categoryCard: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 12,
    marginBottom: 10,
  },
  categoryCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.round,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  categoryText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.regular,
    flex: 1,
  },
  submitButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    ...theme.shadows.glowIndigo,
  },
  submitButtonDisabled: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    color: theme.colors.onPrimary,
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
  },
  submitButtonTextDisabled: {
    color: theme.colors.textMuted,
  },
});
