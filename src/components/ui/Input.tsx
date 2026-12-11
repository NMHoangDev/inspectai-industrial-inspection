import React, { useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputFocusEventData,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputWrapperStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  className?: string;
}

export function Input({
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  editable,
  leftIcon,
  rightElement,
  containerStyle,
  inputWrapperStyle,
  inputStyle,
  className,
  onFocus,
  onBlur,
  ...rest
}: InputProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const [focused, setFocused] = useState(false);

  const isDisabled = disabled || editable === false;
  const hasError = Boolean(error);

  const borderColor = hasError
    ? colors.status.destructive.solid
    : focused
      ? colors.ring
      : colors.input;

  const handleFocus = (e: NativeSyntheticEvent<TextInputFocusEventData>) => {
    setFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: NativeSyntheticEvent<TextInputFocusEventData>) => {
    setFocused(false);
    onBlur?.(e);
  };

  return (
    <View className={cn(className)} style={[styles.container, containerStyle]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={[TYPOGRAPHY.label, { color: colors.foreground }]}>
            {label}
          </Text>
          {required ? (
            <Text style={[TYPOGRAPHY.label, { color: colors.status.destructive.solid }]}>
              *
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.fieldWrapper,
          shadows.xs,
          {
            backgroundColor: isDisabled ? colors.muted : colors.card,
            borderColor,
            borderWidth: focused || hasError ? 1.5 : 1,
            opacity: isDisabled ? 0.68 : 1,
          },
          inputWrapperStyle,
        ]}
      >
        {leftIcon ? <View style={styles.leftSlot}>{leftIcon}</View> : null}

        <TextInput
          editable={!isDisabled}
          placeholderTextColor={colors.subtleForeground}
          selectionColor={colors.primary}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={[
            TYPOGRAPHY.body,
            styles.input,
            { color: colors.foreground },
            Platform.OS === 'web' ? styles.webNoOutline : undefined,
            inputStyle,
          ]}
          {...rest}
        />

        {rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
      </View>

      {hasError ? (
        <Text
          style={[
            TYPOGRAPHY.caption,
            styles.message,
            { color: colors.status.destructive.foreground },
          ]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text
          style={[
            TYPOGRAPHY.caption,
            styles.message,
            { color: colors.mutedForeground },
          ]}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

export interface TextAreaProps extends InputProps {
  minHeight?: number;
  showCount?: boolean;
}

export function TextArea({
  minHeight = 96,
  showCount = false,
  maxLength,
  value,
  label,
  helperText,
  error,
  required = false,
  disabled = false,
  editable,
  containerStyle,
  inputWrapperStyle,
  inputStyle,
  className,
  onFocus,
  onBlur,
  ...rest
}: TextAreaProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const [focused, setFocused] = useState(false);

  const isDisabled = disabled || editable === false;
  const hasError = Boolean(error);
  const borderColor = hasError
    ? colors.status.destructive.solid
    : focused
      ? colors.ring
      : colors.input;

  return (
    <View className={cn(className)} style={[styles.container, containerStyle]}>
      {label ? (
        <View style={styles.labelHeader}>
          <View style={styles.labelRowInline}>
            <Text style={[TYPOGRAPHY.label, { color: colors.foreground }]}>
              {label}
            </Text>
            {required ? (
              <Text style={[TYPOGRAPHY.label, { color: colors.status.destructive.solid }]}>
                *
              </Text>
            ) : null}
          </View>
          {showCount && maxLength ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.mutedForeground }]}>
              {`${(value ?? '').length}/${maxLength}`}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.textAreaWrapper,
          shadows.xs,
          {
            minHeight,
            backgroundColor: isDisabled ? colors.muted : colors.card,
            borderColor,
            borderWidth: focused || hasError ? 1.5 : 1,
            opacity: isDisabled ? 0.68 : 1,
          },
          inputWrapperStyle,
        ]}
      >
        <TextInput
          multiline
          textAlignVertical="top"
          maxLength={maxLength}
          value={value}
          editable={!isDisabled}
          placeholderTextColor={colors.subtleForeground}
          selectionColor={colors.primary}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            TYPOGRAPHY.body,
            styles.textAreaInput,
            { color: colors.foreground, minHeight: minHeight - 20 },
            Platform.OS === 'web' ? styles.webNoOutline : undefined,
            inputStyle,
          ]}
          {...rest}
        />
      </View>

      {hasError ? (
        <Text
          style={[
            TYPOGRAPHY.caption,
            styles.message,
            { color: colors.status.destructive.foreground },
          ]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text
          style={[
            TYPOGRAPHY.caption,
            styles.message,
            { color: colors.mutedForeground },
          ]}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  labelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 6,
  },
  labelRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  fieldWrapper: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    gap: 8,
  },
  leftSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: Platform.OS === 'ios' ? 9 : 7,
  },
  textAreaWrapper: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textAreaInput: {
    width: '100%',
    padding: 0,
  },
  message: {
    marginTop: 5,
  },
  webNoOutline: {
    // React Native Web passes unknown outline keys safely via style object on web
    outlineWidth: 0,
  } as TextStyle,
});
