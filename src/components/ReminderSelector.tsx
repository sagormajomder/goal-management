import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Modal,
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
import { ToggleSwitch } from './ToggleSwitch';
import { useGoals } from '../context/GoalContext';
import { useTheme } from '../context/ThemeContext';
import {
  GoalReminder,
  REMINDER_FREQUENCIES,
  REMINDER_OFFSET_PRESETS,
  ReminderFrequency,
  WEEKDAY_OPTIONS,
} from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import { toLocalDateKey } from '../utils/dateUtils';
import {
  formatRepeatSummary,
  getWeekdayDaysFromWeekends,
} from '../utils/repeatSchedule';
import {
  buildLocalDateTime,
  formatDateKeyLabel,
  formatOffsetLabel,
  formatOrdinalDay,
  formatReminderSummary,
  formatTime12h,
  getNextReminderDate,
  isReminderExpired,
  shiftDateKey,
} from '../utils/reminderFormatting';
import {
  ensureNotificationPermissionsAsync,
  ExactAlarmStatus,
  getExactAlarmPermissionStatusAsync,
  openExactAlarmSettingsAsync,
} from '../utils/reminderNotifications';

interface ReminderSelectorProps {
  value: GoalReminder;
  onChange: (next: GoalReminder) => void;
  isRecurring: boolean;
  repeatConfig?: RepeatConfig | null;
  existingReminders?: GoalReminder[];
  error?: string;
  hideMasterToggle?: boolean;
}

const TIME_PRESETS: { label: string; hour: number; minute: number }[] = [
  { label: '8:00 AM', hour: 8, minute: 0 },
  { label: '12:00 PM', hour: 12, minute: 0 },
  { label: '6:00 PM', hour: 18, minute: 0 },
  { label: '9:00 PM', hour: 21, minute: 0 },
];

const MINUTE_PRESETS = [0, 15, 30, 45];
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MONTHLY_QUICK_DAYS = [1, 15, 30, 31];
const MONTH_GRID_ROWS: (number | null)[][] = [
  [1, 2, 3, 4, 5, 6, 7],
  [8, 9, 10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19, 20, 21],
  [22, 23, 24, 25, 26, 27, 28],
  [29, 30, 31, null, null, null, null],
];
const ONCE_RELATIVE_OFFSETS = [
  { days: 1, label: '1 day before' },
  { days: 2, label: '2 days before' },
  { days: 3, label: '3 days before' },
  { days: 7, label: '1 week before' },
];

export const ReminderSelector: React.FC<ReminderSelectorProps> = ({
  value,
  onChange,
  isRecurring,
  repeatConfig,
  existingReminders = [],
  error,
  hideMasterToggle = false,
}) => {
  const { weekendDays } = useGoals();
  const { theme, isDark } = useTheme();
  const weekdayDays = useMemo(
    () => getWeekdayDaysFromWeekends(weekendDays),
    [weekendDays],
  );
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [exactAlarmStatus, setExactAlarmStatus] =
    useState<ExactAlarmStatus | null>(null);
  const [showHourGrid, setShowHourGrid] = useState(false);
  const [showDateCalendar, setShowDateCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const base = value.dateKey
      ? buildLocalDateTime(value.dateKey, 12, 0)
      : new Date();
    const ref = base ?? new Date();
    return new Date(ref.getFullYear(), ref.getMonth(), 1);
  });

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let mounted = true;
    const refresh = async () => {
      const status = await getExactAlarmPermissionStatusAsync();
      if (mounted) setExactAlarmStatus(status);
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const period: 'AM' | 'PM' = value.hour >= 12 ? 'PM' : 'AM';
  const hour12 = value.hour % 12 === 0 ? 12 : value.hour % 12;

  const nextTriggerDate = useMemo(
    () => getNextReminderDate(value, new Date(), { repeatConfig }),
    [value, repeatConfig],
  );
  const isExpired = useMemo(
    () => !value.matchRepeatSchedule && isReminderExpired(value),
    [value],
  );

  const anchorOnceReminder = useMemo(() => {
    const todayStr = toLocalDateKey(new Date());
    return (
      existingReminders
        .filter(
          (r) =>
            r.enabled &&
            r.id !== value.id &&
            !r.matchRepeatSchedule &&
            r.frequency === 'once' &&
            Boolean(r.dateKey) &&
            (r.dateKey ?? '') > todayStr,
        )
        .sort((a, b) => (b.dateKey ?? '').localeCompare(a.dateKey ?? ''))[0] ??
      null
    );
  }, [existingReminders, value.id]);

  const handleToggleEnabled = async () => {
    const nextEnabled = !value.enabled;

    if (!nextEnabled) {
      onChange({ ...value, enabled: false });
      return;
    }

    // If enabling for the first time, pick a future-safe default for 'once'
    const now = new Date();
    let updated: GoalReminder = { ...value, enabled: true };
    if (updated.frequency === 'once' && isReminderExpired(updated, now)) {
      const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);
      updated = {
        ...updated,
        dateKey: toLocalDateKey(inOneHour),
        hour: inOneHour.getHours(),
        minute: Math.floor(inOneHour.getMinutes() / 5) * 5,
      };
    } else if (
      updated.frequency === 'weekly' &&
      (!updated.weekdays || updated.weekdays.length === 0)
    ) {
      updated = { ...updated, weekdays: [2, 4, 6] };
    } else if (isRecurring && !value.enabled && value.frequency === 'once') {
      updated = { ...updated, frequency: 'daily' };
    }

    onChange(updated);

    const perm = await ensureNotificationPermissionsAsync();
    setPermissionDenied(!perm.granted && !perm.unsupportedWeb);
  };

  const handleSelectFrequency = (frequency: ReminderFrequency) => {
    const now = new Date();
    const next: GoalReminder = {
      ...value,
      frequency,
      matchRepeatSchedule: false,
    };

    if (frequency === 'once') {
      if (!next.dateKey || isReminderExpired(next, now)) {
        const tomorrow = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1,
        );
        next.dateKey = toLocalDateKey(tomorrow);
      }
    } else if (frequency === 'weekly') {
      if (!next.weekdays || next.weekdays.length === 0) {
        next.weekdays = [2, 4, 6];
      }
    } else if (frequency === 'monthly') {
      if (!next.monthDay || next.monthDay < 1 || next.monthDay > 31) {
        next.monthDay = Math.max(1, Math.min(31, now.getDate()));
      }
    }

    onChange(next);
  };

  const setHour12 = (nextHour12: number, nextPeriod: 'AM' | 'PM') => {
    let h24 = nextHour12 % 12;
    if (nextPeriod === 'PM') h24 += 12;
    onChange({ ...value, hour: h24 });
  };

  const stepHour = (delta: number) => {
    const nextHour = (value.hour + delta + 24) % 24;
    onChange({ ...value, hour: nextHour });
  };

  const stepMinute = (delta: number) => {
    const nextMinute = (value.minute + delta + 60) % 60;
    onChange({ ...value, minute: nextMinute });
  };

  const applyOnceRelativeMinutes = (minutesFromNow: number) => {
    const target = new Date(Date.now() + minutesFromNow * 60 * 1000);
    onChange({
      ...value,
      frequency: 'once',
      dateKey: toLocalDateKey(target),
      hour: target.getHours(),
      minute: target.getMinutes(),
    });
  };

  const applyOncePreset = (daysOffset: number, hour: number, minute: number) => {
    const now = new Date();
    const target = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + daysOffset,
    );
    onChange({
      ...value,
      frequency: 'once',
      dateKey: toLocalDateKey(target),
      hour,
      minute,
    });
  };

  const toggleWeekday = (weekday: number) => {
    const current = value.weekdays ?? [];
    if (current.includes(weekday)) {
      if (current.length <= 1) return; // Keep at least 1 day selected
      onChange({
        ...value,
        weekdays: current.filter((d) => d !== weekday).sort((a, b) => a - b),
      });
    } else {
      onChange({
        ...value,
        weekdays: [...current, weekday].sort((a, b) => a - b),
      });
    }
  };

  const isSameWeekdaySet = (targetDays: number[]) => {
    const current = [...(value.weekdays ?? [])].sort((a, b) => a - b);
    const sortedTarget = [...targetDays].sort((a, b) => a - b);
    return (
      current.length === sortedTarget.length &&
      current.every((day, idx) => day === sortedTarget[idx])
    );
  };

  const formatNextTriggerLabel = () => {
    if (!nextTriggerDate) return '';
    const dateKey = toLocalDateKey(nextTriggerDate);
    const dayLabel = formatDateKeyLabel(dateKey);
    const timeLabel = formatTime12h(
      nextTriggerDate.getHours(),
      nextTriggerDate.getMinutes(),
    );
    if (
      !value.matchRepeatSchedule &&
      value.frequency === 'monthly' &&
      (value.monthDay ?? 1) >= 29 &&
      nextTriggerDate.getDate() !== value.monthDay
    ) {
      const monthName = nextTriggerDate.toLocaleDateString(undefined, {
        month: 'short',
      });
      return `${dayLabel} at ${timeLabel} (adjusted from ${formatOrdinalDay(value.monthDay ?? 1)} for ${monthName})`;
    }
    return `${dayLabel} at ${timeLabel}`;
  };

  const currentOffsetDays = Math.max(0, Math.floor(value.offsetDays ?? 0));
  const stepOffsetDays = (delta: number) => {
    const nextOffset = Math.max(0, Math.min(365, currentOffsetDays + delta));
    onChange({ ...value, offsetDays: nextOffset });
  };

  // Calendar grid rows (7 cells per row) for the modal date picker
  const calendarWeeks = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay(); // 0..6
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(year, month, day));
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    const weeks: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarMonth]);

  const todayKey = toLocalDateKey(new Date());
  const selectedDateKey = value.dateKey ?? todayKey;

  return (
    <View style={styles.wrapper}>
      {/* Master Toggle Row */}
      {!hideMasterToggle && (
        <View
          style={[
            styles.toggleCard,
            value.enabled && styles.toggleCardActive,
            error ? styles.toggleCardError : null,
          ]}
        >
        <View style={styles.toggleLeft}>
          <View
            style={[
              styles.bellBadge,
              value.enabled && styles.bellBadgeActive,
            ]}
          >
            <Ionicons
              name={value.enabled ? 'notifications' : 'notifications-outline'}
              size={18}
              color={
                value.enabled
                  ? theme.colors.primaryGlow
                  : theme.colors.textSecondary
              }
            />
          </View>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>Goal Reminder</Text>
            <Text
              style={[
                styles.toggleSubtitle,
                value.enabled && styles.toggleSubtitleActive,
              ]}
              numberOfLines={1}
            >
              {value.enabled
                ? formatReminderSummary(value, new Date(), repeatConfig, weekendDays)
                : 'Get notified so you never miss this goal'}
            </Text>
          </View>
        </View>

        <ToggleSwitch
          value={value.enabled}
          onValueChange={handleToggleEnabled}
          accessibilityLabel="Goal Reminder"
        />
        </View>
      )}

      {/* Expanded Reminder Configurator */}
      {(value.enabled || hideMasterToggle) && (
        <View style={[styles.configCard, hideMasterToggle && { marginTop: 0 }]}>
          {/* Sync with Repeat Schedule Toggle */}
          {isRecurring && repeatConfig && (
            <>
              <Pressable
                onPress={() =>
                  onChange({
                    ...value,
                    matchRepeatSchedule: !value.matchRepeatSchedule,
                  })
                }
                style={[
                  styles.syncRepeatRow,
                  value.matchRepeatSchedule && styles.syncRepeatRowActive,
                ]}
              >
                <View style={styles.syncRepeatLeft}>
                  <Ionicons
                    name="repeat"
                    size={16}
                    color={
                      value.matchRepeatSchedule
                        ? theme.colors.secondaryGlow
                        : theme.colors.textSecondary
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.syncRepeatTitle}>
                      Match Repeat Schedule
                    </Text>
                    <Text style={styles.syncRepeatSub} numberOfLines={2}>
                      {value.matchRepeatSchedule
                        ? `Synced: ${formatRepeatSummary(repeatConfig, weekendDays)}`
                        : 'Tap to remind automatically on your Repeat dates'}
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={
                    value.matchRepeatSchedule
                      ? 'checkmark-circle'
                      : 'ellipse-outline'
                  }
                  size={20}
                  color={
                    value.matchRepeatSchedule
                      ? theme.colors.secondaryGlow
                      : theme.colors.textMuted
                  }
                />
              </Pressable>

              {value.matchRepeatSchedule && (
                <View style={styles.offsetSection}>
                  <View style={styles.labelRow}>
                    <Text style={styles.sectionLabel}>Reminder Timing</Text>
                    <Text style={styles.offsetReadout}>
                      {formatOffsetLabel(currentOffsetDays)}
                    </Text>
                  </View>
                  <ScrollView
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    nestedScrollEnabled={true}
                    contentContainerStyle={styles.chipRow}
                  >
                    {REMINDER_OFFSET_PRESETS.map((preset) => {
                      const active = currentOffsetDays === preset.days;
                      return (
                        <Pressable
                          key={preset.days}
                          onPress={() =>
                            onChange({ ...value, offsetDays: preset.days })
                          }
                          style={[
                            styles.quickChip,
                            active && styles.quickChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              active && styles.quickChipTextActive,
                            ]}
                          >
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.customOffsetRow}>
                    <Text style={styles.customOffsetLabel}>Custom days before:</Text>
                    <View style={styles.customOffsetStepper}>
                      <Pressable
                        onPress={() => stepOffsetDays(-1)}
                        disabled={currentOffsetDays <= 0}
                        style={[
                          styles.offsetStepBtn,
                          currentOffsetDays <= 0 && styles.stepperBtnDisabled,
                        ]}
                      >
                        <Ionicons
                          name="remove"
                          size={14}
                          color={
                            currentOffsetDays <= 0
                              ? theme.colors.textMuted
                              : theme.colors.text
                          }
                        />
                      </Pressable>
                      <Text style={styles.offsetStepVal}>
                        {currentOffsetDays}d
                      </Text>
                      <Pressable
                        onPress={() => stepOffsetDays(1)}
                        style={styles.offsetStepBtn}
                      >
                        <Ionicons
                          name="add"
                          size={14}
                          color={theme.colors.text}
                        />
                      </Pressable>
                    </View>
                  </View>
                </View>
              )}
            </>
          )}

          {/* Frequency Selector (when not synced to RepeatConfig) */}
          {!(isRecurring && repeatConfig && value.matchRepeatSchedule) && (
            <>
              <Text style={styles.sectionLabel}>Reminder Frequency</Text>
              <View style={styles.frequencyGrid}>
                {REMINDER_FREQUENCIES.map((item) => {
                  const isSelected = value.frequency === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      onPress={() => handleSelectFrequency(item.value)}
                      style={[
                        styles.frequencyPill,
                        isSelected && styles.frequencyPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.frequencyLabel,
                          isSelected && styles.frequencyLabelActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {/* Frequency-Specific Controls */}
          {!(isRecurring && repeatConfig && value.matchRepeatSchedule) &&
            value.frequency === 'once' && (
            <View style={styles.subSection}>
              <Text style={styles.sectionLabel}>Quick Schedule</Text>
              <ScrollView
                horizontal={true}
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled={true}
                contentContainerStyle={styles.chipRow}
              >
                <Pressable
                  onPress={() => applyOnceRelativeMinutes(15)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>In 15m</Text>
                </Pressable>
                <Pressable
                  onPress={() => applyOnceRelativeMinutes(60)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>In 1 hour</Text>
                </Pressable>
                <Pressable
                  onPress={() => applyOncePreset(0, 20, 0)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>Tonight 8 PM</Text>
                </Pressable>
                <Pressable
                  onPress={() => applyOncePreset(1, 9, 0)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>Tomorrow 9 AM</Text>
                </Pressable>
              </ScrollView>

              <Text style={[styles.sectionLabel, { marginTop: 12 }]}>
                Reminder Date
              </Text>
              <View style={styles.dateRow}>
                <Pressable
                  onPress={() => {
                    const prevKey = shiftDateKey(selectedDateKey, -1);
                    if (prevKey >= todayKey) {
                      onChange({ ...value, dateKey: prevKey });
                    }
                  }}
                  disabled={selectedDateKey <= todayKey}
                  style={[
                    styles.stepperBtn,
                    selectedDateKey <= todayKey && styles.stepperBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={16}
                    color={
                      selectedDateKey <= todayKey
                        ? theme.colors.textMuted
                        : theme.colors.text
                    }
                  />
                </Pressable>

                <Pressable
                  onPress={() => {
                    const parsed = buildLocalDateTime(selectedDateKey, 12, 0);
                    if (parsed) {
                      setCalendarMonth(
                        new Date(parsed.getFullYear(), parsed.getMonth(), 1),
                      );
                    }
                    setShowDateCalendar(true);
                  }}
                  style={styles.dateDisplayBtn}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={theme.colors.primaryGlow}
                  />
                  <Text style={styles.dateDisplayText} numberOfLines={1}>
                    {(() => {
                      const d = buildLocalDateTime(selectedDateKey, 12, 0);
                      const relative = formatDateKeyLabel(selectedDateKey);
                      if (!d) return selectedDateKey;
                      const formatted = d.toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      });
                      return relative === 'Today' || relative === 'Tomorrow'
                        ? `${relative}, ${formatted}`
                        : d.toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          });
                    })()}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    onChange({
                      ...value,
                      dateKey: shiftDateKey(selectedDateKey, 1),
                    })
                  }
                  style={styles.stepperBtn}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={theme.colors.text}
                  />
                </Pressable>
              </View>

              {/* Relative Offset Chips for One-Time Reminder Cascades */}
              {(() => {
                const baseDateKey = anchorOnceReminder?.dateKey ?? selectedDateKey;
                const isAnchoredToExisting = Boolean(anchorOnceReminder?.dateKey);
                const validOffsets = ONCE_RELATIVE_OFFSETS.map((item) => ({
                  ...item,
                  targetKey: shiftDateKey(baseDateKey, -item.days),
                })).filter((item) => item.targetKey >= todayKey);

                if (validOffsets.length === 0) return null;

                return (
                  <View style={styles.onceRelativeWrap}>
                    <Text style={styles.onceRelativeHint}>
                      {isAnchoredToExisting
                        ? `Before ${formatDateKeyLabel(baseDateKey)}:`
                        : 'Shift earlier from selected date:'}
                    </Text>
                    <ScrollView
                      horizontal={true}
                      showsHorizontalScrollIndicator={false}
                      nestedScrollEnabled={true}
                      contentContainerStyle={styles.chipRow}
                    >
                      {validOffsets.map((item) => {
                        const active = selectedDateKey === item.targetKey;
                        return (
                          <Pressable
                            key={item.days}
                            onPress={() =>
                              onChange({
                                ...value,
                                frequency: 'once',
                                dateKey: item.targetKey,
                                ...(isAnchoredToExisting && anchorOnceReminder
                                  ? {
                                      hour: anchorOnceReminder.hour,
                                      minute: anchorOnceReminder.minute,
                                    }
                                  : {}),
                              })
                            }
                            style={[
                              styles.quickChip,
                              active && styles.quickChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.quickChipText,
                                active && styles.quickChipTextActive,
                              ]}
                            >
                              {item.label} ({formatDateKeyLabel(item.targetKey)})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                );
              })()}
            </View>
          )}

          {!(isRecurring && repeatConfig && value.matchRepeatSchedule) &&
            value.frequency === 'weekly' && (
            <View style={styles.subSection}>
              <Text style={styles.sectionLabel}>Repeat Days</Text>
              <View style={styles.weekdayRow}>
                {WEEKDAY_OPTIONS.map((day) => {
                  const isSelected = (value.weekdays ?? []).includes(day.value);
                  return (
                    <Pressable
                      key={day.value}
                      onPress={() => toggleWeekday(day.value)}
                      style={[
                        styles.weekdayCircle,
                        isSelected && styles.weekdayCircleActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.weekdayLabel,
                          isSelected && styles.weekdayLabelActive,
                        ]}
                        numberOfLines={1}
                      >
                        {day.shortLabel.slice(0, 2)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <ScrollView
                horizontal={true}
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled={true}
                contentContainerStyle={[styles.chipRow, { marginTop: 10 }]}
              >
                {[
                  { label: 'Weekdays', days: weekdayDays },
                  ...(weekendDays.length > 0
                    ? [{ label: 'Weekends', days: weekendDays }]
                    : []),
                  { label: 'M / W / F', days: [2, 4, 6] },
                  { label: 'Every Day', days: [1, 2, 3, 4, 5, 6, 7] },
                ].map((preset) => {
                  const active = isSameWeekdaySet(preset.days);
                  return (
                    <Pressable
                      key={preset.label}
                      onPress={() =>
                        onChange({ ...value, weekdays: preset.days })
                      }
                      style={[
                        styles.quickChip,
                        active && styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextActive,
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {!(isRecurring && repeatConfig && value.matchRepeatSchedule) &&
            value.frequency === 'monthly' && (
            <View style={styles.subSection}>
              <View style={styles.labelRow}>
                <Text style={styles.sectionLabel}>Day of Month (1–31)</Text>
                <Text style={styles.helperCaption}>
                  29th–31st adjust to month end
                </Text>
              </View>

              <View style={styles.monthlyQuickRow}>
                {MONTHLY_QUICK_DAYS.map((day) => {
                  const active = (value.monthDay ?? 1) === day;
                  return (
                    <Pressable
                      key={day}
                      onPress={() => onChange({ ...value, monthDay: day })}
                      style={[
                        styles.quickChip,
                        active && styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextActive,
                        ]}
                      >
                        {day === 31 ? '31st (Month End)' : formatOrdinalDay(day)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.monthGridCard}>
                {MONTH_GRID_ROWS.map((row, rowIdx) => (
                  <View key={`mrow-${rowIdx}`} style={styles.monthGridRow}>
                    {row.map((day, colIdx) => {
                      if (day === null) {
                        return (
                          <View
                            key={`mempty-${rowIdx}-${colIdx}`}
                            style={styles.monthGridSpacer}
                          />
                        );
                      }
                      const active = (value.monthDay ?? 1) === day;
                      return (
                        <Pressable
                          key={day}
                          onPress={() => onChange({ ...value, monthDay: day })}
                          style={[
                            styles.monthGridCell,
                            active && styles.monthDayPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.monthDayText,
                              active && styles.monthDayTextActive,
                            ]}
                          >
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Time Picker Section */}
          <View style={styles.subSection}>
            <View style={styles.labelRow}>
              <Text style={styles.sectionLabel}>Reminder Time</Text>
              <Text style={styles.timeReadout}>
                {formatTime12h(value.hour, value.minute)}
              </Text>
            </View>

            {/* Quick Time Chips */}
            <ScrollView
              horizontal={true}
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled={true}
              contentContainerStyle={styles.chipRow}
            >
              {TIME_PRESETS.map((preset) => {
                const active =
                  value.hour === preset.hour && value.minute === preset.minute;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() =>
                      onChange({
                        ...value,
                        hour: preset.hour,
                        minute: preset.minute,
                      })
                    }
                    style={[
                      styles.quickChip,
                      active && styles.quickChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        active && styles.quickChipTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Interactive Hour / Minute / AM-PM Vertical Stepper */}
            <View style={styles.timePickerBox}>
              {/* Hour Column */}
              <View style={styles.timeColumn}>
                <Pressable
                  onPress={() => stepHour(1)}
                  hitSlop={4}
                  style={styles.timeStepBtn}
                >
                  <Ionicons name="chevron-up" size={16} color={theme.colors.text} />
                </Pressable>
                <Pressable
                  onPress={() => setShowHourGrid((prev) => !prev)}
                  style={[
                    styles.timeValueBox,
                    showHourGrid && styles.timeValueBoxActive,
                  ]}
                >
                  <Text style={styles.timeValueText}>
                    {String(hour12).padStart(2, '0')}
                  </Text>
                  <Text style={styles.timeUnitCaption}>HR</Text>
                </Pressable>
                <Pressable
                  onPress={() => stepHour(-1)}
                  hitSlop={4}
                  style={styles.timeStepBtn}
                >
                  <Ionicons name="chevron-down" size={16} color={theme.colors.text} />
                </Pressable>
              </View>

              <Text style={styles.timeColon}>:</Text>

              {/* Minute Column */}
              <View style={styles.timeColumn}>
                <Pressable
                  onPress={() => stepMinute(1)}
                  hitSlop={4}
                  style={styles.timeStepBtn}
                >
                  <Ionicons name="chevron-up" size={16} color={theme.colors.text} />
                </Pressable>
                <View style={styles.timeValueBox}>
                  <Text style={styles.timeValueText}>
                    {String(value.minute).padStart(2, '0')}
                  </Text>
                  <Text style={styles.timeUnitCaption}>MIN</Text>
                </View>
                <Pressable
                  onPress={() => stepMinute(-1)}
                  hitSlop={4}
                  style={styles.timeStepBtn}
                >
                  <Ionicons name="chevron-down" size={16} color={theme.colors.text} />
                </Pressable>
              </View>

              {/* AM / PM */}
              <View style={styles.periodToggle}>
                {(['AM', 'PM'] as const).map((p) => {
                  const active = period === p;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setHour12(hour12, p)}
                      style={[
                        styles.periodBtn,
                        active && styles.periodBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.periodBtnText,
                          active && styles.periodBtnTextActive,
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Optional Quick Hour Grid (2 rows x 6 columns) */}
            {showHourGrid && (
              <View style={styles.hourGrid}>
                {[HOURS_12.slice(0, 6), HOURS_12.slice(6, 12)].map(
                  (row, rowIdx) => (
                    <View key={rowIdx} style={styles.hourGridRow}>
                      {row.map((h) => {
                        const active = hour12 === h;
                        return (
                          <Pressable
                            key={h}
                            onPress={() => {
                              setHour12(h, period);
                              setShowHourGrid(false);
                            }}
                            style={[
                              styles.hourGridCell,
                              active && styles.hourGridCellActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.hourGridText,
                                active && styles.hourGridTextActive,
                              ]}
                            >
                              {h}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ),
                )}
              </View>
            )}

            {/* Quick Minute Snaps */}
            <View style={styles.minuteSnapRow}>
              <Text style={styles.minuteSnapLabel}>Min:</Text>
              <View style={styles.minuteSnapGroup}>
                {MINUTE_PRESETS.map((m) => {
                  const active = value.minute === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => onChange({ ...value, minute: m })}
                      style={[
                        styles.minuteSnapPill,
                        active && styles.minuteSnapPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.minuteSnapText,
                          active && styles.minuteSnapTextActive,
                        ]}
                      >
                        :{String(m).padStart(2, '0')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Optional Custom Reminder Note */}
          <View style={styles.subSection}>
            <Text style={styles.sectionLabel}>
              Reminder Note (Optional)
            </Text>
            <TextInput
              style={styles.noteInput}
              value={value.note ?? ''}
              onChangeText={(text) => onChange({ ...value, note: text })}
              placeholder="e.g. Stay consistent — just 20 mins today!"
              placeholderTextColor={theme.colors.textMuted}
              maxLength={140}
            />
          </View>

          {/* Status / Next Reminder Preview */}
          {isExpired ? (
            <View style={styles.warningBanner}>
              <Ionicons
                name="time-outline"
                size={16}
                color={theme.colors.warning}
              />
              <Text style={styles.warningText}>
                This date & time has already passed.
              </Text>
              <Pressable
                onPress={() => applyOnceRelativeMinutes(60)}
                style={styles.fixTimeBtn}
              >
                <Text style={styles.fixTimeBtnText}>Set +1h</Text>
              </Pressable>
            </View>
          ) : nextTriggerDate ? (
            <View style={styles.previewBanner}>
              <Ionicons
                name="alarm-outline"
                size={15}
                color={theme.colors.primaryGlow}
              />
              <Text style={styles.previewText}>
                Next reminder:{' '}
                <Text style={styles.previewTextBold}>
                  {formatNextTriggerLabel()}
                </Text>
              </Text>
            </View>
          ) : null}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {exactAlarmStatus?.supported &&
            exactAlarmStatus.nativeModuleAvailable &&
            !exactAlarmStatus.granted && (
              <View style={styles.warningBanner}>
                <Ionicons
                  name="alarm-outline"
                  size={16}
                  color={theme.colors.warning}
                />
                <Text style={styles.warningText}>
                  Exact reminder timing is off. Allow Alarms & reminders to prevent OS delays.
                </Text>
                <Pressable
                  onPress={() => openExactAlarmSettingsAsync()}
                  style={styles.fixTimeBtn}
                >
                  <Text style={styles.fixTimeBtnText}>Fix</Text>
                </Pressable>
              </View>
            )}

          {permissionDenied && (
            <View style={styles.warningBanner}>
              <Ionicons
                name="notifications-off-outline"
                size={16}
                color={theme.colors.warning}
              />
              <Text style={styles.warningText}>
                Notification permission is disabled. Enable it in device
                settings to receive reminders.
              </Text>
            </View>
          )}

          {Platform.OS === 'web' && (
            <View style={styles.infoBanner}>
              <Ionicons
                name="information-circle-outline"
                size={15}
                color={theme.colors.textSecondary}
              />
              <Text style={styles.infoText}>
                Reminder settings are saved, and local reminders trigger on
                iOS & Android devices.
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Calendar Date Picker Modal for 'Once' reminders */}
      <Modal
        visible={showDateCalendar}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDateCalendar(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowDateCalendar(false)}
          />
          <View style={styles.calendarModal}>
            <View style={styles.calendarHeader}>
              <Pressable
                onPress={() =>
                  setCalendarMonth(
                    (prev) =>
                      new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                  )
                }
                style={styles.calendarNavBtn}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={theme.colors.text}
                />
              </Pressable>
              <Text style={styles.calendarMonthTitle}>
                {calendarMonth.toLocaleDateString(undefined, {
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>
              <Pressable
                onPress={() =>
                  setCalendarMonth(
                    (prev) =>
                      new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                  )
                }
                style={styles.calendarNavBtn}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={theme.colors.text}
                />
              </Pressable>
            </View>

            <View style={styles.calendarWeekHeader}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <Text key={d} style={styles.calendarWeekLabel}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarWeeks.map((week, weekIdx) => (
                <View key={`week-${weekIdx}`} style={styles.calendarWeekRow}>
                  {week.map((dateObj, dayIdx) => {
                    if (!dateObj) {
                      return (
                        <View
                          key={`empty-${weekIdx}-${dayIdx}`}
                          style={styles.calendarCell}
                        />
                      );
                    }
                    const key = toLocalDateKey(dateObj);
                    const isPastDay = key < todayKey;
                    const isSelected = key === selectedDateKey;
                    const isToday = key === todayKey;

                    return (
                      <Pressable
                        key={key}
                        disabled={isPastDay}
                        onPress={() => {
                          onChange({ ...value, dateKey: key });
                          setShowDateCalendar(false);
                        }}
                        style={[
                          styles.calendarCell,
                          isToday && !isSelected && styles.calendarCellToday,
                          isSelected && styles.calendarCellSelected,
                          isPastDay && styles.calendarCellDisabled,
                        ]}
                      >
                        <Text
                          style={[
                            styles.calendarCellText,
                            isSelected && styles.calendarCellTextSelected,
                            isPastDay && styles.calendarCellTextDisabled,
                          ]}
                        >
                          {dateObj.getDate()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            <Pressable
              onPress={() => setShowDateCalendar(false)}
              style={styles.calendarCloseBtn}
            >
              <Text style={styles.calendarCloseText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
  wrapper: {
    marginTop: 14,
  },
  toggleCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },
  toggleCardActive: {
    borderColor: `${theme.colors.primaryGlow}66`,
    backgroundColor: `${theme.colors.primary}10`,
  },
  toggleCardError: {
    borderColor: theme.colors.danger,
  },
  toggleLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 10,
  },
  bellBadge: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.round,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeActive: {
    backgroundColor: `${theme.colors.primary}20`,
    borderColor: theme.colors.primaryGlow,
  },
  toggleTextCol: {
    flex: 1,
    minWidth: 0,
  },
  toggleTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  toggleSubtitle: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  toggleSubtitleActive: {
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.medium,
  },
  configCard: {
    marginTop: 10,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderGlow,
    padding: 14,
  },
  syncRepeatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    marginBottom: 12,
  },
  syncRepeatRowActive: {
    borderColor: `${theme.colors.secondaryGlow}66`,
    backgroundColor: `${theme.colors.secondary}14`,
  },
  syncRepeatLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncRepeatTitle: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  syncRepeatSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  helperCaption: {
    fontSize: 10,
    color: theme.colors.textMuted,
    marginBottom: 8,
  },
  frequencyGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  frequencyPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
  },
  frequencyPillActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primaryGlow,
  },
  frequencyLabel: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  frequencyLabelActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  subSection: {
    marginTop: 14,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: theme.radius.round,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  quickChipActive: {
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}20`,
  },
  quickChipText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.semibold,
  },
  quickChipTextActive: {
    color: theme.colors.primaryGlow,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 38,
    height: 40,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  dateDisplayBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderGlow,
    backgroundColor: theme.colors.card,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dateDisplayText: {
    flexShrink: 1,
    fontSize: theme.fonts.size.sm,
    color: theme.colors.text,
    fontWeight: theme.fonts.weight.semibold,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5,
  },
  weekdayCircle: {
    flex: 1,
    height: 36,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayCircleActive: {
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}24`,
  },
  weekdayLabel: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
  },
  weekdayLabelActive: {
    color: theme.colors.primaryGlow,
  },
  monthlyQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  monthDayScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  monthGridCard: {
    gap: 6,
    padding: 8,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  monthGridRow: {
    flexDirection: 'row',
    gap: 6,
  },
  monthGridCell: {
    flex: 1,
    height: 34,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthGridSpacer: {
    flex: 1,
    height: 34,
  },
  offsetSection: {
    marginBottom: 4,
  },
  offsetReadout: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.secondaryGlow,
    marginBottom: 8,
  },
  customOffsetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  customOffsetLabel: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.medium,
  },
  customOffsetStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offsetStepBtn: {
    width: 28,
    height: 28,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offsetStepVal: {
    minWidth: 32,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  onceRelativeWrap: {
    marginTop: 10,
  },
  onceRelativeHint: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginBottom: 6,
  },
  monthDayPill: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthDayPillActive: {
    borderColor: theme.colors.primaryGlow,
    backgroundColor: theme.colors.primary,
  },
  monthDayText: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  monthDayTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  timeReadout: {
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.primaryGlow,
    marginBottom: 8,
  },
  timePickerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    gap: 10,
  },
  timeColumn: {
    alignItems: 'center',
    gap: 6,
  },
  timeStepBtn: {
    width: 48,
    height: 28,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeValueBox: {
    width: 56,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderGlow,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeValueBoxActive: {
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}18`,
  },
  timeValueText: {
    fontSize: theme.fonts.size.xl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  timeUnitCaption: {
    fontSize: 8,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.bold,
    letterSpacing: 0.5,
  },
  timeColon: {
    fontSize: theme.fonts.size.xl,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
    marginHorizontal: 2,
  },
  periodToggle: {
    flexDirection: 'column',
    gap: 6,
    marginLeft: 4,
  },
  periodBtn: {
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
  },
  periodBtnActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primaryGlow,
  },
  periodBtnText: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textSecondary,
  },
  periodBtnTextActive: {
    color: '#fff',
  },
  hourGrid: {
    gap: 6,
    marginTop: 8,
    padding: 8,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  hourGridRow: {
    flexDirection: 'row',
    gap: 6,
  },
  hourGridCell: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  hourGridCellActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primaryGlow,
  },
  hourGridText: {
    fontSize: 12,
    fontWeight: theme.fonts.weight.semibold,
    color: theme.colors.textSecondary,
  },
  hourGridTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  minuteSnapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  minuteSnapLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.medium,
  },
  minuteSnapGroup: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  minuteSnapPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
  },
  minuteSnapPillActive: {
    borderColor: theme.colors.primaryGlow,
    backgroundColor: `${theme.colors.primary}20`,
  },
  minuteSnapText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.semibold,
  },
  minuteSnapTextActive: {
    color: theme.colors.primaryGlow,
  },
  noteInput: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.colors.text,
    fontSize: theme.fonts.size.sm,
  },
  previewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    backgroundColor: `${theme.colors.primary}14`,
    borderWidth: 1,
    borderColor: `${theme.colors.primaryGlow}40`,
  },
  previewText: {
    flex: 1,
    fontSize: 12,
    color: theme.colors.textSecondary,
  },
  previewTextBold: {
    color: theme.colors.primaryGlow,
    fontWeight: theme.fonts.weight.bold,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    backgroundColor: `${theme.colors.warning}15`,
    borderWidth: 1,
    borderColor: `${theme.colors.warning}45`,
  },
  warningText: {
    flex: 1,
    fontSize: 11,
    color: theme.colors.warning,
    lineHeight: 16,
  },
  fixTimeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.warning,
  },
  fixTimeBtnText: {
    fontSize: 11,
    fontWeight: theme.fonts.weight.bold,
    color: isDark ? '#000' : '#fff',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  infoText: {
    flex: 1,
    fontSize: 11,
    color: theme.colors.textSecondary,
    lineHeight: 15,
  },
  errorText: {
    color: theme.colors.danger,
    fontSize: theme.fonts.size.xs,
    marginTop: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  calendarModal: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderGlow,
    padding: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  calendarNavBtn: {
    width: 34,
    height: 34,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthTitle: {
    fontSize: theme.fonts.size.md,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.text,
  },
  calendarWeekHeader: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calendarWeekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: theme.fonts.weight.bold,
    color: theme.colors.textMuted,
  },
  calendarGrid: {
    gap: 4,
  },
  calendarWeekRow: {
    flexDirection: 'row',
    gap: 4,
  },
  calendarCell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.sm,
  },
  calendarCellToday: {
    borderWidth: 1,
    borderColor: theme.colors.primaryGlow,
  },
  calendarCellSelected: {
    backgroundColor: theme.colors.primary,
  },
  calendarCellDisabled: {
    opacity: 0.3,
  },
  calendarCellText: {
    fontSize: theme.fonts.size.sm,
    color: theme.colors.text,
    fontWeight: theme.fonts.weight.medium,
  },
  calendarCellTextSelected: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
  },
  calendarCellTextDisabled: {
    color: theme.colors.textMuted,
  },
  calendarCloseBtn: {
    marginTop: 14,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  calendarCloseText: {
    color: theme.colors.onPrimary,
    fontWeight: theme.fonts.weight.bold,
    fontSize: theme.fonts.size.sm,
  },
});
