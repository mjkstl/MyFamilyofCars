import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { TREE, type TreeLayout, type TreeNode } from '@/utils/familyTreeLayout';
import { getColorHex, isLightHex } from '@/utils/carColors';
import { initialsFor } from '@/utils/initials';
import { colors, font } from '@/theme/tokens';
import type { Member } from '@/types/database';

/**
 * The Family Tree "generations canvas" (v2 slice 3, mockup hf-tree):
 * white dotted card, one row per generation, elbow lines from parents to
 * children, + / − zoom buttons, drag to pan in any direction.
 *
 * Positions come from `layoutFamilyTree` (pure, unit-tested). This file
 * only draws them. Lines are thin Views, not SVG — the app has no
 * react-native-svg package and slice 3 adds no packages.
 *
 * Zoom is a scale transform on one inner view, inside a scroll area sized
 * to the SCALED content, so scrolling always reaches the edges. It opens
 * at the zoom that fits the whole width, but never above 100% and never
 * below READABLE_ZOOM (smaller makes 13pt names ~8pt — unreadable on a
 * phone); a wider tree then opens centred on you and pans. +/− step
 * through ZOOM_LEVELS, down to 50% to see a big family at once.
 */

export const ZOOM_LEVELS = [0.5, 0.65, 0.8, 1, 1.2, 1.4] as const;
export const READABLE_ZOOM = 0.8;

/** Zoom level to open at: the largest that fits the width, within [READABLE_ZOOM, 1]. */
export function fitZoom(frameWidth: number, contentWidth: number): number {
  if (frameWidth <= 0 || contentWidth <= 0) return 1;
  const ratio = frameWidth / contentWidth;
  const fitting = ZOOM_LEVELS.filter((z) => z >= READABLE_ZOOM && z <= Math.min(1, ratio));
  return fitting.length ? fitting[fitting.length - 1] : READABLE_ZOOM;
}

/** Soft avatar colours from the mockup, picked by join order. */
const AVATAR_TINTS = [
  { bg: '#FDE7E7', ink: '#991B1B' },
  { bg: '#E6F4EA', ink: '#166534' },
  { bg: '#EDE9FE', ink: '#5B21B6' },
  { bg: '#DBEAFE', ink: '#1E3A8A' },
  { bg: '#FCE7F3', ink: '#9D174D' },
  { bg: '#E0F2FE', ink: '#075985' },
] as const;

export interface MemberCarSummary {
  count: number;
  /** Colour name of their most recent car, for the little car icon. */
  color: string | null;
}

const AVATAR = 46;
const RING = 56;

function carLine(count: number): string {
  if (count === 0) return 'No cars yet';
  return `${count} ${count === 1 ? 'car' : 'cars'}`;
}

function Avatar({ member, tintIndex, isYou, overlap }: { member: Member; tintIndex: number; isYou: boolean; overlap: boolean }) {
  const tint = AVATAR_TINTS[tintIndex % AVATAR_TINTS.length];
  const face = member.avatar_url ? (
    <Image source={{ uri: member.avatar_url }} style={styles.avatarImage} accessibilityIgnoresInvertColors />
  ) : (
    <Text style={[styles.initials, { color: isYou ? colors.goldInk : tint.ink }]} allowFontScaling={false}>
      {initialsFor(member.display_name)}
    </Text>
  );
  return (
    <View style={[styles.ringSlot, overlap && styles.overlap]}>
      <View style={isYou ? styles.youRing : undefined}>
        <View style={[styles.avatar, { backgroundColor: isYou ? colors.gold : tint.bg }]}>{face}</View>
      </View>
    </View>
  );
}

function PeopleNode({
  node,
  tintOf,
  summaryOf,
  currentMemberId,
  onOpenMember,
  onEditMember,
}: {
  node: TreeNode;
  tintOf: (id: string) => number;
  summaryOf: (id: string) => MemberCarSummary;
  currentMemberId: string | null;
  onOpenMember: (m: Member) => void;
  onEditMember: (m: Member) => void;
}) {
  const people = node.members;
  const includesYou = people.some((m) => m.id === currentMemberId);
  const total = people.reduce((sum, m) => sum + summaryOf(m.id).count, 0);
  const colorName = people.map((m) => summaryOf(m.id).color).find(Boolean) ?? null;
  const carHex = colorName ? getColorHex(colorName) : colors.faint;
  const name = people.map((m) => m.display_name).join(' & ');

  // Each person is their own button (a couple = two buttons), so a
  // screen reader and a thumb can reach either one. Long-press edits.
  return (
    <View style={[styles.node, { left: node.x, top: node.y, width: node.width }]}>
      <View style={styles.avatarRow}>
        {people.map((m, i) => (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={`${m.display_name}${m.id === currentMemberId ? ' (you)' : ''}, ${carLine(summaryOf(m.id).count)}. Open their cars.`}
            accessibilityHint="Long-press to edit their name or photo"
            onPress={() => onOpenMember(m)}
            onLongPress={() => onEditMember(m)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Avatar member={m} tintIndex={tintOf(m.id)} isYou={m.id === currentMemberId} overlap={i > 0} />
          </Pressable>
        ))}
      </View>
      <Pressable
        // The words under a couple open the first person; under one
        // person, the same as tapping the face. Hidden from screen
        // readers because the avatar buttons already say all of it.
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onPress={() => onOpenMember(people[0])}
        onLongPress={() => onEditMember(people[0])}
        style={styles.labelBlock}
      >
        <Text style={[styles.name, includesYou && styles.nameYou]} numberOfLines={2}>
          {name}
          {includesYou ? <Text style={styles.youTag}> · you</Text> : null}
        </Text>
        <View style={styles.carRow}>
          {total > 0 ? (
            <MaterialCommunityIcons
              name="car-side"
              size={16}
              color={carHex}
              // A white car on a white card needs an outline-ish backdrop.
              style={isLightHex(carHex) ? styles.paleCar : undefined}
            />
          ) : null}
          <Text style={styles.carCount} numberOfLines={1}>{carLine(total)}</Text>
        </View>
      </Pressable>
    </View>
  );
}

function AddNode({ node, onAddChild }: { node: TreeNode; onAddChild: (parentId: string) => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add a child to the tree"
      onPress={() => node.parentMemberId && onAddChild(node.parentMemberId)}
      style={({ pressed }) => [styles.node, styles.addNode, { left: node.x, top: node.y, width: node.width }, pressed && styles.pressed]}
    >
      <View style={styles.ringSlot}>
        <View style={styles.addCircle}>
          <MaterialCommunityIcons name="plus" size={22} color={colors.muted} />
        </View>
      </View>
      <Text style={styles.addLabel}>Add child</Text>
    </Pressable>
  );
}

export default function FamilyTreeCanvas({
  layout,
  members,
  summaryOf,
  currentMemberId,
  onOpenMember,
  onEditMember,
  onAddChild,
  overlay,
  overlaySpace = 0,
}: {
  layout: TreeLayout;
  /** Join order (for avatar colours). */
  members: Member[];
  summaryOf: (memberId: string) => MemberCarSummary;
  currentMemberId: string | null;
  onOpenMember: (m: Member) => void;
  onEditMember: (m: Member) => void;
  onAddChild: (parentMemberId: string) => void;
  /** Pinned to the bottom of the card (the invite banner). */
  overlay?: React.ReactNode;
  /** Extra scroll room so the last row can scroll clear of the overlay. */
  overlaySpace?: number;
}) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  const userZoomed = useRef(false);
  const hScroll = useRef<ScrollViewInstance>(null);

  const tintIndex = useMemo(() => new Map(members.map((m, i) => [m.id, i])), [members]);
  const tintOf = (id: string) => tintIndex.get(id) ?? 0;

  // Until the user picks a zoom, keep fitting the width (also after a
  // rotation or when a new member makes the tree wider).
  useEffect(() => {
    if (frame.width > 0 && !userZoomed.current) setZoom(fitZoom(frame.width, layout.width));
  }, [frame.width, layout.width]);

  const z = zoom ?? 1;
  const scaledW = layout.width * z;
  const scaledH = layout.height * z;
  const contentW = Math.max(frame.width, scaledW);
  const contentH = Math.max(frame.height, scaledH + overlaySpace);
  const offsetX = (contentW - scaledW) / 2;

  // Open centred on you when the tree is wider than the card.
  useEffect(() => {
    if (zoom === null || layout.focusX === null || scaledW <= frame.width) return;
    const x = Math.max(0, Math.min(layout.focusX * z - frame.width / 2, scaledW - frame.width));
    const id = setTimeout(() => hScroll.current?.scrollTo({ x, animated: false }), 0);
    return () => clearTimeout(id);
    // Only on first fit / zoom changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, frame.width]);

  const step = (dir: 1 | -1) => {
    const current = ZOOM_LEVELS.findIndex((level) => level >= z - 0.001);
    const next = ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, (current === -1 ? 3 : current) + dir))];
    userZoomed.current = true;
    setZoom(next);
  };
  const canZoomIn = z < ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  const canZoomOut = z > ZOOM_LEVELS[0];

  const onFrameLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== frame.width || height !== frame.height) setFrame({ width, height });
  };

  return (
    <View style={styles.frame} onLayout={onFrameLayout}>
      {frame.width > 0 && zoom !== null ? (
        <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ height: contentH }} showsVerticalScrollIndicator={false}>
          <ScrollView
            ref={hScroll}
            horizontal
            contentContainerStyle={{ width: contentW, height: contentH }}
            showsHorizontalScrollIndicator={false}
          >
            {/* Dot paper scrolls with the tree, so dragging feels like
                moving a sheet. Tile = assets/tree-dots(@2x/@3x).png. */}
            <Image
              source={require('../../assets/tree-dots.png')}
              resizeMode="repeat"
              style={{ position: 'absolute', left: 0, top: 0, width: contentW, height: contentH }}
              accessibilityIgnoresInvertColors
            />
            <View
              accessibilityRole="none"
              style={{
                position: 'absolute',
                left: offsetX,
                top: 0,
                width: layout.width,
                height: layout.height,
                // Scale about the top-left corner (translate, then scale
                // about the centre = same thing; works on iOS and web).
                transform: [
                  { translateX: -(layout.width - scaledW) / 2 },
                  { translateY: -(layout.height - scaledH) / 2 },
                  { scale: z },
                ],
              }}
            >
              {layout.lines.map((line, i) => (
                <View key={i} style={[styles.line, { left: line.x, top: line.y, width: line.width, height: line.height }]} />
              ))}
              {layout.nodes.map((node) =>
                node.kind === 'add' ? (
                  <AddNode key={node.id} node={node} onAddChild={onAddChild} />
                ) : (
                  <PeopleNode
                    key={node.id}
                    node={node}
                    tintOf={tintOf}
                    summaryOf={summaryOf}
                    currentMemberId={currentMemberId}
                    onOpenMember={onOpenMember}
                    onEditMember={onEditMember}
                  />
                ),
              )}
            </View>
          </ScrollView>
        </ScrollView>
      ) : null}

      <View style={styles.zoomColumn}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
          accessibilityState={{ disabled: !canZoomIn }}
          disabled={!canZoomIn}
          hitSlop={4}
          onPress={() => step(1)}
          style={({ pressed }) => [styles.zoomButton, !canZoomIn && styles.zoomDisabled, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="plus" size={20} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
          accessibilityState={{ disabled: !canZoomOut }}
          disabled={!canZoomOut}
          hitSlop={4}
          onPress={() => step(-1)}
          style={({ pressed }) => [styles.zoomButton, !canZoomOut && styles.zoomDisabled, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="minus" size={20} color={colors.text} />
        </Pressable>
      </View>

      {overlay ? <View style={styles.overlay}>{overlay}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.paperDeep,
  },
  line: { position: 'absolute', backgroundColor: colors.borderStrong, borderRadius: 1 },
  node: { position: 'absolute', alignItems: 'center', height: TREE.nodeHeight },
  avatarRow: { flexDirection: 'row', justifyContent: 'center', height: RING },
  ringSlot: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  overlap: { marginLeft: -22 },
  youRing: { borderWidth: 3, borderColor: colors.primary, borderRadius: RING / 2, padding: 2 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  initials: { fontFamily: font.brandHeavyFamily, fontSize: 16 },
  labelBlock: { alignItems: 'center', marginTop: 2, maxWidth: '100%' },
  name: { fontSize: 13, fontWeight: '700', color: colors.ink, textAlign: 'center', lineHeight: 17 },
  nameYou: { fontWeight: '800' },
  youTag: { color: colors.primary, fontWeight: '800' },
  carRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  paleCar: { textShadowColor: colors.faint, textShadowRadius: 1 },
  carCount: { fontSize: 11, fontWeight: '600', color: colors.muted },
  addNode: { justifyContent: 'flex-start' },
  addCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2 },
  zoomColumn: { position: 'absolute', right: 12, top: 12, gap: 8 },
  // 36pt button + 4pt hitSlop on each side = 44pt tap target.
  zoomButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomDisabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  overlay: { position: 'absolute', left: 12, right: 12, bottom: 12 },
});
