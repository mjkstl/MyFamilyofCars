import { GAP, carouselGeometry, indexForOffset, offsetForIndex } from '@/utils/carCarousel';
import { describeError } from '@/utils/describeError';

describe('car carousel geometry (peek + dots)', () => {
  it('one car = full-width page, no peek', () => {
    expect(carouselGeometry(390, 1)).toEqual({ several: false, cardWidth: 358, interval: 390, edgePadding: 0 });
  });
  it.each([390, 320, 430])('%ipt: card centred, neighbours peek, last car reachable', (w) => {
    const g = carouselGeometry(w, 3);
    expect(g.several).toBe(true);
    expect(g.cardWidth).toBe(w - 60);
    // car k is centred when scrolled to k*interval
    for (const k of [0, 1, 2]) {
      const cardLeft = g.edgePadding + k * g.interval + GAP / 2 - offsetForIndex(k, g.interval);
      expect(cardLeft + g.cardWidth / 2).toBeCloseTo(w / 2);
    }
    // content width - screen = max scroll = last car's offset
    const content = 2 * g.edgePadding + 3 * g.interval;
    expect(content - w).toBeCloseTo(offsetForIndex(2, g.interval));
  });
  it('caps the card on wide screens and still centres it', () => {
    const g = carouselGeometry(1200, 2);
    expect(g.cardWidth).toBe(440);
    expect(g.edgePadding + GAP / 2 + g.cardWidth / 2).toBeCloseTo(600);
  });
  it('maps scroll offsets to the nearest car, clamped', () => {
    const g = carouselGeometry(390, 3);
    expect(indexForOffset(0, g.interval, 3)).toBe(0);
    expect(indexForOffset(g.interval * 0.6, g.interval, 3)).toBe(1);
    expect(indexForOffset(g.interval * 9, g.interval, 3)).toBe(2);
    expect(indexForOffset(-50, g.interval, 3)).toBe(0);
  });
});

describe('describeError', () => {
  it('reads a Supabase error object instead of printing [object Object]', () => {
    expect(describeError({ message: 'function gen_random_bytes(integer) does not exist', code: '42883' }))
      .toBe('function gen_random_bytes(integer) does not exist (42883)');
  });
  it('handles Error, string and junk', () => {
    expect(describeError(new Error('boom'))).toBe('boom');
    expect(describeError('plain')).toBe('plain');
    expect(describeError({})).toBe('Something went wrong. Please try again.');
    expect(String(describeError({}))).not.toContain('[object Object]');
  });
});
