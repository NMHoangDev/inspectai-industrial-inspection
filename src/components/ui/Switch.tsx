import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
  testID?: string;
}

const TRACK_WIDTH = 42;
const TRACK_HEIGHT = 24;
const THUMB_SIZE = 18;
const THUMB_MARGIN = 3;
const THUMB_TRAVEL = TRACK_WIDTH - THUMB_SIZE - THUMB_MARGIN * 2;

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  style,
  className,
  testID,
}: SwitchProps): React.JSX.Element {
  const { colors, shadows, isDark } = useTheme();
  const anim = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: checked ? 1 : 0,
      duration: 160,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [checked, anim]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, THUMB_TRAVEL],
  });

  const trackBg = checked
    ? colors.primary
    : isDark
      ? colors.borderStrong
      : '#D4D4D8';

  const thumbBg = checked
    ? colors.primaryForeground
    : '#FFFFFF';

  const control = (
    <View
      style={[
        styles.track,
        {
          backgroundColor: trackBg,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          shadows.xs,
          {
            backgroundColor: thumbBg,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );

  if (!label && !description) {
    return (
      <Pressable
        testID={testID}
        className={cn(className)}
        accessibilityRole="switch"
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={() => onCheckedChange(!checked)}
        hitSlop={6}
        style={[
          Platform.OS === 'web' && !disabled ? styles.webPointer : undefined,
          style,
        ]}
      >
        {control}
      </Pressable>
    );
  }

  return (
    <Pressable
      testID={testID}
      className={cn(className)}
      accessibilityRole="switch"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onCheckedChange(!checked)}
      style={[
        styles.row,
        { opacity: disabled ? 0.6 : 1 },
        Platform.OS === 'web' && !disabled ? styles.webPointer : undefined,
        style,
      ]}
    >
      <View style={styles.textCol}>
        {label ? (
          <Text style={[TYPOGRAPHY.label, { color: colors.foreground }]}>
            {label}
          </Text>
        ) : null}
        {description ? (
          <Text
            style={[
              TYPOGRAPHY.caption,
              { color: colors.mutedForeground, marginTop: 2 },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {control}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    width: '100%',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: RADIUS.full,
    padding: THUMB_MARGIN,
    justifyContent: 'center',
    flexShrink: 0,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: RADIUS.full,
  },
  webPointer: {
    cursor: 'pointer',
  },
});
