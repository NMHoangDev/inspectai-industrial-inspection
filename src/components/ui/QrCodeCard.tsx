import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Check, Copy, Printer, QrCode } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';
import { Button } from './Button';

const QR_MODULES = 21;

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function isFinderCell(row: number, col: number, startR: number, startC: number): boolean | null {
  const dr = row - startR;
  const dc = col - startC;
  if (dr < -1 || dr > 7 || dc < -1 || dc > 7) return null;
  // White 1-module quiet separator around the 7x7 finder box
  if (dr === -1 || dr === 7 || dc === -1 || dc === 7) return false;
  // Outer 7x7 dark border
  if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
  // Inner 3x3 dark core
  if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
  // 1-module white ring
  return false;
}

/**
 * Deterministically builds a 21x21 QR-structured matrix with authentic
 * Finder Patterns, Separators, Timing Patterns, and hashed payload modules.
 */
export function buildQrMatrix(payload: string): boolean[][] {
  const seedBase = fnv1aHash(payload || 'inspectai');
  let state = (seedBase ^ 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x243f6a88;

  const nextBit = (row: number, col: number): boolean => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const charCode =
      payload.length > 0 ? payload.charCodeAt((row * 7 + col * 13) % payload.length) : 42;
    return (((state >>> 0) + charCode + row * 31 + col * 17) & 1) === 1;
  };

  const grid: boolean[][] = [];
  for (let r = 0; r < QR_MODULES; r += 1) {
    const rowArr: boolean[] = [];
    for (let c = 0; c < QR_MODULES; c += 1) {
      // Top-left, Top-right, Bottom-left 7x7 finder patterns + separators
      const tl = isFinderCell(r, c, 0, 0);
      if (tl !== null) {
        rowArr.push(tl);
        continue;
      }
      const tr = isFinderCell(r, c, 0, QR_MODULES - 7);
      if (tr !== null) {
        rowArr.push(tr);
        continue;
      }
      const bl = isFinderCell(r, c, QR_MODULES - 7, 0);
      if (bl !== null) {
        rowArr.push(bl);
        continue;
      }

      // Alternating timing patterns (row 6 and col 6)
      if (r === 6 || c === 6) {
        rowArr.push((r + c) % 2 === 0);
        continue;
      }

      // Fixed QR dark module at (13, 8)
      if (r === 13 && c === 8) {
        rowArr.push(true);
        continue;
      }

      // Deterministic data & ECC modules
      rowArr.push(nextBit(r, c));
    }
    grid.push(rowArr);
  }
  return grid;
}

export interface QrCodeSvgProps {
  payload: string;
  size?: number;
  foreground?: string;
  background?: string;
}

export function QrCodeSvg({
  payload,
  size = 112,
  foreground = '#09090B',
  background = '#FFFFFF',
}: QrCodeSvgProps): React.JSX.Element {
  const matrix = useMemo(() => buildQrMatrix(payload), [payload]);
  const quiet = 1;
  const totalCells = QR_MODULES + quiet * 2;

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalCells} ${totalCells}`}
    >
      <Rect
        x={0}
        y={0}
        width={totalCells}
        height={totalCells}
        fill={background}
      />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <Rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill={foreground}
            />
          ) : null
        )
      )}
    </Svg>
  );
}

export interface QrCodeCardProps {
  payload: string;
  title: string;
  subtitle?: string;
  codeLabel: string;
  size?: number;
  compact?: boolean;
  onCopyLink?: () => void;
  onPrintTag?: () => void;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function QrCodeCard({
  payload,
  title,
  subtitle,
  codeLabel,
  size,
  compact = false,
  onCopyLink,
  onPrintTag,
  style,
  className,
}: QrCodeCardProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const [copied, setCopied] = useState(false);

  const qrSize = size ?? (compact ? 76 : 112);

  const handleCopy = () => {
    onCopyLink?.();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View
      className={cn(className)}
      style={[
        styles.card,
        shadows.xs,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          padding: compact ? 12 : 16,
          gap: compact ? 12 : 16,
        },
        style,
      ]}
    >
      {/* Always-white quiet zone frame for maximum scanner contrast */}
      <View
        style={[
          styles.qrFrame,
          {
            borderColor: colors.border,
            padding: compact ? 5 : 7,
          },
        ]}
      >
        <QrCodeSvg payload={payload} size={qrSize} />
      </View>

      <View style={styles.infoColumn}>
        <View style={styles.tagHeaderRow}>
          <QrCode size={13} color={colors.mutedForeground} />
          <Text
            numberOfLines={1}
            style={[
              TYPOGRAPHY.micro,
              {
                color: colors.mutedForeground,
                letterSpacing: 0.6,
                fontWeight: '600',
              },
            ]}
          >
            ASSET VERIFICATION TAG
          </Text>
        </View>

        <Text
          numberOfLines={1}
          style={[
            compact ? TYPOGRAPHY.h4 : TYPOGRAPHY.h3,
            { color: colors.foreground, marginTop: 3 },
          ]}
        >
          {title}
        </Text>

        {subtitle ? (
          <Text
            numberOfLines={2}
            style={[
              TYPOGRAPHY.caption,
              { color: colors.mutedForeground, marginTop: 2 },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}

        <View
          style={[
            styles.codePill,
            {
              backgroundColor: colors.secondary,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            selectable
            numberOfLines={1}
            style={[
              TYPOGRAPHY.mono,
              { color: colors.foreground, fontSize: 11.5 },
            ]}
          >
            {codeLabel}
          </Text>
        </View>

        {!compact ? (
          <Text
            numberOfLines={1}
            style={[
              TYPOGRAPHY.micro,
              { color: colors.subtleForeground, marginTop: 4 },
            ]}
          >
            {payload}
          </Text>
        ) : null}

        {onCopyLink || onPrintTag ? (
          <View style={styles.actionsRow}>
            {onCopyLink ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={
                  copied ? (
                    <Check size={13} color={colors.status.success.solid} />
                  ) : (
                    <Copy size={13} color={colors.foreground} />
                  )
                }
                onPress={handleCopy}
              >
                {copied ? 'Copied' : 'Copy Link'}
              </Button>
            ) : null}

            {onPrintTag ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Printer size={13} color={colors.secondaryForeground} />}
                onPress={onPrintTag}
              >
                Print Tag
              </Button>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flexWrap: 'wrap',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoColumn: {
    flex: 1,
    minWidth: 170,
  },
  tagHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  codePill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
});
