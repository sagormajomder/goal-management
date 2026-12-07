import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import type { RepeatConfig } from '../types/repeat';
import {
  AnalyticsBarPeriod,
  buildCompletionBarSeries,
  PeriodBarDatum,
} from '../utils/goalAnalytics';
import { AppTheme } from './Theme';

interface CompletionBarChartProps {
  completedDates: ReadonlyArray<string>;
  repeatConfig?: RepeatConfig | null;
  skippedDates?: ReadonlyArray<string>;
  createdAt?: string;
  accentColor?: string;
}

type ChartMetricMode = 'count' | 'rate';

const PERIOD_OPTIONS: { value: AnalyticsBarPeriod; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
];

const CHART_HEIGHT = 176;
const TOP_PADDING = 28; // Reserves headroom for value labels above tallest bar
const BOTTOM_PADDING = 28; // Reserves space for X-axis labels
const PLOT_HEIGHT = CHART_HEIGHT - TOP_PADDING - BOTTOM_PADDING;

function buildTopRoundedBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  if (height <= 0) return '';
  const r = Math.min(radius, width / 2, height);
  const right = x + width;
  const bottom = y + height;
  return [
    `M ${x} ${bottom}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `L ${right - r} ${y}`,
    `Q ${right} ${y} ${right} ${y + r}`,
    `L ${right} ${bottom}`,
    'Z',
  ].join(' ');
}

export const CompletionBarChart: React.FC<CompletionBarChartProps> = ({
  completedDates,
  repeatConfig,
  skippedDates,
  createdAt,
  accentColor,
}) => {
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const [period, setPeriod] = useState<AnalyticsBarPeriod>('month');
  const [pageOffset, setPageOffset] = useState(0);
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('count');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [chartWidth, setChartWidth] = useState(300);

  const effectiveMetric: ChartMetricMode = repeatConfig ? metricMode : 'count';

  const series = useMemo(
    () =>
      buildCompletionBarSeries({
        completedDates,
        period,
        pageOffset,
        repeatConfig,
        skippedDates,
        createdAt,
      }),
    [completedDates, period, pageOffset, repeatConfig, skippedDates, createdAt],
  );

  const selectedBar: PeriodBarDatum | null = useMemo(() => {
    if (!selectedKey) return null;
    return series.bars.find((b) => b.key === selectedKey) ?? null;
  }, [series.bars, selectedKey]);

  const handleSelectPeriod = (nextPeriod: AnalyticsBarPeriod) => {
    if (nextPeriod === period) return;
    setPeriod(nextPeriod);
    setPageOffset(0);
    setSelectedKey(null);
  };

  const handlePrevWindow = () => {
    if (!series.canGoPrev) return;
    setPageOffset((prev) => prev + 1);
    setSelectedKey(null);
  };

  const handleNextWindow = () => {
    if (!series.canGoNext) return;
    setPageOffset((prev) => Math.max(0, prev - 1));
    setSelectedKey(null);
  };

  const handleResetLatest = () => {
    setPageOffset(0);
    setSelectedKey(null);
  };

  const handleChartLayout = (event: LayoutChangeEvent) => {
    const measured = Math.floor(event.nativeEvent.layout.width);
    if (measured > 120 && Math.abs(measured - chartWidth) > 2) {
      setChartWidth(measured);
    }
  };

  const barColor = accentColor ?? theme.colors.primaryGlow;
  const barHighlightColor = theme.colors.secondaryGlow;

  const { maxVal, averageValue, slotWidth, barWidth, startOffsetX } =
    useMemo(() => {
      const count = Math.max(1, series.bars.length);
      const values = series.bars.map((b) =>
        effectiveMetric === 'rate' ? (b.adherencePercent ?? 0) : b.completionCount,
      );
      const rawMax = Math.max(0, ...values);
      const computedMax =
        effectiveMetric === 'rate'
          ? 100
          : rawMax <= 1
            ? 1
            : Math.ceil(rawMax * 1.15);

      const avg =
        effectiveMetric === 'rate'
          ? (series.averageAdherence ?? 0)
          : series.averageCompletions;

      const horizontalPad = 8;
      const usableWidth = Math.max(160, chartWidth - horizontalPad * 2);
      const maxSlot = Math.min(68, usableWidth / count);
      const totalGroupWidth = maxSlot * count;
      const offsetX = (chartWidth - totalGroupWidth) / 2;
      const computedBarWidth = Math.max(18, Math.min(38, maxSlot * 0.56));

      return {
        maxVal: computedMax,
        averageValue: avg,
        slotWidth: maxSlot,
        barWidth: computedBarWidth,
        startOffsetX: offsetX,
      };
    }, [series, effectiveMetric, chartWidth]);

  const baselineY = TOP_PADDING + PLOT_HEIGHT;
  const avgY =
    maxVal > 0 && averageValue > 0
      ? baselineY - Math.min(1, averageValue / maxVal) * PLOT_HEIGHT
      : null;

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleCol}>
          <Text style={styles.cardTitle}>Completion Trend</Text>
          <Text style={styles.cardSubtitle}>
            {effectiveMetric === 'rate'
              ? `Scheduled adherence % per ${period}`
              : `Completed days per ${period}`}
          </Text>
        </View>

        {repeatConfig && (
          <View style={styles.metricToggle}>
            <Pressable
              onPress={() => setMetricMode('count')}
              style={[
                styles.metricPill,
                effectiveMetric === 'count' && styles.metricPillActive,
              ]}
            >
              <Text
                style={[
                  styles.metricText,
                  effectiveMetric === 'count' && styles.metricTextActive,
                ]}
              >
                Count
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMetricMode('rate')}
              style={[
                styles.metricPill,
                effectiveMetric === 'rate' && styles.metricPillActive,
              ]}
            >
              <Text
                style={[
                  styles.metricText,
                  effectiveMetric === 'rate' && styles.metricTextActive,
                ]}
              >
                Rate %
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Period Filter Pills: Week | Month | Quarter | Year */}
      <View style={styles.filterBar}>
        {PERIOD_OPTIONS.map((opt) => {
          const active = period === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => handleSelectPeriod(opt.value)}
              style={({ pressed }) => [
                styles.filterPill,
                active && styles.filterPillActive,
                pressed && !active && { opacity: 0.75 },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  active && styles.filterTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Period Window Navigator */}
      <View style={styles.navRow}>
        <Pressable
          onPress={handlePrevWindow}
          disabled={!series.canGoPrev}
          hitSlop={8}
          accessibilityLabel={`Previous ${period} window`}
          style={({ pressed }) => [
            styles.navBtn,
            !series.canGoPrev && styles.navBtnDisabled,
            pressed && series.canGoPrev && { opacity: 0.7 },
          ]}
        >
          <Ionicons
            name="chevron-back"
            size={16}
            color={series.canGoPrev ? theme.colors.text : theme.colors.textMuted}
          />
        </Pressable>

        <View style={styles.windowCenter}>
          <Text style={styles.windowLabel} numberOfLines={1}>
            {series.windowLabel}
          </Text>
          {pageOffset > 0 && (
            <Pressable
              onPress={handleResetLatest}
              hitSlop={6}
              style={({ pressed }) => [
                styles.latestChip,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={styles.latestChipText}>Latest</Text>
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={handleNextWindow}
          disabled={!series.canGoNext}
          hitSlop={8}
          accessibilityLabel={`Next ${period} window`}
          style={({ pressed }) => [
            styles.navBtn,
            !series.canGoNext && styles.navBtnDisabled,
            pressed && series.canGoNext && { opacity: 0.7 },
          ]}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={series.canGoNext ? theme.colors.text : theme.colors.textMuted}
          />
        </Pressable>
      </View>

      {/* Summary Strip */}
      <View style={styles.summaryStrip}>
        <Text style={styles.summaryStripText}>
          Window Total:{' '}
          <Text style={styles.summaryStripHighlight}>
            {series.totalCompletionsInWindow}
          </Text>
          {'  •  '}
          Avg:{' '}
          <Text style={styles.summaryStripHighlight}>
            {effectiveMetric === 'rate' && series.averageAdherence !== null
              ? `${series.averageAdherence}%`
              : `${series.averageCompletions}/${period}`}
          </Text>
        </Text>
      </View>

      {/* SVG Bar Chart + Aligned Touch Targets */}
      <View style={styles.chartWrap} onLayout={handleChartLayout}>
        <Svg width={chartWidth} height={CHART_HEIGHT}>
          <Defs>
            <LinearGradient id="barNormalGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={barColor} stopOpacity="0.95" />
              <Stop offset="100%" stopColor={barColor} stopOpacity="0.45" />
            </LinearGradient>
            <LinearGradient id="barCurrentGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={barHighlightColor} stopOpacity="1" />
              <Stop offset="100%" stopColor={barColor} stopOpacity="0.65" />
            </LinearGradient>
          </Defs>

          {/* Subtle horizontal reference grid lines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const lineY = baselineY - PLOT_HEIGHT * ratio;
            return (
              <Line
                key={ratio}
                x1={8}
                y1={lineY}
                x2={chartWidth - 8}
                y2={lineY}
                stroke={theme.colors.border}
                strokeWidth={1}
                strokeOpacity={0.5}
              />
            );
          })}

          {/* Baseline */}
          <Line
            x1={8}
            y1={baselineY}
            x2={chartWidth - 8}
            y2={baselineY}
            stroke={theme.colors.borderGlow}
            strokeWidth={1.2}
          />

          {/* Dashed Average Line */}
          {avgY !== null && avgY >= TOP_PADDING && avgY <= baselineY - 4 && (
            <Line
              x1={8}
              y1={avgY}
              x2={chartWidth - 8}
              y2={avgY}
              stroke={theme.colors.warning}
              strokeWidth={1.2}
              strokeDasharray="4,4"
              strokeOpacity={0.85}
            />
          )}

          {/* Bars + Value Labels Above + X-axis Labels Below */}
          {series.bars.map((bar, index) => {
            const slotCenterX = startOffsetX + slotWidth * index + slotWidth / 2;
            const barX = slotCenterX - barWidth / 2;

            const value =
              effectiveMetric === 'rate'
                ? (bar.adherencePercent ?? 0)
                : bar.completionCount;
            const hasRateData =
              effectiveMetric === 'count' || bar.adherencePercent !== null;
            const ratio = maxVal > 0 ? Math.min(1, Math.max(0, value / maxVal)) : 0;
            const rawBarHeight = ratio * PLOT_HEIGHT;
            const barHeight = value > 0 ? Math.max(6, rawBarHeight) : 0;
            const barY = baselineY - barHeight;

            const isSelected = selectedKey === bar.key;
            const isDimmed = selectedKey !== null && !isSelected;
            const valueText =
              effectiveMetric === 'rate'
                ? bar.adherencePercent !== null
                  ? `${bar.adherencePercent}%`
                  : '–'
                : String(bar.completionCount);

            const labelY = Math.max(13, barY - 7);

            return (
              <React.Fragment key={bar.key}>
                {/* Empty-period subtle base placeholder */}
                {barHeight === 0 && (
                  <Rect
                    x={barX}
                    y={baselineY - 3}
                    width={barWidth}
                    height={3}
                    rx={1.5}
                    fill={theme.colors.borderGlow}
                    opacity={isDimmed ? 0.25 : 0.55}
                  />
                )}

                {/* Filled Bar */}
                {barHeight > 0 && (
                  <Path
                    d={buildTopRoundedBarPath(
                      barX,
                      barY,
                      barWidth,
                      barHeight,
                      6,
                    )}
                    fill={
                      bar.isCurrent || isSelected
                        ? 'url(#barCurrentGrad)'
                        : 'url(#barNormalGrad)'
                    }
                    opacity={isDimmed ? 0.38 : 1}
                    stroke={
                      isSelected
                        ? theme.colors.text
                        : bar.isCurrent
                          ? barHighlightColor
                          : 'none'
                    }
                    strokeWidth={isSelected ? 1.5 : bar.isCurrent ? 1 : 0}
                  />
                )}

                {/* Value Label Directly Above Bar */}
                <SvgText
                  x={slotCenterX}
                  y={labelY}
                  fontSize={11}
                  fontWeight={value > 0 ? '700' : '500'}
                  fill={
                    !hasRateData || value === 0
                      ? theme.colors.textMuted
                      : isSelected || bar.isCurrent
                        ? theme.colors.text
                        : theme.colors.textSecondary
                  }
                  opacity={isDimmed ? 0.45 : 1}
                  textAnchor="middle"
                >
                  {valueText}
                </SvgText>

                {/* X-axis Period Label */}
                <SvgText
                  x={slotCenterX}
                  y={CHART_HEIGHT - 8}
                  fontSize={10.5}
                  fontWeight={bar.isCurrent || isSelected ? '700' : '500'}
                  fill={
                    isSelected
                      ? theme.colors.text
                      : bar.isCurrent
                        ? theme.colors.primaryGlow
                        : theme.colors.textMuted
                  }
                  textAnchor="middle"
                >
                  {bar.shortLabel}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>

        {/* Transparent Pressable Touch Overlay per Bar Slot */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {series.bars.map((bar, index) => {
            const left = startOffsetX + slotWidth * index;
            return (
              <Pressable
                key={`hit-${bar.key}`}
                onPress={() =>
                  setSelectedKey((prev) => (prev === bar.key ? null : bar.key))
                }
                accessibilityLabel={`${bar.rangeLabel}: ${bar.completionCount} completions`}
                style={[
                  styles.barHitArea,
                  {
                    left,
                    width: slotWidth,
                    height: CHART_HEIGHT,
                  },
                ]}
              />
            );
          })}
        </View>
      </View>

      {/* Interactive Inspector Banner */}
      {selectedBar ? (
        <View style={styles.inspectorBanner}>
          <View style={styles.inspectorHeader}>
            <View style={styles.inspectorDot} />
            <Text style={styles.inspectorTitle} numberOfLines={1}>
              {selectedBar.rangeLabel}
            </Text>
            <Pressable onPress={() => setSelectedKey(null)} hitSlop={8}>
              <Ionicons
                name="close-circle"
                size={16}
                color={theme.colors.textMuted}
              />
            </Pressable>
          </View>
          <Text style={styles.inspectorBody}>
            Completed{' '}
            <Text style={styles.inspectorStrong}>
              {selectedBar.uniqueDaysCompleted}
            </Text>{' '}
            {selectedBar.uniqueDaysCompleted === 1 ? 'day' : 'days'}
            {selectedBar.completionCount !== selectedBar.uniqueDaysCompleted &&
              selectedBar.completionCount > 0 &&
              ` (${selectedBar.completionCount} logs)`}
            {repeatConfig && selectedBar.scheduledCount > 0
              ? ` • ${selectedBar.completedScheduledCount}/${selectedBar.scheduledCount} scheduled (${selectedBar.adherencePercent ?? 0}%)`
              : ''}
            {selectedBar.skippedCount > 0
              ? ` • ${selectedBar.skippedCount} skipped`
              : ''}
          </Text>
        </View>
      ) : (
        <Text style={styles.tapHint}>
          Tap any bar to inspect details • Dashed line shows window average
        </Text>
      )}
    </View>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 16,
      marginBottom: 18,
      ...theme.shadows.subtle,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 12,
    },
    titleCol: {
      flex: 1,
    },
    cardTitle: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    cardSubtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    metricToggle: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 2,
      gap: 2,
    },
    metricPill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: theme.radius.sm - 2,
    },
    metricPillActive: {
      backgroundColor: theme.colors.secondary,
    },
    metricText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    metricTextActive: {
      color: theme.colors.onSecondary,
      fontWeight: theme.fonts.weight.bold,
    },
    filterBar: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 3,
      gap: 4,
      marginBottom: 12,
    },
    filterPill: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterPillActive: {
      backgroundColor: theme.colors.primary,
    },
    filterText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    filterTextActive: {
      color: theme.colors.onPrimary,
      fontWeight: theme.fonts.weight.bold,
    },
    navRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    navBtn: {
      width: 30,
      height: 30,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnDisabled: {
      opacity: 0.4,
    },
    windowCenter: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 8,
    },
    windowLabel: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    latestChip: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.primary}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.primaryGlow}55`,
    },
    latestChipText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.primaryGlow,
    },
    summaryStrip: {
      alignItems: 'center',
      marginBottom: 4,
    },
    summaryStripText: {
      fontSize: 11,
      color: theme.colors.textMuted,
    },
    summaryStripHighlight: {
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.bold,
    },
    chartWrap: {
      width: '100%',
      height: CHART_HEIGHT,
      position: 'relative',
    },
    barHitArea: {
      position: 'absolute',
      top: 0,
    },
    inspectorBanner: {
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      backgroundColor: isDark
        ? theme.colors.surfaceSubtle
        : theme.colors.surfaceMuted,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      gap: 4,
    },
    inspectorHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    inspectorDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.secondaryGlow,
    },
    inspectorTitle: {
      flex: 1,
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    inspectorBody: {
      fontSize: 11.5,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    inspectorStrong: {
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.bold,
    },
    tapHint: {
      marginTop: 6,
      fontSize: 10.5,
      color: theme.colors.textMuted,
      textAlign: 'center',
    },
  });
