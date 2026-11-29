import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import PickerSheet from '@/components/PickerSheet';
import type { CarForm } from '@/hooks/useCarForm';
import {
  DURATION_OPTIONS,
  QUICK_COLOR_NAMES,
  STATUS_CHOICES,
  YEAR_OPTIONS,
  durationQuestion,
  statusLabel,
  storyPromptsFor,
  appendStoryStarter,
} from '@/config/carForm';
import { CAR_COLORS, getColorHex, isLightHex, softTint } from '@/utils/carColors';
import { initialsFor } from '@/utils/initials';
import { colors, font, radius, space, MIN_TAP, cardShadow } from '@/theme/tokens';
import type { CarStatus, Member } from '@/types/database';

/**
 * Building blocks shared by the Add Car 4-step sheet and the Edit Car
 * form (v2 slice 2). Styling follows the approved hi-fi mockups
 * `hf-add-car` and `hf-edit-car`: white rounded rows on warm paper,
 * gold status chips, navy Nunito headings.
 */

/** Small gold "First car" badge used on the preview and the photo. */
export function StatusBadge({ status }: { status: CarStatus }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{statusLabel(status)}</Text>
    </View>
  );
}

/** The car's picture, or a car icon in the chosen colour when there is
 * no photo yet. The mockups use an SVG illustration here; drawing SVG
 * needs the react-native-svg package, which is a package change for a
 * later decision — the icon is the no-new-package stand-in. */
export function CarPicture({ uri, color, iconSize }: { uri: string | null; color: string | null; iconSize: number }) {
  const hex = color ? getColorHex(color) : colors.primary;
  if (uri) return <Image source={{ uri }} style={styles.fill} resizeMode="contain" accessibilityIgnoresInvertColors />;
  return (
    // Soft tint of the car's colour behind it (mockup: pink behind a red
    // car); pale cars get slate so a white car stays visible.
    <View style={[styles.fill, styles.iconBox, { backgroundColor: isLightHex(hex) ? '#CBD5E1' : softTint(hex) }]}>
      <MaterialCommunityIcons name="car-side" size={iconSize} color={hex} />
    </View>
  );
}

/** Live preview card at the top of every Add Car step. */
export function CarPreviewCard({ title, subtitle, status, uri, color }: { title: string; subtitle: string; status: CarStatus; uri: string | null; color: string | null }) {
  return (
    <View style={styles.previewCard} accessibilityLabel={`Preview: ${title || 'new car'}. ${subtitle}`}>
      <View style={styles.previewArt}>
        <CarPicture uri={uri} color={color} iconSize={56} />
      </View>
      <View style={styles.flexShrink}>
        <StatusBadge status={status} />
        <Text style={styles.previewTitle} numberOfLines={2}>{title || 'Your car'}</Text>
        <Text style={styles.previewSub} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children.toUpperCase()}</Text>;
}

/** Whose car: one chip per family member, initials + name. */
export function MemberChips({ members, selectedId, youId, onSelect }: { members: Member[]; selectedId: string | undefined; youId: string | undefined; onSelect: (id: string) => void }) {
  return (
    <View style={styles.chipRow}>
      {members.map((m) => {
        const on = m.id === selectedId;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(m.id)}
            style={[styles.memberChip, on && styles.memberChipOn]}
          >
            <View style={[styles.initials, on && styles.initialsOn]}>
              <Text style={styles.initialsText} allowFontScaling={false}>{initialsFor(m.display_name)}</Text>
            </View>
            <Text style={[styles.memberName, on && styles.memberNameOn]} numberOfLines={1}>
              {m.display_name}{m.id === youId ? ' (you)' : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StatusChips({ status, onChange }: { status: CarStatus; onChange: (s: CarStatus) => void }) {
  return (
    <View style={styles.chipRow}>
      {STATUS_CHOICES.map((opt) => {
        const on = status === opt.value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(opt.value)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One tappable row: label on the left, value (or prompt) in the middle,
 * green tick when filled, blue chevron + ring when it is the next thing
 * to do (mockup `hf-add-car`). */
function PickRow({ label, value, placeholder, active, onPress, flat }: { label: string; value: string; placeholder: string; active: boolean; onPress: () => void; flat?: boolean }) {
  const filled = value.trim().length > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${filled ? value : 'not chosen'}. Opens a list.`}
      onPress={onPress}
      style={[flat ? styles.flatRow : styles.pickRow, active && !flat && styles.pickRowActive]}
    >
      <Text style={[styles.rowLabel, active && styles.rowLabelActive]}>{label}</Text>
      {/* 2 lines: EPA trims ("Man 5-spd, 8 cyl, 4.6 L") cut off at 320pt. */}
      <Text style={[styles.rowValue, !filled && styles.rowPlaceholder]} numberOfLines={2}>{filled ? value : placeholder}</Text>
      {filled ? (
        <MaterialCommunityIcons name="check" size={20} color="#16A34A" />
      ) : (
        <MaterialCommunityIcons name="chevron-right" size={22} color={active ? colors.primary : colors.faint} />
      )}
    </Pressable>
  );
}

function TypedRow({ label, value, placeholder, onChangeText, onBlur, autoFocus, flat }: { label: string; value: string; placeholder: string; onChangeText: (t: string) => void; onBlur?: () => void; autoFocus?: boolean; flat?: boolean }) {
  return (
    <View style={flat ? styles.flatRow : styles.pickRow}>
      <Text style={styles.rowLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={`Car ${label.toLowerCase()}`}
        style={styles.rowInput}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        autoCorrect={false}
        autoFocus={autoFocus}
      />
    </View>
  );
}

/**
 * Year · Make · Model · Trim. Each row opens a slide-up list (EPA
 * FuelEconomy.gov for 1984+, curated classics + NHTSA otherwise); any
 * list can switch to typing. `flat` = the edit form's look (rows inside
 * one white card with dividers) instead of separate rounded rows.
 */
export function VehicleRows({ form, flat = false }: { form: CarForm; flat?: boolean }) {
  const { fields, set, typed, lists, actions } = form;
  const anyTyped = typed.makeTyped || typed.modelTyped || typed.trimTyped;
  // The first empty row gets the blue "do this next" ring.
  const next = !fields.year ? 'year' : !fields.make ? 'make' : !fields.model ? 'model' : !fields.trim ? 'trim' : null;
  const carName = [fields.year, fields.make, fields.model].filter(Boolean).join(' ');

  return (
    <View style={flat ? undefined : styles.rowStack}>
      <PickRow flat={flat} label="Year" value={fields.year} placeholder="Pick the year" active={next === 'year'} onPress={actions.openYear} />
      {flat ? <View style={styles.divider} /> : null}

      {typed.makeTyped ? (
        <TypedRow flat={flat} label="Make" value={fields.make} placeholder="Type the brand" onChangeText={(t) => void actions.typeMake(t)} />
      ) : (
        <PickRow flat={flat} label="Make" value={fields.make} placeholder="Pick the brand" active={next === 'make'} onPress={actions.openMake} />
      )}
      {typed.makeTyped && lists.makeSuggestions.length > 0 ? (
        <View style={styles.suggestionBox}>
          {lists.makeSuggestions.slice(0, 6).map((m) => (
            <Pressable key={m} accessibilityRole="button" style={styles.suggestionRow} onPress={() => actions.pickSuggestedMake(m)}>
              <Text style={styles.suggestion}>{m}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {flat ? <View style={styles.divider} /> : null}

      {typed.modelTyped ? (
        <TypedRow flat={flat} label="Model" value={fields.model} placeholder="Type the model" onChangeText={(t) => { set.setModel(t); set.setTrim(''); }} />
      ) : (
        <PickRow flat={flat} label="Model" value={fields.model} placeholder="Pick the model" active={next === 'model'} onPress={actions.openModel} />
      )}
      {flat ? <View style={styles.divider} /> : null}

      {typed.trimTyped ? (
        <TypedRow flat={flat} label="Trim" value={fields.trim} placeholder="Optional, e.g. GT, Limited" onChangeText={set.setTrim} />
      ) : (
        <PickRow flat={flat} label="Trim" value={fields.trim} placeholder="Engine / gearbox (optional)" active={next === 'trim'} onPress={() => void actions.openTrim()} />
      )}

      {!flat ? (
        anyTyped ? (
          <Pressable accessibilityRole="button" style={styles.linkRow} onPress={actions.backToLists}>
            <Text style={styles.linkText}>Choose from the lists instead</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" style={styles.linkRow} onPress={actions.typeEverything}>
            <Text style={styles.linkMuted}>
              Older than 1984 or not listed? <Text style={styles.linkText}>Type it in</Text>
            </Text>
          </Pressable>
        )
      ) : null}

      <PickerSheet visible={lists.sheet === 'year'} title="Year" options={YEAR_OPTIONS} selected={fields.year} onSelect={actions.chooseYear} onClose={actions.closeSheet} />
      <PickerSheet
        visible={lists.sheet === 'make'}
        title="Make"
        options={lists.makeOptions}
        selected={fields.make}
        searchable
        loading={lists.listLoading}
        note={lists.makeNote}
        onSelect={actions.chooseMake}
        onClose={actions.closeSheet}
        manualLabel="Not listed? Type it"
        onManual={() => { actions.closeSheet(); typed.setMakeTyped(true); }}
      />
      <PickerSheet
        visible={lists.sheet === 'model'}
        title="Model"
        options={lists.modelOptions}
        selected={fields.model}
        searchable
        loading={lists.listLoading}
        note={fields.make ? `${fields.make} models${fields.year ? ` for ${fields.year}` : ''}.` : 'Pick the make first.'}
        emptyText={fields.make && fields.year ? 'No models found for this year and make. Type it instead.' : 'Pick the year and make first.'}
        onSelect={(v) => void actions.chooseModel(v)}
        onClose={actions.closeSheet}
        manualLabel="Not listed? Type it"
        onManual={() => { actions.closeSheet(); typed.setModelTyped(true); }}
      />
      <PickerSheet
        visible={lists.sheet === 'trim'}
        title="Trim"
        options={lists.trimOptions}
        selected={fields.trim}
        loading={lists.listLoading}
        note={carName ? `EPA engine / transmission options for the ${carName}.` : null}
        emptyText="No EPA trims for this car (common before 1984). Type it, or leave it blank."
        onSelect={actions.chooseTrim}
        onClose={actions.closeSheet}
        manualLabel="Not listed? Type it"
        onManual={() => { actions.closeSheet(); typed.setTrimTyped(true); }}
      />
    </View>
  );
}

/** Six common swatches; "+" shows the full palette. */
export function ColorSwatches({ color, onChange }: { color: string | null; onChange: (c: string | null) => void }) {
  const [showAll, setShowAll] = useState(() => !!color && !QUICK_COLOR_NAMES.includes(color));
  // Quick swatches in the mockup's order (red, blue, green, silver,
  // black, white); "+" shows the full palette.
  const quick = QUICK_COLOR_NAMES.map((name) => CAR_COLORS.find((c) => c.name === name)).filter((c): c is (typeof CAR_COLORS)[number] => !!c);
  const palette = showAll ? CAR_COLORS : quick;
  return (
    <View style={styles.swatchRow}>
      {palette.map((c) => {
        const on = color === c.name;
        return (
          <Pressable
            key={c.name}
            accessibilityRole="button"
            accessibilityLabel={on ? `${c.name}, selected` : c.name}
            accessibilityState={{ selected: on }}
            hitSlop={6}
            onPress={() => onChange(on ? null : c.name)}
            style={[styles.swatchRing, on && styles.swatchRingOn]}
          >
            <View style={[styles.swatch, { backgroundColor: c.hex }, isLightHex(c.hex) && styles.swatchLight]} />
          </Pressable>
        );
      })}
      {!showAll ? (
        <Pressable accessibilityRole="button" accessibilityLabel="More colours" hitSlop={6} onPress={() => setShowAll(true)} style={styles.swatchRing}>
          <View style={[styles.swatch, styles.swatchMore]}>
            <MaterialCommunityIcons name="plus" size={18} color={colors.muted} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

export function DurationChips({ form }: { form: CarForm }) {
  const question = durationQuestion(form.fields.status);
  if (!question) return null;
  const value = form.fields.ownershipDuration;
  return (
    <View>
      <Text style={styles.fieldLabel}>{question}</Text>
      <View style={styles.chipRow}>
        {DURATION_OPTIONS.map(([v, label]) => {
          const on = value === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => form.set.setOwnershipDuration(on ? null : v)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Nickname, how long, the story (with tap-to-start prompts), fun fact. */
export function StoryFields({ form }: { form: CarForm }) {
  const { fields, set } = form;
  return (
    <View style={styles.storyStack}>
      <View>
        <Text style={styles.fieldLabel}>Nickname</Text>
        <TextInput
          accessibilityLabel="Car nickname"
          style={styles.input}
          value={fields.nickname}
          onChangeText={set.setNickname}
          placeholder="e.g. The Pony, Old Betsy"
          placeholderTextColor={colors.placeholder}
        />
      </View>
      <DurationChips form={form} />
      <View>
        <Text style={styles.fieldLabel}>The story</Text>
        <TextInput
          accessibilityLabel="Car story"
          style={[styles.input, styles.storyInput]}
          value={fields.memories}
          onChangeText={set.setMemories}
          placeholder="Bought it with paint-job money. Drove it to prom…"
          placeholderTextColor={colors.placeholder}
          multiline
          textAlignVertical="top"
        />
        <View style={styles.promptRow}>
          {storyPromptsFor(fields.status).map((p) => (
            <Pressable
              key={p.label}
              accessibilityRole="button"
              accessibilityLabel={`Start the story with: ${p.label}`}
              onPress={() => set.setMemories(appendStoryStarter(fields.memories, p.starter))}
              style={styles.prompt}
            >
              <Text style={styles.promptText}>+ {p.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>Tip: one memory beats a spec sheet.</Text>
      </View>
      <View>
        <Text style={styles.fieldLabel}>Fun fact (optional)</Text>
        <TextInput
          accessibilityLabel="Fun fact about this car"
          style={styles.input}
          value={fields.funFact}
          onChangeText={set.setFunFact}
          placeholder="A quirky detail about this car"
          placeholderTextColor={colors.placeholder}
        />
      </View>
    </View>
  );
}

export const partStyles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: space.md + 2, ...cardShadow },
});

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  flexShrink: { flex: 1, minWidth: 0 },
  iconBox: { alignItems: 'center', justifyContent: 'center', borderRadius: 14 },

  badge: { alignSelf: 'flex-start', backgroundColor: colors.accentSoft, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: font.tiny - 1, fontWeight: '700', color: '#92400E' },

  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: space.md,
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  previewArt: { width: 118, height: 74, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F3EEE6' },
  previewTitle: { fontFamily: font.brandFamily, fontSize: font.title, color: colors.ink, marginTop: space.xs, lineHeight: 23 },
  previewSub: { fontSize: font.small, color: colors.faint, marginTop: 2 },

  sectionLabel: { fontSize: font.tiny, fontWeight: '700', color: colors.accent, letterSpacing: 0.7, marginLeft: space.xs, marginBottom: space.sm },
  fieldLabel: { fontSize: font.small, fontWeight: '600', color: colors.muted, marginBottom: space.sm },
  hint: { fontSize: font.tiny, color: colors.muted, marginTop: space.sm },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Selected chip = gold, matching the mockup's "First car" chip.
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.gold, borderWidth: 2, paddingHorizontal: 13 },
  chipText: { fontSize: font.label, color: colors.text },
  chipTextOn: { color: '#92400E', fontWeight: '700' },

  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: MIN_TAP,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: '100%',
  },
  memberChipOn: { borderColor: colors.primary, borderWidth: 2, paddingLeft: 5, paddingRight: 13, backgroundColor: colors.primarySoft },
  initials: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.paperDeep, alignItems: 'center', justifyContent: 'center' },
  initialsOn: { backgroundColor: colors.gold },
  initialsText: { fontFamily: font.brandHeavyFamily, fontSize: 11, color: colors.goldInk },
  memberName: { fontSize: font.label, color: colors.text, flexShrink: 1 },
  memberNameOn: { color: colors.primaryDark, fontWeight: '700' },

  rowStack: { gap: 10 },
  pickRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pickRowActive: { borderWidth: 2, borderColor: colors.primary, paddingHorizontal: space.lg - 1 },
  flatRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  divider: { height: 1, backgroundColor: colors.surfaceAlt },
  rowLabel: { width: 58, fontSize: font.label, color: colors.muted },
  rowLabelActive: { color: colors.primary, fontWeight: '700' },
  rowValue: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.ink },
  rowPlaceholder: { fontWeight: '400', color: colors.muted },
  rowInput: { flex: 1, fontSize: font.body, color: colors.ink, paddingVertical: space.md, fontWeight: '600' },

  linkRow: { minHeight: MIN_TAP, justifyContent: 'center' },
  linkMuted: { fontSize: font.label, color: colors.muted },
  linkText: { fontSize: font.label, color: colors.primary, fontWeight: '700' },

  suggestionBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  suggestionRow: { minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  suggestion: { fontSize: font.body, color: colors.ink },

  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // 40pt ring + 6pt hitSlop each side ≈ 52pt tap target.
  swatchRing: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  swatchRingOn: { borderColor: colors.ink },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  swatchLight: { borderWidth: 1, borderColor: colors.borderStrong },
  swatchMore: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },

  storyStack: { gap: space.lg },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    fontSize: font.body,
    color: colors.ink,
    backgroundColor: colors.paper,
    minHeight: MIN_TAP + 4,
  },
  storyInput: { minHeight: 110, lineHeight: 22 },
  promptRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  prompt: { minHeight: 32, justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: space.md, paddingHorizontal: 10 },
  promptText: { fontSize: font.tiny, color: colors.primaryDark },
});
