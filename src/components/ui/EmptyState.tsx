import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Inbox } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  compact?: boolean;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  action,
  compact = false,
  bordered = true,
  style,
  className,
}: EmptyStateProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <View
      className={cn(className)}
      style={[
        styles.container,
        {
          paddingVertical: compact ? 24 : 40,
          paddingHorizontal: compact ? 16 : 24,
          backgroundColor: bordered ? colors.canvasSubtle : 'transparent',
          borderColor: colors.border,
          borderWidth: bordered ? 1 : 0,
          borderStyle: bordered ? 'dashed' : 'solid',
        },
        style,
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        {icon ?? <Inbox size={20} color={colors.mutedForeground} />}
      </View>

      <Text style={[TYPOGRAPHY.h4, styles.title, { color: colors.foreground }]}>
        {title}
      </Text>

      {description ? (
        <Text
          style={[
            TYPOGRAPHY.bodySm,
            styles.description,
            { color: colors.mutedForeground },
          ]}
        >
          {description}
        </Text>
      ) : null}

      {action ? (
        <View style={styles.actionWrap}>{action}</View>
      ) : actionLabel && onAction ? (
        <View style={styles.actionWrap}>
          <Button variant="outline" size="sm" onPress={onAction}>
            {actionLabel}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.xl,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    maxWidth: 360,
    marginTop: 5,
  },
  actionWrap: {
    marginTop: 16,
  },
});
