import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { initialsFor } from '@/utils/initials';
import { colors, font, space, MIN_TAP } from '@/theme/tokens';
import type { Member } from '@/types/database';

/**
 * Tree round 4 (UI notes row 38): people the tree can't place yet — no
 * parent link and no relationship word it knows (splitPlacedMembers in
 * utils/familyTreeLayout.ts) — sit here instead of in a row of loose
 * names beside the family's creator. Tapping one opens "Where does
 * {name} fit?" (PlaceMemberSheet).
 *
 * No mockup has this strip, so it borrows the canvas's own language:
 * dashed avatar circles = "not placed yet" (like the "Add child" node and
 * the banner's ghost circles). One horizontally scrolling row so a big
 * list costs one row of height, not many — the tree card is only ~350pt
 * tall on a 320pt phone.
 */
export default function NotOnTreeShelf({
  people,
  currentMemberId,
  onPick,
}: {
  people: Member[];
  currentMemberId: string | null;
  onPick: (member: Member) => void;
}) {
  if (people.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label} accessibilityRole="header">
        Not on the tree yet · {people.length}
        <Text style={styles.labelHint}>  Tap to place</Text>
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {people.map((m) => {
          const isYou = m.id === currentMemberId;
          const first = m.display_name.trim().split(/\s+/)[0] || m.display_name;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.display_name}${isYou ? ' (you)' : ''} is not on the tree yet. Choose where ${isYou ? 'you fit' : 'they fit'}.`}
              onPress={() => onPick(m)}
              style={({ pressed }) => [styles.pill, isYou && styles.pillYou, pressed && styles.pressed]}
            >
              <View style={styles.avatar}>
                {m.avatar_url ? (
                  <Image source={{ uri: m.avatar_url }} style={styles.avatarImage} accessibilityIgnoresInvertColors />
                ) : (
                  <Text style={styles.initials} allowFontScaling={false}>{initialsFor(m.display_name)}</Text>
                )}
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {first}
                {isYou ? <Text style={styles.you}> · you</Text> : null}
              </Text>
              <MaterialCommunityIcons name="plus-circle-outline" size={16} color={colors.primary} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const AVATAR = 30;

const styles = StyleSheet.create({
  wrap: { marginBottom: space.sm, gap: 6 },
  label: { fontSize: font.tiny, fontWeight: '800', color: colors.accentInk, letterSpacing: 0.3 },
  labelHint: { fontWeight: '600', color: colors.muted, letterSpacing: 0 },
  row: { gap: space.sm, paddingRight: space.sm },
  pill: {
    minHeight: MIN_TAP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 6,
    paddingRight: 10,
    borderRadius: MIN_TAP / 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.paperLine,
  },
  pillYou: { borderColor: colors.gold },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  initials: { fontFamily: font.brandHeavyFamily, fontSize: 11, color: colors.text },
  name: { fontSize: font.small, fontWeight: '700', color: colors.ink, maxWidth: 110 },
  you: { color: colors.primary, fontWeight: '800' },
  pressed: { opacity: 0.7 },
});
