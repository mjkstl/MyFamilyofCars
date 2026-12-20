import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { Chip, ErrorBox, PrimaryPill, TextAction } from '@/components/onboarding/OnboardingParts';
import { JOINER_RELATIONS, placementWording, type JoinerRelation, type PlacementChoice } from '@/utils/onboarding';
import { describeError } from '@/utils/describeError';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';
import type { Member } from '@/types/database';

type Props = {
  /** The person being placed; null = sheet closed. */
  person: Member | null;
  /** People already ON the tree (the possible parents). */
  placed: Member[];
  /** The family's creator — relationship words are relative to them. */
  anchor: Member | null;
  currentMemberId: string | null;
  onClose: () => void;
  /** useMembers().placeMember — writes ONLY this person's row. Throws on failure. */
  onSave: (memberId: string, choice: PlacementChoice) => Promise<void>;
  /** Opens this person's cars (they can't be reached from the canvas yet). */
  onOpenCars: (member: Member) => void;
};

/**
 * Tree round 4 — "Where does {name} fit?" (UI notes row 38).
 *
 * The SAME chooser as slice 6's joiner screen (Chip, JOINER_RELATIONS,
 * placementPatch through useMembers().placeMember), in a bottom sheet:
 *   - "Whose child is {name}?" → a confirmed manual parent link, like
 *     "Add child". Only people already on the tree are offered, so a
 *     pick always lands {name} ON the canvas (never under someone who is
 *     still on the shelf).
 *   - "Or, what is {name} to {creator}?" → the relationship word only.
 * Saving moves them onto the tree at once (placeMember refreshes the
 * member list, and the shelf/canvas are both derived from it).
 *
 * No text input here, but KeyboardAvoidingView anyway (project rule for
 * every bottom sheet) so a later field can't end up under the keyboard.
 */
export default function PlaceMemberSheet({ person, placed, anchor, currentMemberId, onClose, onSave, onOpenCars }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [choice, setChoice] = useState<PlacementChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Fresh state for each person (React's "reset state when a prop
  // changes" pattern — no effect, no extra render with the old choice).
  const [shownId, setShownId] = useState<string | null>(person?.id ?? null);
  if ((person?.id ?? null) !== shownId) {
    setShownId(person?.id ?? null);
    setChoice(null);
    setError(null);
    setSaving(false);
  }

  // Possible parents: the creator first (most people are their child,
  // partner or parent), then everyone else on the tree, oldest first.
  const parents = useMemo(() => {
    if (!person) return [];
    const rest = placed.filter((m) => m.id !== person.id && m.id !== anchor?.id);
    return anchor && anchor.id !== person.id && placed.some((m) => m.id === anchor.id) ? [anchor, ...rest] : rest;
  }, [person, placed, anchor]);

  if (!person) return null;

  const isSelf = person.id === currentMemberId;
  const words = placementWording(person.display_name, anchor?.display_name, isSelf, !!anchor && anchor.id === currentMemberId);

  const close = () => {
    if (!saving) onClose();
  };

  const save = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(person.id, choice);
      onClose();
    } catch (err) {
      setError(`Couldn’t save: ${describeError(err)}`);
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.md), maxHeight: height * 0.9 }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>{words.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.closeButton} onPress={close}>
              <MaterialCommunityIcons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.help}>{words.help}</Text>
            {parents.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.groupLabel}>{words.childQuestion}</Text>
                <View style={styles.chipRow}>
                  {parents.map((m) => (
                    <Chip
                      key={m.id}
                      label={m.id === currentMemberId ? `${m.display_name} (you)` : m.display_name}
                      on={choice?.kind === 'childOf' && choice.parentId === m.id}
                      onPress={() => setChoice({ kind: 'childOf', parentId: m.id })}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <View style={styles.group}>
              <Text style={styles.groupLabel}>{words.relationQuestion}</Text>
              <View style={styles.chipRow}>
                {JOINER_RELATIONS.map((word: JoinerRelation) => (
                  <Chip key={word} label={word} on={choice?.kind === 'relation' && choice.word === word} onPress={() => setChoice({ kind: 'relation', word })} />
                ))}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {error ? <ErrorBox text={error} /> : null}
            <PrimaryPill label={words.saveLabel} onPress={() => void save()} busy={saving} disabled={!choice} />
            <View style={styles.secondaryRow}>
              <TextAction label={words.carsLabel} onPress={() => onOpenCars(person)} />
              <TextAction label="Not now" muted onPress={close} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg + 4,
    borderTopRightRadius: radius.lg + 4,
    paddingTop: space.sm,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl, minHeight: MIN_TAP },
  title: { flex: 1, fontFamily: font.brandFamily, fontSize: font.title, color: colors.primaryDark },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: space.xl, paddingTop: space.xs, paddingBottom: space.sm, gap: space.md },
  help: { fontSize: font.small, color: colors.muted, lineHeight: 19 },
  group: { gap: space.sm },
  groupLabel: { fontSize: font.label, fontWeight: '700', color: colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.paperLine },
  secondaryRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
});
