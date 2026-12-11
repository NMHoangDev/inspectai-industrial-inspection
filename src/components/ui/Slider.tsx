import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export interface SliderProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  helperText?: string;
  valueSuffix?: string;
  formatValue?: (value: number) => string;
  showStepButtons?: boolean;
  showMinMaxLabels?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
  testID?: string;
}

function getStepPrecision(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, raw));
  const snapped = Math.round((clamped - min) / step) * step + min;
  const precision = getStepPrecision(step);
  const rounded = Number(snapped.toFixed(precision));
  return Math.max(min, Math.min(max, rounded));
}

export function Slider({
  value,
  onValueChange,
  min = 50,
  max = 95,
  step = 1,
  label,
  helperText,
  valueSuffix = '%',
  formatValue,
  showStepButtons = true,
  showMinMaxLabels = true,
  disabled = false,
  style,
  className,
  testID,
}: SliderProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragging, setDragging] = useState(false);

  const trackWidthRef = useRef(0);
  const startLocationXRef = useRef(0);
  const latestPropsRef = useRef({ min, max, step, disabled, onValueChange });
  latestPropsRef.current = { min, max, step, disabled, onValueChange };

  const emitFromOffset = (offsetX: number) => {
    const width = trackWidthRef.current;
    const { min: lo, max: hi, step: st, disabled: isDis, onValueChange: cb } =
      latestPropsRef.current;
    if (isDis || width <= 0 || hi <= lo) return;
    const ratio = Math.max(0, Math.min(1, offsetX / width));
    const nextVal = clampAndStep(lo + ratio * (hi - lo), lo, hi, st);
    cb(nextVal);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !latestPropsRef.current.disabled,
        onMoveShouldSetPanResponder: () => !latestPropsRef.current.disabled,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          setDragging(true);
          const locX = evt.nativeEvent.locationX;
          startLocationXRef.current = locX;
          emitFromOffset(locX);
        },
        onPanResponderMove: (_evt, gestureState) => {
          emitFromOffset(startLocationXRef.current + gestureState.dx);
        },
        onPanResponderRelease: () => {
          setDragging(false);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
        },
      }),
    []
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
  };

  const safeRange = max > min ? max - min : 1;
  const clampedValue = Math.max(min, Math.min(max, value));
  const ratio = (clampedValue - min) / safeRange;
  const thumbSize = 20;
  const thumbLeft = Math.max(
    0,
    Math.min(trackWidth - thumbSize, ratio * trackWidth - thumbSize / 2)
  );

  const displayText = formatValue
    ? formatValue(clampedValue)
    : `${clampedValue}${valueSuffix}`;
  const minText = formatValue ? formatValue(min) : `${min}${valueSuffix}`;
  const maxText = formatValue ? formatValue(max) : `${max}${valueSuffix}`;

  const canDecrement = !disabled && clampedValue > min;
  const canIncrement = !disabled && clampedValue < max;

  const handleStep = (delta: number) => {
    if (disabled) return;
    const next = clampAndStep(clampedValue + delta, min, max, step);
    onValueChange(next);
  };

  return (
    <View testID={testID} className={cn(className)} style={[styles.container, style]}>
      {label ? (
        <View style={styles.headerRow}>
          <Text style={[TYPOGRAPHY.label, { color: colors.foreground }]}>
            {label}
          </Text>
          <View
            style={[
              styles.valuePill,
              {
                backgroundColor: colors.secondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.mono,
                {
                  color: colors.foreground,
                  fontWeight: '600',
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {displayText}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.controlRow, { opacity: disabled ? 0.5 : 1 }]}>
        {showStepButtons ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease value"
            disabled={!canDecrement}
            onPress={() => handleStep(-step)}
            style={({ pressed }) => [
              styles.stepButton,
              shadows.xs,
              {
                backgroundColor: pressed ? colors.secondary : colors.card,
                borderColor: colors.border,
                opacity: canDecrement ? 1 : 0.45,
              },
              Platform.OS === 'web' && canDecrement ? styles.webPointer : undefined,
            ]}
          >
            <Minus size={14} color={colors.foreground} />
          </Pressable>
        ) : null}

        <View
          accessibilityRole="adjustable"
          accessibilityValue={{ min, max, now: clampedValue, text: displayText }}
          onLayout={handleLayout}
          style={[
            styles.trackHitArea,
            Platform.OS === 'web' && !disabled ? styles.webPointer : undefined,
          ]}
          {...panResponder.panHandlers}
        >
          {/* Non-interactive inner layers so locationX always resolves against trackHitArea */}
          <View
            pointerEvents="none"
            style={[styles.trackRail, { backgroundColor: colors.chart.track }]}
          >
            <View
              style={[
                styles.trackFill,
                {
                  width: `${ratio * 100}%`,
                  backgroundColor: colors.primary,
                },
              ]}
            />
          </View>

          {trackWidth > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                shadows.sm,
                {
                  width: thumbSize,
                  height: thumbSize,
                  left: thumbLeft,
                  backgroundColor: colors.card,
                  borderColor: colors.primary,
                  transform: [{ scale: dragging ? 1.12 : 1 }],
                },
              ]}
            />
          ) : null}
        </View>

        {showStepButtons ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase value"
            disabled={!canIncrement}
            onPress={() => handleStep(step)}
            style={({ pressed }) => [
              styles.stepButton,
              shadows.xs,
              {
                backgroundColor: pressed ? colors.secondary : colors.card,
                borderColor: colors.border,
                opacity: canIncrement ? 1 : 0.45,
              },
              Platform.OS === 'web' && canIncrement ? styles.webPointer : undefined,
            ]}
          >
            <Plus size={14} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>

      {showMinMaxLabels ? (
        <View style={styles.rangeRow}>
          <Text
            style={[
              TYPOGRAPHY.micro,
              { color: colors.mutedForeground, fontVariant: ['tabular-nums'] },
            ]}
          >
            {minText}
          </Text>
          {helperText ? (
            <Text
              numberOfLines={1}
              style={[
                TYPOGRAPHY.caption,
                styles.helperCenter,
                { color: colors.mutedForeground },
              ]}
            >
              {helperText}
            </Text>
          ) : null}
          <Text
            style={[
              TYPOGRAPHY.micro,
              { color: colors.mutedForeground, fontVariant: ['tabular-nums'] },
            ]}
          >
            {maxText}
          </Text>
        </View>
      ) : helperText ? (
        <Text style={[TYPOGRAPHY.caption, { color: colors.mutedForeground }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  valuePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trackHitArea: {
    flex: 1,
    height: 32,
    justifyContent: 'center',
    position: 'relative',
  },
  trackRail: {
    height: 6,
    width: '100%',
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  thumb: {
    position: 'absolute',
    top: 6,
    borderRadius: RADIUS.full,
    borderWidth: 2,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  helperCenter: {
    flex: 1,
    textAlign: 'center',
  },
  webPointer: {
    cursor: 'pointer',
  },
});
