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
import { Theme } from './Theme';
import { CategoryIcon } from './CategoryIcon';
import { CategoryBuilderModal } from './CategoryBuilderModal';
import { ReminderModal } from './ReminderModal';
import { Goal, useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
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
    if (isEdit && !isDirty) return;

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
                  color={Theme.colors.textMuted}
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
            placeholderTextColor={Theme.colors.textMuted}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {/* Description Input */}
          <Text style={styles.label}>Description / Sub-tasks</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="e.g. Write code for 30 minutes, solve 2 algorithm puzzles..."
            placeholderTextColor={Theme.colors.textMuted}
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
              const priorityColor = Theme.colors.priority[p];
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
                      { color: isSelected ? '#000' : priorityColor },
                      isSelected && { fontWeight: Theme.fonts.weight.bold },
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
                      ? Theme.colors.warning
                      : reminder.enabled
                        ? Theme.colors.secondaryGlow
                        : Theme.colors.textSecondary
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
                  reminder.enabled && { color: Theme.colors.secondaryGlow },
                  reminderExpired && { color: Theme.colors.warning },
                ]}
              >
                {reminder.enabled ? 'Edit' : 'Add'}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={Theme.colors.textMuted}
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
                color={Theme.colors.secondaryGlow}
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
                            : `${Theme.colors.border}50`,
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
                            : Theme.colors.textSecondary
                        }
                      />
                    </View>
                    <Text
                      style={[
                        styles.categoryText,
                        {
                          color: isSelected
                            ? Theme.colors.text
                            : Theme.colors.textSecondary,
                        },
                        isSelected && {
                          fontWeight: Theme.fonts.weight.semibold,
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
            disabled={isEdit && !isDirty}
            style={({ pressed }) => [
              styles.submitButton,
              isEdit && !isDirty && styles.submitButtonDisabled,
              pressed &&
                !(isEdit && !isDirty) && {
                  opacity: 0.9,
                  transform: [{ scale: 0.98 }],
                },
            ]}
          >
            <Text
              style={[
                styles.submitButtonText,
                isEdit && !isDirty && styles.submitButtonTextDisabled,
              ]}
            >
              {isEdit
                ? isDirty
                  ? 'Save Changes'
                  : 'No Changes'
                : 'Create Goal'}
            </Text>
            <Ionicons
              name={isEdit ? 'checkmark-done' : 'arrow-forward'}
              size={18}
              color={isEdit && !isDirty ? Theme.colors.textMuted : '#000'}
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

const styles = StyleSheet.create({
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
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 20,
    ...Theme.shadows.subtle,
  },
  title: {
    fontSize: Theme.fonts.size.xxl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    marginBottom: 14,
    lineHeight: 20,
  },
  contextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(9, 13, 22, 0.45)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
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
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
  },
  statusPillDone: {
    backgroundColor: `${Theme.colors.success}18`,
    borderColor: Theme.colors.success,
  },
  statusPillPending: {
    backgroundColor: `${Theme.colors.warning}15`,
    borderColor: Theme.colors.warning,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.semibold,
  },
  statusPillTextDone: {
    color: Theme.colors.successGlow,
  },
  statusPillTextPending: {
    color: Theme.colors.warning,
  },
  label: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: 'rgba(9, 13, 22, 0.6)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    padding: 12,
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.md,
  },
  inputError: {
    borderColor: Theme.colors.danger,
  },
  textArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  errorText: {
    color: Theme.colors.danger,
    fontSize: Theme.fonts.size.xs,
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
    borderRadius: Theme.radius.md,
    paddingVertical: 12,
    marginHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
  },
  recurringRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 14,
    marginTop: 20,
  },
  recurringLeft: {
    flex: 1,
    paddingRight: 10,
  },
  recurringTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  recurringSubtitle: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 4,
  },
  switchBase: {
    width: 48,
    height: 26,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(30, 41, 75, 0.6)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 2,
    justifyContent: 'center',
  },
  switchBaseActive: {
    backgroundColor: Theme.colors.secondary,
    borderColor: Theme.colors.secondaryGlow,
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: Theme.radius.round,
    backgroundColor: Theme.colors.textSecondary,
  },
  switchThumbActive: {
    backgroundColor: '#000',
    transform: [{ translateX: 22 }],
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 12,
    marginTop: 12,
  },
  reminderRowActive: {
    borderColor: Theme.colors.borderGlow,
    backgroundColor: `${Theme.colors.secondary}10`,
  },
  reminderRowWarning: {
    borderColor: Theme.colors.warning,
    backgroundColor: `${Theme.colors.warning}10`,
  },
  reminderRowError: {
    borderColor: Theme.colors.danger,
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
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(30, 41, 75, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderIconBadgeActive: {
    backgroundColor: `${Theme.colors.secondary}22`,
  },
  reminderIconBadgeWarning: {
    backgroundColor: `${Theme.colors.warning}22`,
  },
  reminderTextCol: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  reminderSubtitle: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  reminderSubtitleActive: {
    color: Theme.colors.secondaryGlow,
  },
  reminderSubtitleWarning: {
    color: Theme.colors.warning,
  },
  reminderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reminderActionText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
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
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.bold,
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
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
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
    borderRadius: Theme.radius.round,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  categoryText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.regular,
    flex: 1,
  },
  submitButton: {
    backgroundColor: Theme.colors.secondary,
    borderRadius: Theme.radius.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    ...Theme.shadows.glowCyan,
  },
  submitButtonDisabled: {
    backgroundColor: 'rgba(30, 41, 75, 0.45)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    color: '#000',
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
  submitButtonTextDisabled: {
    color: Theme.colors.textMuted,
  },
});
