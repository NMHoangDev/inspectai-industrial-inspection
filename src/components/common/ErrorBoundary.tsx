import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  RotateCcw,
} from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';
import { Button } from '../ui/Button';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackDescription?: string;
  onReset?: () => void;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string | null;
}

interface ErrorFallbackViewProps {
  title: string;
  description: string;
  error: Error | null;
  componentStack: string | null;
  onTryAgain: () => void;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

function ErrorFallbackView({
  title,
  description,
  error,
  componentStack,
  onTryAgain,
  style,
  className,
}: ErrorFallbackViewProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const [expanded, setExpanded] = useState(false);

  const handleReload = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.reload();
    } else {
      onTryAgain();
    }
  };

  const errorDetails = [
    error ? `${error.name || 'Error'}: ${error.message || 'Unknown error'}` : null,
    componentStack ? componentStack.trim() : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  return (
    <View
      className={cn(className)}
      style={[
        styles.wrapper,
        { backgroundColor: colors.background },
        style,
      ]}
    >
      <View
        style={[
          styles.card,
          shadows.md,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: colors.status.destructive.background,
              borderColor: colors.status.destructive.border,
            },
          ]}
        >
          <AlertTriangle size={22} color={colors.status.destructive.solid} />
        </View>

        <Text style={[TYPOGRAPHY.h2, styles.title, { color: colors.foreground }]}>
          {title}
        </Text>

        <Text
          style={[
            TYPOGRAPHY.bodySm,
            styles.description,
            { color: colors.mutedForeground },
          ]}
        >
          {description}
        </Text>

        {errorDetails.length > 0 ? (
          <View
            style={[
              styles.detailsBox,
              {
                backgroundColor: colors.canvasSubtle,
                borderColor: colors.border,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setExpanded((prev) => !prev)}
              style={[
                styles.detailsHeader,
                Platform.OS === 'web' ? styles.webPointer : undefined,
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  { color: colors.mutedForeground, fontWeight: '600' },
                ]}
              >
                Technical Details
              </Text>
              {expanded ? (
                <ChevronUp size={15} color={colors.mutedForeground} />
              ) : (
                <ChevronDown size={15} color={colors.mutedForeground} />
              )}
            </Pressable>

            {expanded ? (
              <ScrollView
                style={[
                  styles.detailsScroll,
                  { borderTopColor: colors.border },
                ]}
                contentContainerStyle={styles.detailsScrollContent}
              >
                <Text
                  selectable
                  style={[
                    TYPOGRAPHY.mono,
                    { color: colors.status.destructive.foreground, fontSize: 11.5 },
                  ]}
                >
                  {errorDetails}
                </Text>
              </ScrollView>
            ) : null}
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          <Button
            variant="default"
            size="md"
            leftIcon={<RotateCcw size={15} color={colors.primaryForeground} />}
            onPress={onTryAgain}
          >
            Try Again
          </Button>

          {Platform.OS === 'web' ? (
            <Button
              variant="outline"
              size="md"
              leftIcon={<RefreshCw size={15} color={colors.foreground} />}
              onPress={handleReload}
            >
              Reload
            </Button>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      componentStack: null,
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  public override componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({
      componentStack: errorInfo.componentStack ?? null,
    });
    this.props.onError?.(error, errorInfo);
  }

  private handleReset = (): void => {
    this.setState({
      hasError: false,
      error: null,
      componentStack: null,
    });
    this.props.onReset?.();
  };

  public override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <ErrorFallbackView
        title={this.props.fallbackTitle ?? 'Something went wrong'}
        description={
          this.props.fallbackDescription ??
          'An unexpected display error occurred in this view. Your inspection records and offline sync queue remain safely preserved.'
        }
        error={this.state.error}
        componentStack={this.state.componentStack}
        onTryAgain={this.handleReset}
        style={this.props.style}
        className={this.props.className}
      />
    );
  }
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 380,
  },
  detailsBox: {
    width: '100%',
    marginTop: 18,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  detailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  detailsScroll: {
    maxHeight: 150,
    borderTopWidth: 1,
  },
  detailsScrollContent: {
    padding: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 20,
  },
  webPointer: {
    cursor: 'pointer',
  },
});
