import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { useMembers } from '@/hooks/useMembers';
import { useCars } from '@/hooks/useCars';
import { useCarForm, type CarForm } from '@/hooks/useCarForm';
import { useAllFamilyCars, type FamilyCar } from '@/hooks/useAllFamilyCars';
import { useCurrentFamily, useCurrentMember } from '@/navigation/CurrentMemberContext';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import AppLogoHeader from '@/components/AppLogoHeader';
import ConfirmModal from '@/components/ConfirmModal';
import {
  CarPicture,
  CarPreviewCard,
  ColorSwatches,
  MemberChips,
  SectionLabel,
  StatusBadge,
  StatusChips,
  StoryFields,
  VehicleRows,
  partStyles,
} from '@/components/carForm/CarFormParts';
import { ADD_CAR_STEPS, carTitle, stepProblem, vehicleProblem, type AddCarStepIndex } from '@/config/carForm';
import { openVehicleSearch } from '@/utils/vehicleSearch';
import { shareLiveInvite } from '@/services/familyInvite';
import { useFamilyStore } from '@/state/FamilyProvider';
import FirstCarCelebration from '@/components/onboarding/FirstCarCelebration';
import type { OnboardingKind } from '@/utils/onboarding';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';
import type { Car, Member } from '@/types/database';
import { describeError } from '@/utils/describeError';

/**
 * Add Car and Edit Car (v2 slice 2, approved mockups `hf-add-car` and
 * `hf-edit-car`). ONE root-level route, `AddCar`, opened from:
 *   - the centre ＋ (params.member = the member on screen, or yourself)
 *   - a car's Edit link on a member's screen or Our Story (params.car)
 * Before slice 2 each tab stack also had its own `AddCarForMember` copy;
 * two routes for one screen is why the ＋ and the edit link behaved
 * differently (modal vs. pushed page, different titles).
 *
 * Adding → a 4-step sheet: whose/status → year/make/model/trim → photo +
 * colour → story. Editing → the same four groups on one scrolling form,
 * because someone fixing a car wants to jump straight to one field.
 */
type AddCarRoute = RouteProp<RootStackParamList, 'AddCar'>;


function formatOrdinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[value % 10] ?? 'th';
  return `${value}${suffix}`;
}

export default function AddCarScreen() {
  const navigation = useNavigation();
  const route = useRoute<AddCarRoute>();
  const family = useCurrentFamily();
  const currentMember = useCurrentMember();
  const { members, refresh: refreshMembers } = useMembers(family?.id);

  useFocusEffect(
    React.useCallback(() => {
      refreshMembers();
    }, [refreshMembers]),
  );

  const editingCar = route.params?.car ?? null;
  const form = useCarForm(editingCar, editingCar?.member_id ?? route.params?.member?.id ?? currentMember?.id, !editingCar);

  /** Every mount is a modal or pushed page, so "back" exists; the
   * fallback covers a web refresh that restored this screen alone. */
  const leave = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('MainTabs' as never);
  };

  if (!form.fields.memberId) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return editingCar ? (
    <EditCarForm form={form} car={editingCar} members={members} youId={currentMember?.id} leave={leave} />
  ) : (
    <AddCarSteps
      form={form}
      members={members}
      routeMember={route.params?.member}
      youId={currentMember?.id}
      familyId={family?.id}
      familyName={family?.name}
      onboarding={route.params?.onboarding}
      leave={leave}
    />
  );
}

/* ───────────────────────── Add: 4-step sheet ───────────────────────── */

function AddCarSteps({
  form,
  members,
  routeMember,
  youId,
  familyId,
  familyName,
  onboarding,
  leave,
}: {
  form: CarForm;
  members: Member[];
  routeMember: Member | undefined;
  youId: string | undefined;
  familyId: string | undefined;
  familyName: string | undefined;
  /** v2 slice 6: set when this sheet is onboarding's guided first car. */
  onboarding: OnboardingKind | undefined;
  leave: () => void;
}) {
  const { fields } = form;
  const { addCar } = useCars(fields.memberId);
  const { cars: familyCars } = useAllFamilyCars(familyId);
  const [step, setStep] = useState<AddCarStepIndex>(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedCar, setSavedCar] = useState<FamilyCar | null>(null);
  const [savedNumber, setSavedNumber] = useState(1);
  // The local photo the person picked, for the celebration card (the
  // saved car's photo_url is the uploaded copy; either shows the same).
  const [savedPhoto, setSavedPhoto] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Name for the title. Members may still be loading on first paint, so
  // fall back to the member passed in by the ＋ (or "you").
  const member = members.find((m) => m.id === fields.memberId) ?? (routeMember?.id === fields.memberId ? routeMember : undefined);
  const whoName = member ? (member.id === youId ? 'you' : member.display_name) : null;
  // Mockup: "Add a car for Malcolm" — the name even when it is you.
  const title = onboarding ? 'Add your first car' : member ? `Add a car for ${member.display_name}` : 'Add a car';

  const name = carTitle(fields);
  const subtitle = !fields.year ? 'Pick the year to start' : !fields.model ? 'Pick the make and model' : fields.trim ? fields.trim : step <= 1 ? 'Pick a trim to finish (optional)' : fields.color ?? 'Add a colour';

  const goTo = (s: AddCarStepIndex) => {
    setError(null);
    setStep(s);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const next = async () => {
    const problem = stepProblem(step, fields);
    if (problem) {
      setError(problem);
      return;
    }
    if (step < 3) {
      goTo((step + 1) as AddCarStepIndex);
      return;
    }
    await save();
  };

  const save = async () => {
    if (saving) return;
    const problem = vehicleProblem(fields);
    if (problem) {
      // Should not happen (step 2 gate) but never save half a car.
      goTo(1);
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const added = await addCar(form.carDetails(), fields.photoUri ?? undefined);
      setSavedNumber(familyCars.length + 1);
      setSavedPhoto((added as Car).photo_url ?? fields.photoUri ?? null);
      setSavedCar({ ...(added as Car), member_display_name: member?.display_name ?? 'Family', photos: [] });
    } catch (err) {
      setError(`Couldn’t save the car: ${describeError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  if (savedCar && onboarding) {
    return (
      <FirstCarCelebration
        car={savedCar}
        photoUri={savedPhoto}
        memberName={savedCar.member_display_name}
        carNumber={savedNumber}
        familyId={familyId}
        familyName={familyName}
        kind={onboarding}
        onDone={leave}
      />
    );
  }

  if (savedCar) {
    return (
      <SavedScreen
        car={savedCar}
        number={savedNumber}
        familyId={familyId}
        onAddAnother={() => {
          setSavedCar(null);
          form.reset();
          goTo(0);
        }}
        onDone={leave}
      />
    );
  }

  const stepMeta = ADD_CAR_STEPS[step];
  const nextMeta = step < 3 ? ADD_CAR_STEPS[step + 1] : null;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.frame}>
          {/* Sheet header (mockup): grabber, Cancel · title, 4-part progress. */}
          <View style={styles.sheetTop}>
            <View style={styles.grabber} />
            <View style={styles.headerRow}>
              <Pressable accessibilityRole="button" onPress={leave} hitSlop={8} style={styles.headerSide}>
                {/* Onboarding: leaving is skipping the first car, not cancelling. */}
                <Text style={styles.cancelText}>{onboarding ? 'Skip' : 'Cancel'}</Text>
              </Pressable>
              {/* Up to 2 lines: at 320pt "Add a car for Aunt Kate" does not fit on one. */}
              <Text style={styles.headerTitle} accessibilityRole="header" numberOfLines={2}>{title}</Text>
              <View style={styles.headerSide} />
            </View>
            <View style={styles.progress} accessibilityLabel={`Step ${step + 1} of 4`}>
              {ADD_CAR_STEPS.map((s, i) => (
                <View key={s.key} style={[styles.progressBar, i <= step && styles.progressBarOn]} />
              ))}
            </View>
            <View style={styles.stepLine}>
              <Text style={styles.stepText} numberOfLines={1}>
                Step {step + 1} of 4 · <Text style={styles.stepName}>{stepMeta.title}</Text>
              </Text>
              {nextMeta ? <Text style={styles.stepText}>Next: {nextMeta.title.toLowerCase()}</Text> : null}
            </View>
          </View>

          <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <CarPreviewCard title={name} subtitle={subtitle} status={fields.status} uri={fields.photoUri} color={fields.color} />
            <Text style={styles.stepHeading} accessibilityRole="header">{stepMeta.heading}</Text>

            {step === 0 ? (
              <View style={styles.gapLg}>
                {members.length > 1 ? (
                  <MemberChips members={members} selectedId={fields.memberId} youId={youId} onSelect={form.set.setMemberId} />
                ) : (
                  <Text style={styles.soloNote}>It goes in {whoName === 'you' || !whoName ? 'your' : `${whoName}’s`} part of the tree. Invite family later so they can add theirs.</Text>
                )}
                <View>
                  <Text style={styles.subLabel}>What is this car to {whoName === 'you' || !whoName ? 'you' : whoName}?</Text>
                  <StatusChips status={fields.status} onChange={form.set.setStatus} />
                </View>
              </View>
            ) : null}

            {step === 1 ? <VehicleRows form={form} /> : null}

            {step === 2 ? <PhotoStep form={form} onError={setError} /> : null}

            {step === 3 ? <StoryFields form={form} /> : null}
          </ScrollView>

          {/* Error sits right above the buttons, outside the scroll area:
              inside it, at 320pt the message landed below the fold and a
              blocked "Next" looked like a dead button. */}
          {error ? (
            <View style={[styles.errorBanner, styles.errorAboveFooter]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.footer}>
            {step > 0 ? (
              <Pressable accessibilityRole="button" style={styles.backButton} onPress={() => goTo((step - 1) as AddCarStepIndex)}>
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              style={[styles.nextButton, saving && styles.disabled]}
              onPress={() => void next()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.nextText}>{nextMeta ? `Next: ${nextMeta.title.toLowerCase()}` : 'Save car'}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PhotoStep({ form, onError }: { form: CarForm; onError: (m: string | null) => void }) {
  const { fields } = form;
  const pick = async () => onError(await form.actions.pickPhoto());

  // No phone photo on hand? Google Images for this exact car, so the
  // person can save a picture and add it here. Deliberately not a paid
  // stock-photo API (pricing decision pending).
  const findOnline = async () => {
    const q = encodeURIComponent([fields.year, fields.make, fields.model, fields.color, fields.trim].filter(Boolean).join(' ') || 'car');
    const url = `https://www.google.com/search?tbm=isch&q=${q}`;
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
      else await Linking.openURL(url);
    } catch (err) {
      onError(`Couldn’t open image search: ${describeError(err)}`);
    }
  };

  return (
    <View style={styles.gapLg}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={fields.photoUri ? 'Change photo' : 'Add a photo'}
        onPress={() => void pick()}
        style={[styles.photoBox, !fields.photoUri && styles.photoBoxEmpty]}
      >
        {fields.photoUri ? (
          <>
            <CarPicture uri={fields.photoUri} color={fields.color} iconSize={80} />
            <View style={styles.changePhoto}>
              <MaterialCommunityIcons name="camera" size={16} color={colors.white} />
              <Text style={styles.changePhotoText}>Change photo</Text>
            </View>
          </>
        ) : (
          <>
            <MaterialCommunityIcons name="image-plus" size={34} color={colors.primary} />
            <Text style={styles.photoEmptyText}>Add a photo</Text>
            <Text style={styles.photoEmptyHint}>Optional — you can add one later</Text>
          </>
        )}
      </Pressable>
      <Pressable accessibilityRole="link" style={styles.findLink} onPress={() => void findOnline()}>
        <MaterialCommunityIcons name="magnify" size={16} color={colors.accent} />
        <Text style={styles.findText}>No photo? Find one online</Text>
      </Pressable>
      <View>
        <Text style={styles.subLabel}>Colour{fields.color ? ` — ${fields.color}` : ''}</Text>
        <ColorSwatches color={fields.color} onChange={form.set.setColor} />
      </View>
    </View>
  );
}

function SavedScreen({ car, number, familyId, onAddAnother, onDone }: { car: FamilyCar; number: number; familyId: string | undefined; onAddAnother: () => void; onDone: () => void }) {
  const [notice, setNotice] = useState<string | null>(null);
  const { syncInviteToken } = useFamilyStore();
  // Share the LIVE token (read on tap): the link may have been reset on
  // another phone. What is read also updates the shared store (slice 7).
  // History: slice 6 added this when the app kept separate family copies
  // (UI notes rows 26 and 34).
  const invite = async () => {
    if (!familyId) {
      setNotice('Your family invite is not ready yet — try again from the Family Tree tab.');
      return;
    }
    try {
      const result = await shareLiveInvite(familyId, 'car_saved', syncInviteToken);
      if (result === 'copied') setNotice('Invite link copied — paste it into a text or email.');
    } catch (err) {
      setNotice(`Couldn’t share the invite: ${describeError(err)}`);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.successInner}>
        <AppLogoHeader compact />
        <Text style={styles.successTitle} accessibilityRole="header">Your family’s {formatOrdinal(number)} car has a home.</Text>
        <Text style={styles.successCar}>{car.year} {car.make} {car.model}</Text>
        <Text style={styles.successDriver}>Connected to {car.member_display_name}</Text>
        {/* Inviting family grows the tree, so it is the one filled button;
            the for-sale search is an outbound link and sits last. */}
        <Pressable accessibilityRole="button" style={styles.wideButton} onPress={() => void invite()}>
          <MaterialCommunityIcons name="account-multiple-plus" size={18} color={colors.white} />
          <Text style={styles.nextText}>Invite family to add theirs</Text>
        </Pressable>
        {notice ? <Text style={styles.notice} accessibilityRole="alert">{notice}</Text> : null}
        <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={onAddAnother}>
          <Text style={styles.outlineText}>Add another car</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.textButton} onPress={onDone}>
          <Text style={styles.textButtonLabel}>Done</Text>
        </Pressable>
        <Pressable accessibilityRole="link" style={styles.textButton} onPress={() => void openVehicleSearch(car.make, car.model, car.year, car.trim, car.color)}>
          <Text style={styles.saleLink}>Miss it? See ones like it for sale</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/* ───────────────────────── Edit: one scrolling form ───────────────────────── */

function EditCarForm({ form, car, members, youId, leave }: { form: CarForm; car: Car; members: Member[]; youId: string | undefined; leave: () => void }) {
  const { fields } = form;
  // Writes go through the car's ORIGINAL owner's hook; a driver change
  // is sent as member_id in the same update.
  const { updateCar, deleteCar } = useCars(car.member_id);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const photo = fields.photoUri ?? car.photo_url ?? null;
  const carName = useMemo(() => `${car.year} ${car.make} ${car.model}`, [car]);

  const showError = (m: string | null) => {
    setError(m);
    if (m) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const save = async () => {
    if (saving) return;
    const problem = vehicleProblem(fields);
    if (problem) {
      showError(problem);
      return;
    }
    setSaving(true);
    showError(null);
    try {
      const reassigned = fields.memberId && fields.memberId !== car.member_id;
      await updateCar(car.id, { ...form.carDetails(), ...(reassigned ? { member_id: fields.memberId } : {}) }, fields.photoUri ?? undefined);
      leave();
    } catch (err) {
      showError(`Couldn’t save the changes: ${describeError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteCar(car.id);
      setConfirmOpen(false);
      leave();
    } catch (err) {
      setDeleteError(describeError(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.frame}>
          <View style={styles.editHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back without saving" onPress={leave} hitSlop={8} style={styles.editHeaderSide}>
              <Text style={styles.backLink}>‹ Back</Text>
            </Pressable>
            <Text style={styles.headerTitle} accessibilityRole="header">Edit car</Text>
            <View style={[styles.editHeaderSide, styles.alignEnd]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Save changes" onPress={() => void save()} disabled={saving} style={styles.savePill}>
                {saving ? <ActivityIndicator color={colors.white} size="small" /> : <Text style={styles.savePillText}>Save</Text>}
              </Pressable>
            </View>
          </View>

          <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.editBody} keyboardShouldPersistTaps="handled">
            {error ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* 4:3, whole car visible (contain) — the rule from UI notes #1/#6. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={photo ? 'Change photo' : 'Add a photo'}
              onPress={() => void form.actions.pickPhoto().then(showError)}
              style={styles.hero}
            >
              <CarPicture uri={photo} color={fields.color} iconSize={120} />
              <View style={styles.heroBadge}><StatusBadge status={fields.status} /></View>
              <View style={styles.changePhoto}>
                <MaterialCommunityIcons name="camera-outline" size={16} color={colors.white} />
                <Text style={styles.changePhotoText}>{photo ? 'Change photo' : 'Add photo'}</Text>
              </View>
            </Pressable>

            <View>
              <SectionLabel>Whose &amp; what</SectionLabel>
              <View style={[partStyles.card, styles.gapMd]}>
                {members.length > 1 ? (
                  <>
                    <Text style={styles.cardLabel}>Driver</Text>
                    <MemberChips members={members} selectedId={fields.memberId} youId={youId} onSelect={form.set.setMemberId} />
                  </>
                ) : null}
                <Text style={styles.cardLabel}>What is this car?</Text>
                <StatusChips status={fields.status} onChange={form.set.setStatus} />
              </View>
            </View>

            <View>
              <SectionLabel>The car</SectionLabel>
              <View style={[partStyles.card, styles.carCard]}>
                <VehicleRows form={form} flat />
                <View style={styles.divider} />
                <Text style={[styles.cardLabel, styles.colourLabel]}>Colour{fields.color ? ` — ${fields.color}` : ''}</Text>
                <ColorSwatches color={fields.color} onChange={form.set.setColor} />
              </View>
            </View>

            <View>
              <SectionLabel>The story</SectionLabel>
              <View style={partStyles.card}>
                <StoryFields form={form} />
              </View>
            </View>

            <Pressable accessibilityRole="button" style={styles.removeButton} onPress={() => setConfirmOpen(true)}>
              <Text style={styles.removeText}>Remove this car</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={confirmOpen}
        title={`Remove the ${carName}?`}
        body="This deletes the car, its photo and its story for everyone in the family. It can’t be undone."
        confirmLabel="Remove"
        destructive
        busy={deleting}
        error={deleteError}
        onConfirm={() => void remove()}
        onCancel={() => {
          setConfirmOpen(false);
          setDeleteError(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  safe: { flex: 1, backgroundColor: colors.paper },
  // maxWidth keeps it phone-shaped on desktop web and tablets.
  frame: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  gapLg: { gap: space.lg },
  gapMd: { gap: space.md },
  alignEnd: { alignItems: 'flex-end' },

  sheetTop: { paddingHorizontal: space.xl, paddingTop: space.sm },
  grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  headerRow: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TAP, marginTop: 6 },
  headerSide: { width: 64, minHeight: MIN_TAP, justifyContent: 'center' },
  cancelText: { fontSize: font.body, color: colors.muted },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: font.body, fontWeight: '700', color: colors.ink },
  progress: { flexDirection: 'row', gap: 6, marginTop: 6 },
  progressBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  progressBarOn: { backgroundColor: colors.primary },
  stepLine: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm, marginTop: 6 },
  stepText: { fontSize: font.tiny, color: colors.muted, flexShrink: 1 },
  stepName: { color: colors.primary, fontWeight: '700' },

  body: { paddingHorizontal: space.xl, paddingTop: 14, paddingBottom: space.xxl },
  stepHeading: { fontFamily: font.brandFamily, fontSize: font.display, color: colors.primaryDark, marginTop: 22, marginBottom: space.md },
  subLabel: { fontSize: font.small, fontWeight: '600', color: colors.muted, marginBottom: space.sm },
  soloNote: { fontSize: font.label, color: colors.text, lineHeight: 20 },

  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, backgroundColor: colors.paper },
  backButton: { width: 104, height: 56, borderRadius: 28, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  nextButton: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  nextText: { color: colors.white, fontSize: 17, fontWeight: '700' },
  disabled: { opacity: 0.7 },

  errorBanner: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: radius.md, padding: space.md, marginTop: space.lg },
  errorText: { color: colors.danger, fontSize: font.label, lineHeight: 20 },
  errorAboveFooter: { marginHorizontal: space.xl, marginTop: space.sm, marginBottom: 0 },

  photoBox: { width: '100%', aspectRatio: 4 / 3, borderRadius: 20, overflow: 'hidden', backgroundColor: '#F3EEE6', alignItems: 'center', justifyContent: 'center' },
  photoBoxEmpty: { backgroundColor: colors.surface, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, gap: space.xs },
  photoEmptyText: { color: colors.primary, fontSize: font.body, fontWeight: '700' },
  photoEmptyHint: { color: colors.muted, fontSize: font.tiny },
  changePhoto: {
    position: 'absolute',
    right: space.md,
    bottom: space.md,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: 'rgba(15,23,42,0.78)',
  },
  changePhotoText: { color: colors.white, fontSize: font.small, fontWeight: '700' },
  findLink: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: MIN_TAP },
  findText: { color: colors.accent, fontWeight: '700', fontSize: font.label },

  editHeader: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TAP, paddingHorizontal: space.xl, paddingTop: space.sm },
  editHeaderSide: { width: 80, minHeight: MIN_TAP, justifyContent: 'center' },
  backLink: { fontSize: font.body, fontWeight: '600', color: colors.primary },
  savePill: { height: 34, minWidth: 64, paddingHorizontal: space.lg, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  savePillText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  editBody: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: 40, gap: 18 },
  hero: { width: '100%', aspectRatio: 4 / 3, borderRadius: 24, overflow: 'hidden' },
  heroBadge: { position: 'absolute', left: space.md, top: space.md },
  cardLabel: { fontSize: 15, color: colors.muted },
  carCard: { paddingVertical: space.xs },
  divider: { height: 1, backgroundColor: colors.surfaceAlt },
  colourLabel: { marginTop: space.md, marginBottom: space.md },
  removeButton: { height: 50, borderRadius: radius.lg, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  removeText: { fontSize: 15, fontWeight: '700', color: colors.danger },

  successInner: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', padding: space.xxl },
  successTitle: { fontFamily: font.brandFamily, fontSize: font.display, textAlign: 'center', color: colors.primaryDark, marginTop: space.lg },
  successCar: { fontSize: font.heading, fontWeight: '700', color: colors.primary, marginTop: space.lg, textAlign: 'center' },
  successDriver: { fontSize: font.label, color: colors.muted, marginTop: space.xs, marginBottom: space.xxl },
  wideButton: { alignSelf: 'stretch', height: 56, borderRadius: 28, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  notice: { color: colors.success, fontSize: font.small, fontWeight: '600', marginTop: space.md, textAlign: 'center', lineHeight: 18 },
  outlineButton: { alignSelf: 'stretch', height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: space.md },
  outlineText: { color: colors.primary, fontSize: font.body, fontWeight: '700' },
  textButton: { minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  textButtonLabel: { color: colors.text, fontSize: font.label, fontWeight: '600' },
  saleLink: { color: colors.accent, fontSize: font.small, fontWeight: '600' },
});
