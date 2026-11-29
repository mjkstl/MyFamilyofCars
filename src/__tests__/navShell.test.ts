import { initialsFor } from '@/utils/initials';
import { viewedMemberFromState, type NavStateLike } from '@/navigation/viewedMember';
import type { Member } from '@/types/database';

const kate = { id: 'm-kate', display_name: 'Aunt Kate' } as Member;
const leo = { id: 'm-leo', display_name: 'Leo' } as Member;

describe('initialsFor (header avatar)', () => {
  it('uses first and last word', () => expect(initialsFor('Malcolm James Keegan')).toBe('MK'));
  it('one word gives one letter', () => expect(initialsFor('joe')).toBe('J'));
  it('trims and collapses spaces', () => expect(initialsFor('  aunt   kate ')).toBe('AK'));
  it('missing or blank name gives ?', () => {
    expect(initialsFor(undefined)).toBe('?');
    expect(initialsFor(null)).toBe('?');
    expect(initialsFor('   ')).toBe('?');
  });
});

describe('viewedMemberFromState (centre ＋ pre-fill)', () => {
  it('Tree home → nobody (defaults to yourself)', () => {
    const state: NavStateLike = { index: 0, routes: [{ name: 'Tree', state: { index: 0, routes: [{ name: 'TreeHome' }] } }, { name: 'Story' }] };
    expect(viewedMemberFromState(state)).toBeUndefined();
  });
  it('a tab never opened yet (no nested state) → nobody', () => {
    expect(viewedMemberFromState({ index: 1, routes: [{ name: 'Tree' }, { name: 'Story' }] })).toBeUndefined();
  });
  it('member carousel in Tree tab → that member', () => {
    const state: NavStateLike = {
      index: 0,
      routes: [
        { name: 'Tree', state: { index: 1, routes: [{ name: 'TreeHome' }, { name: 'MemberCarousel', params: { member: kate } }] } },
        { name: 'Story' },
      ],
    };
    expect(viewedMemberFromState(state)).toBe(kate);
  });
  it('reads the FOCUSED tab, not another tab left on a carousel', () => {
    const state: NavStateLike = {
      index: 1,
      routes: [
        { name: 'Tree', state: { index: 1, routes: [{ name: 'TreeHome' }, { name: 'MemberCarousel', params: { member: kate } }] } },
        { name: 'Story', state: { index: 1, routes: [{ name: 'Storybook' }, { name: 'MemberCarousel', params: { member: leo } }] } },
      ],
    };
    expect(viewedMemberFromState(state)).toBe(leo);
  });
  it('ignores params on unrelated screens', () => {
    const state: NavStateLike = { index: 0, routes: [{ name: 'Story', state: { index: 0, routes: [{ name: 'PrintPreview', params: { member: kate } }] } }] };
    expect(viewedMemberFromState(state)).toBeUndefined();
  });
});
