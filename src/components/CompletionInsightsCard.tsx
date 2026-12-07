import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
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
import { dateKeyToLocalDate } from '../utils/dateUtils';
import {
  BreakdownSlice,
  buildAdherenceBreakdown,
  buildCumulativePaceSeries,
  buildHeatmapData,
  buildWeekdayRhythm,
  HeatmapCell,
} from '../utils/goalAnalytics';
import { AppTheme } from './Theme';

interface CompletionInsightsCardProps {
  completedDates: ReadonlyArray<string>;
  repeatConfig?: RepeatConfig | null;
  skippedDates?: ReadonlyArray<string>;
  completionTargetCount?: number | null;
}

type InsightTab = 'heatmap' | 'weekday' | 'pace';

const HEATMAP_CELL = 12;
const HEATMAP_GAP = 3;
const HEATMAP_STEP = HEATMAP_CELL + HEATMAP_GAP;
const HEATMAP_HEADER_H = 16;
const WEEKDAY_ROW_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const CompletionInsightsCard: React.FC<CompletionInsightsCardProps> = ({
  completedDates,
  repeatConfig,
  skippedDates,
  completionTargetCount,
}) => {
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const [activeTab, setActiveTab] = useState<InsightTab>('heatmap');
  const [heatmapWeeks, setHeatmapWeeks] = useState<26 | 52>(26);
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);
  const [selectedWeekdayIdx, setSelectedWeekdayIdx] = useState<number | null>(
    null,
  );
  const [selectedSliceKey, setSelectedSliceKey] = useState<
    BreakdownSlice['key'] | null
  >(null);
  const [selectedPaceIdx, setSelectedPaceIdx] = useState<number | null>(null);
  const [cardInnerWidth, setCardInnerWidth] = useState(300);
  const heatmapScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(
    null,
  );

  const heatmap = useMemo(
    () =>
      buildHeatmapData({
        completedDates,
        weeksCount: heatmapWeeks,
        repeatConfig,
        skippedDates,
      }),
    [completedDates, heatmapWeeks, repeatConfig, skippedDates],
  );

  const heatmapMissedDays = useMemo(() => {
    if (!repeatConfig) return 0;
    let missed = 0;
    for (const col of heatmap.columns) {
      for (const cell of col.cells) {
        if (cell.status === 'missed') missed += 1;
      }
    }
    return missed;
  }, [heatmap.columns, repeatConfig]);

  const weekdaySummary = useMemo(
    () =>
      buildWeekdayRhythm({
        completedDates,
        repeatConfig,
        skippedDates,
      }),
    [completedDates, repeatConfig, skippedDates],
  );

  const breakdownSlices = useMemo(
    () =>
      repeatConfig
        ? buildAdherenceBreakdown({
            completedDates,
            repeatConfig,
            skippedDates,
          })
        : [],
    [completedDates, repeatConfig, skippedDates],
  );

  const pacePoints = useMemo(
    () =>
      buildCumulativePaceSeries({
        completedDates,
        monthsCount: 6,
      }),
    [completedDates],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = Math.floor(event.nativeEvent.layout.width);
    if (w > 120 && Math.abs(w - cardInnerWidth) > 2) {
      setCardInnerWidth(w);
    }
  };

  const formatCellDate = (dateKey: string): string => {
    const d = dateKeyToLocalDate(dateKey, 12, 0);
    if (!d) return dateKey;
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getCellFill = (cell: HeatmapCell): string => {
    if (cell.status === 'completed') {
      return theme.colors.successGlow;
    }
    if (cell.status === 'missed') {
      return isDark ? 'rgba(245, 158, 11, 0.28)' : 'rgba(180, 83, 9, 0.22)';
    }
    if (cell.status === 'skipped') {
      return isDark ? '#334155' : '#cbd5e1';
    }
    if (cell.status === 'scheduled') {
      return isDark ? 'rgba(34, 211, 238, 0.16)' : 'rgba(2, 132, 199, 0.14)';
    }
    return theme.colors.surfaceSubtle;
  };

  const describeCellStatus = (cell: HeatmapCell): string => {
    if (cell.count > 0) {
      return cell.count > 1
        ? `Completed (${cell.count} logs)`
        : 'Completed on this day';
    }
    switch (cell.status) {
      case 'skipped':
        return 'Skipped (rest day)';
      case 'missed':
        return 'Scheduled day • Missed';
      case 'scheduled':
        return 'Upcoming scheduled day';
      default:
        return cell.isFuture ? 'Upcoming date' : 'Not completed';
    }
  };

  const heatmapSvgWidth = heatmap.columns.length * HEATMAP_STEP;
  const heatmapSvgHeight = HEATMAP_HEADER_H + 7 * HEATMAP_STEP;

  return (
    <View style={styles.card}>
      {/* Header + Tabs */}
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Visual Insights</Text>
        <View style={styles.tabBar}>
          {(
            [
              { id: 'heatmap', label: 'Heatmap' },
              { id: 'weekday', label: 'Weekday' },
              { id: 'pace', label: repeatConfig ? 'Breakdown' : 'Pace' },
            ] as { id: InsightTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text
                  style={[styles.tabText, active && styles.tabTextActive]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View onLayout={handleLayout}>
        {/* TAB 1: Activity Heatmap */}
        {activeTab === 'heatmap' && (
          <View>
            <View style={styles.heatmapMetaRow}>
              <Text style={styles.metaText}>
                <Text style={styles.metaHighlight}>{heatmap.activeDays}</Text>{' '}
                {heatmap.activeDays === 1 ? 'day' : 'days'} completed
                {repeatConfig ? (
                  <>
                    {' • '}
                    <Text style={styles.metaHighlight}>
                      {heatmapMissedDays}
                    </Text>{' '}
                    missed
                  </>
                ) : (
                  ` • Last ${heatmapWeeks === 26 ? '6 months' : '1 year'}`
                )}
              </Text>
              <View style={styles.rangeSwitch}>
                {([26, 52] as const).map((weeks) => {
                  const active = heatmapWeeks === weeks;
                  return (
                    <Pressable
                      key={weeks}
                      onPress={() => {
                        setHeatmapWeeks(weeks);
                        setSelectedCell(null);
                      }}
                      style={[
                        styles.rangePill,
                        active && styles.rangePillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rangePillText,
                          active && styles.rangePillTextActive,
                        ]}
                      >
                        {weeks === 26 ? '6M' : '1Y'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.heatmapRowWrap}>
              {/* Fixed Sun-Sat axis labels */}
              <View
                style={[
                  styles.heatmapYAxis,
                  { paddingTop: HEATMAP_HEADER_H },
                ]}
              >
                {WEEKDAY_ROW_LABELS.map((lbl, idx) => (
                  <Text key={idx} style={styles.heatmapYLabel}>
                    {idx % 2 === 1 ? lbl : ''}
                  </Text>
                ))}
              </View>

              <ScrollView
                ref={heatmapScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                onContentSizeChange={() => {
                  heatmapScrollRef.current?.scrollToEnd({ animated: false });
                }}
              >
                <View style={{ width: heatmapSvgWidth, height: heatmapSvgHeight }}>
                  <Svg width={heatmapSvgWidth} height={heatmapSvgHeight}>
                    {heatmap.columns.map((col, colIdx) => {
                      const x = colIdx * HEATMAP_STEP;
                      return (
                        <React.Fragment key={col.weekStartKey}>
                          {col.monthLabel && (
                            <SvgText
                              x={x}
                              y={11}
                              fontSize={9.5}
                              fontWeight="600"
                              fill={theme.colors.textMuted}
                            >
                              {col.monthLabel}
                            </SvgText>
                          )}

                          {col.cells.map((cell, rowIdx) => {
                            const y = HEATMAP_HEADER_H + rowIdx * HEATMAP_STEP;
                            const isSelected =
                              selectedCell?.dateKey === cell.dateKey;
                            return (
                              <Rect
                                key={cell.dateKey}
                                x={x}
                                y={y}
                                width={HEATMAP_CELL}
                                height={HEATMAP_CELL}
                                rx={3}
                                fill={getCellFill(cell)}
                                stroke={
                                  isSelected
                                    ? theme.colors.text
                                    : cell.isToday
                                      ? theme.colors.primaryGlow
                                      : theme.colors.border
                                }
                                strokeWidth={
                                  isSelected ? 1.5 : cell.isToday ? 1.2 : 0.6
                                }
                              />
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </Svg>

                  {/* Tap hitboxes */}
                  <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                    {heatmap.columns.map((col, colIdx) =>
                      col.cells.map((cell, rowIdx) => (
                        <Pressable
                          key={`hm-${cell.dateKey}`}
                          onPress={() =>
                            setSelectedCell((prev) =>
                              prev?.dateKey === cell.dateKey ? null : cell,
                            )
                          }
                          style={{
                            position: 'absolute',
                            left: colIdx * HEATMAP_STEP,
                            top: HEATMAP_HEADER_H + rowIdx * HEATMAP_STEP,
                            width: HEATMAP_CELL + 2,
                            height: HEATMAP_CELL + 2,
                          }}
                        />
                      )),
                    )}
                  </View>
                </View>
              </ScrollView>
            </View>

            {/* Heatmap Footer / Inspector */}
            {selectedCell ? (
              <View style={styles.inspectorBox}>
                <Text style={styles.inspectorTitle}>
                  {formatCellDate(selectedCell.dateKey)}
                </Text>
                <Text style={styles.inspectorSub}>
                  {describeCellStatus(selectedCell)}
                </Text>
              </View>
            ) : (
              <View style={styles.legendRow}>
                <Text style={styles.legendHint}>Tap any day</Text>
                <View style={styles.legendScale}>
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSquare,
                        { backgroundColor: theme.colors.successGlow },
                      ]}
                    />
                    <Text style={styles.legendScaleText}>Done</Text>
                  </View>
                  {repeatConfig ? (
                    <>
                      <View style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendSquare,
                            {
                              backgroundColor: isDark
                                ? 'rgba(245, 158, 11, 0.28)'
                                : 'rgba(180, 83, 9, 0.22)',
                            },
                          ]}
                        />
                        <Text style={styles.legendScaleText}>Missed</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendSquare,
                            {
                              backgroundColor: isDark ? '#334155' : '#cbd5e1',
                            },
                          ]}
                        />
                        <Text style={styles.legendScaleText}>Skip</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendSquare,
                            {
                              backgroundColor: isDark
                                ? 'rgba(34, 211, 238, 0.16)'
                                : 'rgba(2, 132, 199, 0.14)',
                            },
                          ]}
                        />
                        <Text style={styles.legendScaleText}>Next</Text>
                      </View>
                    </>
                  ) : (
                    <View style={styles.legendItem}>
                      <View
                        style={[
                          styles.legendSquare,
                          { backgroundColor: theme.colors.surfaceSubtle },
                        ]}
                      />
                      <Text style={styles.legendScaleText}>Empty</Text>
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>
        )}

        {/* TAB 2: Weekday Consistency Rhythm */}
        {activeTab === 'weekday' && (
          <View>
            {(weekdaySummary.bestDayLabel || weekdaySummary.weakestDayLabel) && (
              <View style={styles.insightChipsRow}>
                {weekdaySummary.bestDayLabel && (
                  <View style={[styles.insightChip, styles.insightChipBest]}>
                    <Ionicons
                      name="trending-up-outline"
                      size={13}
                      color={theme.colors.successGlow}
                    />
                    <Text
                      style={[
                        styles.insightChipText,
                        { color: theme.colors.successGlow },
                      ]}
                    >
                      Best: {weekdaySummary.bestDayLabel}
                    </Text>
                  </View>
                )}
                {weekdaySummary.weakestDayLabel && (
                  <View style={[styles.insightChip, styles.insightChipFocus]}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={13}
                      color={theme.colors.warning}
                    />
                    <Text
                      style={[
                        styles.insightChipText,
                        { color: theme.colors.warning },
                      ]}
                    >
                      Focus: {weekdaySummary.weakestDayLabel}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {(() => {
              const svgH = 144;
              const topPad = 24;
              const botPad = 24;
              const plotH = svgH - topPad - botPad;
              const baseY = topPad + plotH;
              const slotW = cardInnerWidth / 7;
              const barW = Math.min(28, Math.max(16, slotW * 0.52));

              const values = weekdaySummary.days.map((d) =>
                repeatConfig ? (d.adherencePercent ?? 0) : d.completionCount,
              );
              const maxV = repeatConfig ? 100 : Math.max(1, ...values);

              return (
                <View style={{ width: cardInnerWidth, height: svgH }}>
                  <Svg width={cardInnerWidth} height={svgH}>
                    <Line
                      x1={8}
                      y1={baseY}
                      x2={cardInnerWidth - 8}
                      y2={baseY}
                      stroke={theme.colors.borderGlow}
                      strokeWidth={1}
                    />
                    {weekdaySummary.days.map((day, idx) => {
                      const cx = slotW * idx + slotW / 2;
                      const x = cx - barW / 2;
                      const val = repeatConfig
                        ? (day.adherencePercent ?? 0)
                        : day.completionCount;
                      const hasData = repeatConfig
                        ? day.scheduledCount > 0
                        : day.completionCount > 0;
                      const h = val > 0 ? Math.max(6, (val / maxV) * plotH) : 0;
                      const y = baseY - h;
                      const isSel = selectedWeekdayIdx === idx;
                      const dimmed =
                        selectedWeekdayIdx !== null && !isSel;

                      return (
                        <React.Fragment key={day.expoWeekday}>
                          {h > 0 ? (
                            <Rect
                              x={x}
                              y={y}
                              width={barW}
                              height={h}
                              rx={5}
                              fill={
                                isSel
                                  ? theme.colors.primaryGlow
                                  : theme.colors.secondaryGlow
                              }
                              opacity={dimmed ? 0.35 : 0.9}
                            />
                          ) : (
                            <Rect
                              x={x}
                              y={baseY - 3}
                              width={barW}
                              height={3}
                              rx={1.5}
                              fill={theme.colors.border}
                              opacity={dimmed ? 0.3 : 0.7}
                            />
                          )}
                          <SvgText
                            x={cx}
                            y={Math.max(13, y - 6)}
                            fontSize={10}
                            fontWeight={hasData ? '700' : '500'}
                            fill={
                              hasData
                                ? theme.colors.text
                                : theme.colors.textMuted
                            }
                            opacity={dimmed ? 0.4 : 1}
                            textAnchor="middle"
                          >
                            {repeatConfig
                              ? day.scheduledCount > 0
                                ? `${day.adherencePercent ?? 0}%`
                                : '–'
                              : String(day.completionCount)}
                          </SvgText>
                          <SvgText
                            x={cx}
                            y={svgH - 6}
                            fontSize={10.5}
                            fontWeight={isSel ? '700' : '600'}
                            fill={
                              isSel
                                ? theme.colors.text
                                : theme.colors.textSecondary
                            }
                            textAnchor="middle"
                          >
                            {day.shortLabel}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}
                  </Svg>

                  <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                    {weekdaySummary.days.map((day, idx) => (
                      <Pressable
                        key={`wd-${day.expoWeekday}`}
                        onPress={() =>
                          setSelectedWeekdayIdx((prev) =>
                            prev === idx ? null : idx,
                          )
                        }
                        style={{
                          position: 'absolute',
                          left: slotW * idx,
                          top: 0,
                          width: slotW,
                          height: svgH,
                        }}
                      />
                    ))}
                  </View>
                </View>
              );
            })()}

            {selectedWeekdayIdx !== null && (
              <View style={styles.inspectorBox}>
                {(() => {
                  const d = weekdaySummary.days[selectedWeekdayIdx];
                  if (!d) return null;
                  return (
                    <>
                      <Text style={styles.inspectorTitle}>
                        {d.shortLabel} Consistency
                      </Text>
                      <Text style={styles.inspectorSub}>
                        {repeatConfig && d.scheduledCount > 0
                          ? `${d.completedScheduledCount}/${d.scheduledCount} scheduled days completed (${d.adherencePercent ?? 0}%)${d.completionCount !== d.completedScheduledCount ? ` • ${d.completionCount} total` : ''}`
                          : `${d.completionCount} ${d.completionCount === 1 ? 'day' : 'days'} completed on ${d.shortLabel}`}
                      </Text>
                    </>
                  );
                })()}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: Adherence Breakdown Donut + Cumulative Pace */}
        {activeTab === 'pace' && (
          <View style={styles.paceTabBody}>
            {repeatConfig && breakdownSlices.length > 0 && (
              <View style={styles.donutSection}>
                {(() => {
                  const total = breakdownSlices.reduce(
                    (s, item) => s + item.count,
                    0,
                  );
                  const size = 112;
                  const stroke = 14;
                  const radius = (size - stroke) / 2;
                  const circ = 2 * Math.PI * radius;
                  const colorMap: Record<BreakdownSlice['key'], string> = {
                    completed: theme.colors.successGlow,
                    skipped: theme.colors.textMuted,
                    missed: theme.colors.warning,
                  };

                  let cumulativeRatio = 0;
                  const activeSlice =
                    breakdownSlices.find((s) => s.key === selectedSliceKey) ??
                    breakdownSlices[0];

                  return (
                    <View style={styles.donutRow}>
                      <View style={styles.donutWrap}>
                        <Svg width={size} height={size}>
                          <Circle
                            cx={size / 2}
                            cy={size / 2}
                            r={radius}
                            stroke={theme.colors.surfaceSubtle}
                            strokeWidth={stroke}
                            fill="none"
                          />
                          {total > 0 &&
                            breakdownSlices.map((slice) => {
                              if (slice.count <= 0) return null;
                              const ratio = slice.count / total;
                              const dashLen = ratio * circ;
                              const rotation = -90 + cumulativeRatio * 360;
                              cumulativeRatio += ratio;
                              const isSel = selectedSliceKey === slice.key;
                              const dimmed =
                                selectedSliceKey !== null && !isSel;

                              return (
                                <Circle
                                  key={slice.key}
                                  cx={size / 2}
                                  cy={size / 2}
                                  r={radius}
                                  stroke={colorMap[slice.key]}
                                  strokeWidth={isSel ? stroke + 2 : stroke}
                                  strokeDasharray={`${dashLen} ${circ}`}
                                  strokeLinecap="butt"
                                  fill="none"
                                  opacity={dimmed ? 0.35 : 1}
                                  transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
                                />
                              );
                            })}
                        </Svg>
                        <View style={styles.donutCenter}>
                          <Text style={styles.donutCenterValue}>
                            {total > 0 ? `${activeSlice.percent}%` : '–'}
                          </Text>
                          <Text style={styles.donutCenterLabel}>
                            {activeSlice.label}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.donutLegend}>
                        {breakdownSlices.map((slice) => {
                          const isSel = selectedSliceKey === slice.key;
                          return (
                            <Pressable
                              key={slice.key}
                              onPress={() =>
                                setSelectedSliceKey((prev) =>
                                  prev === slice.key ? null : slice.key,
                                )
                              }
                              style={[
                                styles.donutLegendItem,
                                isSel && styles.donutLegendItemActive,
                              ]}
                            >
                              <View
                                style={[
                                  styles.donutLegendDot,
                                  { backgroundColor: colorMap[slice.key] },
                                ]}
                              />
                              <Text style={styles.donutLegendLabel}>
                                {slice.label}
                              </Text>
                              <Text style={styles.donutLegendCount}>
                                {slice.count} ({slice.percent}%)
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })()}
              </View>
            )}

            {/* 6-Month Cumulative Completions Curve */}
            <View>
              <View style={styles.paceHeaderRow}>
                <Text style={styles.paceTitle}>6-Month Cumulative Pace</Text>
                {completionTargetCount != null && completionTargetCount > 0 && (
                  <Text style={styles.paceTargetBadge}>
                    Target: {completionTargetCount}
                  </Text>
                )}
              </View>

              {(() => {
                const svgH = 128;
                const padX = 20;
                const topPad = 20;
                const botPad = 24;
                const plotW = Math.max(120, cardInnerWidth - padX * 2);
                const plotH = svgH - topPad - botPad;
                const baseY = topPad + plotH;

                const maxCum = Math.max(
                  1,
                  completionTargetCount ?? 0,
                  ...pacePoints.map((p) => p.cumulativeCount),
                );
                const stepX =
                  pacePoints.length > 1 ? plotW / (pacePoints.length - 1) : 0;

                const coords = pacePoints.map((pt, idx) => {
                  const x = padX + stepX * idx;
                  const y = baseY - (pt.cumulativeCount / maxCum) * plotH;
                  return { x, y, pt };
                });

                const linePath = coords
                  .map(
                    (c, i) =>
                      `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`,
                  )
                  .join(' ');
                const areaPath =
                  coords.length > 0
                    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`
                    : '';

                const targetY =
                  completionTargetCount != null && completionTargetCount > 0
                    ? baseY - (completionTargetCount / maxCum) * plotH
                    : null;

                return (
                  <View style={{ width: cardInnerWidth, height: svgH }}>
                    <Svg width={cardInnerWidth} height={svgH}>
                      <Defs>
                        <LinearGradient
                          id="paceAreaGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <Stop
                            offset="0%"
                            stopColor={theme.colors.primaryGlow}
                            stopOpacity="0.38"
                          />
                          <Stop
                            offset="100%"
                            stopColor={theme.colors.primaryGlow}
                            stopOpacity="0.02"
                          />
                        </LinearGradient>
                      </Defs>

                      <Line
                        x1={padX}
                        y1={baseY}
                        x2={padX + plotW}
                        y2={baseY}
                        stroke={theme.colors.border}
                        strokeWidth={1}
                      />

                      {targetY !== null && targetY >= topPad && (
                        <Line
                          x1={padX}
                          y1={targetY}
                          x2={padX + plotW}
                          y2={targetY}
                          stroke={theme.colors.successGlow}
                          strokeWidth={1.2}
                          strokeDasharray="4,4"
                        />
                      )}

                      {areaPath ? (
                        <Path d={areaPath} fill="url(#paceAreaGrad)" />
                      ) : null}
                      {linePath ? (
                        <Path
                          d={linePath}
                          fill="none"
                          stroke={theme.colors.primaryGlow}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : null}

                      {coords.map((c, idx) => {
                        const isSel = selectedPaceIdx === idx;
                        return (
                          <React.Fragment key={c.pt.key}>
                            <Circle
                              cx={c.x}
                              cy={c.y}
                              r={isSel ? 5.5 : 3.8}
                              fill={
                                isSel
                                  ? theme.colors.secondaryGlow
                                  : theme.colors.primaryGlow
                              }
                              stroke={theme.colors.card}
                              strokeWidth={1.5}
                            />
                            <SvgText
                              x={c.x}
                              y={Math.max(12, c.y - 8)}
                              fontSize={9.5}
                              fontWeight="700"
                              fill={
                                isSel
                                  ? theme.colors.text
                                  : theme.colors.textSecondary
                              }
                              textAnchor="middle"
                            >
                              {c.pt.cumulativeCount}
                            </SvgText>
                            <SvgText
                              x={c.x}
                              y={svgH - 6}
                              fontSize={10}
                              fontWeight={isSel ? '700' : '500'}
                              fill={
                                isSel
                                  ? theme.colors.text
                                  : theme.colors.textMuted
                              }
                              textAnchor="middle"
                            >
                              {c.pt.label}
                            </SvgText>
                          </React.Fragment>
                        );
                      })}
                    </Svg>

                    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                      {coords.map((c, idx) => (
                        <Pressable
                          key={`pace-hit-${c.pt.key}`}
                          onPress={() =>
                            setSelectedPaceIdx((prev) =>
                              prev === idx ? null : idx,
                            )
                          }
                          style={{
                            position: 'absolute',
                            left: Math.max(0, c.x - 20),
                            top: 0,
                            width: 40,
                            height: svgH,
                          }}
                        />
                      ))}
                    </View>
                  </View>
                );
              })()}

              {selectedPaceIdx !== null && pacePoints[selectedPaceIdx] && (
                <View style={styles.inspectorBox}>
                  <Text style={styles.inspectorTitle}>
                    {pacePoints[selectedPaceIdx].label} Progress
                  </Text>
                  <Text style={styles.inspectorSub}>
                    {pacePoints[selectedPaceIdx].periodCount} completions in{' '}
                    {pacePoints[selectedPaceIdx].label} • Cumulative total:{' '}
                    {pacePoints[selectedPaceIdx].cumulativeCount}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
      </View>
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
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 12,
    },
    cardTitle: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    tabBar: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 2,
      gap: 2,
    },
    tabPill: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: theme.radius.sm,
    },
    tabPillActive: {
      backgroundColor: theme.colors.primary,
    },
    tabText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    tabTextActive: {
      color: theme.colors.onPrimary,
      fontWeight: theme.fonts.weight.bold,
    },
    heatmapMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    metaText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    metaHighlight: {
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.bold,
    },
    rangeSwitch: {
      flexDirection: 'row',
      gap: 4,
    },
    rangePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
    },
    rangePillActive: {
      borderColor: theme.colors.secondaryGlow,
      backgroundColor: `${theme.colors.secondary}20`,
    },
    rangePillText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    rangePillTextActive: {
      color: theme.colors.secondaryGlow,
      fontWeight: theme.fonts.weight.bold,
    },
    heatmapRowWrap: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    heatmapYAxis: {
      width: 16,
      gap: HEATMAP_GAP,
    },
    heatmapYLabel: {
      height: HEATMAP_CELL,
      lineHeight: HEATMAP_CELL,
      fontSize: 9,
      color: theme.colors.textMuted,
      fontWeight: theme.fonts.weight.semibold,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 10,
    },
    legendHint: {
      fontSize: 10.5,
      color: theme.colors.textMuted,
    },
    legendScale: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 10,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    legendScaleText: {
      fontSize: 10,
      color: theme.colors.textMuted,
    },
    legendSquare: {
      width: 10,
      height: 10,
      borderRadius: 2,
      borderWidth: 0.5,
      borderColor: theme.colors.border,
    },
    inspectorBox: {
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.md,
      backgroundColor: isDark
        ? theme.colors.surfaceSubtle
        : theme.colors.surfaceMuted,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
    },
    inspectorTitle: {
      fontSize: 11.5,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    inspectorSub: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    insightChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 8,
    },
    insightChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: theme.radius.round,
      borderWidth: 1,
    },
    insightChipBest: {
      backgroundColor: `${theme.colors.successGlow}14`,
      borderColor: `${theme.colors.successGlow}45`,
    },
    insightChipFocus: {
      backgroundColor: `${theme.colors.warning}14`,
      borderColor: `${theme.colors.warning}45`,
    },
    insightChipText: {
      fontSize: 10.5,
      fontWeight: theme.fonts.weight.bold,
    },
    paceTabBody: {
      gap: 14,
    },
    donutSection: {
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    donutRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    donutWrap: {
      width: 112,
      height: 112,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    donutCenter: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donutCenterValue: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.black,
      color: theme.colors.text,
    },
    donutCenterLabel: {
      fontSize: 10,
      color: theme.colors.textMuted,
      fontWeight: theme.fonts.weight.semibold,
    },
    donutLegend: {
      flex: 1,
      gap: 6,
    },
    donutLegendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
    },
    donutLegendItemActive: {
      borderColor: theme.colors.primaryGlow,
    },
    donutLegendDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    donutLegendLabel: {
      flex: 1,
      fontSize: 11.5,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.text,
    },
    donutLegendCount: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
    },
    paceHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    paceTitle: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
    },
    paceTargetBadge: {
      fontSize: 10.5,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
  });
