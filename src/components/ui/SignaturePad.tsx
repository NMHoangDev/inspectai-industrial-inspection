import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { CheckCircle2, Eraser, PenTool, Undo2 } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

interface Point {
  x: number;
  y: number;
}

export interface SignaturePadProps {
  value?: string;
  onChange: (svgDataUri: string | undefined) => void;
  signerName?: string;
  signerRole?: string;
  height?: number;
  clearLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
  testID?: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${round1(p.x)} ${round1(p.y)} L ${round1(p.x + 0.6)} ${round1(p.y + 0.6)}`;
  }

  let d = `M ${round1(points[0].x)} ${round1(points[0].y)}`;
  if (points.length === 2) {
    d += ` L ${round1(points[1].x)} ${round1(points[1].y)}`;
    return d;
  }

  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    d += ` Q ${round1(curr.x)} ${round1(curr.y)} ${round1(midX)} ${round1(midY)}`;
  }

  const last = points[points.length - 1];
  d += ` L ${round1(last.x)} ${round1(last.y)}`;
  return d;
}

function serializeStrokesToSvgDataUri(
  strokes: Point[][],
  width: number,
  height: number
): string | undefined {
  if (strokes.length === 0) return undefined;
  const safeW = Math.max(200, Math.round(width));
  const safeH = Math.max(100, Math.round(height));

  const pathElements = strokes
    .map((pts) => buildSmoothPath(pts))
    .filter((d) => d.length > 0)
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="#09090B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    )
    .join('');

  if (!pathElements) return undefined;

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${safeW} ${safeH}" width="${safeW}" height="${safeH}">${pathElements}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`;
}

export function SignaturePad({
  value,
  onChange,
  signerName,
  signerRole,
  height = 148,
  clearLabel = 'Clear',
  placeholder = 'Sign here with mouse, finger, or stylus',
  disabled = false,
  style,
  className,
  testID,
}: SignaturePadProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const [canvasWidth, setCanvasWidth] = useState(420);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  const canvasSizeRef = useRef({ width: 420, height });
  canvasSizeRef.current.height = height;

  const strokesRef = useRef<Point[][]>([]);
  const activeStrokeRef = useRef<Point[]>([]);
  const startPointRef = useRef<Point>({ x: 0, y: 0 });
  const latestRef = useRef({ disabled, onChange });
  latestRef.current = { disabled, onChange };

  const clampPoint = (x: number, y: number): Point => ({
    x: Math.max(2, Math.min(canvasSizeRef.current.width - 2, x)),
    y: Math.max(2, Math.min(canvasSizeRef.current.height - 2, y)),
  });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !latestRef.current.disabled,
        onMoveShouldSetPanResponder: () => !latestRef.current.disabled,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          if (latestRef.current.disabled) return;
          const pt = clampPoint(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
          startPointRef.current = pt;
          activeStrokeRef.current = [pt];
          setIsDrawing(true);
          setCurrentStroke([pt]);
        },
        onPanResponderMove: (_evt, gestureState) => {
          if (latestRef.current.disabled) return;
          const nextPt = clampPoint(
            startPointRef.current.x + gestureState.dx,
            startPointRef.current.y + gestureState.dy
          );
          const prev = activeStrokeRef.current[activeStrokeRef.current.length - 1];
          if (prev) {
            const dx = nextPt.x - prev.x;
            const dy = nextPt.y - prev.y;
            if (dx * dx + dy * dy < 2.25) {
              return;
            }
          }
          const updated = [...activeStrokeRef.current, nextPt];
          activeStrokeRef.current = updated;
          setCurrentStroke(updated);
        },
        onPanResponderRelease: () => {
          setIsDrawing(false);
          const finished = activeStrokeRef.current;
          activeStrokeRef.current = [];
          setCurrentStroke([]);
          if (finished.length === 0) return;

          const nextStrokes = [...strokesRef.current, finished];
          strokesRef.current = nextStrokes;
          setStrokes(nextStrokes);
          const uri = serializeStrokesToSvgDataUri(
            nextStrokes,
            canvasSizeRef.current.width,
            canvasSizeRef.current.height
          );
          latestRef.current.onChange(uri);
        },
        onPanResponderTerminate: () => {
          setIsDrawing(false);
          activeStrokeRef.current = [];
          setCurrentStroke([]);
        },
      }),
    []
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = Math.floor(event.nativeEvent.layout.width);
    if (w > 40) {
      canvasSizeRef.current.width = w;
      setCanvasWidth(w);
    }
  };

  const handleUndo = () => {
    if (disabled || strokesRef.current.length === 0) return;
    const nextStrokes = strokesRef.current.slice(0, -1);
    strokesRef.current = nextStrokes;
    setStrokes(nextStrokes);
    const uri = serializeStrokesToSvgDataUri(
      nextStrokes,
      canvasSizeRef.current.width,
      canvasSizeRef.current.height
    );
    onChange(uri);
  };

  const handleClear = () => {
    if (disabled) return;
    strokesRef.current = [];
    activeStrokeRef.current = [];
    setStrokes([]);
    setCurrentStroke([]);
    onChange(undefined);
  };

  const hasLocalStrokes = strokes.length > 0 || currentStroke.length > 0;
  const hasExternalSignature = !hasLocalStrokes && Boolean(value);
  const isSigned = hasLocalStrokes || hasExternalSignature;

  // High-contrast ink color on canvas surface (always crisp in both Light & Dark Zinc modes)
  const inkColor = isDark ? '#FAFAFA' : '#09090B';
  const baselineY = Math.round(height * 0.78);

  return (
    <View
      testID={testID}
      className={cn(className)}
      style={[
        styles.container,
        {
          backgroundColor: colors.card,
          borderColor: isDrawing ? colors.ring : colors.border,
          opacity: disabled ? 0.65 : 1,
        },
        style,
      ]}
    >
      {/* Top Toolbar */}
      <View
        style={[
          styles.toolbar,
          {
            borderBottomColor: colors.border,
            backgroundColor: colors.canvasSubtle,
          },
        ]}
      >
        <View style={styles.toolbarLeft}>
          <PenTool size={14} color={colors.mutedForeground} />
          <View style={styles.signerTextWrap}>
            <Text
              numberOfLines={1}
              style={[
                TYPOGRAPHY.caption,
                { color: colors.foreground, fontWeight: '600' },
              ]}
            >
              {signerName ? `Signer: ${signerName}` : 'Inspector Digital Signature'}
            </Text>
            {signerRole ? (
              <Text
                numberOfLines={1}
                style={[TYPOGRAPHY.micro, { color: colors.mutedForeground }]}
              >
                {signerRole}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.toolbarRight}>
          {isSigned ? (
            <View
              style={[
                styles.signedBadge,
                {
                  backgroundColor: colors.status.success.background,
                  borderColor: colors.status.success.border,
                },
              ]}
            >
              <CheckCircle2 size={11} color={colors.status.success.solid} />
              <Text
                style={[
                  TYPOGRAPHY.micro,
                  { color: colors.status.success.foreground, fontWeight: '600' },
                ]}
              >
                Signed
              </Text>
            </View>
          ) : null}

          {strokes.length > 0 && !disabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo last stroke"
              onPress={handleUndo}
              style={({ pressed }) => [
                styles.toolBtn,
                {
                  backgroundColor: pressed ? colors.secondary : 'transparent',
                  borderColor: colors.border,
                },
                Platform.OS === 'web' ? styles.webPointer : undefined,
              ]}
            >
              <Undo2 size={13} color={colors.mutedForeground} />
            </Pressable>
          ) : null}

          {isSigned && !disabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={clearLabel}
              onPress={handleClear}
              style={({ pressed }) => [
                styles.clearBtn,
                {
                  backgroundColor: pressed ? colors.secondary : colors.card,
                  borderColor: colors.border,
                },
                Platform.OS === 'web' ? styles.webPointer : undefined,
              ]}
            >
              <Eraser size={12} color={colors.mutedForeground} />
              <Text
                style={[
                  TYPOGRAPHY.micro,
                  { color: colors.foreground, fontWeight: '500' },
                ]}
              >
                {clearLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Drawing Surface */}
      <View
        onLayout={handleLayout}
        style={[
          styles.canvas,
          {
            height,
            backgroundColor: isDark ? colors.canvasSubtle : '#FFFFFF',
          },
          Platform.OS === 'web' && !disabled ? styles.webCanvas : undefined,
        ]}
        {...panResponder.panHandlers}
      >
        {hasExternalSignature && value ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: value }}
              resizeMode="contain"
              style={[
                StyleSheet.absoluteFill,
                isDark ? { backgroundColor: '#FFFFFF' } : undefined,
              ]}
            />
          </View>
        ) : null}

        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={canvasWidth} height={height}>
            {/* Signature baseline */}
            <Line
              x1={18}
              y1={baselineY}
              x2={Math.max(24, canvasWidth - 18)}
              y2={baselineY}
              stroke={colors.borderStrong}
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Committed strokes */}
            {strokes.map((pts, index) => (
              <Path
                key={`stroke-${index}`}
                d={buildSmoothPath(pts)}
                fill="none"
                stroke={inkColor}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Active live stroke */}
            {currentStroke.length > 0 ? (
              <Path
                d={buildSmoothPath(currentStroke)}
                fill="none"
                stroke={inkColor}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
        </View>

        {/* Subtle × anchor mark & empty placeholder */}
        <View
          pointerEvents="none"
          style={[styles.xMarkWrap, { top: baselineY - 19 }]}
        >
          <Text
            style={[
              TYPOGRAPHY.bodySm,
              styles.xMarkText,
              { color: colors.subtleForeground },
            ]}
          >
            ×
          </Text>
        </View>

        {!isSigned ? (
          <View pointerEvents="none" style={styles.placeholderWrap}>
            <Text
              style={[
                TYPOGRAPHY.caption,
                { color: colors.subtleForeground, textAlign: 'center' },
              ]}
            >
              {placeholder}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  toolbarLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signerTextWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  signedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  toolBtn: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  canvas: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  xMarkWrap: {
    position: 'absolute',
    left: 18,
  },
  xMarkText: {
    fontWeight: '500',
  },
  placeholderWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  webPointer: {
    cursor: 'pointer',
  },
  webCanvas: {
    cursor: 'crosshair',
    touchAction: 'none',
    userSelect: 'none',
  } as unknown as ViewStyle,
});
