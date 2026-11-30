import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { colors, font, radius, space, MIN_TAP } from '@/theme/tokens';

const logo = require('../../../assets/logo.png');

/**
 * Building blocks for onboarding (v2 slice 6, mockups `hf-welcome` and
 * `hf-first-car`). Same warm-album look as slices 1–5: paper ground,
 * navy Nunito 900 headlines, one blue pill per screen, text buttons
 * below it.
 */

/** Logo + "My Family of Cars" in one row (mockup top-left). The mockup
 * draws the mark as inline SVG; the app's real logo PNG is used instead
 * (no react-native-svg package). */
export function BrandRow() {
  return (
    <View style={styles.brandRow}>
      <Image source={logo} style={styles.brandMark} resizeMode="contain" accessible={false} />
      <Text style={styles.brandText}>My Family of Cars</Text>
    </View>
  );
}

export function Headline({ children, small, center }: { children: React.ReactNode; small?: boolean; center?: boolean }) {
  return (
    <Text accessibilityRole="header" style={[styles.headline, small && styles.headlineSmall, center && styles.center]}>
      {children}
    </Text>
  );
}

export function Body({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <Text style={[styles.body, center && styles.center]}>{children}</Text>;
}

/** The ONE main action: 56pt blue pill (mockup). */
export function PrimaryPill({ label, onPress, busy, icon, disabled }: { label: string; onPress: () => void; busy?: boolean; icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name']; disabled?: boolean }) {
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed, disabled && styles.pillDisabled]}
    >
      {busy ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          {icon ? <MaterialCommunityIcons name={icon} size={20} color={colors.white} /> : null}
          <Text style={styles.pillText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** 48pt blue text button under the pill ("I have an invite"). */
export function TextAction({ label, onPress, muted }: { label: string; onPress: () => void; muted?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
      <Text style={[styles.textActionLabel, muted && styles.textActionMuted]}>{label}</Text>
    </Pressable>
  );
}

/** "🔒 Private by default · only people you invite". */
export function PrivateNote() {
  return (
    <View style={styles.privateRow}>
      <MaterialCommunityIcons name="lock-outline" size={14} color={colors.muted} />
      <Text style={styles.privateText}>Private by default · only people you invite</Text>
    </View>
  );
}

/** Labelled white input on paper (same look as the Add Car rows). */
export function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        style={styles.input}
        {...input}
      />
    </View>
  );
}

export function ErrorBox({ text }: { text: string }) {
  return (
    <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.errorText}>{text}</Text>
    </View>
  );
}

/** Choice chip (relationship words on "Where do you fit?"). */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/* ───────────────────── Welcome "polaroid" stack ───────────────────── */

const STACK_W = 342;
const STACK_H = 318;
// Welcome option W2 "through the decades" (chosen by Malcolm 2026-11-29,
// canvas page "3 · Logo & welcome options"): three eras of family car in
// one modern illustration style, on soft neutral grounds. The pictures
// are PNGs (@2x/@3x) drawn from the canvas's ModernCar component — image
// files, so no react-native-svg package is needed.
const POLAROIDS = [
  { left: 6, top: 34, width: 158, art: 104, rotate: '-8deg', bg: '#F2EDE6', image: require('../../../assets/welcome/car-wagon.png'), label: 'Grandpa’s ’77 wagon', first: false },
  { left: 188, top: 8, width: 158, art: 104, rotate: '6deg', bg: '#E5EFEC', image: require('../../../assets/welcome/car-hatch.png'), label: 'Mom’s ’96 hatch', first: false },
  { left: 92, top: 150, width: 182, art: 118, rotate: '-1deg', bg: '#E3EAF3', image: require('../../../assets/welcome/car-ev.png'), label: 'My ’24 EV', first: true },
] as const;

/**
 * Three tilted photo cards (mockup `hf-welcome`, pictures from option W2). Drawn at the mockup's
 * own 342×318 size, then scaled as one piece so small phones keep the
 * same composition — just smaller. Decorative: hidden from screen
 * readers (the headline says what the app is).
 */
export function PolaroidStack({ scale }: { scale: number }) {
  const s = Math.max(0.4, Math.min(1, scale));
  return (
    <View
      style={{ width: STACK_W * s, height: STACK_H * s, alignSelf: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          position: 'absolute',
          width: STACK_W,
          height: STACK_H,
          left: (STACK_W * s - STACK_W) / 2,
          top: (STACK_H * s - STACK_H) / 2,
          transform: [{ scale: s }],
        }}
      >
        {POLAROIDS.map((p) => (
          <View key={p.label} style={[styles.polaroid, { left: p.left, top: p.top, width: p.width, transform: [{ rotate: p.rotate }] }]}>
            <View style={[styles.polaroidArt, { height: p.art, backgroundColor: p.bg }]}>
              <Image source={p.image} style={styles.polaroidImage} resizeMode="contain" accessible={false} />
            </View>
            <View style={styles.polaroidCaption}>
              <Text style={[styles.polaroidText, p.first && styles.polaroidTextMain]} numberOfLines={1}>{p.label}</Text>
              {p.first ? (
                <View style={styles.firstBadge}>
                  <Text style={styles.firstBadgeText}>First car</Text>
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Confetti dots on the celebration card (mockup positions on a 390pt
 * screen, scaled to the real width). Decorative. */
const CONFETTI = [
  { x: 40, y: 32, w: 10, h: 10, c: colors.gold, r: '0deg' },
  { x: 330, y: 56, w: 14, h: 6, c: colors.primary, r: '30deg' },
  { x: 300, y: 14, w: 8, h: 8, c: '#93C5FD', r: '0deg' },
  { x: 70, y: 86, w: 12, h: 5, c: '#FCD34D', r: '-25deg' },
  { x: 352, y: 146, w: 9, h: 9, c: colors.gold, r: '0deg' },
] as const;

export function Confetti({ width }: { width: number }) {
  const k = width / 390;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {CONFETTI.map((d, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: d.x * k, top: d.y, width: d.w, height: d.h, borderRadius: Math.min(d.w, d.h) / 2, backgroundColor: d.c, transform: [{ rotate: d.r }] }}
        />
      ))}
    </View>
  );
}

export const onboardingStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  // Same 480pt cap as the old onboarding so a desktop browser does not
  // stretch the inputs edge to edge.
  frame: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: space.xl, paddingBottom: space.lg },
  footer: { paddingHorizontal: 24, paddingBottom: space.lg, paddingTop: space.sm },
  gap: { gap: space.md },
});

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 36, height: 36, borderRadius: 9 },
  brandText: { fontFamily: font.brandFamily, fontSize: 18, color: colors.primaryDark },
  headline: { fontFamily: font.brandFamily, fontSize: 34, lineHeight: 37, color: colors.primaryDark },
  headlineSmall: { fontSize: 28, lineHeight: 31 },
  center: { textAlign: 'center' },
  body: { fontSize: font.body, lineHeight: 24, color: '#475569' },
  pill: {
    minHeight: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    shadowColor: colors.primary,
    shadowOpacity: 0.28,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  pillDisabled: { opacity: 0.45 },
  pillText: { color: colors.white, fontSize: 17, fontWeight: '700' },
  pressed: { opacity: 0.85 },
  textAction: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  textActionLabel: { color: colors.primary, fontSize: font.body, fontWeight: '700', textAlign: 'center' },
  textActionMuted: { color: colors.muted, fontWeight: '600' },
  privateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space.xs },
  privateText: { fontSize: font.small, color: colors.muted },
  field: { gap: 6 },
  fieldLabel: { fontSize: font.label, fontWeight: '700', color: colors.text },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.paperLine,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: font.body,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  errorBox: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: radius.md, padding: space.md },
  errorText: { color: colors.danger, fontSize: font.label, lineHeight: 20 },
  chip: {
    minHeight: MIN_TAP,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.paperLine,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { fontSize: font.label, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.goldInk, fontWeight: '800' },
  polaroid: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 12,
    shadowColor: colors.ink,
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  polaroidArt: { borderRadius: 9, overflow: 'hidden', paddingHorizontal: 4, paddingVertical: 8 },
  polaroidImage: { width: '100%', height: '100%' },
  polaroidCaption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 4 },
  polaroidText: { fontSize: 12, fontWeight: '600', color: colors.text, flexShrink: 1 },
  // 12pt (mockup 13): React Native's text is a touch wider than the
  // mockup's Inter, and 13pt cut "My ’98 Mustang" to "Musta…".
  polaroidTextMain: { fontSize: 12, fontWeight: '700', color: colors.ink },
  firstBadge: { backgroundColor: colors.accentSoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  firstBadgeText: { fontSize: 11, fontWeight: '700', color: colors.accentInk },
});
