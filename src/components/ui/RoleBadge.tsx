import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Check, ChevronDown, Shield, ShieldCheck, X } from 'lucide-react-native';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';

export type RbacRole = 'qc_inspector' | 'qa_lead' | 'plant_manager';

export interface RoleMeta {
  role: RbacRole;
  label: string;
  shortLabel: string;
  description: string;
  permissionsSummary: string;
}

export const ROLE_METADATA: Record<RbacRole, RoleMeta> = {
  qc_inspector: {
    role: 'qc_inspector',
    label: 'QC Inspector',
    shortLabel: 'Inspector',
    description: 'Field inspection & HITL defect capture',
    permissionsSummary: 'Create inspections · Confirm/Reject defects',
  },
  qa_lead: {
    role: 'qa_lead',
    label: 'QA Lead',
    shortLabel: 'QA Lead',
    description: 'NCR approval, CAPA & dataset governance',
    permissionsSummary: 'Approve & close NCRs · Generate CAPA · Export datasets',
  },
  plant_manager: {
    role: 'plant_manager',
    label: 'Plant Manager',
    shortLabel: 'Manager',
    description: 'Full fleet oversight & AI engine configuration',
    permissionsSummary: 'Full access · AI config · Reset & Fleet controls',
  },
};

const ALL_ROLES: RbacRole[] = ['qc_inspector', 'qa_lead', 'plant_manager'];

export function formatRoleLabel(role: RbacRole): string {
  return ROLE_METADATA[role]?.label ?? role;
}

export interface RoleBadgeProps {
  role: RbacRole;
  onRoleChange?: (role: RbacRole) => void;
  interactive?: boolean;
  size?: 'sm' | 'md';
  showIcon?: boolean;
  labelOverride?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
  testID?: string;
}

export function RoleBadge({
  role,
  onRoleChange,
  interactive,
  size = 'md',
  showIcon = true,
  labelOverride,
  style,
  className,
  testID,
}: RoleBadgeProps): React.JSX.Element {
  const { colors, shadows, isDark } = useTheme();
  const [open, setOpen] = useState(false);

  const isClickable = Boolean(onRoleChange) && (interactive ?? true);
  const meta = ROLE_METADATA[role] ?? ROLE_METADATA.qc_inspector;
  const isSm = size === 'sm';

  const getRolePalette = (targetRole: RbacRole) => {
    switch (targetRole) {
      case 'qc_inspector':
        return {
          background: colors.status.info.background,
          foreground: colors.status.info.foreground,
          border: colors.status.info.border,
          icon: colors.status.info.solid,
        };
      case 'qa_lead':
        return {
          background: colors.status.success.background,
          foreground: colors.status.success.foreground,
          border: colors.status.success.border,
          icon: colors.status.success.solid,
        };
      case 'plant_manager':
        return isDark
          ? {
              background: 'rgba(129, 140, 248, 0.16)',
              foreground: '#C7D2FE',
              border: 'rgba(129, 140, 248, 0.34)',
              icon: '#818CF8',
            }
          : {
              background: '#EEF2FF',
              foreground: '#3730A3',
              border: '#C7D2FE',
              icon: '#4F46E5',
            };
    }
  };

  const palette = getRolePalette(role);
  const IconComp = role === 'qc_inspector' ? Shield : ShieldCheck;

  const badgeInner = (
    <>
      {showIcon ? <IconComp size={isSm ? 11 : 13} color={palette.icon} /> : null}
      <Text
        numberOfLines={1}
        style={[
          TYPOGRAPHY.micro,
          {
            color: palette.foreground,
            fontSize: isSm ? 11 : 12,
            lineHeight: isSm ? 14 : 16,
            fontWeight: '600',
          },
        ]}
      >
        {labelOverride ?? meta.label}
      </Text>
      {isClickable ? (
        <ChevronDown size={isSm ? 11 : 12} color={palette.foreground} />
      ) : null}
    </>
  );

  const pillStyle: ViewStyle = {
    backgroundColor: palette.background,
    borderColor: palette.border,
    paddingHorizontal: isSm ? 8 : 10,
    paddingVertical: isSm ? 3 : 4.5,
    gap: isSm ? 4 : 5,
  };

  if (!isClickable) {
    return (
      <View
        testID={testID}
        className={cn(className)}
        style={[styles.pill, pillStyle, style]}
      >
        {badgeInner}
      </View>
    );
  }

  return (
    <>
      <Pressable
        testID={testID}
        className={cn(className)}
        accessibilityRole="button"
        accessibilityLabel={`Active role ${meta.label}. Tap to switch role.`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.pill,
          pillStyle,
          pressed ? { opacity: 0.85 } : undefined,
          Platform.OS === 'web' ? styles.webPointer : undefined,
          style,
        ]}
      >
        {badgeInner}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={() => setOpen(false)}
          />

          <View
            style={[
              styles.modalCard,
              shadows.lg,
              {
                backgroundColor: colors.popover,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: colors.border },
              ]}
            >
              <View style={styles.modalTitleGroup}>
                <ShieldCheck size={16} color={colors.foreground} />
                <Text style={[TYPOGRAPHY.h4, { color: colors.foreground }]}>
                  Switch Active RBAC Role
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close role switcher"
                onPress={() => setOpen(false)}
                style={[
                  styles.closeBtn,
                  Platform.OS === 'web' ? styles.webPointer : undefined,
                ]}
              >
                <X size={15} color={colors.mutedForeground} />
              </Pressable>
            </View>

            <View style={styles.roleList}>
              {ALL_ROLES.map((itemRole) => {
                const itemMeta = ROLE_METADATA[itemRole];
                const itemPalette = getRolePalette(itemRole);
                const selected = itemRole === role;
                const ItemIcon =
                  itemRole === 'qc_inspector' ? Shield : ShieldCheck;

                return (
                  <Pressable
                    key={itemRole}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onRoleChange?.(itemRole);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.roleRow,
                      {
                        backgroundColor: selected
                          ? colors.secondary
                          : pressed
                            ? colors.hover
                            : 'transparent',
                        borderColor: selected ? colors.border : 'transparent',
                      },
                      Platform.OS === 'web' ? styles.webPointer : undefined,
                    ]}
                  >
                    <View
                      style={[
                        styles.roleIconBox,
                        {
                          backgroundColor: itemPalette.background,
                          borderColor: itemPalette.border,
                        },
                      ]}
                    >
                      <ItemIcon size={15} color={itemPalette.icon} />
                    </View>

                    <View style={styles.roleTextCol}>
                      <Text
                        style={[
                          TYPOGRAPHY.label,
                          {
                            color: colors.foreground,
                            fontWeight: selected ? '600' : '500',
                          },
                        ]}
                      >
                        {itemMeta.label}
                      </Text>
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.mutedForeground, marginTop: 1 },
                        ]}
                      >
                        {itemMeta.permissionsSummary}
                      </Text>
                    </View>

                    {selected ? <Check size={16} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  modalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleList: {
    padding: 8,
    gap: 4,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  roleIconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  roleTextCol: {
    flex: 1,
    minWidth: 0,
  },
  webPointer: {
    cursor: 'pointer',
  },
});
