import {
  buildTimeline,
  carSubtitle,
  decadeShort,
  durationPhrase,
  isFeatured,
  storyHeadline,
  storyPeople,
  type TimelineCar,
} from '@/utils/storyTimeline';

let n = 0;
function car(p: Partial<TimelineCar>): TimelineCar {
  n += 1;
  return {
    id: `c${n}`,
    member_id: 'm-joe',
    member_display_name: 'Grandpa Joe',
    year: 1977,
    status: 'memory',
    memories: null,
    ownership_duration: null,
    order_index: 0,
    created_at: `2026-11-0${(n % 9) + 1}T00:00:00Z`,
    ...p,
  };
}

describe('decadeShort', () => {
  it('two digits + s', () => {
    expect(decadeShort(1970)).toBe('70s');
    expect(decadeShort(2000)).toBe('00s');
    expect(decadeShort(2020)).toBe('20s');
  });
});

describe('buildTimeline', () => {
  const impala = car({ year: 1977 });
  const mustang = car({ year: 1998, member_id: 'm-mal', member_display_name: 'Malcolm', status: 'first' });
  const civic = car({ year: 1991, member_id: 'm-mal', member_display_name: 'Malcolm' });
  const dream = car({ year: 2027, member_id: 'm-mal', member_display_name: 'Malcolm', status: 'dream' });
  const all = [mustang, dream, impala, civic];

  it('groups by decade, oldest first, dream cars last under Someday', () => {
    const s = buildTimeline(all);
    expect(s.map((x) => x.title)).toEqual(['The 1970s', 'The 1990s', 'Someday']);
    expect(s[1].cars.map((c) => c.id)).toEqual([civic.id, mustang.id]);
    expect(s[2].cars).toEqual([dream]);
  });
  it('a dream car never sits in a decade even with a past year', () => {
    const old = car({ year: 1965, status: 'dream' });
    expect(buildTimeline([old]).map((x) => x.kind)).toEqual(['someday']);
  });
  it('person filter keeps only that person', () => {
    const s = buildTimeline(all, 'm-joe');
    expect(s).toHaveLength(1);
    expect(s[0].cars).toEqual([impala]);
  });
  it('same year → family order, then date added', () => {
    const a = car({ year: 2005, order_index: 2 });
    const b = car({ year: 2005, order_index: 1 });
    expect(buildTimeline([a, b])[0].cars).toEqual([b, a]);
  });
  it('bad year goes to "Year not known" instead of a 0s decade', () => {
    const bad = car({ year: Number.NaN });
    expect(buildTimeline([bad, impala]).map((x) => x.key)).toEqual(['d1970', 'unknown']);
  });
  it('does not mutate the input', () => {
    const input = [mustang, impala];
    buildTimeline(input);
    expect(input).toEqual([mustang, impala]);
  });
  it('empty → no sections', () => expect(buildTimeline([])).toEqual([]));
});

describe('storyHeadline', () => {
  it('years since the oldest real car · count', () => {
    expect(storyHeadline([car({ year: 1958 }), car({ year: 2001 })], 2026)).toBe('68 years · 2 cars');
  });
  it('dream cars count as cars but not toward the years', () => {
    expect(storyHeadline([car({ year: 1950, status: 'dream' }), car({ year: 2020 })], 2026)).toBe('6 years · 2 cars');
  });
  it('singulars and this-year cars', () => {
    expect(storyHeadline([car({ year: 2025 })], 2026)).toBe('1 year · 1 car');
    expect(storyHeadline([car({ year: 2026 })], 2026)).toBe('1 car');
    expect(storyHeadline([car({ status: 'dream' })], 2026)).toBe('1 car');
  });
});

describe('storyPeople', () => {
  it('everyone with a car, in order of their oldest car, with counts', () => {
    const p = storyPeople([
      car({ year: 1998, member_id: 'm-mal', member_display_name: 'Malcolm' }),
      car({ year: 1977 }),
      car({ year: 2010, member_id: 'm-mal', member_display_name: 'Malcolm' }),
    ]);
    expect(p).toEqual([
      { id: 'm-joe', name: 'Grandpa Joe', count: 1 },
      { id: 'm-mal', name: 'Malcolm', count: 2 },
    ]);
  });
});

describe('card text', () => {
  it('a story (not just spaces) makes the big card', () => {
    expect(isFeatured({ memories: 'Lake trips' })).toBe(true);
    expect(isFeatured({ memories: '   ' })).toBe(false);
    expect(isFeatured({ memories: null })).toBe(false);
  });
  it('duration wording follows status', () => {
    expect(durationPhrase({ status: 'memory', ownership_duration: 'five_plus_years' })).toBe('in the family 5+ years');
    expect(durationPhrase({ status: 'current', ownership_duration: 'under_2_years' })).toBe('had it under 2 years');
    expect(durationPhrase({ status: 'dream', ownership_duration: 'five_plus_years' })).toBeNull();
    expect(durationPhrase({ status: 'first', ownership_duration: null })).toBeNull();
  });
  it('subtitles', () => {
    const c = car({ ownership_duration: 'five_plus_years', memories: 'x' });
    expect(carSubtitle(c, true)).toBe('Grandpa Joe · in the family 5+ years');
    expect(carSubtitle(car({ ownership_duration: null }), true)).toBe('Grandpa Joe');
    expect(carSubtitle(car({ status: 'first', member_display_name: 'Malcolm' }), false)).toBe('Malcolm · First car');
  });
});
