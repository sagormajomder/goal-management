import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  PanResponder,
  LayoutChangeEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';
import {
  hexToHsl,
  hslToHex,
  normalizeHexColor,
} from '../utils/categoryAppearance';

interface CustomColorPickerProps {
  color: string;
  onChangeColor: (hex: string) => void;
}

interface GradientStop {
  offset: string;
  color: string;
}

interface GradientSliderProps {
  label: string;
  valueLabel: string;
  ratio: number; // 0..1
  thumbColor: string;
  stops: GradientStop[];
  onChangeRatio: (ratio: number) => void;
  styles: ReturnType<typeof createStyles>;
}

const SLIDER_HEIGHT = 24;
const THUMB_SIZE = 22;

const GradientSlider: React.FC<GradientSliderProps> = ({
  label,
  valueLabel,
  ratio,
  thumbColor,
  stops,
  onChangeRatio,
  styles,
}) => {
  const rawId = useId();
  const gradientId = `grad_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const grantXRef = useRef(0);
  const onChangeRatioRef = useRef(onChangeRatio);

  useEffect(() => {
    onChangeRatioRef.current = onChangeRatio;
  }, [onChangeRatio]);

  const clampRatio = (x: number, width: number) => {
    if (width <= 0) return 0;
    return Math.max(0, Math.min(1, x / width));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > Math.abs(gs.dy),
        onPanResponderTerminationRequest: (_, gs) =>
          Math.abs(gs.dx) < 6 && Math.abs(gs.dy) > 8,
        onPanResponderGrant: (evt) => {
          const width = trackWidthRef.current;
          const x = evt.nativeEvent.locationX;
          grantXRef.current = x;
          onChangeRatioRef.current(clampRatio(x, width));
        },
        onPanResponderMove: (_, gs) => {
          const width = trackWidthRef.current;
          const x = grantXRef.current + gs.dx;
          onChangeRatioRef.current(clampRatio(x, width));
        },
      }),
    []
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const measuredWidth = event.nativeEvent.layout.width;
    trackWidthRef.current = measuredWidth;
    setTrackWidth(measuredWidth);
  };

  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const usableTravel = Math.max(0, trackWidth - THUMB_SIZE);
  const thumbLeft = clampedRatio * usableTravel;

  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderHeader}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Text style={styles.sliderValue}>{valueLabel}</Text>
      </View>

      <View
        style={styles.sliderTrackHitArea}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        <View style={styles.sliderTrack} pointerEvents="none">
          {trackWidth > 0 && (
            <Svg width={trackWidth} height={SLIDER_HEIGHT}>
              <Defs>
                <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                  {stops.map((stop, idx) => (
                    <Stop
                      key={`${stop.offset}-${idx}`}
                      offset={stop.offset}
                      stopColor={stop.color}
                    />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect
                x={0}
                y={0}
                width={trackWidth}
                height={SLIDER_HEIGHT}
                rx={SLIDER_HEIGHT / 2}
                ry={SLIDER_HEIGHT / 2}
                fill={`url(#${gradientId})`}
              />
            </Svg>
          )}
        </View>

        {trackWidth > 0 && (
          <View
            pointerEvents="none"
            style={[
              styles.sliderThumb,
              {
                left: thumbLeft,
                backgroundColor: thumbColor,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
};

const HUE_STOPS: GradientStop[] = [
  { offset: '0%', color: '#ff0000' },
  { offset: '17%', color: '#ffff00' },
  { offset: '33%', color: '#00ff00' },
  { offset: '50%', color: '#00ffff' },
  { offset: '67%', color: '#0000ff' },
  { offset: '83%', color: '#ff00ff' },
  { offset: '100%', color: '#ff0000' },
];

const LIGHTNESS_MIN = 10;
const LIGHTNESS_MAX = 92;

export const CustomColorPicker: React.FC<CustomColorPickerProps> = ({
  color,
  onChangeColor,
}) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const initialNormalized = normalizeHexColor(color) ?? '#a855f7';
  const [hsl, setHsl] = useState(() => hexToHsl(initialNormalized));
  const [hexDraft, setHexDraft] = useState(initialNormalized.toUpperCase());
  const [hexInvalid, setHexInvalid] = useState(false);
  const lastEmittedHexRef = useRef(initialNormalized);

  // Sync local HSL and hex input whenever parent changes color externally (e.g., preset tapped)
  useEffect(() => {
    const normalizedProp = normalizeHexColor(color);
    if (!normalizedProp || normalizedProp === lastEmittedHexRef.current) return;

    lastEmittedHexRef.current = normalizedProp;
    setHsl(hexToHsl(normalizedProp));
    setHexDraft(normalizedProp.toUpperCase());
    setHexInvalid(false);
  }, [color]);

  const applyHslChange = (nextHsl: { h: number; s: number; l: number }) => {
    setHsl(nextHsl);
    const nextHex = hslToHex(nextHsl.h, nextHsl.s, nextHsl.l);
    lastEmittedHexRef.current = nextHex;
    setHexDraft(nextHex.toUpperCase());
    setHexInvalid(false);
    onChangeColor(nextHex);
  };

  const handleHexChange = (text: string) => {
    const cleaned = text.replace(/[^#0-9a-fA-F]/g, '');
    const prefixed = cleaned && !cleaned.startsWith('#') ? `#${cleaned}` : cleaned;
    const limited = prefixed.slice(0, 7).toUpperCase();

    setHexDraft(limited);
    const normalized = normalizeHexColor(limited);
    if (normalized) {
      lastEmittedHexRef.current = normalized;
      setHexInvalid(false);
      setHsl(hexToHsl(normalized));
      onChangeColor(normalized);
    } else {
      setHexInvalid(limited.length > 0);
    }
  };

  const handleHexBlur = () => {
    const normalized = normalizeHexColor(hexDraft);
    if (!normalized) {
      const fallback = normalizeHexColor(color) ?? '#a855f7';
      setHexDraft(fallback.toUpperCase());
      setHexInvalid(false);
    } else {
      setHexDraft(normalized.toUpperCase());
      setHexInvalid(false);
    }
  };

  const activeHex = normalizeHexColor(color) ?? '#a855f7';
  const pureHueColor = hslToHex(hsl.h, 100, 50);

  const saturationStops: GradientStop[] = [
    { offset: '0%', color: hslToHex(hsl.h, 0, hsl.l) },
    { offset: '100%', color: hslToHex(hsl.h, 100, hsl.l) },
  ];

  const lightnessStops: GradientStop[] = [
    { offset: '0%', color: hslToHex(hsl.h, hsl.s, LIGHTNESS_MIN) },
    { offset: '50%', color: hslToHex(hsl.h, hsl.s, 50) },
    { offset: '100%', color: hslToHex(hsl.h, hsl.s, LIGHTNESS_MAX) },
  ];

  const lightnessRatio =
    (Math.max(LIGHTNESS_MIN, Math.min(LIGHTNESS_MAX, hsl.l)) - LIGHTNESS_MIN) /
    (LIGHTNESS_MAX - LIGHTNESS_MIN);

  return (
    <View style={styles.container}>
      <GradientSlider
        label="Hue"
        valueLabel={`${hsl.h}°`}
        ratio={hsl.h / 360}
        thumbColor={pureHueColor}
        stops={HUE_STOPS}
        styles={styles}
        onChangeRatio={(r) =>
          applyHslChange({ ...hsl, h: Math.round(r * 360) })
        }
      />

      <GradientSlider
        label="Saturation"
        valueLabel={`${hsl.s}%`}
        ratio={hsl.s / 100}
        thumbColor={activeHex}
        stops={saturationStops}
        styles={styles}
        onChangeRatio={(r) =>
          applyHslChange({ ...hsl, s: Math.round(r * 100) })
        }
      />

      <GradientSlider
        label="Brightness"
        valueLabel={`${hsl.l}%`}
        ratio={lightnessRatio}
        thumbColor={activeHex}
        stops={lightnessStops}
        styles={styles}
        onChangeRatio={(r) =>
          applyHslChange({
            ...hsl,
            l: Math.round(LIGHTNESS_MIN + r * (LIGHTNESS_MAX - LIGHTNESS_MIN)),
          })
        }
      />

      <View style={styles.hexRow}>
        <View style={[styles.swatchBox, { backgroundColor: activeHex }]} />
        <View style={styles.hexInputWrap}>
          <Text style={styles.hexLabel}>Hex Code</Text>
          <TextInput
            style={[styles.hexInput, hexInvalid && styles.hexInputInvalid]}
            value={hexDraft}
            onChangeText={handleHexChange}
            onBlur={handleHexBlur}
            placeholder="#A855F7"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
          />
        </View>
      </View>
      {hexInvalid && (
        <Text style={styles.hexHint}>Enter a valid 3 or 6 digit hex color (e.g. #FF5733)</Text>
      )}
    </View>
  );
};

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    marginTop: 10,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    padding: 12,
    gap: 10,
  },
  sliderBlock: {
    gap: 5,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.fonts.weight.semibold,
  },
  sliderValue: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.medium,
  },
  sliderTrackHitArea: {
    height: SLIDER_HEIGHT + 6,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: SLIDER_HEIGHT,
    borderRadius: SLIDER_HEIGHT / 2,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sliderThumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 2.5,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.45,
    shadowRadius: 3,
    elevation: 4,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  swatchBox: {
    width: 38,
    height: 38,
    borderRadius: theme.radius.sm,
    borderWidth: 1.5,
    borderColor: theme.colors.borderGlow,
  },
  hexInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  hexLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: theme.fonts.weight.semibold,
  },
  hexInput: {
    color: theme.colors.text,
    fontSize: theme.fonts.size.sm,
    fontWeight: theme.fonts.weight.bold,
    minWidth: 92,
    textAlign: 'right',
    paddingVertical: 2,
  },
  hexInputInvalid: {
    color: theme.colors.danger,
  },
  hexHint: {
    fontSize: 10,
    color: theme.colors.danger,
    marginTop: -4,
  },
});
