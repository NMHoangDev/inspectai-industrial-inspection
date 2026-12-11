import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Terminal,
  X,
} from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import {
  getStatusColors,
  RADIUS,
  type SemanticTone,
  TYPOGRAPHY,
} from '../../theme/tokens';

export type AlertVariant = SemanticTone;

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function Alert({
  variant = 'default',
  title,
  description,
  icon,
  action,
  onDismiss,
  children,
  style,
  className,
}: AlertProps): React.JSX.Element {
  const { colors } = useTheme();
  const palette = getStatusColors(colors, variant);

  const bg = variant === 'default' ? colors.card : palette.background;
  const border = variant === 'default' ? colors.border : palette.border;
  const titleColor = variant === 'default' ? colors.foreground : palette.foreground;
  const descColor =
    variant === 'default' ? colors.mutedForeground : palette.foreground;
  const iconColor = variant === 'default' ? colors.foreground : palette.solid;

  const renderDefaultIcon = () => {
    switch (variant) {
      case 'info':
        return <Info size={16} color={iconColor} />;
      case 'success':
        return <CheckCircle2 size={16} color={iconColor} />;
      case 'warning':
        return <AlertTriangle size={16} color={iconColor} />;
      case 'destructive':
        return <AlertCircle size={16} color={iconColor} />;
      default:
        return <Terminal size={16} color={iconColor} />;
    }
  };

  return (
    <View
      className={cn(className)}
      accessibilityRole="alert"
      style={[
        styles.container,
        {
          backgroundColor: bg,
          borderColor: border,
        },
        style,
      ]}
    >
      <View style={styles.iconSlot}>{icon ?? renderDefaultIcon()}</View>

      <View style={styles.body}>
        {title ? (
          <Text style={[TYPOGRAPHY.h4, { color: titleColor }]}>{title}</Text>
        ) : null}
        {description ? (
          <Text
            style={[
              TYPOGRAPHY.bodySm,
              {
                color: descColor,
                opacity: variant === 'default' ? 1 : 0.9,
                marginTop: title ? 2 : 0,
              },
            ]}
          >
            {description}
          </Text>
        ) : null}
        {children ? <View style={styles.childrenWrap}>{children}</View> : null}
        {action ? <View style={styles.actionWrap}>{action}</View> : null}
      </View>

      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss alert"
          onPress={onDismiss}
          hitSlop={8}
          style={[
            styles.dismissBtn,
            Platform.OS === 'web' ? styles.webPointer : undefined,
          ]}
        >
          <X size={15} color={titleColor} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  iconSlot: {
    marginTop: 2,
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  childrenWrap: {
    marginTop: 6,
  },
  actionWrap: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dismissBtn: {
    padding: 2,
    marginTop: 1,
    opacity: 0.75,
  },
  webPointer: {
    cursor: 'pointer',
  },
});
