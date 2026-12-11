import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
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

export type ToastVariant = SemanticTone;

export interface ToastBannerProps {
  visible: boolean;
  title: string;
  description?: string;
  variant?: ToastVariant;
  action?: React.ReactNode;
  onDismiss: () => void;
  autoHideDuration?: number;
  topOffset?: number;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function ToastBanner({
  visible,
  title,
  description,
  variant = 'default',
  action,
  onDismiss,
  autoHideDuration,
  topOffset = 16,
  style,
  className,
}: ToastBannerProps): React.JSX.Element | null {
  const { colors, shadows } = useTheme();
  const { width } = useWindowDimensions();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-10)).current;

  useEffect(() => {
    if (!visible) return;
    opacity.setValue(0);
    translateY.setValue(-10);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [visible, title, description, opacity, translateY]);

  useEffect(() => {
    if (!visible || !autoHideDuration || autoHideDuration <= 0) {
      return;
    }
    const timer = setTimeout(onDismiss, autoHideDuration);
    return () => clearTimeout(timer);
  }, [visible, autoHideDuration, onDismiss, title, description]);

  if (!visible) {
    return null;
  }

  const palette = getStatusColors(colors, variant);
  const isCompact = width < 640;

  const renderIcon = () => {
    switch (variant) {
      case 'success':
        return <CheckCircle2 size={17} color={palette.solid} />;
      case 'warning':
        return <AlertTriangle size={17} color={palette.solid} />;
      case 'destructive':
        return <AlertCircle size={17} color={palette.solid} />;
      case 'info':
        return <Info size={17} color={palette.solid} />;
      default:
        return <Info size={17} color={colors.foreground} />;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.portalLayer,
        {
          top: topOffset,
          left: isCompact ? 14 : undefined,
          right: isCompact ? 14 : 20,
        },
      ]}
    >
      <Animated.View
        className={cn(className)}
        accessibilityRole="alert"
        style={[
          styles.toastCard,
          shadows.lg,
          {
            width: isCompact ? '100%' : 376,
            backgroundColor: colors.cardElevated,
            borderColor: variant === 'default' ? colors.border : palette.border,
            opacity,
            transform: [{ translateY }],
          },
          style,
        ]}
      >
        <View
          style={[
            styles.accentBar,
            {
              backgroundColor:
                variant === 'default' ? colors.primary : palette.solid,
            },
          ]}
        />

        <View style={styles.innerRow}>
          <View style={styles.iconSlot}>{renderIcon()}</View>

          <View style={styles.textCol}>
            <Text
              numberOfLines={2}
              style={[TYPOGRAPHY.h4, { color: colors.foreground }]}
            >
              {title}
            </Text>
            {description ? (
              <Text
                numberOfLines={3}
                style={[
                  TYPOGRAPHY.caption,
                  { color: colors.mutedForeground, marginTop: 2 },
                ]}
              >
                {description}
              </Text>
            ) : null}
            {action ? <View style={styles.actionWrap}>{action}</View> : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            onPress={onDismiss}
            hitSlop={8}
            style={({ pressed }) => [
              styles.closeBtn,
              { backgroundColor: pressed ? colors.secondary : 'transparent' },
              Platform.OS === 'web' ? styles.webPointer : undefined,
            ]}
          >
            <X size={15} color={colors.mutedForeground} />
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  portalLayer: {
    position: 'absolute',
    zIndex: 9999,
    alignItems: 'flex-end',
  },
  toastCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  accentBar: {
    width: 3,
    alignSelf: 'stretch',
  },
  innerRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  iconSlot: {
    marginTop: 1,
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  actionWrap: {
    marginTop: 8,
  },
  closeBtn: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPointer: {
    cursor: 'pointer',
  },
});
