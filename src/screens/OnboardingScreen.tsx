import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { useFamilyStore, type FamilySession } from '@/state/FamilyProvider';
import { useMembers } from '@/hooks/useMembers';
import { getInviteTokenFromUrl } from '@/utils/inviteLink';
import { lookupInviteFamilyName } from '@/services/familyInvite';
import { describeError } from '@/utils/describeError';
import {
  JOINER_RELATIONS,
  findAnchor,
  inviteGreeting,
  possessiveName,
  type JoinerRelation,
  type OnboardingKind,
  type PlacementChoice,
} from '@/utils/onboarding';
import {
  Body,
  BrandRow,
  Chip,
  ErrorBox,
  Field,
  Headline,
  PolaroidStack,
  PrimaryPill,
  PrivateNote,
  TextAction,
  onboardingStyles as o,
} from '@/components/onboarding/OnboardingParts';
import { colors, font, space } from '@/theme/tokens';
import type { Family, Member } from '@/types/database';

/**
 * Onboarding (v2 slice 6). Flows board: A = start a new family,
 * B = join from an invite.
 *
 *   welcome ──Start our family──▶ create ──▶ (app) first-car sheet ──▶ celebration
 *      └──────I have an invite──▶ join ──▶ place ──▶ (app) first-car sheet ──▶ celebration
 *   ?invite=TOKEN on the web opens straight on `join`, personalised
 *   ("The Keegans invited you").
 *
 * The first car and the celebration are NOT drawn here: they reuse the
 * real Add Car sheet (route `AddCar` with `onboarding`), so there is one
 * car form in the app, not two. This screen hands back which path was
 * taken and RootNavigator opens the sheet.
 *
 * Kept from the old screen: Create family (name + your name + optional
 * photo), Join with an invite code, `?invite=` pre-fill, `?ref=`
 * attribution (recorded inside `createFamily`), on-screen errors (no
 * Alert.alert — it is a silent no-op on the web).
 */
type Mode = 'welcome' | 'create' | 'join' | 'place';

/**
 * `onComplete` hands back the family that was created or joined.
 * create/joinFamily only SAVE it (slice 7); RootNavigator publishes it
 * with `adopt` once this screen is finished — for a joiner that is after
 * "Where do you fit?", which would otherwise be skipped.
 */
export default function OnboardingScreen({ onComplete }: { onComplete: (kind: OnboardingKind, session: FamilySession) => void }) {
  const { createFamily, joinFamily } = useFamilyStore();
  const [invitedToken] = useState(() => getInviteTokenFromUrl());
  const [mode, setMode] = useState<Mode>(invitedToken ? 'join' : 'welcome');
  const [name, setName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [inviteCode, setInviteCode] = useState(invitedToken ?? '');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Personal welcome: the family's name, read BEFORE joining through the
  // existing lookup_invite function. undefined = still looking it up.
  const [invitedFamilyName, setInvitedFamilyName] = useState<string | null | undefined>(invitedToken ? undefined : null);
  const [joined, setJoined] = useState<{ family: Family; member: Member } | null>(null);

  useEffect(() => {
    if (!invitedToken) return;
    let live = true;
    void lookupInviteFamilyName(invitedToken).then((n) => {
      if (live) setInvitedFamilyName(n);
    });
    return () => {
      live = false;
    };
  }, [invitedToken]);

  const goTo = (next: Mode) => {
    setFormError(null);
    setMode(next);
  };

  const pickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled && result.assets[0]) setAvatarUri(result.assets[0].uri);
  };

  const handleCreate = async () => {
    setFormError(null);
    if (!familyName.trim() || !name.trim()) {
      setFormError('Enter both a family name and your name.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createFamily(familyName.trim(), name.trim(), avatarUri);
      onComplete('created', created);
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async () => {
    setFormError(null);
    if (!inviteCode.trim() || !name.trim()) {
      setFormError(invitedToken ? 'Enter your name to join.' : 'Enter the invite code and your name.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await joinFamily(inviteCode.trim(), name.trim());
      setJoined(result);
      goTo('place');
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'place' && joined) {
    return <PlaceStep family={joined.family} self={joined.member} onDone={() => onComplete('joined', joined)} />;
  }
  if (mode === 'create') {
    return (
      <FormFrame
        footer={
          <>
            <PrimaryPill label="Create our family" onPress={() => void handleCreate()} busy={submitting} />
            <TextAction label="Back" muted onPress={() => goTo('welcome')} />
          </>
        }
      >
        <BrandRow />
        <View style={styles.titleBlock}>
          <Headline small>Name your family</Headline>
          <Body>This is the name on your tree. You can invite relatives once your first car is in.</Body>
        </View>
        <Field label="Family name" placeholder="e.g. The Keegans" value={familyName} onChangeText={setFamilyName} autoCapitalize="words" returnKeyType="next" />
        <Field label="Your name" placeholder="e.g. Malcolm" value={name} onChangeText={setName} autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => void handleCreate()} />
        <AvatarRow uri={avatarUri} onPick={() => void pickAvatar()} />
        {formError ? <ErrorBox text={formError} /> : null}
      </FormFrame>
    );
  }
  if (mode === 'join') {
    const personal = Boolean(invitedToken);
    const looking = personal && invitedFamilyName === undefined;
    // Hide the 48-character code when it came from the link and the
    // invite checked out. If the lookup failed (revoked link, offline),
    // show it so the person can see or fix it.
    const showCode = !personal || invitedFamilyName === null;
    return (
      <FormFrame
        footer={
          <>
            <PrimaryPill label="Join the family" onPress={() => void handleJoin()} busy={submitting} />
            <TextAction label={personal ? 'Start a new family instead' : 'Back'} muted onPress={() => goTo(personal ? 'create' : 'welcome')} />
          </>
        }
      >
        <BrandRow />
        <View style={styles.titleBlock}>
          {looking ? (
            <ActivityIndicator color={colors.primary} style={styles.lookingSpinner} />
          ) : (
            <Headline small>{personal ? inviteGreeting(invitedFamilyName) : 'Join your family'}</Headline>
          )}
          <Body>
            {personal
              ? 'Add your name to join. Next you’ll show where you fit on the tree, then add a car you’ve driven.'
              : 'Paste the invite code from the link a relative sent you.'}
          </Body>
        </View>
        {showCode ? (
          <Field label="Invite code" placeholder="Invite code" autoCapitalize="none" autoCorrect={false} value={inviteCode} onChangeText={setInviteCode} />
        ) : null}
        <Field label="Your name" placeholder="e.g. Aunt Kate" value={name} onChangeText={setName} autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => void handleJoin()} />
        {formError ? <ErrorBox text={formError} /> : null}
      </FormFrame>
    );
  }
  return <Welcome onStart={() => goTo('create')} onInvite={() => goTo('join')} />;
}

/* ───────────────────────── Welcome (hf-welcome) ───────────────────────── */

function Welcome({ onStart, onInvite }: { onStart: () => void; onInvite: () => void }) {
  const { width, height } = useWindowDimensions();
  const contentWidth = Math.min(width, 480) - 48;
  // Full mockup size on a 390×844 phone. Shorter screens shrink the
  // picture (never the buttons, which stay pinned at the bottom).
  const scale = Math.min(contentWidth / 342, Math.max(0.42, (height - 480) / 318), 1);
  const compact = height < 700;
  return (
    <SafeAreaView style={o.safe}>
      <View style={o.frame}>
        <ScrollView contentContainerStyle={[o.scroll, styles.welcomeScroll]} bounces={false}>
          <BrandRow />
          <View style={[styles.stackWrap, compact && styles.stackWrapCompact]}>
            <PolaroidStack scale={scale} />
          </View>
          <Headline small={compact}>Every car your family ever loved, in one place.</Headline>
          <Text style={[styles.welcomeBody, compact && styles.welcomeBodyCompact]}>
            Add the cars you’ve driven, invite relatives to add theirs, and watch your family’s road trip take shape.
          </Text>
        </ScrollView>
        <View style={o.footer}>
          <PrimaryPill label="Start our family" onPress={onStart} />
          <TextAction label="I have an invite" onPress={onInvite} />
          <PrivateNote />
        </View>
      </View>
    </SafeAreaView>
  );
}

/* ───────────────────────── Shared form frame ───────────────────────── */

/** Scrolling content + buttons pinned at the bottom, inside a
 * KeyboardAvoidingView so the keyboard never covers the inputs or the
 * main button (lesson from slice 3's member sheets). */
function FormFrame({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <SafeAreaView style={o.safe}>
      <KeyboardAvoidingView style={o.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={o.frame}>
          <ScrollView contentContainerStyle={[o.scroll, o.gap]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={o.footer}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AvatarRow({ uri, onPick }: { uri: string | null; onPick: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={uri ? 'Change your photo' : 'Add your photo (optional)'} onPress={onPick} style={styles.avatarRow}>
      <View style={styles.avatar}>
        {uri ? <Image source={{ uri }} style={styles.avatarImg} /> : <MaterialCommunityIcons name="camera-plus-outline" size={22} color={colors.primary} />}
      </View>
      <View style={styles.flexShrink}>
        <Text style={styles.avatarTitle}>{uri ? 'Change your photo' : 'Add your photo'}</Text>
        <Text style={styles.avatarHint}>Optional — it shows on the tree</Text>
      </View>
    </Pressable>
  );
}

/* ─────────────────── Joiner: "Where do you fit?" (flow B) ─────────────────── */

function PlaceStep({ family, self, onDone: onDoneProp }: { family: Family; self: Member; onDone: () => void }) {
  const { members, loading, placeMember } = useMembers(family.id);
  // Finish exactly once (the auto-skip effect, Skip and Save can race).
  const finished = useRef(false);
  const onDone = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDoneProp();
  }, [onDoneProp]);
  const [choice, setChoice] = useState<PlacementChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const anchor = useMemo(() => findAnchor(members, family.created_by), [members, family.created_by]);
  const others = useMemo(() => {
    const rest = members.filter((m) => m.id !== self.id);
    // The creator first: most joiners are their child, partner or parent.
    return anchor && anchor.id !== self.id ? [anchor, ...rest.filter((m) => m.id !== anchor.id)] : rest;
  }, [members, self.id, anchor]);

  const firstLoad = loading && members.length === 0;
  // Nothing to place against: the family's creator re-opened their own
  // invite (the join returns their existing row), or a one-person family.
  const nothingToPlace = !firstLoad && (others.length === 0 || anchor?.id === self.id);
  useEffect(() => {
    if (nothingToPlace) onDone();
  }, [nothingToPlace, onDone]);

  const save = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setError(null);
    try {
      await placeMember(self.id, choice, anchor?.id);
      onDone();
    } catch (err) {
      setError(`Couldn’t save your place: ${describeError(err)}`);
      setSaving(false);
    }
  };

  const firstName = self.display_name.trim().split(/\s+/)[0] || self.display_name;
  const anchorName = anchor?.display_name ?? 'them';

  return (
    <FormFrame
      footer={
        <>
          <PrimaryPill label="Save my place" onPress={() => void save()} busy={saving} disabled={!choice} />
          <TextAction label="Skip for now" muted onPress={onDone} />
        </>
      }
    >
      <BrandRow />
      <View style={styles.titleBlock}>
        <Headline small>Where do you fit, {firstName}?</Headline>
        <Body>So you land in the right branch of {possessiveName(family.name)} tree. You can change it later.</Body>
      </View>
      {firstLoad || nothingToPlace ? (
        <ActivityIndicator color={colors.primary} style={styles.lookingSpinner} />
      ) : (
        <>
          <View style={styles.group}>
            <Text style={styles.groupLabel}>Whose child are you?</Text>
            <View style={styles.chipRow}>
              {others.map((m) => (
                <Chip
                  key={m.id}
                  label={m.display_name}
                  on={choice?.kind === 'childOf' && choice.parentId === m.id}
                  onPress={() => setChoice({ kind: 'childOf', parentId: m.id })}
                />
              ))}
            </View>
          </View>
          <View style={styles.group}>
            <Text style={styles.groupLabel}>Or, what are you to {anchorName}?</Text>
            <View style={styles.chipRow}>
              {JOINER_RELATIONS.map((word: JoinerRelation) => (
                <Chip key={word} label={word} on={choice?.kind === 'relation' && choice.word === word} onPress={() => setChoice({ kind: 'relation', word })} />
              ))}
            </View>
          </View>
        </>
      )}
      {error ? <ErrorBox text={error} /> : null}
    </FormFrame>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: space.sm, marginTop: space.lg, marginBottom: space.xs },
  lookingSpinner: { alignSelf: 'flex-start', marginVertical: space.sm },
  welcomeScroll: { paddingTop: space.lg },
  stackWrap: { marginTop: 18, marginBottom: 22 },
  stackWrapCompact: { marginTop: space.md, marginBottom: space.md },
  welcomeBody: { marginTop: space.md, fontSize: font.body, lineHeight: 24, color: '#475569' },
  welcomeBodyCompact: { fontSize: 15, lineHeight: 22, marginTop: space.sm },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, marginTop: space.xs },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%' },
  avatarTitle: { fontSize: font.body, fontWeight: '700', color: colors.primary },
  avatarHint: { fontSize: font.small, color: colors.muted, marginTop: 2 },
  flexShrink: { flexShrink: 1 },
  group: { gap: space.sm, marginTop: space.sm },
  groupLabel: { fontSize: font.label, fontWeight: '700', color: colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
