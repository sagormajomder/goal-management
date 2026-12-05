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
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from './Theme';
import { ReminderSelector } from './ReminderSelector';
import { GoalReminder } from '../types/reminder';
import { toLocalDateKey } from '../utils/dateUtils';
import { isReminderExpired } from '../utils/reminderFormatting';
import { ensureNotificationPermissionsAsync } from '../utils/reminderNotifications';

interface ReminderModalProps {
  visible: boolean;
  onClose: () => void;
  value: GoalReminder;
  onSave: (next: GoalReminder) => void;
  isRecurring: boolean;
}

/**
 * Bottom-sheet modal for configuring goal reminders without cluttering the main goal form.
 */
export const ReminderModal: React.FC<ReminderModalProps> = ({
  visible,
  onClose,
  value,
  onSave,
  isRecurring,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<GoalReminder>(value);
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    if (!visible) return;

    const now = new Date();
    let initial: GoalReminder = { ...value, enabled: true };

    if (!value.enabled) {
      if (isRecurring && initial.frequency === 'once') {
        initial = { ...initial, frequency: 'daily' };
      } else if (initial.frequency === 'once' && isReminderExpired(initial, now)) {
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
  }, [visible, value, isRecurring]);

  const handleSave = () => {
    if (draft.frequency === 'once' && isReminderExpired(draft)) {
      setDraftError('Please choose a future date and time for this one-time reminder.');
      return;
    }
    onSave({ ...draft, enabled: true });
    onClose();
  };

  const handleTurnOff = () => {
    onSave({ ...draft, enabled: false });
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
                  color={Theme.colors.secondaryGlow}
                />
              </View>
              <View>
                <Text style={styles.headerTitle}>Goal Reminder</Text>
                <Text style={styles.headerSubtitle}>
                  Choose when to be notified
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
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
              error={draftError}
              hideMasterToggle={true}
            />
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <Pressable
              onPress={handleTurnOff}
              style={({ pressed }) => [
                styles.turnOffButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons
                name="notifications-off-outline"
                size={16}
                color={value.enabled ? Theme.colors.danger : Theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.turnOffText,
                  value.enabled && { color: Theme.colors.danger },
                ]}
              >
                {value.enabled ? 'Turn Off' : 'Cancel'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Ionicons name="checkmark" size={18} color="#000" />
              <Text style={styles.saveText}>Set Reminder</Text>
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
    borderBottomColor: Theme.colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: Theme.radius.md,
    backgroundColor: `${Theme.colors.secondary}20`,
    borderWidth: 1,
    borderColor: Theme.colors.secondaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  headerSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(9, 13, 22, 0.5)',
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
    borderTopColor: Theme.colors.border,
  },
  turnOffButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: 'rgba(9, 13, 22, 0.45)',
  },
  turnOffText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
  },
  saveButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Theme.colors.secondary,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: Theme.radius.md,
    ...Theme.shadows.glowCyan,
  },
  saveText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: '#000',
  },
});
