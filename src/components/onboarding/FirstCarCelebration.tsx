import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CarPicture, StatusBadge } from '@/components/carForm/CarFormParts';
import { Confetti, Headline, PrimaryPill, TextAction, onboardingStyles as o } from '@/components/onboarding/OnboardingParts';
import { shareLiveInvite } from '@/services/familyInvite';
import { useFamilyStore } from '@/state/FamilyProvider';
import { celebrationSubtitle, garageEyebrow, type OnboardingKind } from '@/utils/onboarding';
import { colors, font, space } from '@/theme/tokens';
import type { Car } from '@/types/database';

/**
 * "Your first car is in!" (v2 slice 6, mockup `hf-first-car`). Shown by
 * the Add Car sheet after the onboarding car saves, in place of the
 * ordinary "car saved" screen.
 *
 * Invite shares the LIVE token, read from the server on tap
 * (`shareLiveInvite` → `fetchCurrentInviteToken`), never the copy the app
 * loaded at start-up — that copy is dead after "Reset invite link"
 * (stale-family root cause, slice 5).
 *
 *   created → Invite family (main) · Maybe later — show my tree
 *   joined  → Show me on the tree (main) · Invite more family
 *             (flow B ends on the tree with you highlighted; the joiner
 *             did not create the family, so the tree is their payoff.)
 */
export default function FirstCarCelebration({
  car,
  photoUri,
  memberName,
  carNumber,
  familyId,
  familyName,
  kind,
  onDone,
}: {
  car: Car;
  photoUri: string | null;
  memberName: string;
  carNumber: number;
  familyId: string | undefined;
  familyName: string | undefined;
  kind: OnboardingKind;
  onDone: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const { syncInviteToken } = useFamilyStore();

  const invite = async () => {
    if (!familyId || sharing) return;
    setSharing(true);
    setNotice(null);
    try {
      const result = await shareLiveInvite(familyId, kind === 'created' ? 'onboarding_celebration' : 'onboarding_joined', syncInviteToken);
      if (result === 'copied') setNotice({ ok: true, text: 'Invite link copied — paste it into a text or email.' });
    } catch {
      setNotice({ ok: false, text: 'Couldn’t get your invite link. Check your connection and try again.' });
    } finally {
      setSharing(false);
    }
  };

  const title = `${car.year} ${car.make} ${car.model}`;
  const subtitle = celebrationSubtitle(memberName, car.trim, car.color);
  const story = car.memories?.trim();

  return (
    <SafeAreaView style={o.safe}>
      <View style={o.frame}>
        <ScrollView contentContainerStyle={[o.scroll, styles.scroll]} bounces={false}>
          <Confetti width={Math.min(width, 480)} />
          <Text style={styles.eyebrow}>{garageEyebrow(familyName, carNumber)}</Text>
          <Headline small={compact} center>Your first car is in!</Headline>
          <View style={styles.card} accessible accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ''}${story ? `. ${story}` : ''}`}>
            <View style={[styles.art, compact && styles.artCompact]}>
              <CarPicture uri={photoUri} color={car.color} iconSize={compact ? 76 : 96} />
            </View>
            <View style={styles.cardBody}>
              <View style={styles.titleRow}>
                <Text style={styles.carTitle} numberOfLines={2}>{title}</Text>
                <StatusBadge status={car.status} />
              </View>
              {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
              {story ? (
                <View style={styles.story}>
                  <Text style={styles.storyText} numberOfLines={4}>“{story}”</Text>
                </View>
              ) : null}
            </View>
          </View>
          {kind === 'created' ? (
            <Text style={styles.lead}>
              Now the fun part. Ask your family to add <Text style={styles.leadBold}>their</Text> cars — every one grows the tree.
            </Text>
          ) : (
            <Text style={styles.lead}>
              You’re on the tree. See your branch — or ask more relatives to add <Text style={styles.leadBold}>their</Text> cars.
            </Text>
          )}
          {notice ? (
            <Text style={[styles.notice, !notice.ok && styles.noticeError]} accessibilityRole="alert">{notice.text}</Text>
          ) : null}
        </ScrollView>
        <View style={o.footer}>
          {kind === 'created' ? (
            <>
              <PrimaryPill label="Invite family" icon="export-variant" onPress={() => void invite()} busy={sharing} />
              <TextAction label="Maybe later — show my tree" onPress={onDone} />
            </>
          ) : (
            <>
              <PrimaryPill label="Show me on the tree" icon="family-tree" onPress={onDone} />
              <TextAction label={sharing ? 'Getting your link…' : 'Invite more family'} onPress={() => void invite()} />
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 40 },
  eyebrow: { fontSize: font.small, fontWeight: '700', color: colors.accent, letterSpacing: 0.8, textAlign: 'center', marginBottom: space.sm },
  card: {
    marginTop: 24,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: space.md,
    shadowColor: colors.ink,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 16 },
    elevation: 6,
  },
  art: { height: 160, borderRadius: 16, overflow: 'hidden' },
  artCompact: { height: 120 },
  cardBody: { paddingTop: 14, paddingHorizontal: 6, paddingBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  carTitle: { flexShrink: 1, fontFamily: font.brandFamily, fontSize: 22, color: colors.ink },
  subtitle: { fontSize: font.label, color: colors.muted, marginTop: 2 },
  story: { marginTop: space.md, borderRadius: space.md, backgroundColor: colors.paper, paddingVertical: 10, paddingHorizontal: space.md },
  storyText: { fontSize: font.label, lineHeight: 20, color: colors.text },
  lead: { marginTop: 22, marginHorizontal: space.sm, fontSize: font.body, lineHeight: 24, color: '#475569', textAlign: 'center' },
  leadBold: { fontWeight: '700', color: colors.ink },
  notice: { marginTop: space.md, textAlign: 'center', fontSize: font.label, color: colors.success },
  noticeError: { color: colors.danger },
});
