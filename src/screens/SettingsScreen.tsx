import React, { useRef, useState } from 'react';
import { Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useMembers } from '@/hooks/useMembers';
import { useFamilyStore } from '@/state/FamilyProvider';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import MembersSheet from '@/components/settings/MembersSheet';
import RenameFamilySheet from '@/components/settings/RenameFamilySheet';
import { DeviceOnlyNote, ProfileCard, SecureFamilyBanner, SettingsGroup, SettingsRow } from '@/components/settings/SettingsParts';
import { featureFlags } from '@/config/featureFlags';
import { LEGAL, SUPPORT_EMAIL_IS_PLACEHOLDER, supportMailto } from '@/config/legal';
import { shareLiveInvite } from '@/services/familyInvite';
import { colors, font, space, MIN_TAP } from '@/theme/tokens';
import type { Member } from '@/types/database';

/**
 * Settings — v2 slice 5 look (mockup `hf-settings`), opened from the
 * avatar in every tab header. Slides up as a modal with "Done".
 *
 * Two tracks meet on this screen — keep them apart:
 *   UI track (this slice): layout, colours, Members sheet, Invite share,
 *     opening your / a relative's cars.
 *   RELEASE-GATE track, Phase 4 shell — UNCHANGED here: support email
 *     placeholder + its red warning, legal page links, and the email
 *     REQUESTS for deletion / member removal / content reports.
 *   Later release-gate phases replace pieces:
 *     Phase 5 — "Secure your family" banner (built, hidden by flag)
 *     Phase 6 — the deletion request becomes true in-app deletion
 *     Phase 7 — member removal + reports become in-app actions
 * Nothing here pretends to do something it does not: every row either
 * works now or says plainly what happens (e.g. "Opens an email").
 */

/**
 * Release-gate Phase 5 sets this to the "start email sign-in" action.
 * Until then it is undefined, so the banner cannot render even if the
 * flag were flipped by mistake (two locks, see featureFlags.ts).
 */
const startEmailSignIn: (() => void) | undefined = undefined;

async function open(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && !url.startsWith('mailto:')) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await Linking.openURL(url).catch(() => undefined);
}

type Notice = { kind: 'ok' | 'error'; text: string } | null;

export default function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  // The shared family store (slice 7): no fetch when Settings opens, and
  // a rename here shows on the Tree header and everywhere else at once.
  const { family, currentMember, renameFamily, syncInviteToken } = useFamilyStore();
  const { members } = useMembers(family?.id);
  const version = Constants.expoConfig?.version ?? '';

  const [membersOpen, setMembersOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  // One line under the Family group: invite or rename feedback.
  const [familyNotice, setFamilyNotice] = useState<Notice>(null);
  // Member picked in the sheet, opened once the sheet has slid away.
  const pendingMember = useRef<Member | null>(null);

  const isOwner = !!family && !!currentMember?.user_id && currentMember.user_id === family.created_by;
  const familyName = family?.name ?? '';

  const close = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  /** Settings sits above the tabs, so this closes Settings and shows
   * that person's cars in the Family Tree tab (Tree home stays below it,
   * so "‹ Back" returns to the tree). */
  const openMemberCars = (member: Member) => {
    navigation.navigate('MainTabs', {
      screen: 'Tree',
      params: { screen: 'MemberCarousel', params: { member }, initial: false },
    });
  };

  // iOS can't start a navigation while a Modal is still sliding down
  // (it can leave a frozen screen), so on iOS we wait for the sheet's
  // onDismiss. Android and web have no such event and no such problem.
  const pickMember = (member: Member) => {
    setMembersOpen(false);
    if (Platform.OS === 'ios') {
      pendingMember.current = member;
    } else {
      openMemberCars(member);
    }
  };
  const afterSheetDismiss = () => {
    const member = pendingMember.current;
    pendingMember.current = null;
    if (member) openMemberCars(member);
  };

  const handleShareInvite = async () => {
    if (!family || sharing) return;
    setSharing(true);
    setFamilyNotice(null);
    try {
      // Live token read on tap (it may have been reset on another phone);
      // what is read also updates the shared store.
      const result = await shareLiveInvite(family.id, 'settings', syncInviteToken);
      if (result === 'copied') setFamilyNotice({ kind: 'ok', text: 'Invite link copied — paste it into a message or email.' });
    } catch {
      setFamilyNotice({ kind: 'error', text: 'Couldn’t get your invite link. Check your connection and try again.' });
    } finally {
      setSharing(false);
    }
  };

  const deletionBody =
    `Please delete my data from ${LEGAL.appName}.\n\n` +
    `Family: ${familyName}\nMy name in the app: ${currentMember?.display_name ?? ''}\n` +
    `Reference: ${currentMember?.id ?? ''}\n\n` +
    'Delete (choose one):\n[ ] Only my own entry and cars\n[ ] The whole family and everything in it (I created it)\n';

  const showSecureBanner = featureFlags.secureFamilyBannerEnabled && !!startEmailSignIn;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>Settings</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done, close settings"
            hitSlop={4}
            onPress={close}
            style={({ pressed }) => [styles.done, pressed && styles.pressed]}
          >
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>

        {/* Release-gate Phase 4 guard — text unchanged on purpose. */}
        {SUPPORT_EMAIL_IS_PLACEHOLDER ? (
          <View style={styles.warning} accessibilityRole="alert">
            <Text style={styles.warningText}>
              Setup incomplete: no support email is set yet (src/config/legal.ts). Support and deletion requests will not reach anyone until it is.
            </Text>
          </View>
        ) : null}

        <ProfileCard
          name={currentMember?.display_name ?? 'You'}
          subtitle={`${isOwner ? 'Owner' : 'Member'}${familyName ? ` · ${familyName}` : ''}`}
          onPress={currentMember ? () => openMemberCars(currentMember) : undefined}
        />

        {showSecureBanner && startEmailSignIn ? <SecureFamilyBanner onAddEmail={startEmailSignIn} /> : <DeviceOnlyNote />}

        <SettingsGroup title="Family">
          <SettingsRow
            label="Members"
            value={members.length > 0 ? String(members.length) : undefined}
            onPress={() => setMembersOpen(true)}
            accessibilityHint="Shows everyone in your family"
          />
          <SettingsRow
            label="Invite link"
            actionLabel={sharing ? 'Getting link…' : 'Share'}
            trailing="none"
            onPress={() => void handleShareInvite()}
            accessibilityHint="Opens the share sheet with your family's invite link"
          />
          <SettingsRow
            label="Family name"
            value={familyName}
            onPress={() => {
              setFamilyNotice(null);
              setRenameOpen(true);
            }}
            accessibilityHint="Rename your family"
            last
          />
        </SettingsGroup>
        {familyNotice ? (
          <Text
            style={[styles.notice, familyNotice.kind === 'error' && styles.noticeError]}
            accessibilityRole="alert"
          >
            {familyNotice.text}
          </Text>
        ) : null}

        <SettingsGroup title="Privacy & help">
          <SettingsRow label="Privacy Policy" trailing="external" onPress={() => void open(LEGAL.privacyUrl)} />
          <SettingsRow label="Terms & community standards" trailing="external" onPress={() => void open(LEGAL.termsUrl)} />
          <SettingsRow
            label="Report content"
            accessibilityHint="Opens an email to support"
            onPress={() => void open(supportMailto(`Content report — ${familyName}`, 'What did you see, and where?\n\nCategory: inappropriate / harassment / copyright or privacy / other\n'))}
          />
          <SettingsRow label="Contact support" onPress={() => void open(LEGAL.supportUrl)} last />
        </SettingsGroup>

        {/* Kept from the Phase 4 shell: an honest line about photo links
            until release-gate Phase 2B makes photos private. */}
        <View style={styles.privacyLine}>
          <MaterialCommunityIcons name="shield-lock-outline" size={16} color={colors.muted} style={styles.privacyIcon} />
          <Text style={styles.privacyText}>
            Your family is private. Only people who join with your invite can see it. Photos can be opened by anyone who has a photo’s direct link.
          </Text>
        </View>

        {/* Pushes Delete to the bottom on tall phones; scrolls on short ones. */}
        <View style={styles.spacer} />

        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens an email to support asking to delete your data"
          onPress={() => void open(supportMailto(`Data deletion request — ${LEGAL.appName}`, deletionBody))}
          style={({ pressed }) => [styles.delete, pressed && styles.pressed]}
        >
          <Text style={styles.deleteText}>Delete my account & data</Text>
        </Pressable>
        <Text style={styles.deleteNote}>Opens an email to support. We aim to finish within 30 days.</Text>

        <Text style={styles.version}>{LEGAL.appName}{version ? ` · version ${version}` : ''}</Text>
      </ScrollView>

      <RenameFamilySheet
        visible={renameOpen}
        currentName={familyName}
        onClose={() => setRenameOpen(false)}
        onSave={async (name) => {
          const saved = await renameFamily(name);
          setFamilyNotice({ kind: 'ok', text: `Family name saved — your tree now says “${saved.name}”.` });
        }}
      />

      <MembersSheet
        visible={membersOpen}
        members={members}
        currentMemberId={currentMember?.id ?? null}
        onClose={() => setMembersOpen(false)}
        onOpenMember={pickMember}
        onDismiss={afterSheetDismiss}
        onRequestRemoval={() =>
          void open(supportMailto(`Remove a member — ${familyName}`, `Family: ${familyName}\nMember to remove:\nReason:\n`))
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  pressed: { opacity: 0.7 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TAP, gap: space.md },
  title: { flex: 1, fontFamily: font.brandFamily, fontSize: 30, color: colors.primaryDark },
  done: {
    minHeight: 36,
    paddingHorizontal: space.lg,
    borderRadius: 18,
    backgroundColor: colors.paperDeep,
    justifyContent: 'center',
  },
  doneText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  warning: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: 14, padding: space.md },
  warningText: { color: colors.danger, fontSize: font.small, lineHeight: 19 },
  notice: { fontSize: font.small, color: colors.success, fontWeight: '600', marginTop: -space.xs, marginLeft: space.xs, lineHeight: 18 },
  noticeError: { color: colors.danger },
  privacyLine: { flexDirection: 'row', gap: 6, paddingHorizontal: space.xs, marginTop: -space.xs },
  privacyIcon: { marginTop: 1 },
  privacyText: { flex: 1, fontSize: font.tiny, color: colors.muted, lineHeight: 17 },
  spacer: { flexGrow: 1, minHeight: space.sm },
  delete: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 15, fontWeight: '700', color: colors.danger },
  deleteNote: { textAlign: 'center', fontSize: font.tiny, color: colors.muted, marginTop: -6 },
  version: { textAlign: 'center', color: colors.faint, fontSize: font.tiny },
});
