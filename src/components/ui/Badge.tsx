import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  children?: React.ReactNode;
  label?: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  icon?: React.ReactNode;
  rounded?: 'pill' | 'md';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  className?: string;
}

export function Badge({
  children,
  label,
  variant = 'secondary',
  size = 'md',
  dot = false,
  icon,
  rounded = 'pill',
  style,
  textStyle,
  className,
}: BadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const content = children ?? label;

  const resolveStyle = () => {
    switch (variant) {
      case 'default':
        return {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
          textColor: colors.primaryForeground,
          dotColor: colors.primaryForeground,
        };
      case 'secondary':
        return {
          backgroundColor: colors.secondary,
          borderColor: colors.border,
          textColor: colors.secondaryForeground,
          dotColor: colors.mutedForeground,
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          borderColor: colors.borderStrong,
          textColor: colors.foreground,
          dotColor: colors.mutedForeground,
        };
      case 'success':
        return {
          backgroundColor: colors.status.success.background,
          borderColor: colors.status.success.border,
          textColor: colors.status.success.foreground,
          dotColor: colors.status.success.dot,
        };
      case 'warning':
        return {
          backgroundColor: colors.status.warning.background,
          borderColor: colors.status.warning.border,
          textColor: colors.status.warning.foreground,
          dotColor: colors.status.warning.dot,
        };
      case 'destructive':
        return {
          backgroundColor: colors.status.destructive.background,
          borderColor: colors.status.destructive.border,
          textColor: colors.status.destructive.foreground,
          dotColor: colors.status.destructive.dot,
        };
      case 'info':
        return {
          backgroundColor: colors.status.info.background,
          borderColor: colors.status.info.border,
          textColor: colors.status.info.foreground,
          dotColor: colors.status.info.dot,
        };
    }
  };

  const palette = resolveStyle();
  const isSm = size === 'sm';

  return (
    <View
      className={cn(className)}
      style={[
        styles.base,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
          borderRadius: rounded === 'pill' ? RADIUS.full : RADIUS.sm,
          paddingHorizontal: isSm ? 7 : 9,
          paddingVertical: isSm ? 2 : 3.5,
          gap: isSm ? 4 : 5,
        },
        style,
      ]}
    >
      {dot ? (
        <View
          style={[
            styles.dot,
            {
              width: isSm ? 5 : 6,
              height: isSm ? 5 : 6,
              backgroundColor: palette.dotColor,
            },
          ]}
        />
      ) : null}

      {icon ? <View style={styles.icon}>{icon}</View> : null}

      {content !== undefined && content !== null ? (
        typeof content === 'string' || typeof content === 'number' ? (
          <Text
            numberOfLines={1}
            style={[
              TYPOGRAPHY.micro,
              {
                color: palette.textColor,
                fontSize: isSm ? 11 : 12,
                lineHeight: isSm ? 14 : 16,
                fontWeight: '500',
              },
              textStyle,
            ]}
          >
            {content}
          </Text>
        ) : (
          content
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    flexShrink: 0,
  },
  dot: {
    borderRadius: RADIUS.full,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
