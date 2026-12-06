import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';
import { ReminderSelector } from './ReminderSelector';
import { GoalReminder } from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import { toLocalDateKey } from '../utils/dateUtils';
import {
  createReminderId,
  isDuplicateReminder,
  isReminderExpired,
} from '../utils/reminderFormatting';
import { ensureNotificationPermissionsAsync } from '../utils/reminderNotifications';

interface ReminderModalProps {
  visible: boolean;
  mode: 'add' | 'edit';
  onClose: () => void;
  value: GoalReminder;
  existingReminders: GoalReminder[];
  onSave: (next: GoalReminder) => void;
  onDelete?: () => void;
  isRecurring: boolean;
  repeatConfig?: RepeatConfig | null;
}

/**
 * Google Calendar-style bottom-sheet modal for adding or editing a distinct goal reminder.
 */
export const ReminderModal: React.FC<ReminderModalProps> = ({
  visible,
  mode,
  onClose,
  value,
  existingReminders,
  onSave,
  onDelete,
  isRecurring,
  repeatConfig,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const [draft, setDraft] = useState<GoalReminder>(value);
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    if (!visible) return;

    const now = new Date();
    let initial: GoalReminder = {
      ...value,
      id: value.id || createReminderId(),
      enabled: true,
    };

    if (mode === 'add') {
      if (isRecurring && !initial.matchRepeatSchedule && initial.frequency === 'once') {
        initial = { ...initial, frequency: 'daily', matchRepeatSchedule: true };
      } else if (
        !initial.matchRepeatSchedule &&
        initial.frequency === 'once' &&
        isReminderExpired(initial, now)
      ) {
        const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);
        initial = {
          ...initial,
          dateKey: toLocalDateKey(inOneHour),
          hour: inOneHour.getHours(),
          minute: Math.floor(inOneHour.getMinutes() / 5) * 5,
        };
      } else if (
        initial.frequency === 'weekly' &&
        (!initial.weekdays || initial.weekdays.length === 0)
      ) {
        initial = { ...initial, weekdays: [2, 4, 6] };
      }
    }

    setDraft(initial);
    setDraftError('');
    ensureNotificationPermissionsAsync().catch(() => {});
  }, [visible, mode, value, isRecurring]);

  const handleSave = () => {
    if (
      !draft.matchRepeatSchedule &&
      draft.frequency === 'once' &&
      isReminderExpired(draft)
    ) {
      setDraftError(
        'Please choose a future date and time for this one-time reminder.',
      );
      return;
    }

    const ignoreId = mode === 'edit' ? draft.id : undefined;
    if (isDuplicateReminder(draft, existingReminders, ignoreId)) {
      setDraftError(
        'This reminder schedule already exists on this goal. Choose a different time, offset, or day.',
      );
      return;
    }

    onSave({ ...draft, enabled: true });
    onClose();
  };

  const handleSecondary = () => {
    if (mode === 'edit' && onDelete) {
      onDelete();
    }
    onClose();
  };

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
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <Ionicons
                  name="notifications"
                  size={18}
                  color={theme.colors.primaryGlow}
                />
              </View>
              <View>
                <Text style={styles.headerTitle}>
                  {mode === 'edit' ? 'Edit Reminder' : 'Add Reminder'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  Choose when to be reminded
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
            </Pressable>
          </View>

          {/* Scrollable Configurator */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <ReminderSelector
              value={draft}
              onChange={(next) => {
                setDraft(next);
                if (draftError) setDraftError('');
              }}
              isRecurring={isRecurring}
              repeatConfig={repeatConfig}
              existingReminders={existingReminders}
              error={draftError}
              hideMasterToggle={true}
            />
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <Pressable
              onPress={handleSecondary}
              style={({ pressed }) => [
                styles.turnOffButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons
                name={mode === 'edit' ? 'trash-outline' : 'close-outline'}
                size={16}
                color={
                  mode === 'edit'
                    ? theme.colors.danger
                    : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.turnOffText,
                  mode === 'edit' && { color: theme.colors.danger },
                ]}
              >
                {mode === 'edit' ? 'Remove' : 'Cancel'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Ionicons name="checkmark" size={18} color={theme.colors.onPrimary} />
              <Text style={styles.saveText}>Save Reminder</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: theme.colors.borderGlow,
    maxHeight: '88%',
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.md,
    backgroundColor: `${theme.colors.primary}20`,
    borderWidth: 1,
    borderColor: theme.colors.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: theme.fonts.size.lg,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  headerSubtitle: {
    fontSize: theme.fonts.size.xs,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    maxHeight: '100%',
  },
  bodyContent: {
    paddingVertical: 14,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  turnOffButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
  },
  turnOffText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  saveButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: theme.radius.md,
    ...theme.shadows.glowIndigo,
  },
  saveText: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.onPrimary,
  },
});
