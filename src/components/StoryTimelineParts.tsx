import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import type { FamilyCar } from '@/hooks/useAllFamilyCars';
import { CarPicture, StatusBadge } from '@/components/carForm/CarFormParts';
import { carSubtitle, type TimelineSection } from '@/utils/storyTimeline';
import { colors, font, space, MIN_TAP } from '@/theme/tokens';

/**
 * Pieces of the Our Story timeline (v2 slice 4, mockup `hf-story`).
 * Car pictures reuse slice 2's `CarPicture` (photo, `contain`, or a car
 * icon on a tint of the car's colour) and `StatusBadge`.
 */

/** Width of the decade circle; the rail runs through its centre and
 * every card starts this far + a gap from the left edge. */
export const DOT = 32;
export const CARD_INDENT = DOT + 12;

const carName = (car: FamilyCar) => `${car.year} ${car.make} ${car.model}`;
/** Same photo rule as the tree (slice 3): first gallery photo, else the
 * old single photo column. */
const photoOf = (car: FamilyCar) => car.photos[0]?.url ?? car.photo_url ?? null;

export function DecadeHeader({ section }: { section: TimelineSection<FamilyCar> }) {
  return (
    <View style={styles.decadeRow} accessibilityRole="header" accessibilityLabel={section.title}>
      <View style={styles.dot}>
        <Text style={styles.dotText} allowFontScaling={false}>{section.short}</Text>
      </View>
      <Text style={styles.decadeTitle}>{section.title}</Text>
    </View>
  );
}

/** A car with a story: photo on top, story underneath (mockup: Impala). */
export function FeaturedCarCard({ car, onOpen, onEdit }: { car: FamilyCar; onOpen: () => void; onEdit: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${carName(car)}. ${carSubtitle(car, true)}`}
      accessibilityHint="Opens this person's cars. Long-press to edit."
      onPress={onOpen}
      onLongPress={onEdit}
      style={({ pressed }) => [styles.featured, pressed && styles.pressed]}
    >
      <View style={styles.hero}>
        <CarPicture uri={photoOf(car)} color={car.color} iconSize={72} />
        <View style={styles.heroBadge}>
          <StatusBadge status={car.status} />
        </View>
      </View>
      <View style={styles.featuredBody}>
        <Text style={styles.featuredTitle} numberOfLines={2}>{carName(car)}</Text>
        <Text style={styles.sub} numberOfLines={2}>{carSubtitle(car, true)}</Text>
        {car.nickname ? <Text style={styles.nickname} numberOfLines={1}>“{car.nickname}”</Text> : null}
        <Text style={styles.story} numberOfLines={4}>{car.memories?.trim()}</Text>
      </View>
    </Pressable>
  );
}

/** A car without a story yet: small row with a nudge to add one
 * (mockup: Mustang). */
export function CompactCarRow({ car, onOpen, onEdit }: { car: FamilyCar; onOpen: () => void; onEdit: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${carName(car)}. ${carSubtitle(car, false)}`}
      accessibilityHint="Opens this person's cars."
      onPress={onOpen}
      onLongPress={onEdit}
      style={({ pressed }) => [styles.compact, pressed && styles.pressed]}
    >
      <View style={styles.thumb}>
        <CarPicture uri={photoOf(car)} color={car.color} iconSize={34} />
      </View>
      <View style={styles.compactText}>
        <Text style={styles.compactTitle} numberOfLines={2}>{carName(car)}</Text>
        <Text style={styles.sub} numberOfLines={1}>{carSubtitle(car, false)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add the story of the ${carName(car)}`}
          onPress={onEdit}
          hitSlop={{ top: 6, bottom: 8, left: 6, right: 12 }}
          style={styles.addStory}
        >
          <MaterialCommunityIcons name="pencil-plus-outline" size={14} color={colors.accent} />
          <Text style={styles.addStoryText}>Add the story</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

/** Navy keepsake tile at the END of the timeline (mockup `hf-story`;
 * Malcolm asked 2026-11-29 to move it from the top). */
export function KeepsakeTile({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Make it a keepsake book. Preview your printable pages."
      onPress={onPress}
      style={({ pressed }) => [styles.keepsake, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons name="book-open-page-variant-outline" size={28} color={KEEPSAKE_GOLD} />
      <View style={styles.keepsakeText}>
        <Text style={styles.keepsakeTitle}>Make it a keepsake book</Text>
        <Text style={styles.keepsakeSub}>Preview your printable pages</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={KEEPSAKE_GOLD} />
    </Pressable>
  );
}

// Mockup colours on navy: gold #FCD34D (9.0:1 on #1E3A8A), #BFDBFE (7.4:1).
const KEEPSAKE_GOLD = '#FCD34D';

const cardLift = {
  shadowColor: colors.ink,
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },

  decadeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  // #451A03 on gold = 8.9:1.
  dotText: { fontSize: 11, fontWeight: '800', color: '#451A03' },
  decadeTitle: { fontFamily: font.brandFamily, fontSize: font.heading, color: colors.primaryDark, flexShrink: 1 },

  featured: { marginLeft: CARD_INDENT, backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden', ...cardLift },
  // 136pt tall at the mockup's 306pt card width = 2.25 : 1. A ratio (not
  // a fixed height) keeps the same shape at 320pt.
  hero: { width: '100%', aspectRatio: 2.25, backgroundColor: '#F3EEE6' },
  heroBadge: { position: 'absolute', left: 10, top: 10 },
  featuredBody: { paddingHorizontal: 14, paddingTop: space.md, paddingBottom: 14 },
  featuredTitle: { fontFamily: font.brandFamily, fontSize: 18, lineHeight: 22, color: colors.ink },
  sub: { fontSize: font.tiny, color: colors.muted, marginTop: 1 },
  nickname: { fontSize: font.tiny, color: colors.muted, fontStyle: 'italic', marginTop: 2 },
  story: { fontSize: font.label, lineHeight: 20, color: colors.text, marginTop: space.sm },

  compact: {
    marginLeft: CARD_INDENT,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: MIN_TAP,
    ...cardLift,
  },
  thumb: { width: 86, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F3EEE6' },
  compactText: { flex: 1, minWidth: 0 },
  compactTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, lineHeight: 19 },
  addStory: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 4, minHeight: 24 },
  addStoryText: { fontSize: font.tiny, fontWeight: '700', color: colors.accent },

  keepsake: {
    marginLeft: CARD_INDENT,
    backgroundColor: colors.primaryDark,
    borderRadius: 18,
    padding: 14,
    minHeight: MIN_TAP + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  keepsakeText: { flex: 1, minWidth: 0 },
  keepsakeTitle: { fontSize: font.label, fontWeight: '700', color: colors.white },
  keepsakeSub: { fontSize: font.tiny, color: '#BFDBFE', marginTop: 1 },
});
