import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { initialsFor } from '@/utils/initials';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';
import type { Member } from '@/types/database';

type Props = {
  visible: boolean;
  members: Member[];
  currentMemberId: string | null;
  onClose: () => void;
  /** Tap a person → open their cars. The sheet closes first. */
  onOpenMember: (member: Member) => void;
  /** iOS only: fires after the slide-down finishes (see SettingsScreen). */
  onDismiss?: () => void;
  /** Phase 4 shell action, kept from the old screen: email support. */
  onRequestRemoval: () => void;
};

/**
 * Settings → Members (v2 slice 5). Slides up from the bottom.
 *
 * The old Settings screen listed every member inline. The mockup keeps
 * only a "Members · 6 ›" row, so the list moved here, together with the
 * "Ask us to remove a member" email request (release-gate Phase 7 turns
 * that into a real in-app action later).
 *
 * KeyboardAvoidingView is here by project rule for every bottom sheet,
 * even though this one has no text field today.
 */
export default function MembersSheet({
  visible,
  members,
  currentMemberId,
  onClose,
  onOpenMember,
  onDismiss,
  onRequestRemoval,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onDismiss}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel="Close members" onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.md) }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Members · {members.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.closeButton} onPress={onClose}>
              <MaterialCommunityIcons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            <View style={styles.group}>
              {members.map((m, i) => {
                const isYou = m.id === currentMemberId;
                // Your own row says "You"; onboarding saves your relationship as
                // "Me", which would read "You · Me", so that word is dropped.
                const relationship = isYou && m.relationship?.trim().toLowerCase() === 'me' ? null : m.relationship;
                const detail = [isYou ? 'You' : null, relationship].filter(Boolean).join(' · ');
                return (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.display_name}${detail ? `, ${detail}` : ''}`}
                    accessibilityHint="Opens their cars"
                    onPress={() => onOpenMember(m)}
                    style={({ pressed }) => [styles.row, i < members.length - 1 && styles.rowDivider, pressed && styles.pressed]}
                  >
                    <View style={[styles.avatar, isYou && styles.avatarYou]}>
                      <Text style={[styles.initials, isYou && styles.initialsYou]} allowFontScaling={false}>
                        {initialsFor(m.display_name)}
                      </Text>
                    </View>
                    <View style={styles.flexText}>
                      <Text style={styles.name} numberOfLines={1}>{m.display_name}</Text>
                      {detail ? <Text style={styles.detail} numberOfLines={1}>{detail}</Text> : null}
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color={colors.faint} />
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={onRequestRemoval}
              style={({ pressed }) => [styles.removal, pressed && styles.pressed]}
            >
              <Text style={styles.removalLabel}>Ask us to remove a member</Text>
              <Text style={styles.removalDetail}>Opens an email to support</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const AVATAR = 36;

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  flexText: { flex: 1 },
  pressed: { opacity: 0.7 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '80%',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg + 4,
    borderTopRightRadius: radius.lg + 4,
    paddingTop: space.sm,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, minHeight: MIN_TAP },
  title: { flex: 1, fontFamily: font.brandFamily, fontSize: font.title, color: colors.primaryDark },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  list: { flexGrow: 0, flexShrink: 1 },
  listContent: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.md, gap: space.md },
  group: { backgroundColor: colors.surface, borderRadius: 18, overflow: 'hidden' },
  row: { minHeight: MIN_TAP + 12, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 14, paddingVertical: space.sm },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  avatarYou: { backgroundColor: colors.gold },
  initials: { fontFamily: font.brandHeavyFamily, fontSize: 13, color: colors.text },
  initialsYou: { color: colors.goldInk },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  detail: { fontSize: font.small, color: colors.muted, marginTop: 1 },
  removal: { backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: space.md, minHeight: MIN_TAP + 4, justifyContent: 'center' },
  removalLabel: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  removalDetail: { fontSize: font.small, color: colors.muted, marginTop: 1 },
});
