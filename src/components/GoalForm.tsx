import React, { useEffect, useState } from 'react';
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
import { CustomColorPicker } from './CustomColorPicker';
import { ReminderSelector } from './ReminderSelector';
import { Goal, useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
import { GoalReminder } from '../types/reminder';
import {
  createDefaultReminder,
  formatReminderSummary,
  isReminderExpired,
} from '../utils/reminderFormatting';
import {
  CategoryIconType,
  extractLatestEmoji,
  getContrastTextColor,
} from '../utils/categoryAppearance';

const NEON_COLORS = [
  '#a855f7', // Purple
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#eab308', // Yellow
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
];

const PRESET_ICONS = [
  'person-outline',
  'briefcase-outline',
  'heart-outline',
  'cash-outline',
  'book-outline',
  'game-controller-outline',
  'musical-notes-outline',
  'rocket-outline',
  'barbell-outline',
  'construct-outline',
];

const PRESET_EMOJIS = [
  '🎯',
  '🔥',
  '💪',
  '📚',
  '💻',
  '💰',
  '🏃',
  '🧘',
  '🥗',
  '🎨',
  '🎵',
  '✈️',
  '🏆',
  '⭐',
  '🌱',
  '💡',
  '🛒',
  '🎓',
];

const PRIORITIES: Goal['priority'][] = ['low', 'medium', 'high'];

interface GoalFormProps {
  mode: 'add' | 'edit';
  initialGoal?: Goal;
  bottomPadding?: number;
  onSuccess?: (result: {
    goalTitle: string;
    reminderSummary?: string;
    permissionDenied?: boolean;
  }) => void;
}

/**
 * Shared goal creation and editing form with full support for priorities,
 * recurring schedules, and custom category creation/deletion.
 */
export const GoalForm: React.FC<GoalFormProps> = ({
  mode,
  initialGoal,
  bottomPadding = 40,
  onSuccess,
}) => {
  const { categories, addGoal, editGoal, addCategory, deleteCategory } =
    useGoals();
  const { showNotification, showToast } = useNotification();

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

  // Custom Category Builder State
  const [isCreatingCat, setIsCreatingCat] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState(NEON_COLORS[0]);
  const [showCustomColorPicker, setShowCustomColorPicker] = useState(false);
  const [iconPickerMode, setIconPickerMode] =
    useState<CategoryIconType>('ionicon');
  const [newCatIcon, setNewCatIcon] = useState(PRESET_ICONS[4]);
  const [newCatIconType, setNewCatIconType] =
    useState<CategoryIconType>('ionicon');
  const [customEmojiInput, setCustomEmojiInput] = useState('');
  const [emojiError, setEmojiError] = useState('');
  const [catError, setCatError] = useState('');

  const resetCategoryBuilder = () => {
    setIsCreatingCat(false);
    setNewCatLabel('');
    setNewCatColor(NEON_COLORS[0]);
    setShowCustomColorPicker(false);
    setIconPickerMode('ionicon');
    setNewCatIcon(PRESET_ICONS[4]);
    setNewCatIconType('ionicon');
    setCustomEmojiInput('');
    setEmojiError('');
    setCatError('');
  };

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
      resetCategoryBuilder();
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

  const handleCustomEmojiChange = (text: string) => {
    if (!text.trim()) {
      setCustomEmojiInput('');
      setEmojiError('');
      return;
    }

    // Backspace on multi-codepoint emojis should clear cleanly in one tap
    if (text.length < customEmojiInput.length) {
      setCustomEmojiInput('');
      setEmojiError('');
      return;
    }

    const emoji = extractLatestEmoji(text);
    if (emoji) {
      setCustomEmojiInput(emoji);
      setNewCatIcon(emoji);
      setNewCatIconType('emoji');
      setEmojiError('');
    } else {
      setEmojiError('Please enter an emoji from your keyboard.');
    }
  };

  const handleReminderChange = (next: GoalReminder) => {
    setReminder(next);
    setReminderTouched(true);
    if (reminderError) setReminderError('');
  };

  const handleSubmit = async () => {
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
      resetCategoryBuilder();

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

  const handleCreateCategory = async () => {
    if (!newCatLabel.trim()) {
      setCatError('Category name is required.');
      return;
    }

    try {
      const createdLabel = newCatLabel.trim();
      const created = await addCategory(
        createdLabel,
        newCatIcon,
        newCatColor,
        newCatIconType,
      );
      setCategoryId(created.id);
      resetCategoryBuilder();
      showToast({
        title: 'Category Added',
        message: `"${createdLabel}" is ready to use.`,
        variant: 'success',
      });
    } catch (e) {
      console.error(e);
      setCatError('Failed to add category.');
    }
  };

  const handleDeleteCategory = (id: string, label: string) => {
    showNotification({
      title: 'Delete Category',
      message: `Delete category "${label}"? Any goals using this will default to Personal.`,
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(id);
            if (categoryId === id) {
              setCategoryId('personal');
            }
          },
        },
      ],
    });
  };

  const isUsingCustomColor = !NEON_COLORS.includes(newCatColor.toLowerCase());
  const builderContrastColor = getContrastTextColor(newCatColor);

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
                Enable to track multiple completions over time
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

          {/* Reminder Selector */}
          <ReminderSelector
            value={reminder}
            onChange={handleReminderChange}
            isRecurring={isRecurring}
            error={reminderError}
          />

          {/* Category Grid Section */}
          <View style={styles.categoryHeader}>
            <Text style={styles.label}>Category</Text>
            {!isCreatingCat && (
              <Pressable
                onPress={() => setIsCreatingCat(true)}
                hitSlop={8}
                style={styles.addCategoryLink}
              >
                <Ionicons
                  name="add"
                  size={14}
                  color={Theme.colors.secondaryGlow}
                />
                <Text style={styles.addCategoryLinkText}>Custom</Text>
              </Pressable>
            )}
          </View>

          {/* Expandable Category Builder Tray */}
          {isCreatingCat && (
            <View style={styles.categoryBuilderCard}>
              <Text style={styles.builderTitle}>Create Custom Category</Text>

              <TextInput
                style={[
                  styles.input,
                  styles.builderInput,
                  catError ? styles.inputError : null,
                ]}
                value={newCatLabel}
                onChangeText={(text) => {
                  setNewCatLabel(text);
                  if (catError) setCatError('');
                }}
                placeholder="Category Name (e.g., Reading)"
                placeholderTextColor={Theme.colors.textMuted}
              />
              {catError ? (
                <Text style={styles.errorText}>{catError}</Text>
              ) : null}

              {/* Colors Presets + Custom Color Picker */}
              <View style={styles.builderLabelRow}>
                <Text style={styles.builderLabel}>Brand Color</Text>
                <View style={styles.activeColorTag}>
                  <View
                    style={[
                      styles.activeColorMiniDot,
                      { backgroundColor: newCatColor },
                    ]}
                  />
                  <Text style={styles.activeColorHexText}>
                    {newCatColor.toUpperCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.colorSelectorRow}>
                <ScrollView
                  horizontal={true}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetColorRow}
                >
                  {NEON_COLORS.map((color) => {
                    const isSelected = newCatColor.toLowerCase() === color;
                    return (
                      <Pressable
                        key={color}
                        onPress={() => setNewCatColor(color)}
                        style={[
                          styles.colorDot,
                          { backgroundColor: color },
                          isSelected && styles.colorDotSelected,
                        ]}
                      />
                    );
                  })}
                </ScrollView>

                <Pressable
                  onPress={() => setShowCustomColorPicker((prev) => !prev)}
                  style={[
                    styles.customColorTrigger,
                    (showCustomColorPicker || isUsingCustomColor) && {
                      borderColor: newCatColor,
                      backgroundColor: `${newCatColor}18`,
                    },
                  ]}
                >
                  <Ionicons
                    name="color-palette-outline"
                    size={14}
                    color={
                      showCustomColorPicker || isUsingCustomColor
                        ? Theme.colors.text
                        : Theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.customColorTriggerText,
                      (showCustomColorPicker || isUsingCustomColor) && {
                        color: Theme.colors.text,
                      },
                    ]}
                  >
                    Custom
                  </Text>
                </Pressable>
              </View>

              {showCustomColorPicker && (
                <CustomColorPicker
                  color={newCatColor}
                  onChangeColor={setNewCatColor}
                />
              )}

              {/* Icons & Custom Emoji Selector */}
              <View style={styles.builderLabelRow}>
                <Text style={styles.builderLabel}>Category Icon / Emoji</Text>
                <View style={styles.modeSegmentedControl}>
                  <Pressable
                    onPress={() => {
                      setIconPickerMode('ionicon');
                      setEmojiError('');
                    }}
                    style={[
                      styles.modeSegmentBtn,
                      iconPickerMode === 'ionicon' &&
                        styles.modeSegmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeSegmentText,
                        iconPickerMode === 'ionicon' &&
                          styles.modeSegmentTextActive,
                      ]}
                    >
                      Icons
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIconPickerMode('emoji')}
                    style={[
                      styles.modeSegmentBtn,
                      iconPickerMode === 'emoji' && styles.modeSegmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeSegmentText,
                        iconPickerMode === 'emoji' &&
                          styles.modeSegmentTextActive,
                      ]}
                    >
                      Emoji
                    </Text>
                  </Pressable>
                </View>
              </View>

              {iconPickerMode === 'ionicon' ? (
                <ScrollView
                  horizontal={true}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetIconRow}
                >
                  {PRESET_ICONS.map((icon) => {
                    const isSelected =
                      newCatIconType === 'ionicon' && newCatIcon === icon;
                    return (
                      <Pressable
                        key={icon}
                        onPress={() => {
                          setNewCatIcon(icon);
                          setNewCatIconType('ionicon');
                        }}
                        style={[
                          styles.iconBox,
                          isSelected && {
                            borderColor: newCatColor,
                            backgroundColor: `${newCatColor}18`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={icon as any}
                          size={18}
                          color={
                            isSelected
                              ? newCatColor
                              : Theme.colors.textSecondary
                          }
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={styles.emojiBuilderWrap}>
                  {/* Custom Emoji Keyboard Input */}
                  <View style={styles.customEmojiInputRow}>
                    <View
                      style={[
                        styles.emojiPreviewBadge,
                        {
                          borderColor:
                            newCatIconType === 'emoji'
                              ? newCatColor
                              : Theme.colors.border,
                          backgroundColor:
                            newCatIconType === 'emoji'
                              ? `${newCatColor}18`
                              : 'rgba(5, 7, 12, 0.5)',
                        },
                      ]}
                    >
                      <Text style={styles.emojiPreviewText}>
                        {newCatIconType === 'emoji' ? newCatIcon : '😊'}
                      </Text>
                    </View>
                    <TextInput
                      style={[
                        styles.input,
                        styles.customEmojiTextInput,
                        emojiError ? styles.inputError : null,
                      ]}
                      value={customEmojiInput}
                      onChangeText={handleCustomEmojiChange}
                      placeholder="Type any emoji from keyboard..."
                      placeholderTextColor={Theme.colors.textMuted}
                    />
                  </View>
                  {emojiError ? (
                    <Text style={styles.errorText}>{emojiError}</Text>
                  ) : null}

                  {/* Quick Pick Emojis */}
                  <ScrollView
                    horizontal={true}
                    nestedScrollEnabled={true}
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.presetIconRow}
                  >
                    {PRESET_EMOJIS.map((emoji) => {
                      const isSelected =
                        newCatIconType === 'emoji' && newCatIcon === emoji;
                      return (
                        <Pressable
                          key={emoji}
                          onPress={() => {
                            setNewCatIcon(emoji);
                            setNewCatIconType('emoji');
                            setCustomEmojiInput(emoji);
                            setEmojiError('');
                          }}
                          style={[
                            styles.iconBox,
                            isSelected && {
                              borderColor: newCatColor,
                              backgroundColor: `${newCatColor}18`,
                            },
                          ]}
                        >
                          <Text style={styles.presetEmojiText}>{emoji}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* Live Preview */}
              <View style={styles.previewSection}>
                <Text style={styles.previewCaption}>Preview</Text>
                <View
                  style={[
                    styles.previewChip,
                    {
                      backgroundColor: `${newCatColor}15`,
                      borderColor: newCatColor,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.categoryIconCircle,
                      { backgroundColor: newCatColor },
                    ]}
                  >
                    <CategoryIcon
                      icon={newCatIcon}
                      iconType={newCatIconType}
                      size={17}
                      color={builderContrastColor}
                    />
                  </View>
                  <Text style={styles.previewChipText} numberOfLines={1}>
                    {newCatLabel.trim() || 'Custom Category'}
                  </Text>
                </View>
              </View>

              {/* Action row */}
              <View style={styles.builderActions}>
                <Pressable
                  onPress={resetCategoryBuilder}
                  style={styles.builderCancelButton}
                >
                  <Text style={styles.builderCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleCreateCategory}
                  style={[
                    styles.builderCreateButton,
                    { backgroundColor: newCatColor },
                  ]}
                >
                  <Text
                    style={[
                      styles.builderCreateText,
                      { color: builderContrastColor },
                    ]}
                  >
                    Save Category
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Unified Categories Selector Grid */}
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

                  {/* Delete icon for custom categories */}
                  {cat.isCustom && (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        handleDeleteCategory(cat.id, cat.label);
                      }}
                      hitSlop={6}
                      style={styles.categoryDeleteButton}
                    >
                      <Ionicons
                        name="close-circle-sharp"
                        size={14}
                        color={
                          isSelected ? catColor : Theme.colors.textMuted
                        }
                      />
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Submit Button */}
          <Pressable
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.submitButton,
              pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
            ]}
          >
            <Text style={styles.submitButtonText}>
              {isEdit ? 'Save Changes' : 'Create Goal'}
            </Text>
            <Ionicons
              name={isEdit ? 'checkmark-done' : 'arrow-forward'}
              size={18}
              color="#000"
            />
          </Pressable>
        </View>
      </ScrollView>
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
    marginBottom: 20,
    lineHeight: 20,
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
    fontSize: 10,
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
  categoryBuilderCard: {
    backgroundColor: 'rgba(9, 13, 22, 0.4)',
    borderWidth: 1,
    borderColor: Theme.colors.borderGlow,
    borderRadius: Theme.radius.md,
    padding: 14,
    marginTop: 6,
    marginBottom: 10,
  },
  builderTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 10,
  },
  builderInput: {
    backgroundColor: 'rgba(5, 7, 12, 0.8)',
    paddingVertical: 8,
  },
  builderLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 6,
  },
  builderLabel: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
  },
  activeColorTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5, 7, 12, 0.65)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.round,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  activeColorMiniDot: {
    width: 10,
    height: 10,
    borderRadius: Theme.radius.round,
  },
  activeColorHexText: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.semibold,
  },
  colorSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetColorRow: {
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: Theme.radius.round,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderColor: Theme.colors.text,
    transform: [{ scale: 1.15 }],
  },
  customColorTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: 'rgba(5, 7, 12, 0.55)',
  },
  customColorTriggerText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.semibold,
  },
  modeSegmentedControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(5, 7, 12, 0.7)',
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 2,
    gap: 2,
  },
  modeSegmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  modeSegmentBtnActive: {
    backgroundColor: Theme.colors.borderGlow,
  },
  modeSegmentText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    fontWeight: Theme.fonts.weight.semibold,
  },
  modeSegmentTextActive: {
    color: Theme.colors.text,
  },
  presetIconRow: {
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: 'rgba(5, 7, 12, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiBuilderWrap: {
    gap: 8,
  },
  customEmojiInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emojiPreviewBadge: {
    width: 40,
    height: 40,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiPreviewText: {
    fontSize: 20,
  },
  customEmojiTextInput: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 12, 0.8)',
    paddingVertical: 8,
    fontSize: Theme.fonts.size.sm,
  },
  presetEmojiText: {
    fontSize: 18,
  },
  previewSection: {
    marginTop: 12,
    gap: 6,
  },
  previewCaption: {
    fontSize: 10,
    color: Theme.colors.textMuted,
    fontWeight: Theme.fonts.weight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  previewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  previewChipText: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.text,
    fontWeight: Theme.fonts.weight.semibold,
  },
  builderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  builderCancelButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  builderCancelText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
  },
  builderCreateButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  builderCreateText: {
    fontSize: Theme.fonts.size.xs,
    color: '#000',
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
  categoryDeleteButton: {
    padding: 2,
  },
  submitButton: {
    backgroundColor: Theme.colors.secondary,
    borderRadius: Theme.radius.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
    ...Theme.shadows.glowCyan,
  },
  submitButtonText: {
    color: '#000',
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
});
