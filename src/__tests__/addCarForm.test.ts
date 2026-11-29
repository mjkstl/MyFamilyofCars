import { Linking } from 'react-native';
import { openVehicleSearch } from '@/utils/vehicleSearch';
import { CLASSIC_MAKES } from '@/data/classicMakes';
import {
  durationQuestion,
  YEAR_OPTIONS,
  ADD_CAR_STEPS,
  QUICK_COLOR_NAMES,
  appendStoryStarter,
  carTitle,
  stepProblem,
  storyPromptsFor,
  vehicleProblem,
} from '@/config/carForm';
import { CAR_COLORS, isLightHex, softTint } from '@/utils/carColors';

describe('Add / Edit car form rules', () => {
  afterEach(() => jest.restoreAllMocks());

  it('words the "how long" question to fit the status, and hides it for dream cars', () => {
    expect(durationQuestion('current')).toBe('How long have you had it?');
    expect(durationQuestion('first')).toBe('How long was it in the family?');
    expect(durationQuestion('memory')).toBe('How long was it in the family?');
    expect(durationQuestion('dream')).toBeNull();
  });

  it('lists years newest first, from next year down to 1885, with no gaps', () => {
    const next = new Date().getFullYear() + 1;
    expect(YEAR_OPTIONS[0]).toBe(String(next));
    expect(YEAR_OPTIONS[YEAR_OPTIONS.length - 1]).toBe('1885');
    expect(YEAR_OPTIONS.length).toBe(next - 1885 + 1);
  });

  it('keeps the fallback make list sorted A–Z and free of duplicates', () => {
    const sorted = [...CLASSIC_MAKES].sort((a, b) => a.localeCompare(b));
    expect(CLASSIC_MAKES).toEqual(sorted);
    expect(new Set(CLASSIC_MAKES).size).toBe(CLASSIC_MAKES.length);
  });

  it('"See ones like it for sale" opens Google "All" results, not Shopping', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openVehicleSearch('Ford', 'Mustang', 1998, 'GT', 'Red');
    const url = open.mock.calls[0][0];
    expect(url).not.toContain('tbm=');
    expect(url).toBe('https://www.google.com/search?q=1998%20Ford%20Mustang%20GT%20Red%20for%20sale');
  });
});

describe('v2 Add Car 4-step sheet rules (slice 2)', () => {
  const full = { year: '1998', make: 'Ford', model: 'Mustang' };

  it('has exactly four steps in the approved order', () => {
    expect(ADD_CAR_STEPS.map((s) => s.key)).toEqual(['whose', 'car', 'photo', 'story']);
  });

  it('only step 2 (the car) blocks Next, and only until year/make/model are set', () => {
    const empty = { year: '', make: '', model: '' };
    expect(stepProblem(0, empty)).toBeNull();
    expect(stepProblem(1, empty)).toMatch(/year, make and model/);
    expect(stepProblem(1, { ...full, model: '  ' })).toMatch(/year, make and model/);
    expect(stepProblem(1, full)).toBeNull();
    expect(stepProblem(2, empty)).toBeNull();
    expect(stepProblem(3, empty)).toBeNull();
  });

  it('rejects impossible years even when typed', () => {
    expect(vehicleProblem({ ...full, year: '1700' })).toMatch(/four-digit year/);
    expect(vehicleProblem({ ...full, year: '19x8' })).toMatch(/four-digit year/);
    expect(vehicleProblem({ ...full, year: String(new Date().getFullYear() + 2) })).toMatch(/four-digit year/);
    expect(vehicleProblem(full)).toBeNull();
  });

  it('builds the preview title from whatever is picked so far', () => {
    expect(carTitle(full)).toBe('1998 Ford Mustang');
    expect(carTitle({ year: '1998', make: '', model: '' })).toBe('1998');
    expect(carTitle({ year: '', make: '', model: '' })).toBe('');
  });

  it('story prompts add a starter on a new line, never twice', () => {
    const s1 = appendStoryStarter('', 'We got it because ');
    expect(s1).toBe('We got it because ');
    const s2 = appendStoryStarter('Loved it.  ', 'We got it because ');
    expect(s2).toBe('Loved it.\nWe got it because ');
    expect(appendStoryStarter(s2, 'We got it because ')).toBe(s2);
  });

  it('"Why it left" is only offered for cars that actually left', () => {
    const labels = (s: Parameters<typeof storyPromptsFor>[0]) => storyPromptsFor(s).map((p) => p.label);
    expect(labels('current')).not.toContain('Why it left');
    expect(labels('dream')).not.toContain('Why it left');
    expect(labels('memory')).toContain('Why it left');
    expect(labels('first')).toContain('Why it left');
  });

  it('every quick colour swatch exists in the stored palette (cars save the NAME)', () => {
    const names = CAR_COLORS.map((c) => c.name);
    QUICK_COLOR_NAMES.forEach((n) => expect(names).toContain(n));
  });

  it('flags pale colours so white/silver swatches get an outline', () => {
    expect(isLightHex('#FFFFFF')).toBe(true);
    expect(isLightHex('#C7C9CC')).toBe(true);
    expect(isLightHex('#0A0A0A')).toBe(false);
    expect(isLightHex('#DC2626')).toBe(false);
    expect(isLightHex('not-a-colour')).toBe(false);
  });

  it('soft tint lightens toward white and survives bad input', () => {
    expect(softTint('#000000')).toBe('#E0E0E0');
    expect(softTint('#FFFFFF')).toBe('#FFFFFF');
    expect(softTint('#DC2626')).toBe('#FBE5E5');
    expect(softTint('oops')).toBe('#F3EEE6');
  });
});
