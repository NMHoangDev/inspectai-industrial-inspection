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
import { TYPOGRAPHY } from '../../theme/tokens';

export interface SeparatorProps {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function Separator({
  orientation = 'horizontal',
  label,
  style,
  className,
}: SeparatorProps): React.JSX.Element {
  const { colors } = useTheme();

  if (orientation === 'vertical') {
    return (
      <View
        className={cn(className)}
        style={[
          styles.vertical,
          { backgroundColor: colors.border },
          style,
        ]}
      />
    );
  }

  if (label) {
    return (
      <View className={cn(className)} style={[styles.labeledRow, style]}>
        <View style={[styles.horizontalFlex, { backgroundColor: colors.border }]} />
        <Text style={[TYPOGRAPHY.micro, { color: colors.mutedForeground }]}>
          {label}
        </Text>
        <View style={[styles.horizontalFlex, { backgroundColor: colors.border }]} />
      </View>
    );
  }

  return (
    <View
      className={cn(className)}
      style={[
        styles.horizontal,
        { backgroundColor: colors.border },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  horizontal: {
    height: 1,
    width: '100%',
  },
  horizontalFlex: {
    height: 1,
    flex: 1,
  },
  vertical: {
    width: 1,
    alignSelf: 'stretch',
    minHeight: 16,
  },
  labeledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
});
