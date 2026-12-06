import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RepeatConfig } from '../types/repeat';
import {
  formatMonthYear,
  getDaysInMonth,
  parseValidDate,
  toLocalDateKey,
} from '../utils/dateUtils';
import {
  computeEffectiveEndDateKey,
  isDateKeyScheduled,
} from '../utils/repeatSchedule';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';

interface CompletionCalendarProps {
  completedDates: string[];
  repeatConfig?: RepeatConfig | null;
  skippedDates?: string[];
  onToggleDateCompletion?: (
    dateKey: string,
    nextCompleted: boolean,
  ) => Promise<void> | void;
  onToggleDateSkip?: (dateKey: string) => Promise<void> | void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CompletionCalendar({
  completedDates,
  repeatConfig,
  skippedDates,
  onToggleDateCompletion,
  onToggleDateSkip,
}: CompletionCalendarProps) {
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const todayKey = toLocalDateKey(now);

  const [viewYear, setViewYear] = useState(currentYear);
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [busyDateKey, setBusyDateKey] = useState<string | null>(null);

  const effectiveEndDateKey = useMemo(
    () => (repeatConfig ? computeEffectiveEndDateKey(repeatConfig) : null),
    [repeatConfig],
  );

  const skippedSet = useMemo(
    () => new Set(skippedDates ?? []),
    [skippedDates],
  );

  // Map each local YYYY-MM-DD date this goal was completed on to its recorded time(s)
  const completedDayMap = useMemo(() => {
    const map = new Map<string, string[]>();

    const parsedDates = completedDates
      .map(parseValidDate)
      .filter((d): d is Date => d !== null)
      .sort((a, b) => a.getTime() - b.getTime());

    for (const date of parsedDates) {
      const key = toLocalDateKey(date);
      const timeStr = date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      });
      const existing = map.get(key);
      if (existing) {
        existing.push(timeStr);
      } else {
        map.set(key, [timeStr]);
      }
    }

    return map;
  }, [completedDates]);

  const isCurrentMonth =
    viewYear === currentYear && viewMonth === currentMonth;

  // Allow navigating forward up to effectiveEndDateKey (or +12 months when Repeat is active)
  const canGoNext = useMemo(() => {
    const viewedVal = viewYear * 12 + viewMonth;
    const currentVal = currentYear * 12 + currentMonth;

    if (repeatConfig) {
      if (effectiveEndDateKey) {
        const [ey, em] = effectiveEndDateKey.split('-').map(Number);
        const endVal = ey * 12 + (em - 1);
        if (viewedVal < Math.max(currentVal, endVal)) return true;
      } else if (viewedVal < currentVal + 12) {
        return true;
      }
    } else if (viewedVal < currentVal) {
      return true;
    }

    for (const key of completedDayMap.keys()) {
      const [yStr, mStr] = key.split('-');
      const val = Number(yStr) * 12 + (Number(mStr) - 1);
      if (val > viewedVal) return true;
    }
    return false;
  }, [
    viewYear,
    viewMonth,
    currentYear,
    currentMonth,
    repeatConfig,
    effectiveEndDateKey,
    completedDayMap,
  ]);

  const handlePrevMonth = () => {
    setSelectedDateKey(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    setSelectedDateKey(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToCurrentMonth = () => {
    setViewYear(currentYear);
    setViewMonth(currentMonth);
    setSelectedDateKey(todayKey);
  };

  // Build week rows and monthly summary stats
  const {
    weeks,
    completedDaysInMonth,
    scheduledDaysInMonth,
    completedScheduledInMonth,
  } = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = getDaysInMonth(viewYear, viewMonth);

    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(day);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    const groupedWeeks: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      groupedWeeks.push(cells.slice(i, i + 7));
    }

    let completedDays = 0;
    let scheduledDays = 0;
    let completedScheduled = 0;
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;

    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${monthPrefix}${String(day).padStart(2, '0')}`;
      const done = completedDayMap.has(key);
      if (done) completedDays += 1;

      if (repeatConfig) {
        const scheduled = isDateKeyScheduled(
          repeatConfig,
          key,
          effectiveEndDateKey,
        );
        if (scheduled && !skippedSet.has(key)) {
          scheduledDays += 1;
          if (done) completedScheduled += 1;
        }
      }
    }

    return {
      weeks: groupedWeeks,
      completedDaysInMonth: completedDays,
      scheduledDaysInMonth: scheduledDays,
      completedScheduledInMonth: completedScheduled,
    };
  }, [
    viewYear,
    viewMonth,
    completedDayMap,
    repeatConfig,
    effectiveEndDateKey,
    skippedSet,
  ]);

  const selectedDayInfo = useMemo(() => {
    if (!selectedDateKey) return null;
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const formattedDate = dateObj.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const times = completedDayMap.get(selectedDateKey) ?? [];
    const isCompleted = times.length > 0;
    const isSkipped = !isCompleted && skippedSet.has(selectedDateKey);
    const isFuture = selectedDateKey > todayKey;
    const isToday = selectedDateKey === todayKey;
    const isScheduled = repeatConfig
      ? isDateKeyScheduled(repeatConfig, selectedDateKey, effectiveEndDateKey)
      : false;
    const isBeforeStart = Boolean(
      repeatConfig && selectedDateKey < repeatConfig.startDateKey,
    );
    const isAfterEnd = Boolean(
      effectiveEndDateKey && selectedDateKey > effectiveEndDateKey,
    );

    let statusText = '';
    if (isCompleted) {
      const base =
        times.length > 1
          ? `Completed ${times.length}x • ${times.join(', ')}`
          : `Completed • ${times[0]}`;
      statusText =
        repeatConfig && !isScheduled ? `${base} (Off-schedule day)` : base;
    } else if (isSkipped) {
      statusText = 'Skipped (rest day)';
    } else if (isFuture) {
      statusText = isScheduled
        ? 'Upcoming scheduled occurrence'
        : isAfterEnd
          ? 'After repeat end date'
          : 'Future date (not scheduled)';
    } else if (isToday) {
      statusText = isScheduled
        ? 'Scheduled for today • Pending'
        : isAfterEnd
          ? 'Repeat schedule has ended'
          : 'Not scheduled today (can log early)';
    } else if (isScheduled) {
      statusText = 'Scheduled day • Missed';
    } else if (isBeforeStart) {
      statusText = 'Before repeat start date';
    } else if (isAfterEnd) {
      statusText = 'After repeat end date';
    } else {
      statusText = 'Off-schedule day';
    }

    return {
      dateKey: selectedDateKey,
      formattedDate,
      isCompleted,
      isSkipped,
      isFuture,
      isToday,
      isScheduled,
      times,
      statusText,
      canToggleCompletion: Boolean(onToggleDateCompletion && !isFuture),
      canToggleSkip: Boolean(
        onToggleDateSkip && !isFuture && !isCompleted && (isScheduled || isSkipped),
      ),
    };
  }, [
    selectedDateKey,
    completedDayMap,
    skippedSet,
    todayKey,
    repeatConfig,
    effectiveEndDateKey,
    onToggleDateCompletion,
    onToggleDateSkip,
  ]);

  const handleToggleSelectedCompletion = async () => {
    if (!selectedDayInfo || !onToggleDateCompletion || busyDateKey) return;
    setBusyDateKey(selectedDayInfo.dateKey);
    try {
      await onToggleDateCompletion(
        selectedDayInfo.dateKey,
        !selectedDayInfo.isCompleted,
      );
    } finally {
      setBusyDateKey(null);
    }
  };

  const handleToggleSelectedSkip = async () => {
    if (!selectedDayInfo || !onToggleDateSkip || busyDateKey) return;
    setBusyDateKey(selectedDayInfo.dateKey);
    try {
      await onToggleDateSkip(selectedDayInfo.dateKey);
    } finally {
      setBusyDateKey(null);
    }
  };

  return (
    <View style={styles.card}>
      {/* Month Navigation Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handlePrevMonth}
          hitSlop={8}
          accessibilityLabel="Previous month"
          style={({ pressed }) => [
            styles.navButton,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="chevron-back" size={18} color={theme.colors.text} />
        </Pressable>

        <View style={styles.monthTitleWrap}>
          <Text style={styles.monthTitle}>
            {formatMonthYear(viewYear, viewMonth)}
          </Text>
          {!isCurrentMonth && (
            <Pressable
              onPress={handleJumpToCurrentMonth}
              hitSlop={6}
              style={({ pressed }) => [
                styles.todayChip,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={styles.todayChipText}>Today</Text>
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={handleNextMonth}
          disabled={!canGoNext}
          hitSlop={8}
          accessibilityLabel="Next month"
          style={({ pressed }) => [
            styles.navButton,
            !canGoNext && styles.navButtonDisabled,
            pressed && canGoNext && { opacity: 0.7 },
          ]}
        >
          <Ionicons
            name="chevron-forward"
            size={18}
            color={canGoNext ? theme.colors.text : theme.colors.textMuted}
          />
        </Pressable>
      </View>

      {/* Tap Hint */}
      {onToggleDateCompletion && (
        <Text style={styles.tapHint}>
          Tap any past or today date to mark complete or undo
        </Text>
      )}

      {/* Weekday Headers */}
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((label) => (
          <Text key={label} style={styles.weekdayLabel}>
            {label}
          </Text>
        ))}
      </View>

      {/* Single-Goal Monthly Calendar Grid */}
      <View style={styles.grid}>
        {weeks.map((week, weekIdx) => (
          <View key={weekIdx} style={styles.weekRow}>
            {week.map((day, dayIdx) => {
              if (day === null) {
                return <View key={`empty-${dayIdx}`} style={styles.emptyCell} />;
              }

              const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(
                2,
                '0',
              )}-${String(day).padStart(2, '0')}`;
              const isCompleted = completedDayMap.has(dateKey);
              const isSkipped = !isCompleted && skippedSet.has(dateKey);
              const isToday = dateKey === todayKey;
              const isFuture = dateKey > todayKey;
              const isScheduled = repeatConfig
                ? isDateKeyScheduled(repeatConfig, dateKey, effectiveEndDateKey)
                : false;
              const isMissed =
                !isCompleted && !isSkipped && !isFuture && !isToday && isScheduled;
              const isUpcomingScheduled = isFuture && isScheduled;
              const isOutsideRange = Boolean(
                repeatConfig &&
                  (dateKey < repeatConfig.startDateKey ||
                    (effectiveEndDateKey && dateKey > effectiveEndDateKey)),
              );
              const isSelected = dateKey === selectedDateKey;

              return (
                <Pressable
                  key={dateKey}
                  onPress={() =>
                    setSelectedDateKey((prev) =>
                      prev === dateKey ? null : dateKey,
                    )
                  }
                  style={({ pressed }) => [
                    styles.dayCell,
                    isCompleted
                      ? styles.dayCellCompleted
                      : isSkipped
                        ? styles.dayCellSkipped
                        : isMissed
                          ? styles.dayCellMissed
                          : isUpcomingScheduled
                            ? styles.dayCellUpcomingScheduled
                            : isFuture
                              ? styles.dayCellFuture
                              : styles.dayCellDefault,
                    isOutsideRange && !isCompleted && styles.dayCellOutsideRange,
                    isToday && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      isCompleted
                        ? styles.dayNumberCompleted
                        : isMissed
                          ? styles.dayNumberMissed
                          : isUpcomingScheduled
                            ? styles.dayNumberUpcoming
                            : isFuture
                              ? styles.dayNumberFuture
                              : styles.dayNumberDefault,
                    ]}
                  >
                    {day}
                  </Text>
                  {isCompleted ? (
                    <Ionicons
                      name="checkmark"
                      size={10}
                      color={theme.colors.successGlow}
                      style={styles.completedCheck}
                    />
                  ) : isSkipped ? (
                    <Ionicons
                      name="remove"
                      size={10}
                      color={theme.colors.textMuted}
                      style={styles.completedCheck}
                    />
                  ) : isToday ? (
                    <View style={styles.todayDot} />
                  ) : isMissed ? (
                    <View style={styles.missedDot} />
                  ) : isUpcomingScheduled ? (
                    <View style={styles.upcomingDot} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Selected Date Detail & Past-Day Action Banner */}
      {selectedDayInfo && (
        <View style={styles.detailBanner}>
          <View style={styles.detailTopRow}>
            <View style={styles.detailLeft}>
              <View
                style={[
                  styles.detailDot,
                  {
                    backgroundColor: selectedDayInfo.isCompleted
                      ? theme.colors.successGlow
                      : selectedDayInfo.isSkipped
                        ? theme.colors.textMuted
                        : selectedDayInfo.isScheduled && !selectedDayInfo.isFuture
                          ? theme.colors.warning
                          : theme.colors.secondaryGlow,
                  },
                ]}
              />
              <View style={styles.detailTextWrap}>
                <Text style={styles.detailDate}>
                  {selectedDayInfo.formattedDate}
                </Text>
                <Text style={styles.detailStatus}>
                  {selectedDayInfo.statusText}
                </Text>
              </View>
            </View>
          </View>

          {(selectedDayInfo.canToggleCompletion ||
            selectedDayInfo.canToggleSkip) && (
            <View style={styles.detailActionsRow}>
              {selectedDayInfo.canToggleCompletion && (
                <Pressable
                  onPress={handleToggleSelectedCompletion}
                  disabled={busyDateKey === selectedDayInfo.dateKey}
                  style={({ pressed }) => [
                    styles.detailActionBtn,
                    selectedDayInfo.isCompleted
                      ? styles.detailActionUndo
                      : styles.detailActionComplete,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons
                    name={
                      selectedDayInfo.isCompleted
                        ? 'arrow-undo-outline'
                        : 'checkmark-circle-outline'
                    }
                    size={15}
                    color={
                      selectedDayInfo.isCompleted
                        ? theme.colors.textSecondary
                        : theme.colors.onPrimary
                    }
                  />
                  <Text
                    style={[
                      styles.detailActionText,
                      selectedDayInfo.isCompleted &&
                        styles.detailActionTextUndo,
                    ]}
                  >
                    {selectedDayInfo.isCompleted
                      ? selectedDayInfo.times.length > 1
                        ? `Remove (${selectedDayInfo.times.length})`
                        : 'Mark Incomplete'
                      : 'Mark Completed'}
                  </Text>
                </Pressable>
              )}

              {selectedDayInfo.canToggleSkip && (
                <Pressable
                  onPress={handleToggleSelectedSkip}
                  disabled={busyDateKey === selectedDayInfo.dateKey}
                  style={({ pressed }) => [
                    styles.detailSkipBtn,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Ionicons
                    name={
                      selectedDayInfo.isSkipped
                        ? 'refresh-outline'
                        : 'pause-circle-outline'
                    }
                    size={15}
                    color={theme.colors.textSecondary}
                  />
                  <Text style={styles.detailSkipText}>
                    {selectedDayInfo.isSkipped ? 'Unskip' : 'Skip Day'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}

      {/* Footer: Monthly Summary & Legend */}
      <View style={styles.footer}>
        <Text style={styles.summaryText}>
          {repeatConfig && scheduledDaysInMonth > 0 ? (
            <>
              <Text style={styles.summaryHighlight}>
                {completedScheduledInMonth}
              </Text>{' '}
              / {scheduledDaysInMonth} scheduled{' '}
              {scheduledDaysInMonth === 1 ? 'day' : 'days'} this month
            </>
          ) : (
            <>
              <Text style={styles.summaryHighlight}>
                {completedDaysInMonth}
              </Text>{' '}
              {completedDaysInMonth === 1 ? 'day' : 'days'} completed this month
            </>
          )}
        </Text>

        <View style={styles.legendRow}>
          <View style={styles.statusLegend}>
            <View style={styles.statusLegendBox}>
              <Ionicons
                name="checkmark"
                size={9}
                color={theme.colors.successGlow}
              />
            </View>
            <Text style={styles.statusLegendLabel}>Done</Text>
          </View>

          {repeatConfig && (
            <>
              <View style={styles.statusLegend}>
                <View style={styles.missedLegendBox}>
                  <View style={styles.missedDotLegend} />
                </View>
                <Text style={styles.statusLegendLabel}>Missed</Text>
              </View>
              <View style={styles.statusLegend}>
                <View style={styles.scheduledLegendBox}>
                  <View style={styles.upcomingDotLegend} />
                </View>
                <Text style={styles.statusLegendLabel}>Scheduled</Text>
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 16,
      marginBottom: 20,
      ...theme.shadows.subtle,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    navButton: {
      width: 32,
      height: 32,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navButtonDisabled: {
      opacity: 0.4,
    },
    monthTitleWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    monthTitle: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    todayChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.primary}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.primaryGlow}55`,
    },
    todayChipText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.primaryGlow,
    },
    tapHint: {
      fontSize: 11,
      color: theme.colors.textMuted,
      textAlign: 'center',
      marginBottom: 12,
    },
    weekdayRow: {
      flexDirection: 'row',
      gap: 6,
      marginBottom: 8,
    },
    weekdayLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textMuted,
    },
    grid: {
      gap: 6,
    },
    weekRow: {
      flexDirection: 'row',
      gap: 6,
    },
    emptyCell: {
      flex: 1,
      aspectRatio: 1,
    },
    dayCell: {
      flex: 1,
      aspectRatio: 1,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    dayCellDefault: {
      backgroundColor: theme.colors.surfaceSubtle,
      borderColor: theme.colors.border,
    },
    dayCellFuture: {
      backgroundColor: theme.colors.surfaceMuted,
      borderColor: theme.colors.border,
      opacity: 0.65,
    },
    dayCellUpcomingScheduled: {
      backgroundColor: `${theme.colors.secondary}12`,
      borderColor: `${theme.colors.secondaryGlow}55`,
    },
    dayCellMissed: {
      backgroundColor: `${theme.colors.warning}14`,
      borderColor: `${theme.colors.warning}55`,
    },
    dayCellSkipped: {
      backgroundColor: theme.colors.surfaceMuted,
      borderColor: theme.colors.borderGlow,
      opacity: 0.78,
    },
    dayCellOutsideRange: {
      opacity: 0.42,
    },
    dayCellCompleted: {
      backgroundColor: `${theme.colors.successGlow}24`,
      borderColor: theme.colors.successGlow,
    },
    dayCellToday: {
      borderWidth: 1.5,
      borderColor: theme.colors.primaryGlow,
    },
    dayCellSelected: {
      borderWidth: 1.5,
      borderColor: theme.colors.text,
    },
    dayNumber: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.medium,
    },
    dayNumberDefault: {
      color: theme.colors.textSecondary,
    },
    dayNumberFuture: {
      color: theme.colors.textMuted,
    },
    dayNumberMissed: {
      color: theme.colors.warning,
      fontWeight: theme.fonts.weight.semibold,
    },
    dayNumberUpcoming: {
      color: theme.colors.secondaryGlow,
      fontWeight: theme.fonts.weight.semibold,
    },
    dayNumberCompleted: {
      color: isDark ? '#ecfdf5' : '#065f46',
      fontWeight: theme.fonts.weight.bold,
    },
    completedCheck: {
      position: 'absolute',
      bottom: 2,
      right: 3,
    },
    todayDot: {
      position: 'absolute',
      bottom: 4,
      width: 4,
      height: 4,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.primaryGlow,
    },
    missedDot: {
      position: 'absolute',
      bottom: 4,
      width: 4,
      height: 4,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.warning,
    },
    upcomingDot: {
      position: 'absolute',
      bottom: 4,
      width: 4,
      height: 4,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.secondaryGlow,
    },
    detailBanner: {
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 10,
    },
    detailTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    detailLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    detailDot: {
      width: 8,
      height: 8,
      borderRadius: theme.radius.round,
    },
    detailTextWrap: {
      flex: 1,
    },
    detailDate: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    detailStatus: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    detailActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    detailActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: theme.radius.sm,
    },
    detailActionComplete: {
      backgroundColor: theme.colors.success,
    },
    detailActionUndo: {
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    detailActionText: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.onPrimary,
    },
    detailActionTextUndo: {
      color: theme.colors.textSecondary,
    },
    detailSkipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    detailSkipText: {
      fontSize: 12,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    footer: {
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      gap: 10,
    },
    summaryText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    summaryHighlight: {
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.bold,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12,
    },
    statusLegend: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    statusLegendBox: {
      width: 14,
      height: 14,
      borderRadius: 4,
      borderWidth: 1,
      backgroundColor: `${theme.colors.success}26`,
      borderColor: theme.colors.successGlow,
      alignItems: 'center',
      justifyContent: 'center',
    },
    missedLegendBox: {
      width: 14,
      height: 14,
      borderRadius: 4,
      borderWidth: 1,
      backgroundColor: `${theme.colors.warning}14`,
      borderColor: `${theme.colors.warning}55`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    missedDotLegend: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.warning,
    },
    scheduledLegendBox: {
      width: 14,
      height: 14,
      borderRadius: 4,
      borderWidth: 1,
      backgroundColor: `${theme.colors.secondary}12`,
      borderColor: `${theme.colors.secondaryGlow}55`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    upcomingDotLegend: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.secondaryGlow,
    },
    statusLegendLabel: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      fontWeight: theme.fonts.weight.medium,
    },
  });
