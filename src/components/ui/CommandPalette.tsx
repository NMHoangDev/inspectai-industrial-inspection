import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { CornerDownLeft, Search, X } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  group: string;
  badge?: string;
  icon?: React.ReactNode;
  keywords?: string[];
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CommandItem[];
  placeholder?: string;
  emptyText?: string;
  footerHint?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

function fuzzyScore(haystack: string, needle: string): number {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  if (!n) return 1;
  if (h === n) return 100;
  if (h.startsWith(n)) return 85;
  const idx = h.indexOf(n);
  if (idx !== -1) {
    // Word-boundary match ranks higher than mid-word match
    const atBoundary = idx === 0 || h[idx - 1] === ' ' || h[idx - 1] === '-' || h[idx - 1] === '/';
    return atBoundary ? 70 : 55;
  }

  // Ordered subsequence fuzzy match
  let qi = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  for (let i = 0; i < h.length && qi < n.length; i += 1) {
    if (h[i] === n[qi]) {
      qi += 1;
      consecutive += 1;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
  }
  if (qi === n.length) {
    return 20 + Math.min(25, maxConsecutive * 5);
  }
  return 0;
}

function scoreCommandItem(item: CommandItem, query: string): number {
  const q = query.trim();
  if (!q) return 1;

  const titleScore = fuzzyScore(item.title, q) * 1.4;
  const subtitleScore = item.subtitle ? fuzzyScore(item.subtitle, q) * 1.0 : 0;
  const groupScore = fuzzyScore(item.group, q) * 0.7;
  const badgeScore = item.badge ? fuzzyScore(item.badge, q) * 0.9 : 0;
  const keywordScore = item.keywords
    ? item.keywords.reduce((best, kw) => Math.max(best, fuzzyScore(kw, q) * 1.15), 0)
    : 0;

  return Math.max(titleScore, subtitleScore, groupScore, badgeScore, keywordScore);
}

interface GroupedSection {
  group: string;
  items: Array<{ item: CommandItem; flatIndex: number }>;
}

export function CommandPalette({
  open,
  onOpenChange,
  items,
  placeholder = 'Search screens, assets, inspections, or actions...',
  emptyText = 'No matching commands found.',
  footerHint,
  style,
  className,
}: CommandPaletteProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<TextInput | null>(null);

  const isCompact = width < 640;

  const { flatItems, sections } = useMemo(() => {
    const q = query.trim();
    const scored = items
      .map((item, originalIdx) => ({
        item,
        originalIdx,
        score: scoreCommandItem(item, q),
      }))
      .filter((entry) => entry.score > 0);

    const groupOrder: string[] = [];
    const byGroup = new Map<string, typeof scored>();
    for (const entry of scored) {
      if (!byGroup.has(entry.item.group)) {
        groupOrder.push(entry.item.group);
        byGroup.set(entry.item.group, []);
      }
      byGroup.get(entry.item.group)?.push(entry);
    }

    const orderedFlat: CommandItem[] = [];
    const builtSections: GroupedSection[] = [];

    for (const group of groupOrder) {
      const groupEntries = byGroup.get(group) ?? [];
      if (q.length > 0) {
        groupEntries.sort((a, b) => b.score - a.score || a.originalIdx - b.originalIdx);
      }
      const mapped = groupEntries.map((entry) => {
        const flatIndex = orderedFlat.length;
        orderedFlat.push(entry.item);
        return { item: entry.item, flatIndex };
      });
      builtSections.push({ group, items: mapped });
    }

    return { flatItems: orderedFlat, sections: builtSections };
  }, [items, query]);

  const handleClose = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  const executeItem = useCallback(
    (item: CommandItem) => {
      if (item.disabled) return;
      onOpenChange(false);
      setQuery('');
      item.onSelect();
    },
    [onOpenChange]
  );

  // Reset search & focus when palette opens/closes
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  // Keep active index inside bounds as query changes
  useEffect(() => {
    if (flatItems.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= flatItems.length) {
      setActiveIndex(0);
    }
  }, [flatItems.length, activeIndex]);

  // Web keyboard navigation (ArrowDown, ArrowUp, Enter, Escape)
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
        return;
      }

      if (flatItems.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => {
          for (let step = 1; step <= flatItems.length; step += 1) {
            const candidate = (prev + step) % flatItems.length;
            if (!flatItems[candidate]?.disabled) return candidate;
          }
          return prev;
        });
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => {
          for (let step = 1; step <= flatItems.length; step += 1) {
            const candidate = (prev - step + flatItems.length) % flatItems.length;
            if (!flatItems[candidate]?.disabled) return candidate;
          }
          return prev;
        });
      } else if (event.key === 'Enter') {
        const selected = flatItems[activeIndex];
        if (selected && !selected.disabled) {
          event.preventDefault();
          executeItem(selected);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, flatItems, activeIndex, handleClose, executeItem]);

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: isCompact ? 54 : 88 },
        ]}
      >
        <Pressable
          accessibilityLabel="Close command palette"
          onPress={handleClose}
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
            styles.dialog,
            shadows.lg,
            {
              backgroundColor: colors.popover,
              borderColor: colors.border,
            },
            style,
          ]}
        >
          {/* Search Input Header */}
          <View
            style={[
              styles.searchHeader,
              { borderBottomColor: colors.border },
            ]}
          >
            <Search size={17} color={colors.mutedForeground} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                setActiveIndex(0);
              }}
              placeholder={placeholder}
              placeholderTextColor={colors.subtleForeground}
              selectionColor={colors.primary}
              returnKeyType="go"
              onSubmitEditing={() => {
                const selected = flatItems[activeIndex];
                if (selected && !selected.disabled) {
                  executeItem(selected);
                }
              }}
              style={[
                TYPOGRAPHY.body,
                styles.searchInput,
                { color: colors.foreground },
                Platform.OS === 'web' ? styles.webNoOutline : undefined,
              ]}
            />

            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setQuery('')}
                style={[
                  styles.iconBtn,
                  Platform.OS === 'web' ? styles.webPointer : undefined,
                ]}
              >
                <X size={15} color={colors.mutedForeground} />
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close command palette"
              onPress={handleClose}
              style={[
                styles.escBadge,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                },
                Platform.OS === 'web' ? styles.webPointer : undefined,
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.mono,
                  { color: colors.mutedForeground, fontSize: 10.5 },
                ]}
              >
                ESC
              </Text>
            </Pressable>
          </View>

          {/* Grouped Results */}
          <ScrollView
            style={styles.resultsScroll}
            contentContainerStyle={styles.resultsContent}
            keyboardShouldPersistTaps="handled"
          >
            {sections.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text
                  style={[TYPOGRAPHY.bodySm, { color: colors.mutedForeground }]}
                >
                  {emptyText}
                </Text>
              </View>
            ) : (
              sections.map((section, sIdx) => (
                <View
                  key={section.group}
                  style={[
                    styles.groupSection,
                    sIdx > 0
                      ? {
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                          paddingTop: 8,
                          marginTop: 4,
                        }
                      : undefined,
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.micro,
                      styles.groupHeader,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {section.group.toUpperCase()}
                  </Text>

                  {section.items.map(({ item, flatIndex }) => {
                    const isActive = flatIndex === activeIndex;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="menuitem"
                        accessibilityState={{
                          selected: isActive,
                          disabled: item.disabled,
                        }}
                        disabled={item.disabled}
                        onPress={() => executeItem(item)}
                        onHoverIn={() => {
                          if (!item.disabled) setActiveIndex(flatIndex);
                        }}
                        style={({ pressed }) => [
                          styles.itemRow,
                          {
                            backgroundColor: isActive
                              ? colors.secondary
                              : pressed
                                ? colors.hover
                                : 'transparent',
                            borderColor: isActive ? colors.border : 'transparent',
                            opacity: item.disabled ? 0.45 : 1,
                          },
                          Platform.OS === 'web' && !item.disabled
                            ? styles.webPointer
                            : undefined,
                        ]}
                      >
                        <View style={styles.itemLeft}>
                          {item.icon ? (
                            <View
                              style={[
                                styles.itemIconWrap,
                                {
                                  backgroundColor: isActive
                                    ? colors.card
                                    : colors.muted,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              {item.icon}
                            </View>
                          ) : null}

                          <View style={styles.itemTextCol}>
                            <Text
                              numberOfLines={1}
                              style={[
                                TYPOGRAPHY.body,
                                {
                                  color: colors.foreground,
                                  fontWeight: isActive ? '600' : '500',
                                },
                              ]}
                            >
                              {item.title}
                            </Text>
                            {item.subtitle ? (
                              <Text
                                numberOfLines={1}
                                style={[
                                  TYPOGRAPHY.caption,
                                  { color: colors.mutedForeground, marginTop: 1 },
                                ]}
                              >
                                {item.subtitle}
                              </Text>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.itemRight}>
                          {item.badge ? (
                            <View
                              style={[
                                styles.itemBadge,
                                {
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  TYPOGRAPHY.micro,
                                  { color: colors.mutedForeground },
                                ]}
                              >
                                {item.badge}
                              </Text>
                            </View>
                          ) : null}

                          {item.shortcut ? (
                            <View
                              style={[
                                styles.shortcutPill,
                                {
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  TYPOGRAPHY.mono,
                                  { color: colors.mutedForeground, fontSize: 10.5 },
                                ]}
                              >
                                {item.shortcut}
                              </Text>
                            </View>
                          ) : isActive && Platform.OS === 'web' ? (
                            <CornerDownLeft size={14} color={colors.mutedForeground} />
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>

          {/* Footer Hints */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                backgroundColor: colors.canvasSubtle,
              },
            ]}
          >
            <Text style={[TYPOGRAPHY.micro, { color: colors.mutedForeground }]}>
              {footerHint ??
                (Platform.OS === 'web'
                  ? '↑↓ Navigate  ·  ↵ Select  ·  ESC Close'
                  : 'Tap an item to jump directly')}
            </Text>
            <Text
              style={[
                TYPOGRAPHY.micro,
                {
                  color: colors.subtleForeground,
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {`${flatItems.length} ${flatItems.length === 1 ? 'result' : 'results'}`}
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '78%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 2,
  },
  iconBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  escBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  resultsScroll: {
    maxHeight: 380,
  },
  resultsContent: {
    padding: 8,
  },
  emptyContainer: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupSection: {
    gap: 2,
  },
  groupHeader: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    letterSpacing: 0.6,
    fontWeight: '600',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  itemLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemIconWrap: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  itemBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  shortcutPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs + 1,
    borderWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  webPointer: {
    cursor: 'pointer',
  },
  webNoOutline: {
    outlineWidth: 0,
  } as TextStyle,
  webBackdropBlur: {
    backdropFilter: 'blur(3px)',
  } as ViewStyle,
});
