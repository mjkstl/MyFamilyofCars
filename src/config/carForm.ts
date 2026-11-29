import type { CarStatus, OwnershipDuration } from '@/types/database';

/** Rules for the Add / Edit car form, kept out of the screen so they can
 * be unit-tested without rendering it. */
export const CURRENT_YEAR = new Date().getFullYear();
export const MIN_YEAR = 1885;

/** Newest first: most cars people add are recent-ish, and the sheet
 * opens scrolled to the current choice anyway. */
export const YEAR_OPTIONS: readonly string[] = Array.from({ length: CURRENT_YEAR + 1 - MIN_YEAR + 1 }, (_, i) => String(CURRENT_YEAR + 1 - i));

/** "How long…" only makes sense for cars the family actually had, and the
 * wording has to fit whether they still have it. Dream cars: no question. */
export function durationQuestion(status: CarStatus): string | null {
  if (status === 'dream') return null;
  if (status === 'current') return 'How long have you had it?';
  return 'How long was it in the family?';
}

export const DURATION_OPTIONS: readonly (readonly [OwnershipDuration, string])[] = [
  ['under_2_years', 'Under 2 years'],
  ['under_5_years', '2–5 years'],
  ['five_plus_years', '5+ years'],
];

/** v2 chip labels (shorter than the old ones so all four fit on two
 * rows at 320pt). Order follows a car's life: first → now → past → wish. */
export const STATUS_CHOICES: readonly { value: CarStatus; label: string }[] = [
  { value: 'first', label: 'First car' },
  { value: 'current', label: 'Driving now' },
  { value: 'memory', label: 'Memory' },
  { value: 'dream', label: 'Dream car' },
];

export function statusLabel(status: CarStatus): string {
  return STATUS_CHOICES.find((s) => s.value === status)?.label ?? 'Car';
}

/** The four steps of the Add Car sheet (approved v2 mockup). Edit Car
 * shows the same four groups as sections of one scrolling form. */
export const ADD_CAR_STEPS = [
  { key: 'whose', title: 'Whose car', heading: 'Whose car is it?' },
  { key: 'car', title: 'The car', heading: 'Which car was it?' },
  { key: 'photo', title: 'Photo', heading: 'Add a photo and colour' },
  { key: 'story', title: 'The story', heading: 'What do you remember?' },
] as const;

export type AddCarStepIndex = 0 | 1 | 2 | 3;

export interface VehicleFields {
  year: string;
  make: string;
  model: string;
}

/** Year, make and model are the only required fields. Returns the message
 * to show, or null when they are fine. */
export function vehicleProblem({ year, make, model }: VehicleFields): string | null {
  if (!year.trim() || !make.trim() || !model.trim()) return 'Pick the year, make and model to continue.';
  const y = Number(year);
  if (!Number.isInteger(y) || y < MIN_YEAR || y > CURRENT_YEAR + 1) return `Enter a four-digit year between ${MIN_YEAR} and ${CURRENT_YEAR + 1}.`;
  return null;
}

/** Can the person move on from this step? Only step 2 (the car) has
 * required fields; the others are all optional. */
export function stepProblem(step: AddCarStepIndex, fields: VehicleFields): string | null {
  return step === 1 ? vehicleProblem(fields) : null;
}

/** "1998 Ford Mustang", skipping whatever is not picked yet. */
export function carTitle({ year, make, model }: VehicleFields): string {
  return [year, make, model].map((s) => s.trim()).filter(Boolean).join(' ');
}

/** Tap-to-add prompts under the story box. Each adds a starter line the
 * person then finishes — prompts beat a blank box for getting a memory. */
export const STORY_PROMPTS: readonly { label: string; starter: string; pastOnly?: boolean }[] = [
  { label: 'Road trip it took', starter: 'The best road trip it took was ' },
  { label: 'Why you got it', starter: 'We got it because ' },
  { label: 'Why it left', starter: 'It left the family when ', pastOnly: true },
];

/** "Why it left" makes no sense for a car you still drive or only
 * dream about, so it is offered for first cars and memories only. */
export function storyPromptsFor(status: CarStatus) {
  const past = status === 'first' || status === 'memory';
  return STORY_PROMPTS.filter((p) => past || !p.pastOnly);
}

/** Adds a prompt's starter line to the story, on its own line, without
 * doubling it if it is already there. */
export function appendStoryStarter(story: string, starter: string): string {
  if (story.includes(starter.trim())) return story;
  const trimmed = story.replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n${starter}` : starter;
}

/** Six common colours shown as swatches first; "More" reveals the rest.
 * Names must match CAR_COLORS in utils/carColors.ts (tested). */
export const QUICK_COLOR_NAMES: readonly string[] = ['Red', 'Blue', 'Green', 'Silver', 'Black', 'White'];
