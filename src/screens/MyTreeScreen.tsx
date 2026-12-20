import React, { useMemo, useState } from 'react';
import { View, FlatList, StyleSheet, Text, ActivityIndicator, SafeAreaView, Pressable, TextInput, Modal, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Clipboard from 'expo-clipboard';

import { useFamilyStore } from '@/state/FamilyProvider';
import { useMembers } from '@/hooks/useMembers';
import { useAllFamilyCars } from '@/hooks/useAllFamilyCars';
import MemberTile from '@/components/MemberTile';
import MemberEditModal from '@/components/MemberEditModal';
import AddFamilyMemberModal from '@/components/AddFamilyMemberModal';
import AppLogoHeader from '@/components/AppLogoHeader';
import HeaderAvatar from '@/components/HeaderAvatar';
import CollectionCarRow from '@/components/CollectionCarRow';
import FamilyTreeCanvas, { THUMBS_SHOWN, type MemberCarSummary } from '@/components/FamilyTreeCanvas';
import { layoutFamilyTree, splitPlacedMembers } from '@/utils/familyTreeLayout';
import { findAnchor } from '@/utils/onboarding';
import NotOnTreeShelf from '@/components/tree/NotOnTreeShelf';
import PlaceMemberSheet from '@/components/tree/PlaceMemberSheet';
import ConfirmModal from '@/components/ConfirmModal';
import type { TreeStackParamList, RootStackParamList } from '@/navigation/RootNavigator';
import type { CarStatus, Member } from '@/types/database';
import { CARS_COLLECTION_CONFIG } from '@/config/collectionTypes';
import { trackEvent } from '@/services/analytics';
import { fetchCurrentInviteToken } from '@/services/familyInvite';
import { buildInviteUrl, shareInvite } from '@/utils/inviteLink';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';
import { describeError } from '@/utils/describeError';

// ReorderCars lives on the root stack, one level above this screen's own
// TreeStack — composing both param lists lets navigation.navigate(...)
// reach it with full type-checking, matching how it actually resolves at
// runtime (React Navigation bubbles unresolved route names upward).
type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<TreeStackParamList, 'TreeHome'>,
  NativeStackNavigationProp<RootStackParamList>
>;


export default function MyTreeScreen() {
  const navigation = useNavigation<Nav>();
  // Shared family store (slice 7): a rename in Settings or a new invite
  // link shows here at once, and "Reset invite link" here reaches every
  // other screen (it used to update only this screen's own copy).
  const { family, currentMember, rotateInvite, syncInviteToken } = useFamilyStore();
  const { members, loading, addMemberWithInference, addChildMember, updateMember, placeMember } = useMembers(family?.id);
  // v2 slice 3: the tree canvas is the default view (approved design);
  // "Members" is the old card grid + all-cars list, one tap away.
  const [view, setView] = useState<'tree' | 'members'>('tree');
  // On a 320pt phone the tree card is only ~350pt tall; the full banner
  // (ghost circles + 2-line text) wrapped to ~110pt and hid the children
  // row. Narrow screens get a one-line banner instead.
  const narrow = useWindowDimensions().width < 360;
  const [addChildFor, setAddChildFor] = useState<Member | null>(null);
  // Tree round 4: the person whose "Where does {name} fit?" sheet is open.
  const [placing, setPlacing] = useState<Member | null>(null);
  const [savingChild, setSavingChild] = useState(false);
  const { cars: allCars, refresh: refreshCars } = useAllFamilyCars(family?.id);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [statusFilter, setStatusFilter] = useState<CarStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [savingNewMember, setSavingNewMember] = useState(false);
  // Errors render ON SCREEN rather than through Alert.alert(): an Alert
  // shows nothing at all on React Native Web, so a failure there used to
  // be completely invisible.
  const [screenError, setScreenError] = useState<string | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      void refreshCars();
    }, [refreshCars]),
  );

  const filteredCars = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allCars.filter((car) => {
      const matchesStatus = statusFilter === 'all' || car.status === statusFilter;
      const matchesSearch =
        !query ||
        `${car.year} ${car.make} ${car.model} ${car.nickname ?? ''} ${car.member_display_name}`
          .toLowerCase()
          .includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [allCars, search, statusFilter]);

  const carsByMember = (memberId: string) => allCars.filter((c) => c.member_id === memberId);

  // Per person: car count, newest car colour, and their first few cars
  // (in THEIR chosen order, same as their car pages) as small pictures —
  // Malcolm, 2026-11-29: the tree should show the actual cars.
  const carSummary = useMemo(() => {
    const byMember = new Map<string, typeof allCars>();
    for (const car of allCars) {
      const list = byMember.get(car.member_id) ?? [];
      list.push(car);
      byMember.set(car.member_id, list);
    }
    const map = new Map<string, MemberCarSummary>();
    byMember.forEach((cars, memberId) => {
      const ordered = [...cars].sort((a, b) => a.order_index - b.order_index);
      map.set(memberId, {
        count: cars.length,
        // allCars arrives oldest-first, so the last one is the newest.
        color: cars[cars.length - 1]?.color ?? null,
        thumbs: ordered.slice(0, THUMBS_SHOWN).map((car) => ({
          id: car.id,
          uri: car.photos[0]?.url ?? car.photo_url ?? null,
          color: car.color,
        })),
      });
    });
    return map;
  }, [allCars]);
  // Car counts make nodes with many cars taller (photos wrap).
  const carCounts = useMemo(() => new Map([...carSummary].map(([id, sum]) => [id, sum.count])), [carSummary]);
  const summaryOf = (memberId: string): MemberCarSummary => carSummary.get(memberId) ?? { count: 0, color: null, thumbs: [] };

  // Relationship words were typed by the family's creator, so the tree is
  // drawn from their point of view. Same rule as onboarding (findAnchor):
  // the creator's row, else the first member.
  const anchor = useMemo(() => findAnchor(members, family?.created_by) ?? null, [members, family?.created_by]);
  const anchorId = anchor?.id ?? null;
  // Tree round 4: people the layout can't place (no parent link, no known
  // relationship word, nobody linked under them) go on the "Not on the
  // tree yet" shelf instead of a row of loose names beside the creator.
  const { placed, unplaced } = useMemo(() => splitPlacedMembers(members, anchorId), [members, anchorId]);
  const treeLayout = useMemo(
    () =>
      layoutFamilyTree({
        members: placed,
        anchorId,
        addChildForId: currentMember?.id ?? null,
        focusMemberId: currentMember?.id ?? null,
        carCounts,
      }),
    [placed, anchorId, currentMember?.id, carCounts],
  );

  // v2: Add Car is a root-level modal (also opened by the centre ＋),
  // no longer a tab. With no member it defaults to yourself.
  const goToAddCar = () => navigation.navigate('AddCar');

  const openInvite = () => {
    if (!family?.invite_token) {
      setScreenError('Your family invite is not ready yet. Close and reopen the app, then try again.');
      return;
    }
    setInviteNotice(null);
    setInviteOpen(true);
    // Someone may have reset the link on ANOTHER phone. Read the live
    // token in the background; if it changed, the store (and this sheet)
    // update. A failure keeps the link we have — never blocks the sheet.
    const familyId = family.id;
    void fetchCurrentInviteToken(familyId)
      .then((token) => syncInviteToken(familyId, token))
      .catch(() => undefined);
    // Analytics must never block or break the invite itself.
    void trackEvent('invite_opened', {}, family.id).catch(() => undefined);
    if (allCars.some((car) => car.photo_url || car.memories)) {
      void trackEvent('activation_completed', {}, family.id).catch(() => undefined);
    }
  };

  const handleShareInvite = async () => {
    if (!family?.invite_token) return;
    try {
      const result = await shareInvite(family.invite_token);
      if (result === 'copied') setInviteNotice('Invite link copied — paste it into a text or email.');
    } catch (err) {
      setInviteNotice(`Couldn’t share the invite: ${describeError(err)}`);
    }
  };

  const handleCopyInvite = async () => {
    if (!family?.invite_token) return;
    try {
      await Clipboard.setStringAsync(buildInviteUrl(family.invite_token));
      setInviteNotice('Invite link copied — paste it into a text or email.');
    } catch (err) {
      setInviteNotice(`Couldn’t copy the link: ${describeError(err)}`);
    }
  };

  const confirmRotateInvite = async () => {
    if (!family) return;
    setRotating(true);
    setRotateError(null);
    try {
      await rotateInvite(family.id);
      setRotateConfirmOpen(false);
      setInviteNotice('Done — the old link no longer works. Share the new one below.');
    } catch (err) {
      setRotateError(describeError(err));
    } finally {
      setRotating(false);
    }
  };

  const handleSaveMember = async (displayName: string, avatarUri: string | null) => {
    if (!editingMember) return;
    setSavingMember(true);
    try {
      await updateMember(editingMember.id, displayName, avatarUri);
      setEditingMember(null);
    } catch (err) {
      setEditingMember(null);
      setScreenError(`Couldn’t save that family member: ${describeError(err)}`);
    } finally {
      setSavingMember(false);
    }
  };

  const handleAddMember = async (displayName: string, relationship: string) => {
    if (!family || !currentMember) return;
    setSavingNewMember(true);
    try {
      await addMemberWithInference({
        displayName,
        relationshipLabel: relationship,
        enteredByMemberId: currentMember.id,
      });
      setAddMemberOpen(false);
    } catch (err) {
      setAddMemberOpen(false);
      setScreenError(`Couldn’t add that family member: ${describeError(err)}`);
    } finally {
      setSavingNewMember(false);
    }
  };

  const handleAddChild = async (displayName: string, relationship: string) => {
    if (!addChildFor) return;
    setSavingChild(true);
    try {
      await addChildMember({ displayName, relationshipLabel: relationship, parentMemberId: addChildFor.id });
      setAddChildFor(null);
    } catch (err) {
      setAddChildFor(null);
      setScreenError(`Couldn’t add that family member: ${describeError(err)}`);
    } finally {
      setSavingChild(false);
    }
  };

  // Only the FIRST load blanks the screen. useMembers sets `loading` on
  // every refresh too (e.g. after adding someone); blanking then would
  // unmount the tree and throw away the user's zoom and scroll position.
  if (loading && members.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const peopleLabel = `${members.length} ${members.length === 1 ? 'person' : 'people'}`;
  const carCountLabel = `${allCars.length} ${allCars.length === 1 ? 'car' : 'cars'}`;
  const sinceYear = allCars.length ? Math.min(...allCars.map((c) => c.year).filter((y) => Number.isFinite(y))) : null;
  const countsText = [peopleLabel, carCountLabel, sinceYear ? `since ${sinceYear}` : null].filter(Boolean).join(' · ');

  // Relatives on the tree who have not opened an invite yet (no sign-in
  // attached to their row). Drives the banner on the canvas.
  const notJoined = members.filter((m) => !m.user_id && m.id !== currentMember?.id).length;

  // Fixed above both views: identity, any error, and the Tree/Members switch.
  const topBar = (
    <View style={styles.topBar}>
      {/* Identity strip: a small logo beside the family name, so the
          first screenful belongs to the family rather than to a 250px
          banner. */}
      <View style={styles.identityRow}>
        <AppLogoHeader small />
        <View style={styles.identityText}>
          <Text style={styles.familyName} numberOfLines={2} accessibilityRole="header">{family?.name}</Text>
          <Text style={styles.counts} numberOfLines={1}>{countsText}</Text>
        </View>
        {/* v2: your avatar opens Settings (was a gear icon). */}
        <HeaderAvatar />
      </View>

      {screenError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorText}>{screenError}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={10} onPress={() => setScreenError(null)}>
            <MaterialCommunityIcons name="close" size={18} color={colors.danger} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.segment} accessibilityRole="tablist">
        {(['tree', 'members'] as const).map((value) => {
          const on = view === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setView(value)}
              style={[styles.segmentButton, on && styles.segmentButtonOn]}
            >
              <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{value === 'tree' ? 'Tree' : 'Members'}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // Pinned to the bottom of the tree card (mockup: navy card, gold button).
  const treeBanner =
    allCars.length === 0 ? (
      <View style={[styles.banner, narrow && styles.bannerNarrow]}>
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>Start with one car</Text>
          {narrow ? null : <Text style={styles.bannerBody}>Your first car, the family wagon — add one and the tree starts to grow.</Text>}
        </View>
        <Pressable accessibilityRole="button" style={styles.bannerButton} onPress={goToAddCar}>
          <Text style={styles.bannerButtonText}>Add car</Text>
        </Pressable>
      </View>
    ) : (
      <View style={[styles.banner, narrow && styles.bannerNarrow]}>
        {notJoined > 0 && !narrow ? (
          <View style={styles.ghosts} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <View style={styles.ghost} />
            {notJoined > 1 ? <View style={[styles.ghost, styles.ghostOverlap]} /> : null}
          </View>
        ) : null}
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>
            {/* Short enough for 2 lines max at 320pt next to the button. */}
            {notJoined > 0 ? `${notJoined} ${notJoined === 1 ? 'hasn’t' : 'haven’t'} joined yet` : 'Invite more family'}
          </Text>
          {narrow ? null : (
            <Text style={styles.bannerBody}>
              {notJoined > 0 ? 'Send a link so they can add their own cars' : 'Anyone with the link can add their cars'}
            </Text>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Invite family" style={styles.bannerButton} onPress={openInvite}>
          <Text style={styles.bannerButtonText}>Invite</Text>
        </Pressable>
      </View>
    );

  const header = (
    <View>
      {/* One primary action (invite — the growth loop) and one secondary. */}
      <View style={styles.actionRow}>
        <Pressable accessibilityRole="button" style={[styles.actionButton, styles.actionPrimary]} onPress={openInvite}>
          <MaterialCommunityIcons name="account-multiple-plus" size={18} color={colors.white} />
          <Text style={styles.actionPrimaryText} numberOfLines={1}>Invite family</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={[styles.actionButton, styles.actionSecondary]} onPress={() => setAddMemberOpen(true)}>
          <MaterialCommunityIcons name="plus" size={18} color={colors.primary} />
          <Text style={styles.actionSecondaryText} numberOfLines={1}>Add member</Text>
        </Pressable>
      </View>

      {allCars.length === 0 ? (
        <View style={styles.firstCarCard}>
          <Text style={styles.firstCarTitle}>Start with one car</Text>
          <Text style={styles.firstCarBody}>
            Your first car, the family wagon, the one that got away — add it and the tree starts to grow.
          </Text>
          <Pressable accessibilityRole="button" style={styles.firstCarButton} onPress={goToAddCar}>
            <Text style={styles.actionPrimaryText}>Add your first car</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.sectionTitle} accessibilityRole="header">Family</Text>
    </View>
  );

  const footer =
    allCars.length > 0 ? (
      <View style={styles.collectionSection}>
        <Text style={styles.sectionTitle} accessibilityRole="header">All cars</Text>
        <View style={styles.filterRow}>
          {CARS_COLLECTION_CONFIG.filters.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: statusFilter === value }}
              onPress={() => setStatusFilter(value)}
              hitSlop={6}
              style={[styles.filterButton, statusFilter === value && styles.filterButtonActive]}
            >
              <Text style={[styles.filterText, statusFilter === value && styles.filterTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {allCars.length >= 8 && (
          <TextInput
            accessibilityLabel="Search cars or people"
            value={search}
            onChangeText={setSearch}
            placeholder="Search cars or people"
            placeholderTextColor={colors.placeholder}
            style={styles.searchInput}
          />
        )}
        {filteredCars.length === 0 ? (
          <Text style={styles.emptyCollection}>No cars match this filter.</Text>
        ) : (
          <View style={styles.collectionGrid}>
            {filteredCars.map((car) => {
              const member = members.find((item) => item.id === car.member_id);
              return (
                <Pressable
                  key={car.id}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${car.year} ${car.make} ${car.model} for ${car.member_display_name}`}
                  onPress={() => member && navigation.navigate('MemberCarousel', { member })}
                >
                  <CollectionCarRow car={car} memberName={car.member_display_name} />
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    ) : undefined;

  return (
    <SafeAreaView style={styles.safe}>
      {topBar}
      {view === 'tree' ? (
        <View style={styles.canvasWrap}>
          <NotOnTreeShelf people={unplaced} currentMemberId={currentMember?.id ?? null} onPick={setPlacing} />
          <FamilyTreeCanvas
            layout={treeLayout}
            members={members}
            summaryOf={summaryOf}
            currentMemberId={currentMember?.id ?? null}
            onOpenMember={(member) => navigation.navigate('MemberCarousel', { member })}
            onEditMember={setEditingMember}
            onAddChild={(parentId) => setAddChildFor(members.find((m) => m.id === parentId) ?? null)}
            overlay={treeBanner}
            overlaySpace={narrow ? 76 : 104}
          />
        </View>
      ) : (
      <FlatList
        style={styles.listFrame}
        data={members}
        keyExtractor={(m) => m.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={({ item }) => (
          <MemberTile
            member={item}
            cars={carsByMember(item.id)}
            onPress={() => navigation.navigate('MemberCarousel', { member: item })}
            onEdit={() => setEditingMember(item)}
          />
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>No family members yet — tap “Add member” above to add someone.</Text>
        }
      />
      )}

      <PlaceMemberSheet
        person={placing}
        placed={placed}
        anchor={anchor}
        currentMemberId={currentMember?.id ?? null}
        onClose={() => setPlacing(null)}
        onSave={(memberId, choice) => placeMember(memberId, choice, anchorId)}
        onOpenCars={(member) => {
          setPlacing(null);
          navigation.navigate('MemberCarousel', { member });
        }}
      />
      <MemberEditModal
        member={editingMember}
        onClose={() => setEditingMember(null)}
        onSave={handleSaveMember}
        saving={savingMember}
      />
      <AddFamilyMemberModal
        visible={addMemberOpen}
        saving={savingNewMember}
        onClose={() => setAddMemberOpen(false)}
        onSave={handleAddMember}
      />
      <AddFamilyMemberModal
        visible={!!addChildFor}
        saving={savingChild}
        title={addChildFor ? `Add ${addChildFor.display_name}’s child` : 'Add a child'}
        subtitle={addChildFor ? `They’ll appear under ${addChildFor.display_name} on the tree.` : undefined}
        onClose={() => setAddChildFor(null)}
        onSave={(name, relationship) => void handleAddChild(name, relationship)}
      />

      <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.inviteCard} accessibilityViewIsModal>
            <Text style={styles.inviteTitle} accessibilityRole="header">Invite your family</Text>
            <Text style={styles.inviteBody}>
              Send this link to a relative. Opening it lets them join and add the cars they’ve owned. Your family stays private — only people you invite can see it.
            </Text>

            <Pressable accessibilityRole="button" style={styles.invitePrimary} onPress={() => void handleShareInvite()}>
              <MaterialCommunityIcons name="share-variant" size={18} color={colors.white} />
              <Text style={styles.actionPrimaryText}>Share invite link</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.inviteSecondary} onPress={() => void handleCopyInvite()}>
              <MaterialCommunityIcons name="content-copy" size={16} color={colors.primary} />
              <Text style={styles.actionSecondaryText}>Copy link</Text>
            </Pressable>

            {inviteNotice ? <Text style={styles.inviteNotice} accessibilityRole="alert">{inviteNotice}</Text> : null}

            {/* The raw token is a 48-character string nobody should have
                to type, so it is a small fallback rather than the
                headline. It stays selectable for copy/paste. */}
            <Text style={styles.inviteCodeLabel}>Or paste this invite code on the “Join a family” screen</Text>
            <Text style={styles.inviteCode} selectable>{family?.invite_token}</Text>

            <Pressable
              accessibilityRole="button"
              style={styles.rotateInviteButton}
              onPress={() => {
                setRotateError(null);
                setRotateConfirmOpen(true);
              }}
            >
              <Text style={styles.rotateInviteText}>Reset invite link</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.closeInviteButton} onPress={() => setInviteOpen(false)}>
              <Text style={styles.cancelInviteText}>Close</Text>
            </Pressable>
          </View>
        </View>

        {/* Rendered INSIDE the invite modal so it stacks above it on iOS,
            where two sibling modals cannot be shown at the same time. */}
        <ConfirmModal
          visible={rotateConfirmOpen}
          title="Reset the invite link?"
          body="Anyone holding the old link or code will no longer be able to join with it. People who already joined are not affected. This can’t be undone."
          confirmLabel="Reset link"
          destructive
          busy={rotating}
          error={rotateError}
          onConfirm={() => void confirmRotateInvite()}
          onCancel={() => setRotateConfirmOpen(false)}
        />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  safe: { flex: 1, backgroundColor: colors.background },
  // maxWidth keeps the layout phone-shaped on desktop web / tablets.
  listFrame: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  list: { padding: space.lg, paddingTop: space.md, paddingBottom: space.xxl },
  topBar: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: space.lg, paddingTop: space.lg },
  segment: { flexDirection: 'row', backgroundColor: colors.paperDeep, borderRadius: 14, padding: 4 },
  segmentButton: { flex: 1, minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentButtonOn: {
    backgroundColor: colors.surface,
    shadowColor: colors.ink,
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: font.label, fontWeight: '600', color: colors.muted },
  segmentTextOn: { fontWeight: '700', color: colors.ink },
  canvasWrap: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', padding: space.lg, paddingTop: space.md, paddingBottom: space.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.primaryDark,
    borderRadius: 18,
    padding: 14,
  },
  bannerNarrow: { paddingVertical: 6, paddingLeft: 14, paddingRight: 6 },
  ghosts: { flexDirection: 'row' },
  ghost: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderStyle: 'dashed', borderColor: '#93C5FD' },
  ghostOverlap: { marginLeft: -8 },
  bannerText: { flex: 1 },
  bannerTitle: { color: colors.white, fontWeight: '700', fontSize: font.label },
  // #BFDBFE on navy #1E3A8A = 7.4:1.
  bannerBody: { color: '#BFDBFE', fontSize: font.tiny, marginTop: 2, lineHeight: 16 },
  bannerButton: {
    minHeight: MIN_TAP,
    paddingHorizontal: space.lg,
    borderRadius: 22,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // #451A03 on gold = 8.9:1.
  bannerButtonText: { color: '#451A03', fontWeight: '800', fontSize: font.label },
  row: { justifyContent: 'space-between' },

  identityRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  identityText: { flex: 1 },
  familyName: { fontFamily: font.brandFamily, fontSize: font.display, color: colors.ink },
  counts: { color: colors.muted, fontSize: font.small, fontWeight: '600', marginTop: 2 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.lg,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: font.small, lineHeight: 19 },

  actionRow: { flexDirection: 'row', gap: space.md, marginBottom: space.xl },
  actionButton: {
    flex: 1,
    minHeight: MIN_TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    borderRadius: radius.md,
    // Kept tight so both labels stay on one line on a 320pt-wide phone.
    paddingHorizontal: space.sm,
  },
  actionPrimary: { backgroundColor: colors.primary },
  actionPrimaryText: { color: colors.white, fontWeight: '700', fontSize: font.label },
  actionSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  actionSecondaryText: { color: colors.primary, fontWeight: '700', fontSize: font.label },

  firstCarCard: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.xl,
  },
  firstCarTitle: { fontSize: font.heading, fontWeight: '800', color: colors.ink },
  firstCarBody: { fontSize: font.label, color: colors.text, lineHeight: 20, marginTop: space.xs },
  firstCarButton: {
    minHeight: MIN_TAP,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.md,
  },

  sectionTitle: { fontSize: font.heading, fontWeight: '800', color: colors.ink, marginBottom: space.md },

  collectionSection: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.xl, marginTop: space.sm },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  filterButton: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
  },
  filterButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { color: colors.text, fontSize: font.small, fontWeight: '600' },
  filterTextActive: { color: colors.white },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: space.md,
    marginTop: space.md,
    backgroundColor: colors.surface,
    fontSize: font.body,
    color: colors.ink,
  },
  emptyCollection: { color: colors.muted, paddingVertical: space.lg },
  collectionGrid: { gap: space.md, marginTop: space.md },
  empty: { textAlign: 'center', color: colors.muted, marginTop: space.xl, marginBottom: space.xl },

  modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: space.xl },
  inviteCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.xl, width: '100%', maxWidth: 420 },
  inviteTitle: { fontSize: font.title, fontWeight: '800', color: colors.ink },
  inviteBody: { color: colors.text, fontSize: font.label, lineHeight: 20, marginTop: space.sm },
  invitePrimary: {
    minHeight: MIN_TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    marginTop: space.xl,
  },
  inviteSecondary: {
    minHeight: MIN_TAP,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    marginTop: space.sm,
  },
  inviteNotice: { color: colors.success, fontSize: font.small, fontWeight: '600', marginTop: space.md, lineHeight: 18 },
  inviteCodeLabel: { color: colors.muted, fontSize: font.tiny, marginTop: space.xl },
  inviteCode: {
    fontSize: font.tiny,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: space.sm,
    marginTop: space.xs,
    lineHeight: 18,
  },
  rotateInviteButton: { minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', marginTop: space.md },
  rotateInviteText: { color: colors.danger, fontWeight: '600', fontSize: font.small },
  closeInviteButton: { minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center' },
  cancelInviteText: { color: colors.muted, fontSize: font.label, fontWeight: '600' },
});
