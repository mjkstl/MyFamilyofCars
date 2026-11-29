import type { CarStatus, OwnershipDuration } from '@/types/database';
import { DURATION_OPTIONS, statusLabel } from '@/config/carForm';

/**
 * Rules for the Our Story timeline (v2 slice 4, mockup `hf-story`), kept
 * out of the screen so they can be unit-tested without rendering it.
 *
 * The timeline reads top-to-bottom from the oldest car to the newest,
 * grouped by decade ("The 1970s"). Dream cars are wishes, not cars the
 * family had, so they never sit inside a decade — they get their own
 * "Someday" group at the end.
 */

/** The few car fields the timeline needs (FamilyCar satisfies this). */
export interface TimelineCar {
  id: string;
  member_id: string;
  member_display_name: string;
  year: number;
  status: CarStatus;
  memories: string | null;
  ownership_duration: OwnershipDuration | null;
  order_index: number;
  created_at: string;
}

export interface TimelineSection<C extends TimelineCar = TimelineCar> {
  key: string;
  kind: 'decade' | 'someday' | 'unknown';
  /** Text inside the gold circle: "70s", "00s", "★". */
  short: string;
  /** Heading beside the circle: "The 1970s", "Someday". */
  title: string;
  cars: C[];
}

export interface StoryPerson {
  id: string;
  name: string;
  count: number;
}

const hasYear = (year: number) => Number.isFinite(year) && year > 0;

export function decadeOf(year: number): number {
  return Math.floor(year / 10) * 10;
}

/** "70s" for 1970, "00s" for 2000. The heading beside it says the full
 * decade, so 1920s and 2020s both reading "20s" in the circle is fine. */
export function decadeShort(decade: number): string {
  return `${String(decade % 100).padStart(2, '0')}s`;
}

/** Oldest first; same year → the family's own order, then when added. */
export function compareTimeline(a: TimelineCar, b: TimelineCar): number {
  return (a.year - b.year) || (a.order_index - b.order_index) || a.created_at.localeCompare(b.created_at);
}

/**
 * Group cars into timeline sections. `memberId` = the person chip that is
 * selected (null = Everyone).
 */
export function buildTimeline<C extends TimelineCar>(cars: readonly C[], memberId: string | null = null): TimelineSection<C>[] {
  const shown = (memberId ? cars.filter((c) => c.member_id === memberId) : [...cars]).sort(compareTimeline);
  const decades = new Map<number, C[]>();
  const unknown: C[] = [];
  const someday: C[] = [];
  for (const car of shown) {
    if (car.status === 'dream') someday.push(car);
    else if (!hasYear(car.year)) unknown.push(car);
    else {
      const d = decadeOf(car.year);
      decades.set(d, [...(decades.get(d) ?? []), car]);
    }
  }
  const sections: TimelineSection<C>[] = [...decades.entries()]
    .sort(([a], [b]) => a - b)
    .map(([d, list]) => ({ key: `d${d}`, kind: 'decade', short: decadeShort(d), title: `The ${d}s`, cars: list }));
  if (unknown.length) sections.push({ key: 'unknown', kind: 'unknown', short: '?', title: 'Year not known', cars: unknown });
  if (someday.length) sections.push({ key: 'someday', kind: 'someday', short: '★', title: 'Someday', cars: someday });
  return sections;
}

/** Headline under "OUR STORY": "68 years · 16 cars". The span runs from
 * the oldest car the family really had (dream cars don't count) to now. */
export function storyHeadline(cars: readonly TimelineCar[], nowYear: number): string {
  const count = `${cars.length} ${cars.length === 1 ? 'car' : 'cars'}`;
  const years = cars.filter((c) => c.status !== 'dream' && hasYear(c.year)).map((c) => c.year);
  if (!years.length) return count;
  const span = nowYear - Math.min(...years);
  if (span < 1) return count;
  return `${span} ${span === 1 ? 'year' : 'years'} · ${count}`;
}

/** Person filter chips: everyone who has at least one car, in the order
 * they first appear on the timeline (oldest car first). */
export function storyPeople(cars: readonly TimelineCar[]): StoryPerson[] {
  const people = new Map<string, StoryPerson>();
  for (const car of [...cars].sort(compareTimeline)) {
    const p = people.get(car.member_id);
    if (p) p.count += 1;
    else people.set(car.member_id, { id: car.member_id, name: car.member_display_name, count: 1 });
  }
  return [...people.values()];
}

/** Cars with a story get the big photo card; the rest a compact row with
 * an "Add story" nudge (mockup: Impala with story = big, Mustang = row). */
export function isFeatured(car: Pick<TimelineCar, 'memories'>): boolean {
  return !!car.memories?.trim();
}

/** "In the family 5+ years" / "Had it 2–5 years"; null when not known or
 * not meaningful (dream cars). */
export function durationPhrase(car: Pick<TimelineCar, 'status' | 'ownership_duration'>): string | null {
  if (car.status === 'dream' || !car.ownership_duration) return null;
  const label = DURATION_OPTIONS.find(([v]) => v === car.ownership_duration)?.[1];
  if (!label) return null;
  const lower = label.charAt(0).toLowerCase() + label.slice(1);
  return car.status === 'current' ? `had it ${lower}` : `in the family ${lower}`;
}

/** Line under the car name. Big card: "Grandpa Joe · in the family 5+
 * years" (status is already the badge on the photo). Compact row:
 * "Malcolm · First car". */
export function carSubtitle(car: TimelineCar, featured: boolean): string {
  const extra = featured ? durationPhrase(car) : statusLabel(car.status);
  return extra ? `${car.member_display_name} · ${extra}` : car.member_display_name;
}
