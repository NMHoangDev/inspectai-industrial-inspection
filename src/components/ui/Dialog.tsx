import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { X } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  maxWidth?: number;
  scrollable?: boolean;
  showCloseButton?: boolean;
  dismissOnBackdropPress?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  children,
  maxWidth = 520,
  scrollable = true,
  showCloseButton = true,
  dismissOnBackdropPress = true,
  contentStyle,
  className,
}: DialogProps): React.JSX.Element {
  const { colors, shadows } = useTheme();

  const handleClose = () => onOpenChange(false);

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.backdropContainer}>
        <Pressable
          accessibilityLabel="Close dialog backdrop"
          onPress={dismissOnBackdropPress ? handleClose : undefined}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.overlay },
            Platform.OS === 'web' ? styles.webBackdropBlur : undefined,
          ]}
        />

        <View
          accessibilityViewIsModal
          className={cn(className)}
          style={[
            styles.dialogCard,
            shadows.lg,
            {
              maxWidth,
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
            contentStyle,
          ]}
        >
          {showCloseButton ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              onPress={handleClose}
              style={({ pressed }) => [
                styles.closeButton,
                {
                  backgroundColor: pressed ? colors.secondary : 'transparent',
                },
                Platform.OS === 'web' ? styles.webPointer : undefined,
              ]}
            >
              <X size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}

          {title || description ? (
            <DialogHeader>
              {title ? <DialogTitle>{title}</DialogTitle> : null}
              {description ? (
                <DialogDescription>{description}</DialogDescription>
              ) : null}
            </DialogHeader>
          ) : null}

          {scrollable ? (
            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={styles.scrollBodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.staticBody}>{children}</View>
          )}

          {footer ? <DialogFooter>{footer}</DialogFooter> : null}
        </View>
      </View>
    </Modal>
  );
}

export interface DialogHeaderProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function DialogHeader({
  children,
  style,
  className,
}: DialogHeaderProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      className={cn(className)}
      style={[
        styles.header,
        { borderBottomColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface DialogTitleProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  className?: string;
}

export function DialogTitle({
  children,
  style,
  className,
}: DialogTitleProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text className={cn(className)} style={[TYPOGRAPHY.h3, { color: colors.foreground }, style]}>
      {children}
    </Text>
  );
}

export interface DialogDescriptionProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  className?: string;
}

export function DialogDescription({
  children,
  style,
  className,
}: DialogDescriptionProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text
      className={cn(className)}
      style={[
        TYPOGRAPHY.bodySm,
        { color: colors.mutedForeground, marginTop: 4 },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export interface DialogContentProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function DialogContent({
  children,
  style,
  className,
}: DialogContentProps): React.JSX.Element {
  return <View className={cn(className)} style={[styles.content, style]}>{children}</View>;
}

export interface DialogFooterProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function DialogFooter({
  children,
  style,
  className,
}: DialogFooterProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      className={cn(className)}
      style={[
        styles.footer,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.canvasSubtle,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdropContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
    width: '100%',
    maxHeight: '88%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  closeButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 10,
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    paddingLeft: 20,
    paddingRight: 48,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollBodyContent: {
    padding: 20,
  },
  staticBody: {
    padding: 20,
  },
  content: {
    gap: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  webPointer: {
    cursor: 'pointer',
  },
  webBackdropBlur: {
    backdropFilter: 'blur(3px)',
  } as ViewStyle,
});
