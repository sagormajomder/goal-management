import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGoals } from '../context/GoalContext';
import { useTheme } from '../context/ThemeContext';
import { WEEKDAY_OPTIONS } from '../types/reminder';
import type {
  MonthWeekOrdinal,
  RepeatConfig,
  RepeatUnit,
} from '../types/repeat';
import {
  addCalendarDays,
  dateKeyToLocalDate,
  getExpoWeekday,
  parseDateKeyParts,
  toLocalDateKey,
} from '../utils/dateUtils';
import {
  computeEffectiveEndDateKey,
  createDefaultRepeatConfig,
  formatMonthOrdinalLabel,
  formatRepeatSummary,
  getUpcomingScheduledDateKeys,
  getWeekdayDaysFromWeekends,
  getWeekdayFullLabel,
  getWeekdayOrdinalInMonth,
  isLastWeekdayOfMonth,
  normalizeRepeatConfig,
  REPEAT_QUICK_PRESETS,
} from '../utils/repeatSchedule';
import { AppTheme } from './Theme';

interface RepeatConfigModalProps {
  visible: boolean;
  onClose: () => void;
  value: RepeatConfig;
  onSave: (next: RepeatConfig) => void;
}

const UNITS: { value: RepeatUnit; singular: string; plural: string }[] = [
  { value: 'day', singular: 'Day', plural: 'Days' },
  { value: 'week', singular: 'Week', plural: 'Weeks' },
  { value: 'month', singular: 'Month', plural: 'Months' },
  { value: 'year', singular: 'Year', plural: 'Years' },
];

type DatePickerTarget = 'start' | 'end' | null;

function formatDateKeyPretty(dateKey: string): string {
  const local = dateKeyToLocalDate(dateKey, 12, 0);
  if (!local) return dateKey;
  const todayKey = toLocalDateKey(new Date());
  if (dateKey === todayKey) {
    return `Today, ${local.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })}`;
  }
  return local.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Google Calendar-style bottom-sheet modal for configuring Repeat goal schedules.
 */
export const RepeatConfigModal: React.FC<RepeatConfigModalProps> = ({
  visible,
  onClose,
  value,
  onSave,
}) => {
  const insets = useSafeAreaInsets();
  const { weekendDays } = useGoals();
  const { theme, isDark } = useTheme();
  const weekdayDays = useMemo(
    () => getWeekdayDaysFromWeekends(weekendDays),
    [weekendDays],
  );
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const [draft, setDraft] = useState<RepeatConfig>(() =>
    normalizeRepeatConfig(value),
  );
  const [intervalText, setIntervalText] = useState(String(value.interval));
  const [countText, setCountText] = useState(String(value.endAfterCount ?? 10));
  const [pickerTarget, setPickerTarget] = useState<DatePickerTarget>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (!visible) return;
    const normalized = normalizeRepeatConfig(value);
    setDraft(normalized);
    setIntervalText(String(normalized.interval));
    setCountText(String(normalized.endAfterCount ?? 10));
    setPickerTarget(null);
  }, [visible, value]);

  const todayKey = toLocalDateKey(new Date());

  const updateDraft = (updater: (prev: RepeatConfig) => RepeatConfig) => {
    setDraft(prev => {
      const next = normalizeRepeatConfig(updater(prev));
      setIntervalText(String(next.interval));
      if (next.endAfterCount !== undefined) {
        setCountText(String(next.endAfterCount));
      }
      return next;
    });
  };

  const handleIntervalChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setIntervalText(digitsOnly);
    if (digitsOnly.length > 0) {
      const parsed = Math.max(1, Math.min(999, parseInt(digitsOnly, 10) || 1));
      setDraft(prev => ({ ...prev, interval: parsed }));
    }
  };

  const handleCountChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setCountText(digitsOnly);
    if (digitsOnly.length > 0) {
      const parsed = Math.max(1, Math.min(9999, parseInt(digitsOnly, 10) || 1));
      setDraft(prev => ({ ...prev, endAfterCount: parsed }));
    }
  };

  const handleSelectStartDate = (nextStartKey: string) => {
    updateDraft(prev => {
      const parts = parseDateKeyParts(nextStartKey);
      const nextWeekday = getExpoWeekday(nextStartKey);
      const nextOrdinal = getWeekdayOrdinalInMonth(nextStartKey);
      return {
        ...prev,
        startDateKey: nextStartKey,
        monthDay: prev.monthDay === -1 ? -1 : (parts?.day ?? prev.monthDay),
        monthWeekday: nextWeekday,
        monthWeekOrdinal: nextOrdinal,
        ...(prev.endType === 'on_date' &&
        prev.endDateKey &&
        prev.endDateKey < nextStartKey
          ? { endDateKey: nextStartKey }
          : {}),
      };
    });
  };

  const toggleWeekday = (weekday: number) => {
    const current = draft.weekdays ?? [getExpoWeekday(draft.startDateKey)];
    if (current.includes(weekday)) {
      if (current.length <= 1) return;
      updateDraft(prev => ({
        ...prev,
        weekdays: current.filter(d => d !== weekday).sort((a, b) => a - b),
      }));
    } else {
      updateDraft(prev => ({
        ...prev,
        weekdays: [...current, weekday].sort((a, b) => a - b),
      }));
    }
  };

  const isSameWeekdaySet = (targetDays: number[]) => {
    const current = [...(draft.weekdays ?? [])].sort((a, b) => a - b);
    const sortedTarget = [...targetDays].sort((a, b) => a - b);
    return (
      current.length === sortedTarget.length &&
      current.every((day, idx) => day === sortedTarget[idx])
    );
  };

  const openDatePicker = (target: 'start' | 'end') => {
    const baseKey =
      target === 'start'
        ? draft.startDateKey
        : (draft.endDateKey ?? addCalendarDays(draft.startDateKey, 30));
    const local = dateKeyToLocalDate(baseKey, 12, 0) ?? new Date();
    setCalendarMonth(new Date(local.getFullYear(), local.getMonth(), 1));
    setPickerTarget(target);
  };

  const calendarWeeks = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(year, month, day, 12, 0, 0, 0));
    }
    while (cells.length % 7 !== 0) cells.push(null);

    const weeks: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarMonth]);

  const startParts = parseDateKeyParts(draft.startDateKey);
  const startDayNum = startParts?.day ?? 1;
  const startWeekday = getExpoWeekday(draft.startDateKey);
  const startOrdinal = getWeekdayOrdinalInMonth(draft.startDateKey);
  const canUseLastWeekday = isLastWeekdayOfMonth(draft.startDateKey);

  const scheduledEndPreview = useMemo(() => {
    if (
      draft.endType === 'after_count' &&
      (draft.endCountMode ?? 'scheduled') === 'scheduled'
    ) {
      return computeEffectiveEndDateKey(draft);
    }
    return null;
  }, [draft]);

  const upcomingPreview = useMemo(() => {
    const startFrom =
      draft.startDateKey >= todayKey ? draft.startDateKey : todayKey;
    return getUpcomingScheduledDateKeys(draft, startFrom, 3, true);
  }, [draft, todayKey]);

  const handleSave = () => {
    const normalized = normalizeRepeatConfig(draft);
    onSave(normalized);
    onClose();
  };

  const activePickerDateKey =
    pickerTarget === 'start'
      ? draft.startDateKey
      : (draft.endDateKey ?? addCalendarDays(draft.startDateKey, 30));

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType='slide'
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom + 12, 20) },
          ]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <Ionicons
                  name='repeat'
                  size={18}
                  color={theme.colors.secondaryGlow}
                />
              </View>
              <View>
                <Text style={styles.headerTitle}>Repeat Schedule</Text>
                <Text style={styles.headerSubtitle}>
                  Configure cadence, active days & when it ends
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeButton}>
              <Ionicons
                name='close'
                size={20}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps='handled'
            showsVerticalScrollIndicator={false}>
            {/* Quick Presets */}
            <Text style={styles.sectionLabel}>Quick Presets</Text>
            <ScrollView
              horizontal={true}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}>
              {REPEAT_QUICK_PRESETS.map(preset => {
                const baseCandidate = preset.buildConfig(
                  draft.startDateKey,
                  dateKeyToLocalDate(draft.startDateKey) ?? new Date(),
                );
                const candidate =
                  preset.id === 'weekdays'
                    ? { ...baseCandidate, weekdays: weekdayDays }
                    : baseCandidate;
                const isActive =
                  draft.unit === candidate.unit &&
                  draft.interval === candidate.interval &&
                  draft.endType === 'never' &&
                  (draft.unit !== 'week' ||
                    isSameWeekdaySet(candidate.weekdays ?? []));

                return (
                  <Pressable
                    key={preset.id}
                    onPress={() =>
                      updateDraft(prev => {
                        const base = preset.buildConfig(
                          prev.startDateKey,
                          dateKeyToLocalDate(prev.startDateKey) ?? new Date(),
                        );
                        return preset.id === 'weekdays'
                          ? { ...base, weekdays: weekdayDays }
                          : base;
                      })
                    }
                    style={[
                      styles.quickChip,
                      isActive && styles.quickChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.quickChipText,
                        isActive && styles.quickChipTextActive,
                      ]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Repeat Every [N] [Unit] */}
            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>
              Repeat Every
            </Text>
            <View style={styles.intervalRow}>
              <View style={styles.numberStepper}>
                <Pressable
                  onPress={() =>
                    updateDraft(prev => ({
                      ...prev,
                      interval: Math.max(1, prev.interval - 1),
                    }))
                  }
                  disabled={draft.interval <= 1}
                  style={[
                    styles.stepperIconBtn,
                    draft.interval <= 1 && styles.stepperDisabled,
                  ]}>
                  <Ionicons
                    name='remove'
                    size={16}
                    color={
                      draft.interval <= 1
                        ? theme.colors.textMuted
                        : theme.colors.text
                    }
                  />
                </Pressable>
                <TextInput
                  value={intervalText}
                  onChangeText={handleIntervalChange}
                  onBlur={() => setIntervalText(String(draft.interval))}
                  keyboardType='number-pad'
                  maxLength={3}
                  style={styles.numberInput}
                  selectTextOnFocus
                />
                <Pressable
                  onPress={() =>
                    updateDraft(prev => ({
                      ...prev,
                      interval: Math.min(999, prev.interval + 1),
                    }))
                  }
                  style={styles.stepperIconBtn}>
                  <Ionicons name='add' size={16} color={theme.colors.text} />
                </Pressable>
              </View>

              <View style={styles.unitGrid}>
                {UNITS.map(u => {
                  const active = draft.unit === u.value;
                  return (
                    <Pressable
                      key={u.value}
                      onPress={() =>
                        updateDraft(prev => ({
                          ...prev,
                          unit: u.value,
                          ...(u.value === 'week' &&
                          (!prev.weekdays || prev.weekdays.length === 0)
                            ? { weekdays: [getExpoWeekday(prev.startDateKey)] }
                            : {}),
                        }))
                      }
                      style={[
                        styles.unitPill,
                        active && styles.unitPillActive,
                      ]}>
                      <Text
                        style={[
                          styles.unitLabel,
                          active && styles.unitLabelActive,
                        ]}>
                        {draft.interval === 1 ? u.singular : u.plural}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Weekly: Repeat On Days */}
            {draft.unit === 'week' && (
              <View style={styles.subCard}>
                <Text style={styles.sectionLabel}>Repeat On</Text>
                <View style={styles.weekdayRow}>
                  {WEEKDAY_OPTIONS.map(day => {
                    const isSelected = (draft.weekdays ?? []).includes(
                      day.value,
                    );
                    return (
                      <Pressable
                        key={day.value}
                        onPress={() => toggleWeekday(day.value)}
                        style={[
                          styles.weekdayCircle,
                          isSelected && styles.weekdayCircleActive,
                        ]}>
                        <Text
                          style={[
                            styles.weekdayLabel,
                            isSelected && styles.weekdayLabelActive,
                          ]}>
                          {day.shortLabel.slice(0, 2)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <ScrollView
                  horizontal={true}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={[styles.chipRow, { marginTop: 10 }]}>
                  {[
                    { label: 'Weekdays', days: weekdayDays },
                    ...(weekendDays.length > 0
                      ? [{ label: 'Weekends', days: weekendDays }]
                      : []),
                    { label: 'M / W / F', days: [2, 4, 6] },
                    { label: 'Every Day', days: [1, 2, 3, 4, 5, 6, 7] },
                  ].map(preset => {
                    const active = isSameWeekdaySet(preset.days);
                    return (
                      <Pressable
                        key={preset.label}
                        onPress={() =>
                          updateDraft(prev => ({
                            ...prev,
                            weekdays: preset.days,
                          }))
                        }
                        style={[
                          styles.quickChip,
                          active && styles.quickChipActive,
                        ]}>
                        <Text
                          style={[
                            styles.quickChipText,
                            active && styles.quickChipTextActive,
                          ]}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Monthly: Day of Month vs Nth Weekday */}
            {draft.unit === 'month' && (
              <View style={styles.subCard}>
                <Text style={styles.sectionLabel}>Monthly Pattern</Text>

                {/* Option 1: Day of month */}
                <Pressable
                  onPress={() =>
                    updateDraft(prev => ({
                      ...prev,
                      monthlyBy: 'day_of_month',
                      monthDay: prev.monthDay === -1 ? -1 : startDayNum,
                    }))
                  }
                  style={[
                    styles.radioRow,
                    (draft.monthlyBy ?? 'day_of_month') === 'day_of_month' &&
                      styles.radioRowActive,
                  ]}>
                  <View
                    style={[
                      styles.radioOuter,
                      (draft.monthlyBy ?? 'day_of_month') === 'day_of_month' &&
                        styles.radioOuterActive,
                    ]}>
                    {(draft.monthlyBy ?? 'day_of_month') === 'day_of_month' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.radioContent}>
                    <Text style={styles.radioTitle}>
                      {draft.monthDay === -1
                        ? 'Monthly on the last day'
                        : `Monthly on day ${draft.monthDay ?? startDayNum}`}
                    </Text>
                    <Text style={styles.radioHint}>
                      {draft.monthDay && draft.monthDay > 28
                        ? 'Months without this day are skipped (Google Calendar rule)'
                        : 'Repeats on this exact date each cycle'}
                    </Text>
                  </View>
                </Pressable>

                {(draft.monthlyBy ?? 'day_of_month') === 'day_of_month' && (
                  <View style={styles.monthDayOptionsRow}>
                    <Pressable
                      onPress={() =>
                        updateDraft(prev => ({
                          ...prev,
                          monthDay: startDayNum,
                        }))
                      }
                      style={[
                        styles.quickChip,
                        draft.monthDay !== -1 && styles.quickChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.quickChipText,
                          draft.monthDay !== -1 && styles.quickChipTextActive,
                        ]}>
                        Day {startDayNum}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        updateDraft(prev => ({
                          ...prev,
                          monthDay: -1,
                        }))
                      }
                      style={[
                        styles.quickChip,
                        draft.monthDay === -1 && styles.quickChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.quickChipText,
                          draft.monthDay === -1 && styles.quickChipTextActive,
                        ]}>
                        Last day of month
                      </Text>
                    </Pressable>
                  </View>
                )}

                {/* Option 2: Nth weekday */}
                <Pressable
                  onPress={() =>
                    updateDraft(prev => ({
                      ...prev,
                      monthlyBy: 'nth_weekday',
                      monthWeekday: startWeekday,
                      monthWeekOrdinal: startOrdinal,
                    }))
                  }
                  style={[
                    styles.radioRow,
                    { marginTop: 8 },
                    draft.monthlyBy === 'nth_weekday' && styles.radioRowActive,
                  ]}>
                  <View
                    style={[
                      styles.radioOuter,
                      draft.monthlyBy === 'nth_weekday' &&
                        styles.radioOuterActive,
                    ]}>
                    {draft.monthlyBy === 'nth_weekday' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.radioContent}>
                    <Text style={styles.radioTitle}>
                      Monthly on the{' '}
                      {formatMonthOrdinalLabel(
                        draft.monthWeekOrdinal ?? startOrdinal,
                      )}{' '}
                      {getWeekdayFullLabel(draft.monthWeekday ?? startWeekday)}
                    </Text>
                    <Text style={styles.radioHint}>
                      Follows weekday position in the month
                    </Text>
                  </View>
                </Pressable>

                {draft.monthlyBy === 'nth_weekday' && canUseLastWeekday && (
                  <View style={styles.monthDayOptionsRow}>
                    {(
                      [
                        Math.min(
                          4,
                          Math.ceil(startDayNum / 7),
                        ) as MonthWeekOrdinal,
                        -1,
                      ] as MonthWeekOrdinal[]
                    )
                      .filter((v, idx, arr) => arr.indexOf(v) === idx)
                      .map(ord => {
                        const active =
                          (draft.monthWeekOrdinal ?? startOrdinal) === ord;
                        return (
                          <Pressable
                            key={ord}
                            onPress={() =>
                              updateDraft(prev => ({
                                ...prev,
                                monthWeekOrdinal: ord,
                              }))
                            }
                            style={[
                              styles.quickChip,
                              active && styles.quickChipActive,
                            ]}>
                            <Text
                              style={[
                                styles.quickChipText,
                                active && styles.quickChipTextActive,
                              ]}>
                              {ord === -1
                                ? `Last ${getWeekdayFullLabel(draft.monthWeekday ?? startWeekday)}`
                                : `${formatMonthOrdinalLabel(ord)} ${getWeekdayFullLabel(draft.monthWeekday ?? startWeekday)}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                )}
              </View>
            )}

            {/* Starts On */}
            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>
              Starts On
            </Text>
            <View style={styles.dateRow}>
              <Pressable
                onPress={() =>
                  handleSelectStartDate(addCalendarDays(draft.startDateKey, -1))
                }
                style={styles.stepperIconBtn}>
                <Ionicons
                  name='chevron-back'
                  size={16}
                  color={theme.colors.text}
                />
              </Pressable>

              <Pressable
                onPress={() => openDatePicker('start')}
                style={styles.dateDisplayBtn}>
                <Ionicons
                  name='calendar-outline'
                  size={16}
                  color={theme.colors.primaryGlow}
                />
                <Text style={styles.dateDisplayText} numberOfLines={1}>
                  {formatDateKeyPretty(draft.startDateKey)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  handleSelectStartDate(addCalendarDays(draft.startDateKey, 1))
                }
                style={styles.stepperIconBtn}>
                <Ionicons
                  name='chevron-forward'
                  size={16}
                  color={theme.colors.text}
                />
              </Pressable>
            </View>

            {/* Ends Section (Google Calendar + Separate Scheduled vs Completions Options) */}
            <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Ends</Text>
            <View style={styles.subCard}>
              {/* 1. Never */}
              <Pressable
                onPress={() =>
                  updateDraft(prev => ({ ...prev, endType: 'never' }))
                }
                style={[
                  styles.radioRow,
                  draft.endType === 'never' && styles.radioRowActive,
                ]}>
                <View
                  style={[
                    styles.radioOuter,
                    draft.endType === 'never' && styles.radioOuterActive,
                  ]}>
                  {draft.endType === 'never' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.radioContent}>
                  <Text style={styles.radioTitle}>Never</Text>
                  <Text style={styles.radioHint}>
                    Repeats continuously until you edit or stop it
                  </Text>
                </View>
              </Pressable>

              {/* 2. On specific date */}
              <Pressable
                onPress={() =>
                  updateDraft(prev => ({
                    ...prev,
                    endType: 'on_date',
                    endDateKey:
                      prev.endDateKey && prev.endDateKey >= prev.startDateKey
                        ? prev.endDateKey
                        : addCalendarDays(prev.startDateKey, 30),
                  }))
                }
                style={[
                  styles.radioRow,
                  { marginTop: 8 },
                  draft.endType === 'on_date' && styles.radioRowActive,
                ]}>
                <View
                  style={[
                    styles.radioOuter,
                    draft.endType === 'on_date' && styles.radioOuterActive,
                  ]}>
                  {draft.endType === 'on_date' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.radioContent}>
                  <Text style={styles.radioTitle}>On a specific date</Text>
                  {draft.endType === 'on_date' && (
                    <Pressable
                      onPress={() => openDatePicker('end')}
                      style={styles.inlineDateBtn}>
                      <Ionicons
                        name='calendar-outline'
                        size={14}
                        color={theme.colors.primaryGlow}
                      />
                      <Text style={styles.inlineDateBtnText}>
                        {formatDateKeyPretty(
                          draft.endDateKey ??
                            addCalendarDays(draft.startDateKey, 30),
                        )}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>

              {/* 3. After N scheduled occurrences (Google Calendar standard) */}
              <Pressable
                onPress={() =>
                  updateDraft(prev => ({
                    ...prev,
                    endType: 'after_count',
                    endCountMode: 'scheduled',
                    endAfterCount: prev.endAfterCount ?? 10,
                  }))
                }
                style={[
                  styles.radioRow,
                  { marginTop: 8 },
                  draft.endType === 'after_count' &&
                    (draft.endCountMode ?? 'scheduled') === 'scheduled' &&
                    styles.radioRowActive,
                ]}>
                <View
                  style={[
                    styles.radioOuter,
                    draft.endType === 'after_count' &&
                      (draft.endCountMode ?? 'scheduled') === 'scheduled' &&
                      styles.radioOuterActive,
                  ]}>
                  {draft.endType === 'after_count' &&
                    (draft.endCountMode ?? 'scheduled') === 'scheduled' && (
                      <View style={styles.radioInner} />
                    )}
                </View>
                <View style={styles.radioContent}>
                  <Text style={styles.radioTitle}>
                    After N scheduled occurrences
                  </Text>
                  <Text style={styles.radioHint}>
                    Ends on the Nth scheduled date
                  </Text>
                  {draft.endType === 'after_count' &&
                    (draft.endCountMode ?? 'scheduled') === 'scheduled' && (
                      <View style={styles.countControlWrap}>
                        <View style={styles.inlineStepper}>
                          <Pressable
                            onPress={() =>
                              updateDraft(prev => ({
                                ...prev,
                                endAfterCount: Math.max(
                                  1,
                                  (prev.endAfterCount ?? 10) - 1,
                                ),
                              }))
                            }
                            style={styles.smallStepBtn}>
                            <Ionicons
                              name='remove'
                              size={14}
                              color={theme.colors.text}
                            />
                          </Pressable>
                          <TextInput
                            value={countText}
                            onChangeText={handleCountChange}
                            onBlur={() =>
                              setCountText(String(draft.endAfterCount ?? 10))
                            }
                            keyboardType='number-pad'
                            maxLength={4}
                            style={styles.smallCountInput}
                          />
                          <Pressable
                            onPress={() =>
                              updateDraft(prev => ({
                                ...prev,
                                endAfterCount: Math.min(
                                  9999,
                                  (prev.endAfterCount ?? 10) + 1,
                                ),
                              }))
                            }
                            style={styles.smallStepBtn}>
                            <Ionicons
                              name='add'
                              size={14}
                              color={theme.colors.text}
                            />
                          </Pressable>
                          <Text style={styles.countSuffix}>occurrences</Text>
                        </View>
                        {scheduledEndPreview && (
                          <Text style={styles.computedEndText}>
                            Ends on {formatDateKeyPretty(scheduledEndPreview)}
                          </Text>
                        )}
                      </View>
                    )}
                </View>
              </Pressable>

              {/* 4. After N completions */}
              <Pressable
                onPress={() =>
                  updateDraft(prev => ({
                    ...prev,
                    endType: 'after_count',
                    endCountMode: 'completions',
                    endAfterCount: prev.endAfterCount ?? 10,
                  }))
                }
                style={[
                  styles.radioRow,
                  { marginTop: 8 },
                  draft.endType === 'after_count' &&
                    draft.endCountMode === 'completions' &&
                    styles.radioRowActive,
                ]}>
                <View
                  style={[
                    styles.radioOuter,
                    draft.endType === 'after_count' &&
                      draft.endCountMode === 'completions' &&
                      styles.radioOuterActive,
                  ]}>
                  {draft.endType === 'after_count' &&
                    draft.endCountMode === 'completions' && (
                      <View style={styles.radioInner} />
                    )}
                </View>
                <View style={styles.radioContent}>
                  <Text style={styles.radioTitle}>After N completions</Text>
                  <Text style={styles.radioHint}>
                    Stays active until you complete it N times
                  </Text>
                  {draft.endType === 'after_count' &&
                    draft.endCountMode === 'completions' && (
                      <View style={styles.countControlWrap}>
                        <View style={styles.inlineStepper}>
                          <Pressable
                            onPress={() =>
                              updateDraft(prev => ({
                                ...prev,
                                endAfterCount: Math.max(
                                  1,
                                  (prev.endAfterCount ?? 10) - 1,
                                ),
                              }))
                            }
                            style={styles.smallStepBtn}>
                            <Ionicons
                              name='remove'
                              size={14}
                              color={theme.colors.text}
                            />
                          </Pressable>
                          <TextInput
                            value={countText}
                            onChangeText={handleCountChange}
                            onBlur={() =>
                              setCountText(String(draft.endAfterCount ?? 10))
                            }
                            keyboardType='number-pad'
                            maxLength={4}
                            style={styles.smallCountInput}
                          />
                          <Pressable
                            onPress={() =>
                              updateDraft(prev => ({
                                ...prev,
                                endAfterCount: Math.min(
                                  9999,
                                  (prev.endAfterCount ?? 10) + 1,
                                ),
                              }))
                            }
                            style={styles.smallStepBtn}>
                            <Ionicons
                              name='add'
                              size={14}
                              color={theme.colors.text}
                            />
                          </Pressable>
                          <Text style={styles.countSuffix}>completions</Text>
                        </View>
                      </View>
                    )}
                </View>
              </Pressable>
            </View>

            {/* Live Rule Summary & Next Dates Preview */}
            <View style={styles.previewBanner}>
              <Ionicons
                name='sparkles-outline'
                size={16}
                color={theme.colors.secondaryGlow}
              />
              <View style={styles.previewTextWrap}>
                <Text style={styles.previewTitle}>
                  {formatRepeatSummary(draft, weekendDays)}
                </Text>
                {upcomingPreview.length > 0 && (
                  <Text style={styles.previewSub}>
                    Next:{' '}
                    {upcomingPreview
                      .map(k => {
                        const d = dateKeyToLocalDate(k, 12, 0);
                        return d
                          ? d.toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })
                          : k;
                      })
                      .join(' → ')}
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                const reset = createDefaultRepeatConfig();
                setDraft(reset);
                setIntervalText('1');
                setCountText('10');
              }}
              style={({ pressed }) => [
                styles.resetButton,
                pressed && { opacity: 0.8 },
              ]}>
              <Text style={styles.resetButtonText}>Reset</Text>
            </Pressable>

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}>
              <Ionicons
                name='checkmark'
                size={18}
                color={theme.colors.onPrimary}
              />
              <Text style={styles.saveText}>Save Repeat</Text>
            </Pressable>
          </View>
        </View>

        {/* Calendar Picker Modal for Start / End Date */}
        <Modal
          visible={pickerTarget !== null}
          transparent={true}
          animationType='fade'
          onRequestClose={() => setPickerTarget(null)}>
          <View style={styles.calendarOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setPickerTarget(null)}
            />
            <View style={styles.calendarModal}>
              <View style={styles.calendarHeader}>
                <Pressable
                  onPress={() =>
                    setCalendarMonth(
                      prev =>
                        new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                    )
                  }
                  style={styles.calendarNavBtn}>
                  <Ionicons
                    name='chevron-back'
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
                      prev =>
                        new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                    )
                  }
                  style={styles.calendarNavBtn}>
                  <Ionicons
                    name='chevron-forward'
                    size={18}
                    color={theme.colors.text}
                  />
                </Pressable>
              </View>

              <View style={styles.calendarWeekHeader}>
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                  <Text key={d} style={styles.calendarWeekLabel}>
                    {d}
                  </Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {calendarWeeks.map((week, weekIdx) => (
                  <View key={`w-${weekIdx}`} style={styles.calendarWeekRow}>
                    {week.map((dateObj, dayIdx) => {
                      if (!dateObj) {
                        return (
                          <View
                            key={`e-${weekIdx}-${dayIdx}`}
                            style={styles.calendarCell}
                          />
                        );
                      }
                      const key = toLocalDateKey(dateObj);
                      const isDisabled =
                        pickerTarget === 'end' && key < draft.startDateKey;
                      const isSelected = key === activePickerDateKey;
                      const isToday = key === todayKey;

                      return (
                        <Pressable
                          key={key}
                          disabled={isDisabled}
                          onPress={() => {
                            if (pickerTarget === 'start') {
                              handleSelectStartDate(key);
                            } else {
                              updateDraft(prev => ({
                                ...prev,
                                endType: 'on_date',
                                endDateKey: key,
                              }));
                            }
                            setPickerTarget(null);
                          }}
                          style={[
                            styles.calendarCell,
                            isToday && !isSelected && styles.calendarCellToday,
                            isSelected && styles.calendarCellSelected,
                            isDisabled && styles.calendarCellDisabled,
                          ]}>
                          <Text
                            style={[
                              styles.calendarCellText,
                              isSelected && styles.calendarCellTextSelected,
                              isDisabled && styles.calendarCellTextDisabled,
                            ]}>
                            {dateObj.getDate()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>

              <Pressable
                onPress={() => setPickerTarget(null)}
                style={styles.calendarCloseBtn}>
                <Text style={styles.calendarCloseText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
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
      maxHeight: '90%',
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
      flex: 1,
    },
    headerIcon: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.md,
      backgroundColor: `${theme.colors.secondary}20`,
      borderWidth: 1,
      borderColor: theme.colors.secondaryGlow,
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
    sectionLabel: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
      marginBottom: 8,
    },
    chipRow: {
      gap: 8,
      paddingVertical: 2,
    },
    quickChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
    },
    quickChipActive: {
      borderColor: theme.colors.secondaryGlow,
      backgroundColor: `${theme.colors.secondary}20`,
    },
    quickChipText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      fontWeight: theme.fonts.weight.semibold,
    },
    quickChipTextActive: {
      color: theme.colors.secondaryGlow,
    },
    intervalRow: {
      gap: 10,
    },
    numberStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 4,
      gap: 6,
    },
    stepperIconBtn: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperDisabled: {
      opacity: 0.4,
    },
    numberInput: {
      minWidth: 48,
      height: 36,
      textAlign: 'center',
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      backgroundColor: theme.colors.surfaceMuted,
      borderRadius: theme.radius.sm,
      paddingHorizontal: 8,
    },
    unitGrid: {
      flexDirection: 'row',
      gap: 6,
    },
    unitPill: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
      alignItems: 'center',
    },
    unitPillActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primaryGlow,
    },
    unitLabel: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    unitLabelActive: {
      color: theme.colors.onPrimary,
      fontWeight: theme.fonts.weight.bold,
    },
    subCard: {
      marginTop: 12,
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 12,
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
      borderColor: theme.colors.secondaryGlow,
      backgroundColor: `${theme.colors.secondary}24`,
    },
    weekdayLabel: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
    },
    weekdayLabelActive: {
      color: theme.colors.secondaryGlow,
    },
    radioRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 10,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
    },
    radioRowActive: {
      borderColor: theme.colors.primaryGlow,
      backgroundColor: `${theme.colors.primary}10`,
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: theme.colors.textMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    radioOuterActive: {
      borderColor: theme.colors.primaryGlow,
    },
    radioInner: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: theme.colors.primaryGlow,
    },
    radioContent: {
      flex: 1,
    },
    radioTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.text,
    },
    radioHint: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    monthDayOptionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 8,
      marginLeft: 4,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    dateDisplayBtn: {
      flex: 1,
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      backgroundColor: theme.colors.surfaceSubtle,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    dateDisplayText: {
      fontSize: theme.fonts.size.sm,
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.semibold,
    },
    inlineDateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.primaryGlow,
      backgroundColor: `${theme.colors.primary}15`,
    },
    inlineDateBtnText: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.primaryGlow,
    },
    countControlWrap: {
      marginTop: 8,
      gap: 6,
    },
    inlineStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    smallStepBtn: {
      width: 30,
      height: 30,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallCountInput: {
      minWidth: 44,
      height: 30,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      backgroundColor: theme.colors.surfaceMuted,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 6,
    },
    countSuffix: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      fontWeight: theme.fonts.weight.medium,
      marginLeft: 2,
    },
    computedEndText: {
      fontSize: 11,
      color: theme.colors.secondaryGlow,
      fontWeight: theme.fonts.weight.semibold,
    },
    previewBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      backgroundColor: `${theme.colors.secondary}15`,
      borderWidth: 1,
      borderColor: `${theme.colors.secondaryGlow}45`,
    },
    previewTextWrap: {
      flex: 1,
    },
    previewTitle: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    previewSub: {
      fontSize: 11,
      color: theme.colors.secondaryGlow,
      marginTop: 2,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    resetButton: {
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceMuted,
    },
    resetButtonText: {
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
    calendarOverlay: {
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
