import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from './Theme';
import { CategoryIcon } from './CategoryIcon';
import { CustomColorPicker } from './CustomColorPicker';
import { Category, useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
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

interface CategoryBuilderModalProps {
  visible: boolean;
  onClose: () => void;
  initialCategory?: Category | null;
  onSaved?: (category: Category, isEdit: boolean) => void;
}

/**
 * Reusable modal for creating or editing a custom category with color, icon, or emoji.
 */
export const CategoryBuilderModal: React.FC<CategoryBuilderModalProps> = ({
  visible,
  onClose,
  initialCategory,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();
  const { addCategory, editCategory } = useGoals();
  const { showToast } = useNotification();

  const isEdit = Boolean(initialCategory);

  const [label, setLabel] = useState('');
  const [color, setColor] = useState(NEON_COLORS[0]);
  const [showCustomColorPicker, setShowCustomColorPicker] = useState(false);
  const [iconPickerMode, setIconPickerMode] =
    useState<CategoryIconType>('ionicon');
  const [icon, setIcon] = useState(PRESET_ICONS[4]);
  const [iconType, setIconType] = useState<CategoryIconType>('ionicon');
  const [customEmojiInput, setCustomEmojiInput] = useState('');
  const [emojiError, setEmojiError] = useState('');
  const [catError, setCatError] = useState('');

  useEffect(() => {
    if (!visible) return;

    if (initialCategory) {
      const resolvedType: CategoryIconType =
        initialCategory.iconType ?? 'ionicon';
      setLabel(initialCategory.label);
      setColor(initialCategory.color);
      setShowCustomColorPicker(
        !NEON_COLORS.includes(initialCategory.color.toLowerCase()),
      );
      setIconPickerMode(resolvedType);
      setIcon(initialCategory.icon);
      setIconType(resolvedType);
      setCustomEmojiInput(
        resolvedType === 'emoji' ? initialCategory.icon : '',
      );
    } else {
      setLabel('');
      setColor(NEON_COLORS[0]);
      setShowCustomColorPicker(false);
      setIconPickerMode('ionicon');
      setIcon(PRESET_ICONS[4]);
      setIconType('ionicon');
      setCustomEmojiInput('');
    }
    setEmojiError('');
    setCatError('');
  }, [visible, initialCategory]);

  const handleCustomEmojiChange = (text: string) => {
    if (!text.trim()) {
      setCustomEmojiInput('');
      setEmojiError('');
      return;
    }

    if (text.length < customEmojiInput.length) {
      setCustomEmojiInput('');
      setEmojiError('');
      return;
    }

    const emoji = extractLatestEmoji(text);
    if (emoji) {
      setCustomEmojiInput(emoji);
      setIcon(emoji);
      setIconType('emoji');
      setEmojiError('');
    } else {
      setEmojiError('Please enter an emoji from your keyboard.');
    }
  };

  const handleSubmit = async () => {
    const trimmed = label.trim();
    if (!trimmed) {
      setCatError('Category name is required.');
      return;
    }

    try {
      if (isEdit && initialCategory) {
        const updated = await editCategory(
          initialCategory.id,
          trimmed,
          icon,
          color,
          iconType,
        );
        if (updated) {
          showToast({
            title: 'Category Updated',
            message: `"${trimmed}" has been updated.`,
            variant: 'success',
          });
          onSaved?.(updated, true);
        }
        onClose();
        return;
      }

      const created = await addCategory(trimmed, icon, color, iconType);
      showToast({
        title: 'Category Added',
        message: `"${trimmed}" is ready to use.`,
        variant: 'success',
      });
      onSaved?.(created, false);
      onClose();
    } catch (e) {
      console.error(e);
      setCatError(
        isEdit ? 'Failed to update category.' : 'Failed to add category.',
      );
    }
  };

  const isUsingCustomColor = !NEON_COLORS.includes(color.toLowerCase());
  const contrastColor = getContrastTextColor(color);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom + 12, 20) },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {isEdit ? 'Edit Category' : 'Create Custom Category'}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={styles.closeButton}
            >
              <Ionicons
                name="close"
                size={20}
                color={Theme.colors.textSecondary}
              />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.bodyContent}
          >
            {/* Name Input */}
            <Text style={styles.fieldLabel}>Category Name</Text>
            <TextInput
              style={[styles.input, catError ? styles.inputError : null]}
              value={label}
              onChangeText={(text) => {
                setLabel(text);
                if (catError) setCatError('');
              }}
              placeholder="Category Name (e.g., Reading)"
              placeholderTextColor={Theme.colors.textMuted}
            />
            {catError ? <Text style={styles.errorText}>{catError}</Text> : null}

            {/* Brand Color */}
            <View style={styles.builderLabelRow}>
              <Text style={styles.fieldLabelInline}>Brand Color</Text>
              <View style={styles.activeColorTag}>
                <View
                  style={[
                    styles.activeColorMiniDot,
                    { backgroundColor: color },
                  ]}
                />
                <Text style={styles.activeColorHexText}>
                  {color.toUpperCase()}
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
                {NEON_COLORS.map((c) => {
                  const isSelected = color.toLowerCase() === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setColor(c)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: c },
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
                    borderColor: color,
                    backgroundColor: `${color}18`,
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
              <CustomColorPicker color={color} onChangeColor={setColor} />
            )}

            {/* Icons & Emoji */}
            <View style={styles.builderLabelRow}>
              <Text style={styles.fieldLabelInline}>
                Category Icon / Emoji
              </Text>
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
                {PRESET_ICONS.map((presetIcon) => {
                  const isSelected =
                    iconType === 'ionicon' && icon === presetIcon;
                  return (
                    <Pressable
                      key={presetIcon}
                      onPress={() => {
                        setIcon(presetIcon);
                        setIconType('ionicon');
                      }}
                      style={[
                        styles.iconBox,
                        isSelected && {
                          borderColor: color,
                          backgroundColor: `${color}18`,
                        },
                      ]}
                    >
                      <Ionicons
                        name={presetIcon as any}
                        size={18}
                        color={
                          isSelected ? color : Theme.colors.textSecondary
                        }
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.emojiBuilderWrap}>
                <View style={styles.customEmojiInputRow}>
                  <View
                    style={[
                      styles.emojiPreviewBadge,
                      {
                        borderColor:
                          iconType === 'emoji' ? color : Theme.colors.border,
                        backgroundColor:
                          iconType === 'emoji'
                            ? `${color}18`
                            : 'rgba(5, 7, 12, 0.5)',
                      },
                    ]}
                  >
                    <Text style={styles.emojiPreviewText}>
                      {iconType === 'emoji' ? icon : '😊'}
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

                <ScrollView
                  horizontal={true}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetIconRow}
                >
                  {PRESET_EMOJIS.map((presetEmoji) => {
                    const isSelected =
                      iconType === 'emoji' && icon === presetEmoji;
                    return (
                      <Pressable
                        key={presetEmoji}
                        onPress={() => {
                          setIcon(presetEmoji);
                          setIconType('emoji');
                          setCustomEmojiInput(presetEmoji);
                          setEmojiError('');
                        }}
                        style={[
                          styles.iconBox,
                          isSelected && {
                            borderColor: color,
                            backgroundColor: `${color}18`,
                          },
                        ]}
                      >
                        <Text style={styles.presetEmojiText}>
                          {presetEmoji}
                        </Text>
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
                    backgroundColor: `${color}15`,
                    borderColor: color,
                  },
                ]}
              >
                <View
                  style={[
                    styles.categoryIconCircle,
                    { backgroundColor: color },
                  ]}
                >
                  <CategoryIcon
                    icon={icon}
                    iconType={iconType}
                    size={17}
                    color={contrastColor}
                  />
                </View>
                <Text style={styles.previewChipText} numberOfLines={1}>
                  {label.trim() || 'Custom Category'}
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              style={[styles.saveButton, { backgroundColor: color }]}
            >
              <Text style={[styles.saveText, { color: contrastColor }]}>
                {isEdit ? 'Save Changes' : 'Save Category'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 12, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Theme.colors.card,
    borderTopLeftRadius: Theme.radius.xl,
    borderTopRightRadius: Theme.radius.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Theme.colors.borderGlow,
    maxHeight: '86%',
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  headerTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(9, 13, 22, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyContent: {
    paddingVertical: 14,
  },
  fieldLabel: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
    marginBottom: 8,
  },
  fieldLabelInline: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
  },
  input: {
    backgroundColor: 'rgba(5, 7, 12, 0.8)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.md,
  },
  inputError: {
    borderColor: Theme.colors.danger,
  },
  errorText: {
    color: Theme.colors.danger,
    fontSize: Theme.fonts.size.xs,
    marginTop: 4,
  },
  builderLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 8,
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
    width: 28,
    height: 28,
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
    width: 38,
    height: 38,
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
    paddingVertical: 8,
    fontSize: Theme.fonts.size.sm,
  },
  presetEmojiText: {
    fontSize: 18,
  },
  previewSection: {
    marginTop: 16,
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  categoryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: Theme.radius.round,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  previewChipText: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.text,
    fontWeight: Theme.fonts.weight.semibold,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
  },
  cancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.semibold,
  },
  saveButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: Theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },
});
