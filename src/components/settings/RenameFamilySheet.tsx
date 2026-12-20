import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { ErrorBox, Field, PrimaryPill, TextAction } from '@/components/onboarding/OnboardingParts';
import { checkFamilyName, FAMILY_NAME_MAX } from '@/state/familyState';
import { describeError } from '@/utils/describeError';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';

type Props = {
  visible: boolean;
  currentName: string;
  onClose: () => void;
  /** Saves on the server (FamilyProvider.renameFamily). Throws on failure. */
  onSave: (name: string) => Promise<void>;
};

/**
 * Settings → "Family name ›" (v2 slice 7, UI notes row 27).
 *
 * The mockup `hf-settings` shows the row but not what it opens, so this
 * sheet is a design call: the same bottom-sheet look as the Members
 * sheet, one field, Save + Cancel. KeyboardAvoidingView (iOS "padding")
 * by project rule, so the keyboard never covers the field or Save.
 *
 * Any family member can rename — the database already allows that
 * (policy "families can be renamed by their creator or members",
 * 0001_init.sql), so an owner-only button would only be cosmetic.
 */
export default function RenameFamilySheet({ visible, currentName, onClose, onSave }: Props) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Start from the current name each time the sheet opens. Done while
  // rendering (React's "reset state when a prop changes" pattern) rather
  // than in an effect, so there is no extra render with the old text.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setValue(currentName);
      setError(null);
      setSaving(false);
    }
  }

  const close = () => {
    if (!saving) onClose();
  };

  const save = async () => {
    if (saving) return;
    const check = checkFamilyName(value, currentName);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (check.unchanged) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(check.name);
      onClose();
    } catch (err) {
      setError(`Couldn’t save the new name: ${describeError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const length = value.replace(/\s+/g, ' ').trim().length;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.md) }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Family name</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.closeButton} onPress={close}>
              <MaterialCommunityIcons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.body}>
            <Text style={styles.help}>Shown at the top of your tree. Everyone in your family sees the new name.</Text>
            <Field
              label="Family name"
              placeholder="e.g. The Keegans"
              value={value}
              onChangeText={(t) => {
                setValue(t);
                if (error) setError(null);
              }}
              autoFocus
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={FAMILY_NAME_MAX + 10}
              returnKeyType="done"
              onSubmitEditing={() => void save()}
              editable={!saving}
            />
            <Text style={[styles.count, length > FAMILY_NAME_MAX && styles.countOver]} accessibilityLiveRegion="polite">
              {length} / {FAMILY_NAME_MAX}
            </Text>
            {error ? <ErrorBox text={error} /> : null}
            <View style={styles.actions}>
              <PrimaryPill label="Save" onPress={() => void save()} busy={saving} />
              <TextAction label="Cancel" muted onPress={close} />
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, minHeight: MIN_TAP },
  title: { flex: 1, fontFamily: font.brandFamily, fontSize: font.title, color: colors.primaryDark },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space.xl, paddingTop: space.xs, gap: space.sm },
  help: { fontSize: font.small, color: colors.muted, lineHeight: 19, marginBottom: space.xs },
  count: { alignSelf: 'flex-end', fontSize: font.tiny, color: colors.muted, marginTop: -2 },
  countOver: { color: colors.danger, fontWeight: '700' },
  actions: { marginTop: space.xs },
});
