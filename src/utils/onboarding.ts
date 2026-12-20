import type { Member, ParentLinkConfidence } from '@/types/database';

/**
 * Onboarding rules (v2 slice 6, mockups `hf-welcome` + `hf-first-car`,
 * flows A and B on the v2 flows board). Pure functions, no React, so
 * every rule is unit-tested in `src/__tests__/onboarding.test.ts`.
 */

/** Which onboarding path someone just finished. Drives the first-car
 * sheet's wording and the celebration card's buttons. */
export type OnboardingKind = 'created' | 'joined';

/**
 * "The Keegans" → "KEEGANS'", "Keegan" → "KEEGAN'S", "The Keegan Family"
 * → "KEEGAN FAMILY'S". Used in the celebration eyebrow
 * "CAR #1 IN THE KEEGANS' GARAGE".
 */
export function familyPossessive(familyName: string | null | undefined): string {
  const base = (familyName ?? '').trim().replace(/^the\s+/i, '').trim();
  return possessiveName(base || 'family').toUpperCase();
}

/** Sentence case: "The Keegans" → "The Keegans’", "Sue" → "Sue’s". */
export function possessiveName(name: string | null | undefined): string {
  const base = (name ?? '').trim();
  if (!base) return 'your family’s';
  return /s$/i.test(base) ? `${base}’` : `${base}’s`;
}

/** Mockup: "CAR #1 IN THE KEEGANS' GARAGE". */
export function garageEyebrow(familyName: string | null | undefined, carNumber: number): string {
  const n = Math.max(1, Math.floor(carNumber || 1));
  return `CAR #${n} IN THE ${familyPossessive(familyName)} GARAGE`;
}

/** Mockup: "Malcolm · GT 4.6L · Laser Red" — empty parts are skipped. */
export function celebrationSubtitle(memberName: string | null | undefined, trim: string | null | undefined, color: string | null | undefined): string {
  return [memberName, trim, color].map((p) => (p ?? '').trim()).filter(Boolean).join(' · ');
}

/** Personal welcome on an invite link (flow B): "The Keegans invited you". */
export function inviteGreeting(familyName: string | null | undefined): string {
  const name = (familyName ?? '').trim();
  return name ? `${name} invited you` : 'You’ve been invited';
}

/* ───────────────────────── Joiner: "where do you fit?" ───────────────────────── */

/**
 * Relationship words a joiner can pick, relative to the family's
 * creator (the tree's anchor). Every word here is one the tree layout
 * already understands (`familyTreeLayout.ts` GENERATION_DELTA), so the
 * joiner lands in the right row without a parent link. "Son/Daughter"
 * are deliberately absent: someone who is a child picks their PARENT
 * instead, which writes a real `parent_member_id`.
 */
export const JOINER_RELATIONS = ['Spouse', 'Brother', 'Sister', 'Mom', 'Dad', 'Grandma', 'Grandpa', 'Aunt', 'Uncle', 'Cousin'] as const;
export type JoinerRelation = (typeof JOINER_RELATIONS)[number];

export type PlacementChoice =
  | { kind: 'childOf'; parentId: string }
  | { kind: 'relation'; word: JoinerRelation };

/** Columns written on the placed person's member row (the joiner's own
 * row in onboarding; anyone's row from the tree's "Not on the tree yet"
 * shelf since Tree round 4). Only these keys. */
export interface PlacementPatch {
  relationship: string;
  parent_member_id?: string;
  parent_link_confidence?: ParentLinkConfidence;
  parent_link_confirmed?: boolean;
}

/** The family's creator — the person the relationship words are relative
 * to. Same rule as MyTreeScreen's anchor. */
export function findAnchor(members: readonly Member[], createdBy: string | null | undefined): Member | undefined {
  return members.find((m) => m.user_id && createdBy && m.user_id === createdBy) ?? members[0];
}

/** True when `candidateParentId` is `memberId` or one of memberId's
 * descendants — linking to them would make a loop in the tree. */
export function wouldLoop(memberId: string, candidateParentId: string, members: readonly Member[]): boolean {
  const byId = new Map(members.map((m) => [m.id, m]));
  let cursor: string | null | undefined = candidateParentId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    if (cursor === memberId) return true;
    seen.add(cursor);
    cursor = byId.get(cursor)?.parent_member_id;
  }
  return false;
}

/**
 * What to write on the placed person's row (`memberId`) for a choice.
 * Slice 6: a joiner placing themselves. Tree round 4: anyone in the
 * family placing someone from the "Not on the tree yet" shelf — same
 * rules, same columns, same loop guard.
 *
 *   childOf  → a CONFIRMED MANUAL parent link — the same three columns
 *              `useMembers().addChildMember` writes for "Add child" on the
 *              tree. A real link beats any relationship word in the
 *              layout, so the joiner lands under that person.
 *   relation → the relationship word only. Any existing parent link is
 *              left alone (re-joining returns the same row, which may
 *              already have one).
 *
 * Never touches anybody else's row and never merges with an existing
 * placeholder member (that would be "claiming" — Phase 5 identity work).
 */
export function placementPatch(choice: PlacementChoice, memberId: string, members: readonly Member[], anchorId: string | null | undefined): PlacementPatch {
  if (choice.kind === 'relation') {
    if (!(JOINER_RELATIONS as readonly string[]).includes(choice.word)) throw new Error('Pick one of the listed relationships.');
    return { relationship: choice.word };
  }
  const parent = members.find((m) => m.id === choice.parentId);
  if (!parent) throw new Error('That person is not in this family.');
  if (wouldLoop(memberId, parent.id, members)) {
    const who = members.find((m) => m.id === memberId)?.display_name?.trim() || 'Someone';
    throw new Error(`${who} can’t be their own parent — pick someone else.`);
  }
  return {
    relationship: parent.id === anchorId ? 'Child' : `Child of ${parent.display_name}`.slice(0, 80),
    parent_member_id: parent.id,
    parent_link_confidence: 'manual',
    parent_link_confirmed: true,
  };
}

/* ─────────────── Tree round 4: placing someone from the shelf ─────────────── */

/** Every line of the "Where does {name} fit?" sheet. Pure → tested.
 * `isSelf`: the person being placed is you (a joiner who skipped).
 * `anchorIsViewer`: the relationship words are relative to YOU. */
export interface PlacementWording {
  title: string;
  help: string;
  childQuestion: string;
  relationQuestion: string;
  saveLabel: string;
  carsLabel: string;
}

export function placementWording(personName: string, anchorName: string | null | undefined, isSelf: boolean, anchorIsViewer: boolean): PlacementWording {
  const first = personName.trim().split(/\s+/)[0] || 'this person';
  const anchor = anchorIsViewer ? 'you' : (anchorName ?? '').trim() || 'the family';
  if (isSelf) {
    return {
      title: 'Where do you fit?',
      help: 'So you land in the right branch. You can change it later.',
      childQuestion: 'Whose child are you?',
      relationQuestion: `Or, what are you to ${anchor}?`,
      saveLabel: 'Put me on the tree',
      carsLabel: 'See my cars',
    };
  }
  return {
    title: `Where does ${first} fit?`,
    help: `Pick whose child ${first} is, or what ${first} is to ${anchor}. You can change it later.`,
    childQuestion: `Whose child is ${first}?`,
    relationQuestion: `Or, what is ${first} to ${anchor}?`,
    saveLabel: `Put ${first} on the tree`,
    carsLabel: `See ${possessiveName(first)} cars`,
  };
}
