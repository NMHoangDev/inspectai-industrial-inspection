import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { getStatusColors, RADIUS, type SemanticTone, TYPOGRAPHY } from '../../theme/tokens';

export type ProgressSize = 'sm' | 'md' | 'lg';

export interface ProgressProps {
  value: number;
  max?: number;
  tone?: SemanticTone;
  size?: ProgressSize;
  label?: string;
  showValue?: boolean;
  valueLabel?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

const HEIGHT_MAP: Record<ProgressSize, number> = {
  sm: 5,
  md: 8,
  lg: 11,
};

export function Progress({
  value,
  max = 100,
  tone = 'default',
  size = 'md',
  label,
  showValue = false,
  valueLabel,
  style,
  className,
}: ProgressProps): React.JSX.Element {
  const { colors } = useTheme();

  const safeMax = max <= 0 ? 100 : max;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const percentage = (clamped / safeMax) * 100;
  const statusPalette = getStatusColors(colors, tone);
  const barHeight = HEIGHT_MAP[size];

  const displayValue = valueLabel ?? `${Math.round(percentage)}%`;

  return (
    <View className={cn(className)} style={[styles.container, style]}>
      {label || showValue ? (
        <View style={styles.headerRow}>
          {label ? (
            <Text
              numberOfLines={1}
              style={[TYPOGRAPHY.caption, styles.label, { color: colors.mutedForeground }]}
            >
              {label}
            </Text>
          ) : (
            <View />
          )}
          {showValue ? (
            <Text
              style={[
                TYPOGRAPHY.caption,
                styles.valueText,
                { color: colors.foreground, fontVariant: ['tabular-nums'] },
              ]}
            >
              {displayValue}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: safeMax, now: clamped }}
        style={[
          styles.track,
          {
            height: barHeight,
            backgroundColor: colors.chart.track,
            borderRadius: RADIUS.full,
          },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${percentage}%`,
              height: barHeight,
              backgroundColor: statusPalette.solid,
              borderRadius: RADIUS.full,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    flex: 1,
    fontWeight: '500',
  },
  valueText: {
    fontWeight: '600',
  },
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    minWidth: 0,
  },
});
