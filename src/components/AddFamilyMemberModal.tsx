import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';

/**
 * Bottom sheet for adding a person. Used by "Add member" (Members view)
 * and, since v2 slice 3, by the tree's "Add child" node — which passes a
 * title like "Add Malcolm's child".
 * Colours moved to tokens in slice 3 (the Save button was the old teal).
 */
type Props = {
  visible: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (displayName: string, relationship: string) => void;
  title?: string;
  subtitle?: string;
};

export default function AddFamilyMemberModal(props: Props) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      {/* The form only exists while the sheet is open, so every opening
          starts empty. Before slice 3 a saved name stayed in the boxes
          the next time the sheet opened (state was only cleared on
          Cancel, not after a save). */}
      {/* Root cause of "the keyboard covers the boxes" (Malcolm, iPhone,
          2026-11-29): this sheet is pinned to the bottom of the screen
          and a React Native Modal does not move its content out of the
          keyboard's way. KeyboardAvoidingView lifts the sheet by the
          keyboard's height on iOS (same fix PickerSheet already uses). */}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {props.visible ? <MemberForm {...props} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MemberForm({ saving, onClose, onSave, title = 'Add family member', subtitle }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const close = onClose;
  const canSave = !saving && !!displayName.trim();

  return (
      <View style={styles.overlay}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <TextInput
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Family member name"
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Name"
            autoFocus
          />
          <TextInput
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Relationship to you"
            style={styles.input}
            value={relationship}
            onChangeText={setRelationship}
            placeholder="Relationship, e.g. Son (optional)"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            disabled={!canSave}
            style={[styles.save, !canSave && styles.saveDisabled]}
            onPress={() => onSave(displayName.trim(), relationship.trim())}
          >
            {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.saveText}>Add to the family</Text>}
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.cancel} onPress={close}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  card: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.xl,
    paddingBottom: space.xxl,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  title: { fontFamily: font.brandFamily, fontSize: font.title, color: colors.primaryDark },
  subtitle: { fontSize: font.small, color: colors.muted, marginTop: space.xs, lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: space.md,
    marginTop: space.md,
    fontSize: font.body,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  save: {
    minHeight: MIN_TAP + 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
  },
  saveDisabled: { opacity: 0.5 },
  saveText: { color: colors.white, fontWeight: '800', fontSize: font.label },
  cancel: { minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  cancelText: { color: colors.muted, fontWeight: '600', fontSize: font.label },
});
