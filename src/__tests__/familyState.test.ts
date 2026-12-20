/**
 * v2 slice 7 — the one shared family store. These are the rules every
 * screen now relies on (rename, invite rotation, onboarding hand-off).
 */
import { checkFamilyName, familyReducer, FAMILY_NAME_MAX, initialFamilyState, type FamilyState } from '@/state/familyState';
import type { Family, Member } from '@/types/database';

const fam = (over: Partial<Family> = {}): Family =>
  ({ id: 'fam-1', name: 'The Keegans', created_by: 'u-1', invite_code: 'abc123', invite_token: 'tok-old', ...over }) as Family;
const me = { id: 'm-1', display_name: 'Malcolm', family_id: 'fam-1' } as Member;
const loaded = (family = fam()): FamilyState => familyReducer(initialFamilyState, { type: 'loaded', family, currentMember: me });

describe('familyReducer', () => {
  it('starts loading, with no family', () => {
    expect(initialFamilyState).toEqual({ loading: true, family: null, currentMember: null, error: null });
  });

  it('loaded with nothing saved → no family (onboarding shows)', () => {
    const s = familyReducer(initialFamilyState, { type: 'loaded', family: null, currentMember: null });
    expect(s).toEqual({ loading: false, family: null, currentMember: null, error: null });
  });

  it('adopted publishes the onboarding family without a loading flash', () => {
    const start = familyReducer(initialFamilyState, { type: 'loaded', family: null, currentMember: null });
    const s = familyReducer(start, { type: 'adopted', family: fam(), currentMember: me });
    expect(s.loading).toBe(false);
    expect(s.family?.name).toBe('The Keegans');
    expect(s.currentMember).toBe(me);
  });

  it('a rename replaces the family for everyone reading the store', () => {
    const s = familyReducer(loaded(), { type: 'familyUpdated', family: fam({ name: 'The Keegan Clan' }) });
    expect(s.family?.name).toBe('The Keegan Clan');
    expect(s.currentMember).toBe(me);
  });

  it('ignores a late update for a different family', () => {
    const before = loaded();
    const s = familyReducer(before, { type: 'familyUpdated', family: fam({ id: 'fam-2', name: 'Other' }) });
    expect(s).toBe(before);
  });

  it('ignores an update when no family is loaded', () => {
    const before = familyReducer(initialFamilyState, { type: 'cleared' });
    expect(familyReducer(before, { type: 'familyUpdated', family: fam() })).toBe(before);
  });

  it('a new invite token replaces the old one and revokes the short code', () => {
    const s = familyReducer(loaded(), { type: 'inviteToken', familyId: 'fam-1', token: 'tok-new' });
    expect(s.family?.invite_token).toBe('tok-new');
    expect(s.family?.invite_code).toBeNull();
    expect(s.family?.name).toBe('The Keegans');
  });

  it('the same token (a live read with no reset) changes nothing and keeps the short code', () => {
    const before = loaded();
    const s = familyReducer(before, { type: 'inviteToken', familyId: 'fam-1', token: 'tok-old' });
    expect(s).toBe(before);
    expect(s.family?.invite_code).toBe('abc123');
  });

  it('ignores a token for another family', () => {
    const before = loaded();
    expect(familyReducer(before, { type: 'inviteToken', familyId: 'fam-2', token: 'x' })).toBe(before);
  });

  it('failed clears the family and keeps the message', () => {
    const s = familyReducer(loaded(), { type: 'failed', error: 'offline' });
    expect(s).toEqual({ loading: false, family: null, currentMember: null, error: 'offline' });
  });

  it('loading keeps the current family while it re-reads', () => {
    const s = familyReducer(loaded(), { type: 'loading' });
    expect(s.loading).toBe(true);
    expect(s.family?.id).toBe('fam-1');
  });
});

describe('checkFamilyName', () => {
  it('trims and collapses spaces', () => {
    expect(checkFamilyName('  The   Keegan  Clan ', 'The Keegans')).toEqual({ ok: true, name: 'The Keegan Clan', unchanged: false });
  });
  it('blank is rejected', () => {
    expect(checkFamilyName('   ', 'The Keegans')).toEqual({ ok: false, error: 'Enter a family name.' });
  });
  it('same name (after trimming) is "unchanged" — nothing is sent', () => {
    expect(checkFamilyName(' The Keegans ', 'The Keegans')).toEqual({ ok: true, name: 'The Keegans', unchanged: true });
  });
  it('a case change counts as a change', () => {
    expect(checkFamilyName('the keegans', 'The Keegans')).toMatchObject({ ok: true, unchanged: false });
  });
  it(`accepts exactly ${FAMILY_NAME_MAX} characters`, () => {
    expect(checkFamilyName('a'.repeat(FAMILY_NAME_MAX), 'x')).toMatchObject({ ok: true });
  });
  it('rejects one character over, and says how long it is', () => {
    const r = checkFamilyName('a'.repeat(FAMILY_NAME_MAX + 1), 'x');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(`now ${FAMILY_NAME_MAX + 1}`);
  });
  it('works when there is no current name', () => {
    expect(checkFamilyName('The Keegans', null)).toEqual({ ok: true, name: 'The Keegans', unchanged: false });
  });
});
