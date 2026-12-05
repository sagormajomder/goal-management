import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatMonthYear,
  parseValidDate,
  toLocalDateKey,
} from '../utils/dateUtils';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';

interface CompletionCalendarProps {
  completedDates: string[];
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CompletionCalendar({
  completedDates,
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

  // Allow navigating forward up to current month (or latest recorded completion month if later)
  const canGoNext = useMemo(() => {
    const viewedVal = viewYear * 12 + viewMonth;
    const currentVal = currentYear * 12 + currentMonth;
    if (viewedVal < currentVal) return true;

    for (const key of completedDayMap.keys()) {
      const [yStr, mStr] = key.split('-');
      const val = Number(yStr) * 12 + (Number(mStr) - 1);
      if (val > viewedVal) return true;
    }
    return false;
  }, [viewYear, viewMonth, currentYear, currentMonth, completedDayMap]);

  const handlePrevMonth = () => {
    setSelectedDateKey(null);
    if (viewMonth === 0) {
      setViewYear(y => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    setSelectedDateKey(null);
    if (viewMonth === 11) {
      setViewYear(y => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleJumpToCurrentMonth = () => {
    setViewYear(currentYear);
    setViewMonth(currentMonth);
    setSelectedDateKey(todayKey);
  };

  // Build week rows for the viewed month
  const { weeks, completedDaysInMonth } = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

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
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    for (const key of completedDayMap.keys()) {
      if (key.startsWith(monthPrefix)) {
        completedDays += 1;
      }
    }

    return {
      weeks: groupedWeeks,
      completedDaysInMonth: completedDays,
    };
  }, [viewYear, viewMonth, completedDayMap]);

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
    return {
      formattedDate,
      isCompleted: times.length > 0,
      times,
    };
  }, [selectedDateKey, completedDayMap]);

  return (
    <View style={styles.card}>
      {/* Month Navigation Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handlePrevMonth}
          hitSlop={8}
          accessibilityLabel='Previous month'
          style={({ pressed }) => [
            styles.navButton,
            pressed && { opacity: 0.7 },
          ]}>
          <Ionicons name='chevron-back' size={18} color={theme.colors.text} />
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
              ]}>
              <Text style={styles.todayChipText}>Today</Text>
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={handleNextMonth}
          disabled={!canGoNext}
          hitSlop={8}
          accessibilityLabel='Next month'
          style={({ pressed }) => [
            styles.navButton,
            !canGoNext && styles.navButtonDisabled,
            pressed && canGoNext && { opacity: 0.7 },
          ]}>
          <Ionicons
            name='chevron-forward'
            size={18}
            color={canGoNext ? theme.colors.text : theme.colors.textMuted}
          />
        </Pressable>
      </View>

      {/* Weekday Headers */}
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map(label => (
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
              const isToday = dateKey === todayKey;
              const isFuture = dateKey > todayKey && !isCompleted;
              const isSelected = dateKey === selectedDateKey;

              return (
                <Pressable
                  key={dateKey}
                  onPress={() =>
                    setSelectedDateKey(prev =>
                      prev === dateKey ? null : dateKey,
                    )
                  }
                  style={({ pressed }) => [
                    styles.dayCell,
                    isCompleted
                      ? styles.dayCellCompleted
                      : isFuture
                        ? styles.dayCellFuture
                        : styles.dayCellDefault,
                    isToday && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Text
                    style={[
                      styles.dayNumber,
                      isCompleted
                        ? styles.dayNumberCompleted
                        : isFuture
                          ? styles.dayNumberFuture
                          : styles.dayNumberDefault,
                    ]}>
                    {day}
                  </Text>
                  {isCompleted ? (
                    <Ionicons
                      name='checkmark'
                      size={10}
                      color={theme.colors.successGlow}
                      style={styles.completedCheck}
                    />
                  ) : isToday ? (
                    <View style={styles.todayDot} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Selected Date Detail Banner */}
      {selectedDayInfo && (
        <View style={styles.detailBanner}>
          <View style={styles.detailLeft}>
            <View
              style={[
                styles.detailDot,
                {
                  backgroundColor: selectedDayInfo.isCompleted
                    ? theme.colors.successGlow
                    : theme.colors.textMuted,
                },
              ]}
            />
            <View style={styles.detailTextWrap}>
              <Text style={styles.detailDate}>
                {selectedDayInfo.formattedDate}
              </Text>
              <Text style={styles.detailStatus}>
                {selectedDayInfo.isCompleted
                  ? selectedDayInfo.times.length > 1
                    ? `Completed ${selectedDayInfo.times.length}x • ${selectedDayInfo.times.join(', ')}`
                    : `Completed • ${selectedDayInfo.times[0]}`
                  : 'Not completed on this date'}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Footer: Monthly Completed Days Summary */}
      <View style={styles.footer}>
        <Text style={styles.summaryText}>
          <Text style={styles.summaryHighlight}>{completedDaysInMonth}</Text>{' '}
          {completedDaysInMonth === 1 ? 'day' : 'days'} completed this month
        </Text>

        <View style={styles.statusLegend}>
          <View style={styles.statusLegendBox}>
            <Ionicons
              name='checkmark'
              size={9}
              color={theme.colors.successGlow}
            />
          </View>
          <Text style={styles.statusLegendLabel}>Completed</Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme, isDark: boolean) => StyleSheet.create({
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
    marginBottom: 14,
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
  detailBanner: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    gap: 8,
  },
  summaryText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    flexShrink: 1,
  },
  summaryHighlight: {
    color: theme.colors.text,
    fontWeight: theme.fonts.weight.bold,
  },
  statusLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  statusLegendLabel: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.medium,
  },
});
