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
import { Ionicons } from '@expo/vector-icons';
import { AppTheme } from './Theme';
import { CategoryIcon } from './CategoryIcon';
import { CategoryBuilderModal } from './CategoryBuilderModal';
import { ReminderModal } from './ReminderModal';
import { Goal, useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import { GoalReminder } from '../types/reminder';
import {
  createDefaultReminder,
  formatReminderSummary,
  isReminderExpired,
} from '../utils/reminderFormatting';
import { getContrastTextColor } from '../utils/categoryAppearance';

const PRIORITIES: Goal['priority'][] = ['low', 'medium', 'high'];

const normalizeReminderForCompare = (
  reminder: GoalReminder | undefined,
  isRecurring: boolean,
) => {
  if (!reminder || !reminder.enabled) {
    return { enabled: false };
  }
  return {
    enabled: true,
    frequency: reminder.frequency,
    hour: reminder.hour,
    minute: reminder.minute,
    dateKey: reminder.frequency === 'once' ? reminder.dateKey : undefined,
    weekdays:
      reminder.frequency === 'weekly'
        ? [...(reminder.weekdays ?? [])].sort((a, b) => a - b)
        : undefined,
    monthDay: reminder.frequency === 'monthly' ? reminder.monthDay : undefined,
    note: reminder.note?.trim() || '',
    isRecurring,
  };
};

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
  const { categories, addGoal, editGoal } = useGoals();
  const { showNotification } = useNotification();
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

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
  const [reminder, setReminder] = useState<GoalReminder>(() =>
    initialGoal?.reminder
      ? { ...initialGoal.reminder }
      : createDefaultReminder(Boolean(initialGoal?.isRecurring)),
  );
  const [reminderTouched, setReminderTouched] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Triggers
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  // Sync form fields when opening or switching target goal in edit mode
  useEffect(() => {
    if (isEdit && initialGoal) {
      setTitle(initialGoal.title);
      setDescription(initialGoal.description);
      setPriority(initialGoal.priority);
      setCategoryId(initialGoal.category);
      setIsRecurring(Boolean(initialGoal.isRecurring));
      setReminder(
        initialGoal.reminder
          ? { ...initialGoal.reminder }
          : createDefaultReminder(Boolean(initialGoal.isRecurring)),
      );
      setReminderTouched(false);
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

    const currentReminder = JSON.stringify(
      normalizeReminderForCompare(reminder, isRecurring),
    );
    const originalReminder = JSON.stringify(
      normalizeReminderForCompare(
        initialGoal.reminder,
        Boolean(initialGoal.isRecurring),
      ),
    );

    return (
      title.trim() !== initialGoal.title.trim() ||
      description.trim() !== initialGoal.description.trim() ||
      priority !== initialGoal.priority ||
      categoryId !== initialGoal.category ||
      isRecurring !== Boolean(initialGoal.isRecurring) ||
      currentReminder !== originalReminder
    );
  }, [
    isEdit,
    initialGoal,
    title,
    description,
    priority,
    categoryId,
    isRecurring,
    reminder,
  ]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleReminderChange = (next: GoalReminder) => {
    setReminder(next);
    setReminderTouched(true);
    if (reminderError) setReminderError('');
  };

  const handleSubmit = async () => {
    if (isSubmitting || (isEdit && !isDirty)) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please provide a title for your goal.');
      return;
    }

    const wasOriginallyExpired = Boolean(
      isEdit && initialGoal?.reminder && isReminderExpired(initialGoal.reminder),
    );
    if (
      reminder.enabled &&
      reminder.frequency === 'once' &&
      isReminderExpired(reminder) &&
      (!wasOriginallyExpired || reminderTouched)
    ) {
      setReminderError(
        'Please choose a future date and time for this one-time reminder.',
      );
      return;
    }

    const reminderSummary = reminder.enabled
      ? formatReminderSummary(reminder)
      : undefined;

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
          reminder,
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
        reminder,
      );

      // Reset form after creation
      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategoryId('personal');
      setIsRecurring(false);
      setReminder(createDefaultReminder(false));
      setReminderTouched(false);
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

  const reminderExpired = Boolean(
    reminder.enabled && isReminderExpired(reminder),
  );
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

          {/* Recurring Goal Switch Toggle */}
          <View style={styles.recurringRow}>
            <View style={styles.recurringLeft}>
              <Text style={styles.recurringTitle}>Recurring Goal 🔄</Text>
              <Text style={styles.recurringSubtitle}>
                {isEdit
                  ? 'Switching mode keeps your past completion history'
                  : 'Enable to track multiple completions over time'}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                const nextRecurring = !isRecurring;
                setIsRecurring(nextRecurring);
                if (!reminder.enabled && !reminderTouched) {
                  setReminder(createDefaultReminder(nextRecurring));
                }
              }}
              hitSlop={8}
              style={[
                styles.switchBase,
                isRecurring && styles.switchBaseActive,
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  isRecurring && styles.switchThumbActive,
                ]}
              />
            </Pressable>
          </View>

          {/* Compact Reminder Trigger Row (opens ReminderModal) */}
          <Pressable
            onPress={() => setShowReminderModal(true)}
            style={({ pressed }) => [
              styles.reminderRow,
              reminder.enabled && !reminderExpired && styles.reminderRowActive,
              reminderExpired && styles.reminderRowWarning,
              reminderError ? styles.reminderRowError : null,
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={styles.reminderLeft}>
              <View
                style={[
                  styles.reminderIconBadge,
                  reminder.enabled &&
                    !reminderExpired &&
                    styles.reminderIconBadgeActive,
                  reminderExpired && styles.reminderIconBadgeWarning,
                ]}
              >
                <Ionicons
                  name={
                    reminder.enabled
                      ? 'notifications'
                      : 'notifications-outline'
                  }
                  size={18}
                  color={
                    reminderExpired
                      ? theme.colors.warning
                      : reminder.enabled
                        ? theme.colors.primaryGlow
                        : theme.colors.textSecondary
                  }
                />
              </View>
              <View style={styles.reminderTextCol}>
                <Text style={styles.reminderTitle}>Goal Reminder</Text>
                <Text
                  style={[
                    styles.reminderSubtitle,
                    reminder.enabled &&
                      !reminderExpired &&
                      styles.reminderSubtitleActive,
                    reminderExpired && styles.reminderSubtitleWarning,
                  ]}
                  numberOfLines={1}
                >
                  {reminder.enabled
                    ? reminderExpired
                      ? `Expired (${formatReminderSummary(reminder)}) • Tap to reschedule`
                      : formatReminderSummary(reminder)
                    : 'Off • Tap to set a reminder'}
                </Text>
              </View>
            </View>

            <View style={styles.reminderRight}>
              <Text
                style={[
                  styles.reminderActionText,
                  reminder.enabled && { color: theme.colors.primaryGlow },
                  reminderExpired && { color: theme.colors.warning },
                ]}
              >
                {reminder.enabled ? 'Edit' : 'Add'}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.textMuted}
              />
            </View>
          </Pressable>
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
      <ReminderModal
        visible={showReminderModal}
        onClose={() => setShowReminderModal(false)}
        value={reminder}
        onSave={handleReminderChange}
        isRecurring={isRecurring}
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
  switchBase: {
    width: 48,
    height: 26,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 2,
    justifyContent: 'center',
  },
  switchBaseActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primaryGlow,
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.textSecondary,
  },
  switchThumbActive: {
    backgroundColor: theme.colors.onPrimary,
    transform: [{ translateX: 22 }],
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 12,
    marginTop: 12,
  },
  reminderRowActive: {
    borderColor: theme.colors.borderGlow,
    backgroundColor: `${theme.colors.primary}10`,
  },
  reminderRowWarning: {
    borderColor: theme.colors.warning,
    backgroundColor: `${theme.colors.warning}10`,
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
  reminderSubtitle: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  reminderSubtitleActive: {
    color: theme.colors.primaryGlow,
  },
  reminderSubtitleWarning: {
    color: theme.colors.warning,
  },
  reminderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reminderActionText: {
    fontSize: theme.fonts.size.xs,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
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
