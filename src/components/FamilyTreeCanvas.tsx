import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { TREE, thumbsPerRow, type TreeLayout, type TreeNode } from '@/utils/familyTreeLayout';
import { getColorHex, isLightHex, softTint } from '@/utils/carColors';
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
 *
 * PINCH (Malcolm, 2026-11-29: "we must have the pinch zoom"): a two-
 * finger pinch from react-native-gesture-handler (already installed —
 * no new package) zooms smoothly anywhere between MIN_ZOOM and
 * MAX_ZOOM, keeping the spot between your fingers still. While the two
 * fingers are down, the scroll areas are paused so they don't fight the
 * pinch; one finger still drags.
 *
 * MUST be built with `Gesture.Pinch()`, NOT the newer `usePinchGesture`
 * hook. Root cause of the beige blank screen in Expo Go (2026-11-29):
 * hook-made gestures render through a new native view,
 * `RNGestureHandlerDetector`, that Expo Go's built-in native code could
 * not draw, and it failed silently. `Gesture.Pinch()` goes through the
 * older detector, the same path react-native-draggable-flatlist (the
 * Reorder Cars screen) already uses on Malcolm's iPhone.
 */

export const ZOOM_LEVELS = [0.5, 0.65, 0.8, 1, 1.2, 1.4] as const;
export const READABLE_ZOOM = 0.8;
export const MIN_ZOOM = ZOOM_LEVELS[0];
export const MAX_ZOOM = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

/** Next button step from any (possibly pinched, in-between) zoom. */
export function stepZoom(current: number, dir: 1 | -1): number {
  if (dir === 1) return ZOOM_LEVELS.find((z) => z > current + 0.001) ?? MAX_ZOOM;
  return [...ZOOM_LEVELS].reverse().find((z) => z < current - 0.001) ?? MIN_ZOOM;
}

/**
 * Where to scroll so the canvas point under the fingers stays under the
 * fingers after zooming from `oldZ` to `newZ`. `pad*` is the centring
 * margin when the tree is narrower than the card. Pure → unit-tested.
 */
export function focalScroll(args: {
  scroll: number;
  focal: number;
  oldZ: number;
  newZ: number;
  oldPad: number;
  newPad: number;
  contentSize: number;
  frameSize: number;
}): number {
  const { scroll, focal, oldZ, newZ, oldPad, newPad, contentSize, frameSize } = args;
  const point = (scroll + focal - oldPad) / oldZ;
  const next = point * newZ + newPad - focal;
  return Math.max(0, Math.min(next, Math.max(0, contentSize - frameSize)));
}

/** Zoom level to open at: the largest that fits the width, within [READABLE_ZOOM, 1]. */
export function fitZoom(frameWidth: number, contentWidth: number): number {
  if (frameWidth <= 0 || contentWidth <= 0) return 1;
  const ratio = frameWidth / contentWidth;
  const fitting = ZOOM_LEVELS.filter((z) => z >= READABLE_ZOOM && z <= Math.min(1, ratio));
  return fitting.length ? fitting[fitting.length - 1] : READABLE_ZOOM;
}

/** The + / − column (mockup hf-tree: top-right, 12pt in, 36pt buttons).
 * The styles below use these numbers, so the rule and the drawing agree. */
export const ZOOM_CONTROLS = { right: 12, top: 12, size: 36, gap: 8, clearance: 6 } as const;

/** Horizontal scroll the canvas opens at: centred on you when the tree
 * is wider than the card, otherwise 0. Same maths as the open effect. */
export function startScrollX(focusX: number | null, zoom: number, scaledW: number, frameWidth: number): number {
  if (focusX === null || scaledW <= frameWidth) return 0;
  return Math.max(0, Math.min(focusX * zoom - frameWidth / 2, scaledW - frameWidth));
}

/**
 * Tree round 4 (Malcolm, iPhone: the +/− buttons covered "Dad"): empty
 * space to add above the top row so that, at the START position, no node
 * sits under the zoom column. 0 when nothing collides, so a normal tree
 * looks exactly like the mockup; otherwise just enough to clear the
 * buttons. Pure → unit-tested.
 *
 * `offsetX` is the centring margin when the tree is narrower than the
 * card; `scrollX` is the horizontal scroll it opens at (startScrollX).
 */
export function controlsTopInset(args: {
  nodes: readonly { x: number; y: number; width: number }[];
  zoom: number;
  offsetX: number;
  scrollX: number;
  frameWidth: number;
}): number {
  const { nodes, zoom, offsetX, scrollX, frameWidth } = args;
  if (frameWidth <= 0) return 0;
  const c = ZOOM_CONTROLS;
  const left = frameWidth - c.right - c.size - c.clearance;
  const bottom = c.top + c.size * 2 + c.gap + c.clearance;
  let inset = 0;
  for (const n of nodes) {
    const screenLeft = offsetX + n.x * zoom - scrollX;
    const screenRight = screenLeft + n.width * zoom;
    const screenTop = n.y * zoom;
    if (screenRight > left && screenLeft < frameWidth && screenTop < bottom) inset = Math.max(inset, bottom - screenTop);
  }
  return Math.ceil(inset);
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

/** One small car picture under a face on the tree. */
export interface CarThumb {
  id: string;
  /** Their photo, if any; otherwise a car icon in the car's colour. */
  uri: string | null;
  color: string | null;
}

export interface MemberCarSummary {
  count: number;
  /** Colour name of their most recent car. */
  color: string | null;
  /** Their first cars in their own order (at most THUMBS_SHOWN). */
  thumbs: CarThumb[];
}

/** Most photos a node shows (every car up to this; the last tile says
 * "+N" beyond it). Photos wrap: 2 per row for one person, 3 for a
 * couple — the layout makes the node taller to fit (nodeHeightFor). */
export const THUMBS_SHOWN = TREE.maxThumbs;
const THUMB_W = TREE.thumbW;
const THUMB_H = TREE.thumbH;
const THUMB_GAP = TREE.thumbGap;

/** Photos per row across a node: 2 for one person, 3 for a couple. */
export function thumbsFor(nodeWidth: number): number {
  return thumbsPerRow(nodeWidth);
}

function Thumb({ thumb, more }: { thumb: CarThumb; more: number }) {
  const hex = thumb.color ? getColorHex(thumb.color) : colors.primary;
  return (
    // A pale car (white/silver) gets a dark tile so its icon stays visible.
    <View style={[styles.thumb, !thumb.uri && { backgroundColor: isLightHex(hex) ? colors.text : softTint(hex) }]}>
      {thumb.uri ? (
        // contain, not cover: the car stays bumper-to-bumper (UI notes #1).
        <Image source={{ uri: thumb.uri }} style={styles.thumbImage} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <MaterialCommunityIcons name="car-side" size={22} color={hex} />
      )}
      {more > 0 ? (
        <View style={styles.thumbMore}>
          <Text style={styles.thumbMoreText} allowFontScaling={false}>+{more}</Text>
        </View>
      ) : null}
    </View>
  );
}

const AVATAR = 46;
const RING = TREE.avatarBottom;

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
  // A couple shows the first person's cars first, then the partner's.
  // Every car (up to THUMBS_SHOWN), wrapping onto more rows. Before
  // 2026-11-29 only 2 fitted one person and a dark "+1" COVERED the 2nd
  // photo, so a 3-car person looked like they had one car.
  const thumbs = people.flatMap((m) => summaryOf(m.id).thumbs).slice(0, THUMBS_SHOWN);
  const perRow = thumbsFor(node.width);
  const rowWidth = Math.min(thumbs.length, perRow) * (THUMB_W + THUMB_GAP) - THUMB_GAP;
  const name = people.map((m) => m.display_name).join(' & ');

  // Each person is their own button (a couple = two buttons), so a
  // screen reader and a thumb can reach either one. Long-press edits.
  return (
    <View style={[styles.node, { left: node.x, top: node.y, width: node.width, height: node.height }]}>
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
        {total > 0 ? (
          <View style={[styles.thumbRow, { width: rowWidth }]}>
            {thumbs.map((t, i) => (
              <Thumb key={t.id} thumb={t} more={i === thumbs.length - 1 ? total - thumbs.length : 0} />
            ))}
          </View>
        ) : (
          <Text style={styles.carCount} numberOfLines={1}>{carLine(0)}</Text>
        )}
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
  const [pinching, setPinching] = useState(false);
  const userZoomed = useRef(false);
  const hScroll = useRef<ScrollViewInstance>(null);
  const vScroll = useRef<ScrollViewInstance>(null);
  // Live scroll position (kept in refs: changes every frame, no re-render).
  const scrollPos = useRef({ x: 0, y: 0 });
  // Where to scroll right after the next zoom re-render (pinch focal point).
  const pendingScroll = useRef<{ x: number; y: number } | null>(null);
  const pinchStart = useRef(1);
  // True once the canvas has made its opening scroll. From then on the
  // zoom-column check uses where the user actually is, not where the
  // canvas would open (the tree can grow while you look at it — e.g.
  // placing someone from the "Not on the tree yet" shelf).
  const opened = useRef(false);

  const tintIndex = useMemo(() => new Map(members.map((m, i) => [m.id, i])), [members]);
  const tintOf = (id: string) => tintIndex.get(id) ?? 0;

  // Until the user picks a zoom, keep fitting the width (also after a
  // rotation or when a new member makes the tree wider).
  useEffect(() => {
    if (frame.width > 0 && !userZoomed.current) setZoom(fitZoom(frame.width, layout.width));
  }, [frame.width, layout.width]);

  const z = zoom ?? 1;
  // Space kept above the top row so the zoom column never covers a node
  // at the start position (see controlsTopInset). Worked out while the
  // tree is still at its opening zoom; frozen once the user zooms, so
  // nothing jumps under their fingers.
  const [topInset, setTopInset] = useState(0);
  const sizeAt = (zz: number) => {
    const scaledW = layout.width * zz;
    const scaledH = layout.height * zz;
    const contentW = Math.max(frame.width, scaledW);
    const contentH = Math.max(frame.height, scaledH + topInset + overlaySpace);
    return { scaledW, scaledH, contentW, contentH, padX: (contentW - scaledW) / 2 };
  };
  const { scaledW, scaledH, contentW, contentH, padX: offsetX } = sizeAt(z);

  useEffect(() => {
    if (zoom === null || userZoomed.current || frame.width <= 0) return;
    const scrollX = opened.current ? scrollPos.current.x : startScrollX(layout.focusX, zoom, scaledW, frame.width);
    setTopInset(controlsTopInset({ nodes: layout.nodes, zoom, offsetX, scrollX, frameWidth: frame.width }));
  }, [zoom, layout, frame.width, scaledW, offsetX]);

  // Open centred on you when the tree is wider than the card.
  useEffect(() => {
    if (zoom === null || userZoomed.current) return;
    if (layout.focusX === null || scaledW <= frame.width) {
      opened.current = true;
      return;
    }
    const x = startScrollX(layout.focusX, z, scaledW, frame.width);
    const id = setTimeout(() => {
      hScroll.current?.scrollTo({ x, animated: false });
      scrollPos.current = { ...scrollPos.current, x };
      opened.current = true;
    }, 0);
    return () => clearTimeout(id);
    // Only on first fit, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, frame.width]);

  // After a zoom re-render, apply the scroll that keeps the focal point
  // (pinch fingers, or the card's centre for +/−) in place.
  useLayoutEffect(() => {
    const target = pendingScroll.current;
    if (!target) return;
    pendingScroll.current = null;
    hScroll.current?.scrollTo({ x: target.x, animated: false });
    vScroll.current?.scrollTo({ y: target.y, animated: false });
    scrollPos.current = target;
  }, [zoom]);

  /** Zoom to `next`, keeping the card point (fx, fy) still. */
  const zoomAround = (next: number, fx: number, fy: number) => {
    const oldZ = z;
    const newZ = clampZoom(next);
    if (Math.abs(newZ - oldZ) < 0.0005) return;
    const before = sizeAt(oldZ);
    const after = sizeAt(newZ);
    pendingScroll.current = {
      x: focalScroll({ scroll: scrollPos.current.x, focal: fx, oldZ, newZ, oldPad: before.padX, newPad: after.padX, contentSize: after.contentW, frameSize: frame.width }),
      y: focalScroll({ scroll: scrollPos.current.y, focal: fy, oldZ, newZ, oldPad: topInset, newPad: topInset, contentSize: after.contentH, frameSize: frame.height }),
    };
    userZoomed.current = true;
    setZoom(newZ);
  };

  // Latest zoom + zoomAround for the pinch callbacks, refreshed after
  // every render (refs must not be written during render).
  const live = useRef({ z, zoomAround });
  useLayoutEffect(() => {
    live.current = { z, zoomAround };
  });
  // Built once so the native gesture is not detached and re-attached on
  // every render. runOnJS(true): plain JavaScript callbacks, no worklets.
  // Lint exception (this one rule, this one line): the linter cannot see
  // that the builder only STORES these callbacks; refs are read when the
  // fingers move, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pinch] = useState(() =>
    Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        pinchStart.current = live.current.z;
        setPinching(true);
      })
      .onUpdate((e) => live.current.zoomAround(pinchStart.current * e.scale, e.focalX, e.focalY))
      .onFinalize(() => setPinching(false)),
  );

  const step = (dir: 1 | -1) => zoomAround(stepZoom(z, dir), frame.width / 2, frame.height / 2);
  const canZoomIn = z < MAX_ZOOM - 0.001;
  const canZoomOut = z > MIN_ZOOM + 0.001;
  const onH = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollPos.current = { ...scrollPos.current, x: e.nativeEvent.contentOffset.x };
  };
  const onV = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollPos.current = { ...scrollPos.current, y: e.nativeEvent.contentOffset.y };
  };

  const onFrameLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== frame.width || height !== frame.height) setFrame({ width, height });
  };

  return (
    <View style={styles.frame} onLayout={onFrameLayout}>
      <GestureDetector gesture={pinch}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
      {frame.width > 0 && zoom !== null ? (
        <ScrollView
          ref={vScroll}
          style={StyleSheet.absoluteFill}
          contentContainerStyle={{ height: contentH }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!pinching}
          onScroll={onV}
          scrollEventThrottle={16}
        >
          <ScrollView
            ref={hScroll}
            horizontal
            contentContainerStyle={{ width: contentW, height: contentH }}
            showsHorizontalScrollIndicator={false}
            scrollEnabled={!pinching}
            onScroll={onH}
            scrollEventThrottle={16}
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
                top: topInset,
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
      </View>
      </GestureDetector>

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
  // White backing so the connector line (which starts under the avatar)
  // runs BEHIND the name and photos instead of through them.
  labelBlock: { alignItems: 'center', marginTop: 2, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: 6, paddingHorizontal: 4, paddingBottom: 2 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: THUMB_GAP, marginTop: 4 },
  thumb: {
    width: THUMB_W,
    height: THUMB_H,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.paperDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: { width: '100%', height: '100%' },
  thumbMore: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.62)', alignItems: 'center', justifyContent: 'center' },
  thumbMoreText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  name: { fontSize: 13, fontWeight: '700', color: colors.ink, textAlign: 'center', lineHeight: 17 },
  nameYou: { fontWeight: '800' },
  youTag: { color: colors.primary, fontWeight: '800' },
  carCount: { fontSize: 11, fontWeight: '600', color: colors.muted, marginTop: 2 },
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
  addLabel: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2, backgroundColor: colors.surface, borderRadius: 6, paddingHorizontal: 4 },
  zoomColumn: { position: 'absolute', right: ZOOM_CONTROLS.right, top: ZOOM_CONTROLS.top, gap: ZOOM_CONTROLS.gap },
  // 36pt button + 4pt hitSlop on each side = 44pt tap target.
  zoomButton: {
    width: ZOOM_CONTROLS.size,
    height: ZOOM_CONTROLS.size,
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
