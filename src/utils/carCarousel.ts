/**
 * Geometry for a person's car carousel (member car screen).
 *
 * Why: with one full-width card per page there was no sign that more
 * cars existed — Malcolm (iPhone, 2026-11-29) thought his card held one
 * car until he happened to swipe. With 2+ cars the card is now a little
 * narrower and centred, so the edge of the next (and previous) car
 * "peeks" in from the side — the standard iOS cue that you can swipe —
 * plus page dots under the card.
 *
 * Layout (2+ cars), all in points:
 *   | pad | [GAP/2 card GAP/2] [GAP/2 card GAP/2] … | pad |
 *   pad = side − GAP/2, where side = (screen − card) / 2
 * Each item is `interval` = card + GAP wide, so car k is centred exactly
 * when the list is scrolled to k × interval, and the last car can be
 * reached (max scroll = (count − 1) × interval). Pure so it is testable.
 */
export const PEEK = 20;
export const GAP = 10;
export const MAX_CARD = 440;
export const SINGLE_MARGIN = 16;
/** More cars than this and dots get too long; the "n of N" pill still shows. */
export const MAX_DOTS = 8;

export type CarouselGeometry = {
  several: boolean;
  cardWidth: number;
  /** Width of one item (card + GAP), = snap interval. Full screen for 1 car. */
  interval: number;
  /** Padding at both ends of the list's content. */
  edgePadding: number;
};

export function carouselGeometry(screenWidth: number, count: number): CarouselGeometry {
  const width = Math.max(0, screenWidth);
  if (count < 2) {
    return { several: false, cardWidth: Math.min(width - SINGLE_MARGIN * 2, MAX_CARD), interval: width, edgePadding: 0 };
  }
  const cardWidth = Math.max(0, Math.min(width - 2 * (PEEK + GAP), MAX_CARD));
  const side = (width - cardWidth) / 2;
  return { several: true, cardWidth, interval: cardWidth + GAP, edgePadding: side - GAP / 2 };
}

/** Which car is centred for a horizontal scroll offset. */
export function indexForOffset(offsetX: number, interval: number, count: number): number {
  if (count <= 0 || interval <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(offsetX / interval)));
}

/** Scroll offset that centres car `index`. */
export function offsetForIndex(index: number, interval: number): number {
  return Math.max(0, index) * interval;
}
