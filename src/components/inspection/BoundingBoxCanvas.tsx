import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { Check, Crosshair, ScanSearch } from 'lucide-react-native';
import { sanitizeBoundingBox } from '../../schemas/inspectionSchemas';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';
import type {
  BoundingBox,
  DefectSeverity,
  DetectedDefect,
  UnitSystem,
} from '../../types/inspection';

export interface BoundingBoxCanvasProps {
  imageUri: string;
  defects: DetectedDefect[];
  /** Normalized 0..1 confidence cutoff; manual defects always remain visible */
  confidenceThreshold: number;
  selectedDefectId: string | null;
  onSelectDefect: (id: string | null) => void;
  showBoxes: boolean;
  showLabels: boolean;
  showGrid?: boolean;
  isAnalyzing?: boolean;
  aspectRatio?: number;
  /** v2.0 Optical Zoom Multiplier (1 | 1.5 | 2 | 3) */
  zoom?: number;
  /** v2.0 Direct Drag-to-Annotate Mode */
  drawMode?: boolean;
  onDrawComplete?: (bbox: BoundingBox) => void;
  /** v2.0 AI Anomaly Heatmap + Before/After Split Curtain */
  showHeatmap?: boolean;
  /** 0..100 — percentage of frame showing AI overlay from the right (left is RAW) */
  curtainPercent?: number;
  /** v2.0 Calibrated horizontal field-of-view width in mm */
  scaleMmWidth?: number;
  unitSystem?: UnitSystem;
  style?: StyleProp<ViewStyle>;
}

interface SeverityPalette {
  stroke: string;
  selectedFill: string;
  idleFill: string;
  labelBg: string;
}

const SEVERITY_PALETTE: Record<DefectSeverity, SeverityPalette> = {
  critical: {
    stroke: '#E11D48',
    selectedFill: 'rgba(225, 29, 72, 0.16)',
    idleFill: 'rgba(225, 29, 72, 0.06)',
    labelBg: '#E11D48',
  },
  major: {
    stroke: '#D97706',
    selectedFill: 'rgba(217, 119, 6, 0.16)',
    idleFill: 'rgba(217, 119, 6, 0.06)',
    labelBg: '#D97706',
  },
  minor: {
    stroke: '#2563EB',
    selectedFill: 'rgba(37, 99, 235, 0.16)',
    idleFill: 'rgba(37, 99, 235, 0.06)',
    labelBg: '#2563EB',
  },
};

const CONFIRMED_EMERALD = '#10B981';
const REJECTED_ZINC = '#A1A1AA';
const DRAW_ACCENT = '#2563EB';

const GRID_VERTICAL_STOPS = [100, 200, 300, 400, 500, 600, 700];
const GRID_HORIZONTAL_STOPS = [90, 180, 270, 360, 450];

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

function toPct(ratio: number): `${number}%` {
  return `${clamp01(ratio) * 100}%`;
}

/**
 * Formats normalized bounding box physical dimensions using calibrated optical FOV width.
 */
export function formatDefectDimensions(
  bbox: BoundingBox,
  scaleMmWidth = 120,
  aspectRatio = 800 / 540,
  unitSystem: UnitSystem = 'mm'
): string {
  const safeScale =
    Number.isFinite(scaleMmWidth) && scaleMmWidth > 0 ? scaleMmWidth : 120;
  const safeAspect =
    Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 800 / 540;
  const wMm = Math.max(0.1, bbox.width * safeScale);
  const hMm = Math.max(0.1, bbox.height * (safeScale / safeAspect));

  if (unitSystem === 'in') {
    return `${(wMm / 25.4).toFixed(2)} × ${(hMm / 25.4).toFixed(2)} in`;
  }
  return `${wMm.toFixed(1)} × ${hMm.toFixed(1)} mm`;
}

export function BoundingBoxCanvas({
  imageUri,
  defects,
  confidenceThreshold,
  selectedDefectId,
  onSelectDefect,
  showBoxes,
  showLabels,
  showGrid = false,
  isAnalyzing = false,
  aspectRatio = 800 / 540,
  zoom = 1,
  drawMode = false,
  onDrawComplete,
  showHeatmap = false,
  curtainPercent = 100,
  scaleMmWidth = 120,
  unitSystem = 'mm',
  style,
}: BoundingBoxCanvasProps): React.JSX.Element {
  const { colors, shadows, isDark } = useTheme();
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [draftBox, setDraftBox] = useState<BoundingBox | null>(null);
  const scanAnim = useRef(new Animated.Value(0)).current;

  const safeZoom = Math.max(1, Math.min(3, Number.isFinite(zoom) ? zoom : 1));
  const clampedCurtain = Math.max(
    0,
    Math.min(100, Number.isFinite(curtainPercent) ? curtainPercent : 100)
  );
  // Left edge of the AI curtain slice: 0% when curtain=100 (full AI), 100% when curtain=0 (full RAW)
  const aiLeftRatio = showHeatmap ? (100 - clampedCurtain) / 100 : 0;

  const baseWidth = viewportSize.width > 0 ? viewportSize.width : 640;
  const baseHeight =
    viewportSize.height > 0 ? viewportSize.height : baseWidth / aspectRatio;
  const stageWidth = baseWidth * safeZoom;
  const stageHeight = baseHeight * safeZoom;

  const stageRef = useRef({ width: stageWidth, height: stageHeight });
  stageRef.current = { width: stageWidth, height: stageHeight };

  const drawStateRef = useRef({
    drawMode,
    onDrawComplete,
    startX: 0,
    startY: 0,
    activeBox: null as BoundingBox | null,
  });
  drawStateRef.current.drawMode = drawMode;
  drawStateRef.current.onDrawComplete = onDrawComplete;

  // Clear any transient draft box if drawMode is turned off
  useEffect(() => {
    if (!drawMode) {
      drawStateRef.current.activeBox = null;
      setDraftBox(null);
    }
  }, [drawMode]);

  // Smooth looping scanline while AI vision inference is running
  useEffect(() => {
    if (!isAnalyzing) {
      scanAnim.stopAnimation();
      scanAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, {
          toValue: 1,
          duration: 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(scanAnim, {
          toValue: 0,
          duration: 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [isAnalyzing, scanAnim]);

  const drawPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => drawStateRef.current.drawMode,
        onMoveShouldSetPanResponder: () => drawStateRef.current.drawMode,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          if (!drawStateRef.current.drawMode) return;
          const nativeEvt = evt.nativeEvent as unknown as {
            locationX?: number;
            locationY?: number;
            offsetX?: number;
            offsetY?: number;
          };
          const rawX = nativeEvt.locationX ?? nativeEvt.offsetX ?? 0;
          const rawY = nativeEvt.locationY ?? nativeEvt.offsetY ?? 0;
          const w = Math.max(1, stageRef.current.width);
          const h = Math.max(1, stageRef.current.height);
          const sx = Math.max(0, Math.min(w, rawX));
          const sy = Math.max(0, Math.min(h, rawY));
          drawStateRef.current.startX = sx;
          drawStateRef.current.startY = sy;
          const initialBox: BoundingBox = {
            x: sx / w,
            y: sy / h,
            width: 0.005,
            height: 0.005,
          };
          drawStateRef.current.activeBox = initialBox;
          setDraftBox(initialBox);
        },
        onPanResponderMove: (_evt, gestureState) => {
          if (!drawStateRef.current.drawMode) return;
          const w = Math.max(1, stageRef.current.width);
          const h = Math.max(1, stageRef.current.height);
          const sx = drawStateRef.current.startX;
          const sy = drawStateRef.current.startY;
          const ex = Math.max(0, Math.min(w, sx + gestureState.dx));
          const ey = Math.max(0, Math.min(h, sy + gestureState.dy));

          const minX = Math.min(sx, ex) / w;
          const minY = Math.min(sy, ey) / h;
          const boxW = Math.abs(ex - sx) / w;
          const boxH = Math.abs(ey - sy) / h;

          const nextBox: BoundingBox = {
            x: clamp01(minX),
            y: clamp01(minY),
            width: clamp01(boxW),
            height: clamp01(boxH),
          };
          drawStateRef.current.activeBox = nextBox;
          setDraftBox(nextBox);
        },
        onPanResponderRelease: () => {
          const finalBox = drawStateRef.current.activeBox;
          drawStateRef.current.activeBox = null;
          setDraftBox(null);

          if (
            drawStateRef.current.drawMode &&
            finalBox &&
            finalBox.width >= 0.03 &&
            finalBox.height >= 0.03
          ) {
            const sanitized = sanitizeBoundingBox(finalBox);
            drawStateRef.current.onDrawComplete?.(sanitized);
          }
        },
        onPanResponderTerminate: () => {
          drawStateRef.current.activeBox = null;
          setDraftBox(null);
        },
      }),
    []
  );

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (
      Math.abs(width - viewportSize.width) > 1 ||
      Math.abs(height - viewportSize.height) > 1
    ) {
      setViewportSize({ width, height });
    }
  };

  const { visibleDefects, hiddenCount } = useMemo(() => {
    const visible: DetectedDefect[] = [];
    let hidden = 0;
    for (const defect of defects) {
      if (defect.isManual || defect.confidence >= confidenceThreshold) {
        visible.push(defect);
      } else {
        hidden += 1;
      }
    }
    // Paint rejected first, unselected second, selected last (on top)
    visible.sort((a, b) => {
      const rank = (d: DetectedDefect): number => {
        if (d.id === selectedDefectId) return 3;
        if (d.reviewState === 'rejected') return 1;
        return 2;
      };
      return rank(a) - rank(b);
    });
    return { visibleDefects: visible, hiddenCount: hidden };
  }, [defects, confidenceThreshold, selectedDefectId]);

  const scanTranslateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(120, baseHeight - 4)],
  });

  const thresholdPct = Math.round(confidenceThreshold * 100);
  const fovLabel =
    unitSystem === 'in'
      ? `FOV ${(scaleMmWidth / 25.4).toFixed(1)} in`
      : `FOV ${Math.round(scaleMmWidth)} mm`;

  const clipStartX = aiLeftRatio * 800;
  const activeHeatmapDefects = useMemo(
    () => visibleDefects.filter((d) => d.reviewState !== 'rejected'),
    [visibleDefects]
  );

  const stageContent = (
    <View
      style={[
        styles.stage,
        safeZoom > 1
          ? { width: stageWidth, height: stageHeight }
          : styles.stageFill,
      ]}
    >
      {/* Specimen Image Layer */}
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.image}
          resizeMode="cover"
          accessibilityLabel="Industrial inspection specimen canvas"
        />
      ) : (
        <View
          style={[
            styles.emptyCanvas,
            { backgroundColor: colors.canvasSubtle },
          ]}
        >
          <ScanSearch size={28} color={colors.mutedForeground} />
          <Text
            style={[
              TYPOGRAPHY.bodySm,
              { color: colors.mutedForeground, marginTop: 8 },
            ]}
          >
            Select a specimen or upload an inspection photo
          </Text>
        </View>
      )}

      {/* Background tap catcher to deselect active bounding box */}
      {!drawMode ? (
        <Pressable
          accessibilityLabel="Clear defect selection"
          onPress={() => onSelectDefect(null)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {/* v2.0 AI Anomaly Thermal Heatmap + Before/After Split Curtain */}
      {showHeatmap && !isAnalyzing ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 800 540"
            preserveAspectRatio="none"
          >
            <Defs>
              <ClipPath id="ai-curtain-clip">
                <Rect
                  x={clipStartX}
                  y={0}
                  width={Math.max(0, 800 - clipStartX)}
                  height={540}
                />
              </ClipPath>

              <RadialGradient id="heat-critical" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#E11D48" stopOpacity="0.78" />
                <Stop offset="42%" stopColor="#F97316" stopOpacity="0.54" />
                <Stop offset="76%" stopColor="#FACC15" stopOpacity="0.24" />
                <Stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
              </RadialGradient>

              <RadialGradient id="heat-major" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#EA580C" stopOpacity="0.72" />
                <Stop offset="48%" stopColor="#F59E0B" stopOpacity="0.46" />
                <Stop offset="80%" stopColor="#FDE047" stopOpacity="0.18" />
                <Stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
              </RadialGradient>

              <RadialGradient id="heat-minor" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#2563EB" stopOpacity="0.64" />
                <Stop offset="52%" stopColor="#06B6D4" stopOpacity="0.38" />
                <Stop offset="85%" stopColor="#38BDF8" stopOpacity="0.14" />
                <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            <G clipPath="url(#ai-curtain-clip)">
              {/* Cool contrast veil on AI side so thermal bloom stands out dramatically */}
              <Rect
                x={0}
                y={0}
                width={800}
                height={540}
                fill="rgba(15, 23, 42, 0.22)"
              />

              {activeHeatmapDefects.map((defect) => {
                const cx = (defect.bbox.x + defect.bbox.width / 2) * 800;
                const cy = (defect.bbox.y + defect.bbox.height / 2) * 540;
                const rx = Math.max(38, defect.bbox.width * 800 * 0.85);
                const ry = Math.max(32, defect.bbox.height * 540 * 0.85);
                const gradId =
                  defect.severity === 'critical'
                    ? 'heat-critical'
                    : defect.severity === 'major'
                      ? 'heat-major'
                      : 'heat-minor';

                return (
                  <G key={`heat-${defect.id}`}>
                    <Ellipse
                      cx={cx}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      fill={`url(#${gradId})`}
                    />
                    <Ellipse
                      cx={cx}
                      cy={cy}
                      rx={rx * 0.42}
                      ry={ry * 0.42}
                      fill={`url(#${gradId})`}
                    />
                  </G>
                );
              })}
            </G>
          </Svg>

          {/* Crisp RAW | AI Curtain Divider Line + Pill Handle */}
          {clampedCurtain > 0 && clampedCurtain < 100 ? (
            <View
              style={[
                styles.curtainDivider,
                { left: toPct(aiLeftRatio) },
              ]}
            >
              <View style={styles.curtainHandlePill}>
                <Text style={styles.curtainHandleText}>RAW | AI</Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Optional Technical Metrology Grid Overlay (react-native-svg) */}
      {showGrid ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 800 540"
            preserveAspectRatio="none"
          >
            <G stroke="rgba(255,255,255,0.22)" strokeWidth={0.9}>
              {GRID_VERTICAL_STOPS.map((x) => (
                <Line
                  key={`v-${x}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={540}
                  strokeDasharray={x === 400 ? '6 4' : undefined}
                  strokeOpacity={x === 400 ? 0.55 : 0.35}
                />
              ))}
              {GRID_HORIZONTAL_STOPS.map((y) => (
                <Line
                  key={`h-${y}`}
                  x1={0}
                  y1={y}
                  x2={800}
                  y2={y}
                  strokeDasharray={y === 270 ? '6 4' : undefined}
                  strokeOpacity={y === 270 ? 0.55 : 0.35}
                />
              ))}
            </G>

            {/* Center optical reticle */}
            <Circle
              cx={400}
              cy={270}
              r={26}
              fill="none"
              stroke="rgba(255,255,255,0.42)"
              strokeWidth={1.1}
              strokeDasharray="4 3"
            />
            <Circle
              cx={400}
              cy={270}
              r={3}
              fill="rgba(255,255,255,0.65)"
            />

            {/* Subtle frame calibration border */}
            <Rect
              x={14}
              y={14}
              width={772}
              height={512}
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth={1}
            />
          </Svg>
        </View>
      ) : null}

      {/* Normalized Bounding Boxes Layer (respects RAW | AI curtain when heatmap active) */}
      {showBoxes && !isAnalyzing ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {visibleDefects.map((defect) => {
            const boxX = clamp01(defect.bbox.x);
            const boxY = clamp01(defect.bbox.y);
            const boxW = Math.max(0.03, Math.min(1 - boxX, defect.bbox.width));
            const boxH = Math.max(0.03, Math.min(1 - boxY, defect.bbox.height));

            // Hide boxes completely inside the RAW side of the curtain
            if (showHeatmap && boxX + boxW / 2 < aiLeftRatio) {
              return null;
            }

            const palette = SEVERITY_PALETTE[defect.severity];
            const isSelected = defect.id === selectedDefectId;
            const isRejected = defect.reviewState === 'rejected';
            const isConfirmed = defect.reviewState === 'confirmed';

            const labelInsideTop = boxY < 0.12;
            const alignLabelRight = boxX > 0.56;

            const borderColor = isRejected ? REJECTED_ZINC : palette.stroke;
            const backgroundColor = isRejected
              ? isSelected
                ? 'rgba(113, 113, 122, 0.2)'
                : 'rgba(113, 113, 122, 0.08)'
              : isSelected
                ? palette.selectedFill
                : palette.idleFill;

            const confidencePct = Math.round(defect.confidence * 100);
            const dimLabel = isSelected
              ? ` · ${formatDefectDimensions(
                  defect.bbox,
                  scaleMmWidth,
                  aspectRatio,
                  unitSystem
                )}`
              : '';
            const labelText = `${defect.label} · ${confidencePct}%${dimLabel}`;

            return (
              <Pressable
                key={defect.id}
                disabled={drawMode}
                accessibilityRole="button"
                accessibilityLabel={`${defect.label}, ${confidencePct} percent confidence, ${defect.severity} severity`}
                onPress={(e) => {
                  e.stopPropagation?.();
                  onSelectDefect(defect.id);
                }}
                style={[
                  styles.bboxContainer,
                  {
                    left: toPct(boxX),
                    top: toPct(boxY),
                    width: toPct(boxW),
                    height: toPct(boxH),
                    borderColor,
                    borderWidth: isSelected ? 2.5 : 1.75,
                    borderStyle: isRejected ? 'dashed' : 'solid',
                    backgroundColor,
                    zIndex: isSelected ? 30 : isRejected ? 8 : 14,
                    opacity: isRejected ? (isSelected ? 0.88 : 0.72) : 1,
                  },
                  Platform.OS === 'web' && !drawMode
                    ? styles.webPointer
                    : undefined,
                ]}
              >
                {/* Selected optical reticle corner brackets */}
                {isSelected && !isRejected ? (
                  <>
                    <View
                      pointerEvents="none"
                      style={[
                        styles.cornerTick,
                        styles.cornerTL,
                        { borderColor: palette.stroke },
                      ]}
                    />
                    <View
                      pointerEvents="none"
                      style={[
                        styles.cornerTick,
                        styles.cornerTR,
                        { borderColor: palette.stroke },
                      ]}
                    />
                    <View
                      pointerEvents="none"
                      style={[
                        styles.cornerTick,
                        styles.cornerBL,
                        { borderColor: palette.stroke },
                      ]}
                    />
                    <View
                      pointerEvents="none"
                      style={[
                        styles.cornerTick,
                        styles.cornerBR,
                        { borderColor: palette.stroke },
                      ]}
                    />
                  </>
                ) : null}

                {/* Compact emerald confirmation badge when labels are hidden */}
                {isConfirmed && !showLabels ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.cornerCheckDot,
                      { backgroundColor: CONFIRMED_EMERALD },
                    ]}
                  >
                    <Check size={9} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}

                {/* Floating Clean Pill Label */}
                {showLabels ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.labelPill,
                      shadows.sm,
                      {
                        backgroundColor: isRejected
                          ? 'rgba(39, 39, 42, 0.92)'
                          : palette.labelBg,
                        borderColor: isSelected
                          ? 'rgba(255, 255, 255, 0.85)'
                          : 'rgba(255, 255, 255, 0.25)',
                        top: labelInsideTop ? 4 : -26,
                        left: alignLabelRight
                          ? undefined
                          : labelInsideTop
                            ? 4
                            : -2,
                        right: alignLabelRight
                          ? labelInsideTop
                            ? 4
                            : -2
                          : undefined,
                      },
                    ]}
                  >
                    {isConfirmed ? (
                      <View
                        style={[
                          styles.pillCheckCircle,
                          { backgroundColor: CONFIRMED_EMERALD },
                        ]}
                      >
                        <Check size={9} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    ) : null}

                    {defect.isManual ? (
                      <View style={styles.manualChip}>
                        <Text style={styles.manualChipText}>MAN</Text>
                      </View>
                    ) : null}

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.labelPillText,
                        isRejected ? styles.labelStrikethrough : undefined,
                      ]}
                    >
                      {labelText}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* v2.0 Interactive Drag-to-Annotate Capture Layer */}
      {drawMode && !isAnalyzing ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.drawCaptureLayer,
            Platform.OS === 'web' ? styles.webCrosshair : undefined,
          ]}
          {...drawPanResponder.panHandlers}
        >
          {draftBox ? (
            <View
              pointerEvents="none"
              style={[
                styles.draftBox,
                {
                  left: toPct(draftBox.x),
                  top: toPct(draftBox.y),
                  width: toPct(draftBox.width),
                  height: toPct(draftBox.height),
                },
              ]}
            >
              <View style={styles.draftDimensionPill}>
                <Text style={styles.draftDimensionText}>
                  {formatDefectDimensions(
                    draftBox,
                    scaleMmWidth,
                    aspectRatio,
                    unitSystem
                  )}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      style={[
        styles.outerFrame,
        {
          aspectRatio,
          backgroundColor: isDark ? '#09090B' : '#0F172A',
          borderColor: drawMode ? DRAW_ACCENT : colors.border,
          borderWidth: drawMode ? 1.5 : 1,
        },
        style,
      ]}
      onLayout={handleViewportLayout}
    >
      {/* Zoomable Viewport */}
      {safeZoom > 1 ? (
        <ScrollView
          horizontal
          scrollEnabled={!drawMode}
          showsHorizontalScrollIndicator={Platform.OS === 'web'}
          style={styles.zoomScroll}
          contentContainerStyle={{ width: stageWidth, height: stageHeight }}
        >
          <ScrollView
            scrollEnabled={!drawMode}
            showsVerticalScrollIndicator={Platform.OS === 'web'}
            nestedScrollEnabled
            style={styles.zoomScroll}
            contentContainerStyle={{ width: stageWidth, height: stageHeight }}
          >
            {stageContent}
          </ScrollView>
        </ScrollView>
      ) : (
        stageContent
      )}

      {/* Top HUD Pills (Zoom level + Draw Mode active cue) */}
      {!isAnalyzing && (safeZoom > 1 || drawMode) ? (
        <View pointerEvents="none" style={styles.hudHeader}>
          {safeZoom > 1 ? (
            <View style={styles.hudPill}>
              <Text style={styles.hudText}>{`ZOOM ${safeZoom}×`}</Text>
            </View>
          ) : (
            <View />
          )}

          {drawMode ? (
            <View style={styles.drawModePill}>
              <Crosshair size={11} color="#FFFFFF" />
              <Text style={styles.hudText}>
                Draw Mode — Drag on canvas to box defect
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Minimal Technical Corner HUD Readouts */}
      {!isAnalyzing && imageUri ? (
        <View pointerEvents="none" style={styles.hudFooter}>
          <View style={styles.hudPill}>
            <View
              style={[
                styles.hudDot,
                {
                  backgroundColor:
                    visibleDefects.filter((d) => d.reviewState !== 'rejected')
                      .length > 0
                      ? '#F43F5E'
                      : '#10B981',
                },
              ]}
            />
            <Text style={styles.hudText}>
              {visibleDefects.length === 0
                ? '0 Active Boxes'
                : `${visibleDefects.length} Box${visibleDefects.length > 1 ? 'es' : ''}`}
              {hiddenCount > 0 ? ` · ${hiddenCount} Filtered` : ''}
            </Text>
          </View>

          <View style={styles.hudPill}>
            <Text style={styles.hudText}>{`${fovLabel} · CONF ≥ ${thresholdPct}%`}</Text>
          </View>
        </View>
      ) : null}

      {/* Translucent Glass/Zinc AI Scanning Overlay */}
      {isAnalyzing ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.analyzingBackdrop,
            {
              backgroundColor: isDark
                ? 'rgba(9, 9, 11, 0.52)'
                : 'rgba(15, 23, 42, 0.38)',
            },
          ]}
        >
          {/* Animated horizontal scanning laser */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.scanLine,
              {
                transform: [{ translateY: scanTranslateY }],
              },
            ]}
          />

          <View
            style={[
              styles.analyzingBadge,
              shadows.lg,
              {
                backgroundColor: isDark
                  ? 'rgba(24, 24, 27, 0.94)'
                  : 'rgba(255, 255, 255, 0.95)',
                borderColor: colors.border,
              },
            ]}
          >
            <ActivityIndicator size="small" color={colors.primary} />
            <View style={styles.analyzingTextCol}>
              <Text
                style={[
                  TYPOGRAPHY.label,
                  { color: colors.foreground, fontWeight: '600' },
                ]}
              >
                Running AI Vision Inference...
              </Text>
              <Text
                style={[TYPOGRAPHY.micro, { color: colors.mutedForeground }]}
              >
                Extracting defect regions &amp; confidence scores
              </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outerFrame: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  zoomScroll: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  stage: {
    position: 'relative',
    overflow: 'hidden',
  },
  stageFill: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  emptyCanvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  curtainDivider: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    zIndex: 35,
    alignItems: 'center',
  },
  curtainHandlePill: {
    marginTop: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(9, 9, 11, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.65)',
    transform: [{ translateX: -1 }],
  },
  curtainHandleText: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  bboxContainer: {
    position: 'absolute',
    borderRadius: RADIUS.xs,
    overflow: 'visible',
  },
  cornerTick: {
    position: 'absolute',
    width: 9,
    height: 9,
  },
  cornerTL: {
    top: -3,
    left: -3,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
    borderTopLeftRadius: 2,
  },
  cornerTR: {
    top: -3,
    right: -3,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderTopRightRadius: 2,
  },
  cornerBL: {
    bottom: -3,
    left: -3,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
    borderBottomLeftRadius: 2,
  },
  cornerBR: {
    bottom: -3,
    right: -3,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
    borderBottomRightRadius: 2,
  },
  cornerCheckDot: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 16,
    height: 16,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  labelPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    maxWidth: 290,
  },
  pillCheckCircle: {
    width: 14,
    height: 14,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  manualChip: {
    paddingHorizontal: 4,
    paddingVertical: 0.5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  manualChipText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  labelPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  labelStrikethrough: {
    color: '#D4D4D8',
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  drawCaptureLayer: {
    zIndex: 42,
  },
  draftBox: {
    position: 'absolute',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: DRAW_ACCENT,
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    borderRadius: RADIUS.xs,
    overflow: 'visible',
  },
  draftDimensionPill: {
    position: 'absolute',
    top: -22,
    left: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    backgroundColor: DRAW_ACCENT,
  },
  draftDimensionText: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  hudHeader: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 45,
  },
  drawModePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(37, 99, 235, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  hudFooter: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 45,
  },
  hudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  hudDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
  },
  hudText: {
    color: '#F4F4F5',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  analyzingBackdrop: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 3,
    backgroundColor: 'rgba(52, 211, 153, 0.85)',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 10,
  },
  analyzingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
  },
  analyzingTextCol: {
    gap: 1,
  },
  webPointer: {
    cursor: 'pointer',
  },
  webCrosshair: {
    cursor: 'crosshair',
    touchAction: 'none',
    userSelect: 'none',
  } as unknown as ViewStyle,
});
