import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  ActivityIndicator,
  Platform,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import type { RouteProp, CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { TreeStackParamList, RootStackParamList } from '@/navigation/RootNavigator';
import { useCars } from '@/hooks/useCars';
import { supabase } from '@/lib/supabase';
import CarCard from '@/components/CarCard';
import ConfirmModal from '@/components/ConfirmModal';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';
import { describeError } from '@/utils/describeError';
import { GAP, MAX_DOTS, carouselGeometry, indexForOffset, offsetForIndex } from '@/utils/carCarousel';
import type { Car, CarFact } from '@/types/database';

type Props = {
  route: RouteProp<TreeStackParamList, 'MemberCarousel'>;
  navigation: CompositeNavigationProp<
    NativeStackNavigationProp<TreeStackParamList, 'MemberCarousel'>,
    NativeStackNavigationProp<RootStackParamList>
  >;
};

export default function MemberEditScreen({ route, navigation }: Props) {
  const { member, carId } = route.params;
  const { cars, loading, deleteCar, refresh } = useCars(member.id);
  const [factsByCarId, setFactsByCarId] = useState<Record<string, CarFact | null>>({});
  const [deleteTarget, setDeleteTarget] = useState<Car | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const listRef = useRef<FlatList>(null);
  const { width: pageWidth } = useWindowDimensions();

  // Edits, deletes, and reassignments all happen on a screen pushed ON TOP
  // of this one — React Navigation keeps this screen mounted underneath
  // rather than remounting it, so its car list would otherwise go stale
  // (e.g. a car reassigned away wouldn't disappear) until refocused here.
  useFocusEffect(
    React.useCallback(() => {
      refresh();
    }, [refresh])
  );

  useEffect(() => {
    let cancelled = false;
    async function loadFacts() {
      const results: Record<string, CarFact | null> = {};
      await Promise.all(
        cars.map(async (car) => {
          const { data } = await supabase
            .from('car_facts')
            .select('*')
            .eq('make', car.make)
            .eq('model', car.model)
            .eq('year', car.year)
            .limit(1)
            .maybeSingle();
          results[car.id] = (data as CarFact) ?? null;
        })
      );
      if (!cancelled) setFactsByCarId(results);
    }
    if (cars.length > 0) loadFacts();
  }, [cars]);

  const handleEditCar = (car: Car) => {
    navigation.navigate('AddCar', { member, car });
  };

  // Alert.alert() with multiple buttons is a silent no-op on React Native
  // Web — tapping Delete called it, nothing rendered, and it looked
  // completely broken. A plain Modal works identically on web and native.
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCar(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(describeError(err));
    } finally {
      setDeleting(false);
    }
  };

  // One car: full-width page (as before). 2+ cars: narrower centred
  // card with the neighbours peeking in + dots (see utils/carCarousel).
  const geo = carouselGeometry(pageWidth, cars.length);

  const goToPage = (index: number) => {
    const clamped = Math.max(0, Math.min(index, cars.length - 1));
    listRef.current?.scrollToOffset({ offset: offsetForIndex(clamped, geo.interval), animated: true });
    setPageIndex(clamped);
  };

  // Opened from a specific car (Our Story timeline): jump to it once, the
  // first time the list has loaded. Before this, every entry point opened
  // on the person's FIRST car, so tapping their 3rd car on the timeline
  // showed a different car than the one tapped.
  const openedOnCar = useRef(false);
  useEffect(() => {
    if (openedOnCar.current || !carId || cars.length === 0) return;
    openedOnCar.current = true;
    const index = cars.findIndex((c) => c.id === carId);
    if (index > 0) {
      // Next frame: the FlatList must have laid out before it can scroll.
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset: offsetForIndex(index, geo.interval), animated: false });
        setPageIndex(index);
      });
    }
    // geo.interval only changes with the screen width; reading it here
    // must not re-run the one-time jump.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carId, cars]);

  const closeDelete = () => {
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const addCar = () => navigation.navigate('AddCar', { member });

  // Root cause of landing back on the FIRST car after Edit: this screen
  // refreshes on every focus, `useCars` sets `loading` on every refresh,
  // and the whole list was swapped for a spinner — remounting it at car 1
  // while the pill still said "2 of 3". Only the first load spins now
  // (same fix as Our Story in slice 4).
  if (loading && cars.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const hasCars = cars.length > 0;
  const hasSeveral = cars.length > 1;
  const atFirst = pageIndex === 0;
  const atLast = pageIndex >= cars.length - 1;

  return (
    <View style={styles.screen}>
      {/* Pager. Slice 3 (2026-11-29): a compact pill at the TOP of the
          page instead of a full-width bar at the bottom. Root cause of
          the 320pt squeeze: the old bar was its own ~69pt row (12pt
          padding above and below 44pt buttons, plus a border) stacked on
          top of the tab bar, so on a 568pt-tall phone the card was cut
          off above Edit/Delete. The pill is 44pt and replaces the page's
          top padding (net ~36pt instead of ~69pt), sits in the flow so
          it never covers the card (a floating version was tried and hid
          Edit/Delete), and keeps the tab bar's ＋ uncluttered. It still
          only appears with 2+ cars; the tab bar's ＋ adds cars. */}
      {hasSeveral ? (
        <View style={styles.pillDock}>
          <View style={styles.pill}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reorder cars"
              style={styles.pillButton}
              hitSlop={2}
              onPress={() => navigation.navigate('ReorderCars', { member })}
            >
              <MaterialCommunityIcons name="swap-vertical" size={20} color={colors.primary} />
            </Pressable>
            <View style={styles.pillDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous car"
              accessibilityState={{ disabled: atFirst }}
              style={[styles.pillButton, atFirst && styles.pagerArrowDisabled]}
              onPress={() => goToPage(pageIndex - 1)}
              disabled={atFirst}
            >
              <MaterialCommunityIcons name="chevron-left" size={26} color={atFirst ? colors.faint : colors.primary} />
            </Pressable>
            <Text style={styles.pagerText} accessibilityLabel={`Car ${pageIndex + 1} of ${cars.length}`}>
              {pageIndex + 1} of {cars.length}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next car"
              accessibilityState={{ disabled: atLast }}
              style={[styles.pillButton, atLast && styles.pagerArrowDisabled]}
              onPress={() => goToPage(pageIndex + 1)}
              disabled={atLast}
            >
              <MaterialCommunityIcons name="chevron-right" size={26} color={atLast ? colors.faint : colors.primary} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {hasCars ? (
        <FlatList
          ref={listRef}
          horizontal
          data={cars}
          keyExtractor={(c) => c.id}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          // One full page per car when there is one car; otherwise snap
          // to each centred card. iOS/Android snap with snapToInterval;
          // the web build uses CSS scroll-snap (react-native-web passes
          // these style keys through — it uses them for pagingEnabled).
          pagingEnabled={!geo.several}
          snapToInterval={geo.several ? geo.interval : undefined}
          decelerationRate={geo.several ? 'fast' : 'normal'}
          disableIntervalMomentum
          style={geo.several && Platform.OS === 'web' ? (webSnap as object) : undefined}
          contentContainerStyle={geo.several ? { paddingHorizontal: geo.edgePadding } : undefined}
          // onScroll (not only onMomentumScrollEnd) keeps "2 of 5" right
          // on web too, where momentum events do not fire reliably.
          onScroll={(e) => {
            const index = indexForOffset(e.nativeEvent.contentOffset.x, geo.interval, cars.length);
            if (index !== pageIndex) setPageIndex(index);
          }}
          getItemLayout={(_data, index) => ({
            length: geo.interval,
            offset: geo.edgePadding + geo.interval * index,
            index,
          })}
          renderItem={({ item, index }) => (
            // Each page scrolls vertically on its own, so a long story is
            // never cut off by the bottom bar on a small phone.
            <ScrollView
              style={[
                { width: geo.interval },
                geo.several && Platform.OS === 'web' ? (webSnapItem as object) : null,
              ]}
              contentContainerStyle={[
                styles.page,
                hasSeveral && styles.pageWithPill,
                geo.several && styles.pagePeek,
              ]}
              showsVerticalScrollIndicator={false}
            >
              <CarCard
                car={item}
                fact={factsByCarId[item.id] ?? null}
                width={geo.cardWidth}
                onEdit={() => handleEditCar(item)}
                onDelete={() => setDeleteTarget(item)}
              />
              {geo.several && cars.length <= MAX_DOTS ? <PageDots count={cars.length} active={index} /> : null}
            </ScrollView>
          )}
        />
      ) : (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="car-side" size={44} color={colors.faint} />
          <Text style={styles.emptyTitle}>No cars yet</Text>
          <Text style={styles.emptyText}>
            Add the first car {member.display_name} ever drove, or the one in the driveway today.
          </Text>
          <Pressable accessibilityRole="button" style={styles.emptyButton} onPress={addCar}>
            <MaterialCommunityIcons name="plus" size={18} color={colors.white} />
            <Text style={styles.emptyButtonText}>Add a car for {member.display_name}</Text>
          </Pressable>
        </View>
      )}

      <ConfirmModal
        visible={!!deleteTarget}
        title="Delete this car?"
        body={
          deleteTarget
            ? `${deleteTarget.year} ${deleteTarget.make} ${deleteTarget.model} will be permanently removed from ${member.display_name}’s cars, along with its story. This can’t be undone.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        busy={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={closeDelete}
      />
    </View>
  );
}

/** Web-only scroll-snap styles (not in React Native's style types). */
const webSnap = { scrollSnapType: 'x mandatory' };
const webSnapItem = { scrollSnapAlign: 'center' };

/**
 * ● ○ ○ under each card. Each page draws its own dots with its own index,
 * so they are always right for the card they sit under. Hidden from
 * screen readers — the pill above already says "Car 2 of 3".
 */
function PageDots({ count, active }: { count: number; active: number }) {
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, i === active && styles.dotActive]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  page: { alignItems: 'center', padding: space.lg, paddingBottom: space.xxl },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.sm },
  emptyTitle: { fontSize: font.title, fontWeight: '800', color: colors.ink, marginTop: space.sm },
  emptyText: { color: colors.muted, textAlign: 'center', fontSize: font.label, lineHeight: 20, maxWidth: 320 },
  emptyButton: {
    minHeight: MIN_TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    marginTop: space.lg,
  },
  emptyButtonText: { color: colors.white, fontWeight: '700', fontSize: font.label },
  // The pill above already spaces the card from the header.
  pageWithPill: { paddingTop: space.sm },
  // Peek mode: the item is card + GAP wide; GAP/2 each side, card centred.
  pagePeek: { paddingHorizontal: GAP / 2 },
  dots: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, marginTop: space.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderStrong },
  dotActive: { width: 20, backgroundColor: colors.primary },
  pillDock: { alignItems: 'center', paddingTop: space.xs },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.paperLine,
    paddingHorizontal: space.xs,
  },
  pillButton: { width: MIN_TAP, height: MIN_TAP, borderRadius: MIN_TAP / 2, alignItems: 'center', justifyContent: 'center' },
  pillDivider: { width: 1, height: 24, backgroundColor: colors.border, marginHorizontal: space.xs },
  pagerArrowDisabled: { opacity: 0.5 },
  pagerText: { color: colors.text, fontSize: font.label, fontWeight: '700', minWidth: 56, textAlign: 'center' },
});
