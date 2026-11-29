import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { initialsFor } from '@/utils/initials';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';

/**
 * Building blocks for the v2 Settings screen (slice 5, mockup
 * `hf-settings`): white rounded groups on warm paper, a gold eyebrow
 * over each group, no leading icons, a quiet value on the right.
 */

/** Mockup card shadow: 0 1px 3px rgba(15,23,42,0.06). */
const softShadow = {
  shadowColor: colors.ink,
  shadowOpacity: 0.06,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
} as const;

export function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={styles.eyebrow} accessibilityRole="header">{title.toUpperCase()}</Text>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

type Trailing = 'chevron' | 'external' | 'none';

/**
 * One row in a group. `value` sits on the right in grey (e.g. a count),
 * or in blue when `actionLabel` is used instead (e.g. "Share").
 * Rows without `onPress` are plain text, not buttons.
 */
export function SettingsRow({
  label,
  value,
  actionLabel,
  trailing = 'chevron',
  onPress,
  last = false,
  accessibilityHint,
}: {
  label: string;
  value?: string;
  actionLabel?: string;
  trailing?: Trailing;
  onPress?: () => void;
  last?: boolean;
  accessibilityHint?: string;
}) {
  const icon = trailing === 'external' ? 'arrow-top-right' : trailing === 'chevron' ? 'chevron-right' : null;
  return (
    <Pressable
      accessibilityRole={onPress ? (trailing === 'external' ? 'link' : 'button') : 'text'}
      accessibilityHint={accessibilityHint}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
    >
      <Text style={styles.rowLabel} numberOfLines={2}>{label}</Text>
      {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
      {actionLabel ? <Text style={styles.rowAction}>{actionLabel}</Text> : null}
      {icon && onPress ? <MaterialCommunityIcons name={icon} size={18} color={colors.faint} style={styles.rowIcon} /> : null}
    </Pressable>
  );
}

/** "You" card at the top: gold initials circle, name, role · family. */
export function ProfileCard({
  name,
  subtitle,
  onPress,
}: {
  name: string;
  subtitle: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${name}, ${subtitle}`}
      accessibilityHint={onPress ? 'Opens your cars' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
    >
      <View style={styles.profileAvatar}>
        <Text style={styles.profileInitials} allowFontScaling={false}>{initialsFor(name)}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
        <Text style={styles.profileSub} numberOfLines={2}>{subtitle}</Text>
      </View>
      {onPress ? <MaterialCommunityIcons name="chevron-right" size={20} color={colors.faint} /> : null}
    </Pressable>
  );
}

/**
 * Plain, honest statement of how sign-in works TODAY (anonymous session
 * on this device). It sits where the "Secure your family" banner will go
 * and is replaced by that banner once release-gate Phase 5 ships.
 * The wording is carried over unchanged from the Phase 4 shell.
 */
export function DeviceOnlyNote() {
  return (
    <View style={styles.note} accessibilityRole="text">
      <MaterialCommunityIcons name="cellphone-lock" size={20} color={colors.muted} style={styles.noteIcon} />
      <Text style={styles.noteText}>
        Signed in on this device only. There is no email or password yet, so removing the app or clearing its data removes your access to this family.
      </Text>
    </View>
  );
}

/**
 * "Secure your family" banner from the mockup. NOT SHOWN in v1 builds:
 * SettingsScreen renders it only when `featureFlags.secureFamilyBannerEnabled`
 * is true AND an add-email action exists — both come with release-gate
 * Phase 5 (email magic-link sign-in). Built now so Phase 5 only has to
 * wire the action, not redo the look.
 */
export function SecureFamilyBanner({ onAddEmail }: { onAddEmail: () => void }) {
  return (
    <View style={styles.banner}>
      <MaterialCommunityIcons name="shield-check-outline" size={26} color={colors.accent} />
      <View style={styles.flex}>
        <Text style={styles.bannerTitle} accessibilityRole="header">Secure your family</Text>
        <Text style={styles.bannerBody}>Add your email so a new phone never loses your family’s cars.</Text>
        <Pressable accessibilityRole="button" hitSlop={5} onPress={onAddEmail} style={({ pressed }) => [styles.bannerButton, pressed && styles.pressed]}>
          <Text style={styles.bannerButtonText}>Add email</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  eyebrow: {
    fontSize: font.tiny,
    fontWeight: '700',
    color: colors.accent,
    letterSpacing: 0.7,
    marginLeft: space.xs,
    marginBottom: 6,
  },
  group: { backgroundColor: colors.surface, borderRadius: 18, overflow: 'hidden', ...softShadow },
  row: {
    minHeight: MIN_TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: space.sm,
    gap: space.sm,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  rowLabel: { flex: 1, fontSize: 15, color: colors.ink },
  rowValue: { fontSize: 15, color: colors.muted, maxWidth: '50%' },
  rowAction: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  rowIcon: { marginLeft: -2 },
  profile: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    ...softShadow,
  },
  profileAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitials: { fontFamily: font.brandHeavyFamily, fontSize: 18, color: colors.goldInk },
  profileName: { fontSize: font.heading, fontWeight: '800', color: colors.ink },
  profileSub: { fontSize: font.small, color: colors.muted, marginTop: 1 },
  note: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: colors.paperDeep,
    borderRadius: radius.md,
    padding: space.md,
  },
  noteIcon: { marginTop: 1 },
  noteText: { flex: 1, fontSize: font.small, color: colors.text, lineHeight: 18 },
  banner: {
    backgroundColor: colors.accentSoft,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  bannerTitle: { fontSize: 15, fontWeight: '800', color: colors.goldInk },
  bannerBody: { fontSize: font.small, color: colors.accentInk, marginTop: 2, lineHeight: 18 },
  bannerButton: {
    alignSelf: 'flex-start',
    marginTop: 10,
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: colors.accent,
    justifyContent: 'center',
  },
  bannerButtonText: { color: colors.white, fontSize: font.small, fontWeight: '700' },
});
