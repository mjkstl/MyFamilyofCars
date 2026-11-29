/**
 * v2 slice 6 — onboarding rules (src/utils/onboarding.ts) and the
 * joiner's placement as the tree layout sees it.
 */
import {
  JOINER_RELATIONS,
  celebrationSubtitle,
  familyPossessive,
  findAnchor,
  garageEyebrow,
  inviteGreeting,
  placementPatch,
  possessiveName,
} from '@/utils/onboarding';
import { generationDelta, layoutFamilyTree } from '@/utils/familyTreeLayout';
import type { Member } from '@/types/database';

const m = (id: string, display_name: string, extra: Partial<Member> = {}): Member =>
  ({
    id,
    family_id: 'f1',
    display_name,
    relationship: null,
    avatar_url: null,
    user_id: null,
    parent_member_id: null,
    parent_link_confidence: null,
    parent_link_confirmed: false,
    created_at: `2026-11-0${id.length}T00:00:00Z`,
    ...extra,
  }) as Member;

describe('celebration wording', () => {
  it('possessive: "The Keegans" → KEEGANS’', () => expect(familyPossessive('The Keegans')).toBe('KEEGANS’'));
  it('possessive: no trailing s → ’S', () => expect(familyPossessive('Keegan Family')).toBe('KEEGAN FAMILY’S'));
  it('possessive: blank name never crashes', () => expect(familyPossessive('  ')).toBe('FAMILY’S'));
  it('sentence possessive: "The Keegans’ tree", "Sue’s tree"', () => {
    expect(possessiveName('The Keegans')).toBe('The Keegans’');
    expect(possessiveName('Sue')).toBe('Sue’s');
  });
  it('eyebrow matches the mockup', () => expect(garageEyebrow('The Keegans', 1)).toBe('CAR #1 IN THE KEEGANS’ GARAGE'));
  it('eyebrow clamps a bad number to 1', () => expect(garageEyebrow('Smith', 0)).toBe('CAR #1 IN THE SMITH’S GARAGE'));
  it('subtitle skips empty parts', () => {
    expect(celebrationSubtitle('Malcolm', 'GT 4.6L', 'Laser Red')).toBe('Malcolm · GT 4.6L · Laser Red');
    expect(celebrationSubtitle('Malcolm', null, '  ')).toBe('Malcolm');
  });
  it('invite greeting falls back when the name is unknown', () => {
    expect(inviteGreeting('The Keegans')).toBe('The Keegans invited you');
    expect(inviteGreeting(null)).toBe('You’ve been invited');
  });
});

describe('joiner placement', () => {
  const creator = m('a', 'Malcolm', { user_id: 'u-creator', relationship: 'Me' });
  const sue = m('bb', 'Sue', { relationship: 'Sister' });
  const joiner = m('ccc', 'Leo', { user_id: 'u-leo' });
  const family = [creator, sue, joiner];

  it('anchor = the creator by user id, else the first member', () => {
    expect(findAnchor(family, 'u-creator')?.id).toBe('a');
    expect(findAnchor([sue, creator], 'nobody')?.id).toBe('bb');
  });

  it('child of the creator → confirmed manual link (same columns as addChildMember)', () => {
    expect(placementPatch({ kind: 'childOf', parentId: 'a' }, 'ccc', family, 'a')).toEqual({
      relationship: 'Child',
      parent_member_id: 'a',
      parent_link_confidence: 'manual',
      parent_link_confirmed: true,
    });
  });

  it('child of someone else names them', () => {
    expect(placementPatch({ kind: 'childOf', parentId: 'bb' }, 'ccc', family, 'a').relationship).toBe('Child of Sue');
  });

  it('a relationship word writes ONLY the word (never clears an existing link)', () => {
    expect(placementPatch({ kind: 'relation', word: 'Mom' }, 'ccc', family, 'a')).toEqual({ relationship: 'Mom' });
  });

  it('every offered word is one the tree layout understands', () => {
    for (const w of JOINER_RELATIONS) expect(generationDelta(w)).not.toBeUndefined();
  });

  it('rejects a parent outside the family, yourself, or your own child', () => {
    expect(() => placementPatch({ kind: 'childOf', parentId: 'zzz' }, 'ccc', family, 'a')).toThrow('not in this family');
    expect(() => placementPatch({ kind: 'childOf', parentId: 'ccc' }, 'ccc', family, 'a')).toThrow('own parent');
    const kid = m('dddd', 'Kid', { parent_member_id: 'ccc' });
    expect(() => placementPatch({ kind: 'childOf', parentId: 'dddd' }, 'ccc', [...family, kid], 'a')).toThrow('own parent');
  });

  it('on the tree: child of Sue lands one row below Sue', () => {
    const placed = { ...joiner, ...placementPatch({ kind: 'childOf', parentId: 'bb' }, 'ccc', family, 'a') } as Member;
    const layout = layoutFamilyTree({ members: [creator, sue, placed], anchorId: 'a', addChildForId: null, focusMemberId: 'ccc' });
    const genOf = (id: string) => layout.nodes.find((n) => n.members.some((x) => x.id === id))?.generation;
    expect(genOf('ccc')).toBe((genOf('bb') as number) + 1);
  });

  it('on the tree: "Mom" lands one row above the creator', () => {
    const placed = { ...joiner, relationship: 'Mom' } as Member;
    const layout = layoutFamilyTree({ members: [creator, sue, placed], anchorId: 'a', addChildForId: null, focusMemberId: 'ccc' });
    const genOf = (id: string) => layout.nodes.find((n) => n.members.some((x) => x.id === id))?.generation;
    expect(genOf('ccc')).toBe((genOf('a') as number) - 1);
  });
});
