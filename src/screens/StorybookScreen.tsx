import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect, useNavigation, useScrollToTop, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { useCurrentFamily } from '@/navigation/CurrentMemberContext';
import { useAllFamilyCars, type FamilyCar } from '@/hooks/useAllFamilyCars';
import HeaderAvatar from '@/components/HeaderAvatar';
import { CompactCarRow, DecadeHeader, FeaturedCarCard, KeepsakeTile, DOT } from '@/components/StoryTimelineParts';
import type { RootStackParamList, StoryStackParamList } from '@/navigation/RootNavigator';
import type { Member } from '@/types/database';
import { trackEvent } from '@/services/analytics';
import { CURRENT_YEAR } from '@/config/carForm';
import { buildTimeline, isFeatured, storyHeadline, storyPeople } from '@/utils/storyTimeline';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';

// Composite: Storybook's own stack plus the root stack, where AddCar lives.
type StoryNav = CompositeNavigationProp<
  NativeStackNavigationProp<StoryStackParamList, 'Storybook'>,
  NativeStackNavigationProp<RootStackParamList>
>;

/**
 * Our Story — v2 slice 4 (mockup `hf-story`): a vertical timeline of the
 * family's cars by decade, oldest at the top, with a chip per person to
 * filter, and the keepsake tile at the END of the timeline.
 *
 * Replaces the old "Arrange by" card feed with the keepsake card on top.
 */
export default function StorybookScreen() {
  const navigation = useNavigation<StoryNav>();
  // Context, not useFamily(): useFamily fetches from Supabase on every
  // mount (slice 1 finding). RootNavigator already holds the family.
  const family = useCurrentFamily();
  const { cars, loading, refresh: refreshCars } = useAllFamilyCars(family?.id);
  const [personId, setPersonId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Tapping the Our Story tab while already on it scrolls back to the top.
  // (Cast: React Navigation 6's type predates React 19's nullable refs.)
  useScrollToTop(scrollRef as unknown as Parameters<typeof useScrollToTop>[0]);

  React.useEffect(() => {
    if (family?.id) void trackEvent('storybook_opened', {}, family.id);
  }, [family?.id]);

  useFocusEffect(
    React.useCallback(() => {
      void refreshCars();
    }, [refreshCars]),
  );

  const people = useMemo(() => storyPeople(cars), [cars]);
  // If the chosen person no longer has a car (deleted elsewhere), fall
  // back to Everyone instead of showing an empty timeline.
  const activePerson = personId && people.some((p) => p.id === personId) ? personId : null;
  const sections = useMemo(() => buildTimeline(cars, activePerson), [cars, activePerson]);

  /** The story list only knows each car's owner by id and name, so build
   * the minimal Member the car screens need to open. */
  const memberFor = (car: FamilyCar): Member => ({
    id: car.member_id,
    family_id: family?.id ?? '',
    display_name: car.member_display_name,
    relationship: null,
    avatar_url: null,
    user_id: null,
    parent_member_id: null,
    parent_link_confidence: null,
    parent_link_confirmed: false,
    created_at: car.created_at,
  });
  const openCar = (car: FamilyCar) => navigation.navigate('MemberCarousel', { member: memberFor(car), carId: car.id });
  const editCar = (car: FamilyCar) => navigation.navigate('AddCar', { member: memberFor(car), car });
  const openKeepsake = () => {
    void trackEvent('print_preview_opened', {}, family?.id);
    navigation.navigate('PrintPreview');
  };

  // Root cause of the old screen losing your place: useAllFamilyCars sets
  // `loading` on EVERY refresh (and we refresh on every focus), and the
  // screen blanked on it — so coming back from a car scrolled you to the
  // top. Only the very first load shows the spinner now (slice 3 lesson).
  if (loading && cars.length === 0) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }

  const hasCars = cars.length > 0;

  return (
    <SafeAreaView style={styles.safe}>
      {/* Fixed above the timeline: title, avatar, person chips. */}
      <View style={styles.topBar}>
        <View style={styles.titleRow}>
          <View style={styles.titleText}>
            <Text style={styles.eyebrow}>OUR STORY</Text>
            <Text style={styles.headline} accessibilityRole="header" numberOfLines={2}>
              {hasCars ? storyHeadline(cars, CURRENT_YEAR) : 'Your family’s story'}
            </Text>
          </View>
          <HeaderAvatar />
        </View>
      </View>

      {/* One person = nothing to filter, so no chips. */}
      {people.length > 1 ? (
        <View style={styles.chipsFrame}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {[{ id: null as string | null, name: 'Everyone' }, ...people].map((p) => {
              const on = activePerson === p.id;
              return (
                <Pressable
                  key={p.id ?? 'everyone'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={p.id ? `Show only ${p.name}'s cars` : "Show everyone's cars"}
                  onPress={() => {
                    setPersonId(p.id);
                    scrollRef.current?.scrollTo({ y: 0, animated: false });
                  }}
                  hitSlop={{ top: 4, bottom: 4 }}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>{p.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.content}>
        {hasCars ? (
          <View style={styles.timeline}>
            {/* The rail: one line through the centre of every decade dot,
                drawn behind everything (first child). */}
            <View style={styles.rail} pointerEvents="none" />
            {sections.map((section) => (
              <React.Fragment key={section.key}>
                <DecadeHeader section={section} />
                {section.cars.map((car) =>
                  isFeatured(car) ? (
                    <FeaturedCarCard key={car.id} car={car} onOpen={() => openCar(car)} onEdit={() => editCar(car)} />
                  ) : (
                    <CompactCarRow key={car.id} car={car} onOpen={() => openCar(car)} onEdit={() => editCar(car)} />
                  ),
                )}
              </React.Fragment>
            ))}
            <KeepsakeTile onPress={openKeepsake} />
          </View>
        ) : (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="book-open-blank-variant" size={40} color={colors.accent} />
            <Text style={styles.emptyTitle}>Your story starts with one car</Text>
            <Text style={styles.emptyText}>Add a car and a line or two about it. It will appear here on your family’s timeline, ready to share and print.</Text>
            <Pressable accessibilityRole="button" style={styles.emptyButton} onPress={() => navigation.navigate('AddCar')}>
              <Text style={styles.emptyButtonText}>Add a car</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const COLUMN = { width: '100%', maxWidth: 560, alignSelf: 'center' } as const;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  topBar: { ...COLUMN, paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  titleText: { flex: 1, minWidth: 0 },
  eyebrow: { fontSize: font.tiny, fontWeight: '700', color: colors.accent, letterSpacing: 0.7 },
  headline: { fontFamily: font.brandFamily, fontSize: 26, lineHeight: 30, color: colors.primaryDark },

  // paddingBottom: a strip of paper between the chips and the place the
  // timeline is clipped while scrolling. paddingTop 6 + the top bar's 8
  // = the mockup's 14pt gap. Before: (flush, cards looked like they
  // were sliding under the chips — seen in the 320pt screenshots).
  chipsFrame: { ...COLUMN, paddingTop: 6, paddingBottom: space.sm },
  chips: { paddingHorizontal: space.xl, gap: space.sm },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 200,
  },
  chipOn: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  chipText: { fontSize: font.small, color: colors.text },
  chipTextOn: { color: colors.white, fontWeight: '700' },

  scroll: { flex: 1 },
  content: { ...COLUMN, paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.xxl * 2 },
  timeline: { gap: space.md },
  rail: { position: 'absolute', left: DOT / 2 - 1, top: DOT / 2, bottom: 0, width: 2, backgroundColor: colors.paperLine },

  empty: { backgroundColor: colors.accentSoft, borderRadius: radius.lg, padding: space.xl, alignItems: 'flex-start' },
  emptyTitle: { color: colors.ink, fontSize: font.title, fontWeight: '800', marginTop: space.sm },
  emptyText: { color: colors.text, fontSize: font.label, marginTop: space.xs, lineHeight: 20 },
  emptyButton: {
    minHeight: MIN_TAP + 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    marginTop: space.md,
    alignSelf: 'stretch',
  },
  emptyButtonText: { color: colors.white, fontWeight: '700', fontSize: font.label },
});
