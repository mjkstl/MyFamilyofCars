/**
 * Tree round 4 — who goes on the "Not on the tree yet" shelf
 * (splitPlacedMembers in src/utils/familyTreeLayout.ts), and that one
 * placement moves a person from the shelf onto the canvas.
 */
import { layoutFamilyTree, splitPlacedMembers } from '@/utils/familyTreeLayout';
import { placementPatch } from '@/utils/onboarding';
import type { Member } from '@/types/database';

let seq = 0;
function person(id: string, display_name: string, relationship: string | null = null, parent_member_id: string | null = null): Member {
  seq += 1;
  return {
    id,
    family_id: 'f1',
    display_name,
    relationship,
    avatar_url: null,
    user_id: null,
    parent_member_id,
    parent_link_confidence: null,
    parent_link_confirmed: false,
    created_at: `2026-01-01T00:00:${String(seq).padStart(2, '0')}Z`,
  };
}

/** Shaped like Malcolm's iPhone family (2026-12-14): 5 placed, 5 not. */
function keegans(): Member[] {
  return [
    person('malcolm', 'Malcolm', 'Me'),
    person('mila', 'Mila', 'Daughter'),
    person('davis', 'Davis', 'Son'),
    person('j1', 'J', 'Child', 'malcolm'),
    person('hi', 'Hi', 'Child', 'malcolm'),
    person('ashley', 'Ashley', null),
    person('vivie', 'Vivie', 'baby girl'),
    person('v', 'V', ''),
    person('j2', 'J', 'bestie'),
    person('dad', 'Dad', null),
  ];
}

const names = (list: Member[]) => list.map((m) => m.id);

describe('splitPlacedMembers', () => {
  it('Keegan family: the 5 people with no link and no known word go to the shelf, in order', () => {
    const { placed, unplaced } = splitPlacedMembers(keegans(), 'malcolm');
    expect(names(placed)).toEqual(['malcolm', 'mila', 'davis', 'j1', 'hi']);
    expect(names(unplaced)).toEqual(['ashley', 'vivie', 'v', 'j2', 'dad']);
  });

  it('with the shelf people removed, the canvas has ONE family (no stray roots beside the anchor)', () => {
    const { placed } = splitPlacedMembers(keegans(), 'malcolm');
    const layout = layoutFamilyTree({ members: placed, anchorId: 'malcolm', addChildForId: null, focusMemberId: 'malcolm' });
    const gen0 = layout.nodes.filter((n) => n.generation === 0);
    expect(gen0).toHaveLength(1);
    expect(gen0[0].members.map((m) => m.id)).toEqual(['malcolm']);
    // Every child row node hangs on a line (4 kids → 1 drop + 1 bus + 4 drops).
    expect(layout.lines).toHaveLength(6);
  });

  it('the anchor is always on the tree, even with no relationship word', () => {
    const { placed, unplaced } = splitPlacedMembers([person('a', 'Ann'), person('b', 'Bob')], 'a');
    expect(names(placed)).toEqual(['a']);
    expect(names(unplaced)).toEqual(['b']);
  });

  it('falls back to the first member as anchor when anchorId is missing', () => {
    expect(names(splitPlacedMembers([person('a', 'Ann'), person('b', 'Bob')], null).placed)).toEqual(['a']);
  });

  it('a link to someone in the family places you; a link to a stranger or to yourself does not', () => {
    const list = [person('a', 'Ann'), person('b', 'Bob', null, 'a'), person('c', 'Cy', null, 'gone'), person('d', 'Di', null, 'd')];
    const { placed, unplaced } = splitPlacedMembers(list, 'a');
    expect(names(placed)).toEqual(['a', 'b']);
    expect(names(unplaced)).toEqual(['c', 'd']);
  });

  it('known words place people (case, "my" and trailing names allowed); blank and unknown do not', () => {
    const list = [person('a', 'Ann'), person('b', 'Bo', 'my Wife'), person('c', 'Cy', 'Grandpa Joe'), person('d', 'Di', '   '), person('e', 'Ed', 'neighbour')];
    expect(names(splitPlacedMembers(list, 'a').unplaced)).toEqual(['d', 'e']);
  });

  it('someone with an unknown word but a linked child stays on the tree (never cut their kids loose)', () => {
    const list = [person('a', 'Ann'), person('p', 'Pat', 'buddy'), person('k', 'Kid', 'Child', 'p')];
    const { placed, unplaced } = splitPlacedMembers(list, 'a');
    expect(names(placed)).toEqual(['a', 'p', 'k']);
    expect(unplaced).toHaveLength(0);
  });

  it('empty family → both lists empty, no crash', () => {
    expect(splitPlacedMembers([], null)).toEqual({ placed: [], unplaced: [] });
  });
});

describe('placing someone from the shelf', () => {
  const place = (list: Member[], id: string, patch: ReturnType<typeof placementPatch>) => list.map((m) => (m.id === id ? ({ ...m, ...patch } as Member) : m));

  it('Ashley → "Spouse" leaves the shelf and shares the anchor’s node', () => {
    const list = keegans();
    const next = place(list, 'ashley', placementPatch({ kind: 'relation', word: 'Spouse' }, 'ashley', list, 'malcolm'));
    const { placed, unplaced } = splitPlacedMembers(next, 'malcolm');
    expect(names(unplaced)).not.toContain('ashley');
    const layout = layoutFamilyTree({ members: placed, anchorId: 'malcolm', addChildForId: null, focusMemberId: 'malcolm' });
    const anchorNode = layout.nodes.find((n) => n.members.some((m) => m.id === 'malcolm'))!;
    expect(anchorNode.members.map((m) => m.id)).toEqual(['malcolm', 'ashley']);
  });

  it('Vivie → child of Malcolm leaves the shelf and lands one row under him', () => {
    const list = keegans();
    const next = place(list, 'vivie', placementPatch({ kind: 'childOf', parentId: 'malcolm' }, 'vivie', list, 'malcolm'));
    const { placed, unplaced } = splitPlacedMembers(next, 'malcolm');
    expect(names(unplaced)).toEqual(['ashley', 'v', 'j2', 'dad']);
    const layout = layoutFamilyTree({ members: placed, anchorId: 'malcolm', addChildForId: null, focusMemberId: 'malcolm' });
    const gen = (id: string) => layout.nodes.find((n) => n.members.some((m) => m.id === id))!.generation;
    expect(gen('vivie')).toBe(gen('malcolm') + 1);
  });

  it('placing SOMEONE ELSE keeps the loop guard, naming that person', () => {
    const list = [person('a', 'Ann'), person('p', 'Pat'), person('k', 'Kid', null, 'p')];
    expect(() => placementPatch({ kind: 'childOf', parentId: 'k' }, 'p', list, 'a')).toThrow('Pat can’t be their own parent');
    expect(() => placementPatch({ kind: 'childOf', parentId: 'p' }, 'p', list, 'a')).toThrow('own parent');
  });

  it('Dad → "Dad" leaves the shelf and goes one row ABOVE the anchor', () => {
    const list = keegans();
    const next = place(list, 'dad', placementPatch({ kind: 'relation', word: 'Dad' }, 'dad', list, 'malcolm'));
    const { placed } = splitPlacedMembers(next, 'malcolm');
    const layout = layoutFamilyTree({ members: placed, anchorId: 'malcolm', addChildForId: null, focusMemberId: 'malcolm' });
    const gen = (id: string) => layout.nodes.find((n) => n.members.some((m) => m.id === id))!.generation;
    expect(gen('dad')).toBe(gen('malcolm') - 1);
  });
});

describe('zoom buttons never cover a node at the start position', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { controlsTopInset, startScrollX, fitZoom, ZOOM_CONTROLS } = require('@/components/FamilyTreeCanvas');

  /** Where every node sits on screen when the canvas opens. */
  function startPosition(members: Member[], frameWidth: number) {
    const layout = layoutFamilyTree({ members, anchorId: 'malcolm', addChildForId: 'malcolm', focusMemberId: 'malcolm' });
    const zoom = fitZoom(frameWidth, layout.width);
    const scaledW = layout.width * zoom;
    const offsetX = (Math.max(frameWidth, scaledW) - scaledW) / 2;
    const scrollX = startScrollX(layout.focusX, zoom, scaledW, frameWidth);
    const inset = controlsTopInset({ nodes: layout.nodes, zoom, offsetX, scrollX, frameWidth });
    const controlsLeft = frameWidth - ZOOM_CONTROLS.right - ZOOM_CONTROLS.size;
    const controlsBottom = ZOOM_CONTROLS.top + ZOOM_CONTROLS.size * 2 + ZOOM_CONTROLS.gap;
    const covered = layout.nodes.filter((n) => {
      const left = offsetX + n.x * zoom - scrollX;
      const right = left + n.width * zoom;
      const top = inset + n.y * zoom;
      return right > controlsLeft && left < frameWidth && top < controlsBottom;
    });
    return { inset, covered };
  }

  // Card widths: 390pt phone → 358, 320pt phone → 288 (16pt padding each side).
  for (const frame of [358, 288]) {
    it(`before round 4 (everyone on the canvas) at ${frame}pt: nothing covered`, () => {
      expect(startPosition(keegans(), frame).covered).toHaveLength(0);
    });
    it(`after round 4 (shelf people off the canvas) at ${frame}pt: nothing covered`, () => {
      const { covered } = startPosition(splitPlacedMembers(keegans(), 'malcolm').placed, frame);
      expect(covered).toHaveLength(0);
    });
  }

  it('a node right under the buttons pushes the whole tree down just enough', () => {
    const node = { x: 250, y: 20, width: 100 };
    const inset = controlsTopInset({ nodes: [node], zoom: 1, offsetX: 0, scrollX: 0, frameWidth: 358 });
    const bottom = ZOOM_CONTROLS.top + ZOOM_CONTROLS.size * 2 + ZOOM_CONTROLS.gap + ZOOM_CONTROLS.clearance;
    expect(inset).toBe(bottom - 20);
    // The same node scrolled out of the button column needs nothing.
    expect(controlsTopInset({ nodes: [node], zoom: 1, offsetX: 0, scrollX: 200, frameWidth: 358 })).toBe(0);
  });

  it('a small centred tree needs no extra space (looks exactly like the mockup)', () => {
    const { inset } = startPosition([person('malcolm', 'Malcolm', 'Me')], 358);
    expect(inset).toBe(0);
  });

  it('a wide tree opened centred on you still clears the buttons', () => {
    const many = [person('malcolm', 'Malcolm', 'Me'), ...Array.from({ length: 9 }, (_, i) => person(`s${i}`, `Sib ${i}`, 'Brother'))];
    expect(startPosition(many, 288).covered).toHaveLength(0);
  });
});

describe('placementWording', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { placementWording } = require('@/utils/onboarding');
  it('someone else, words relative to YOU (you are the anchor)', () => {
    const w = placementWording('Ashley Keegan', 'Malcolm', false, true);
    expect(w.title).toBe('Where does Ashley fit?');
    expect(w.relationQuestion).toBe('Or, what is Ashley to you?');
    expect(w.childQuestion).toBe('Whose child is Ashley?');
    expect(w.saveLabel).toBe('Put Ashley on the tree');
    expect(w.carsLabel).toBe('See Ashley’s cars');
  });
  it('someone else, words relative to the creator (viewer is not the anchor)', () => {
    expect(placementWording('Dad', 'Malcolm', false, false).relationQuestion).toBe('Or, what is Dad to Malcolm?');
  });
  it('yourself', () => {
    const w = placementWording('Leo', 'Malcolm', true, false);
    expect(w.title).toBe('Where do you fit?');
    expect(w.relationQuestion).toBe('Or, what are you to Malcolm?');
    expect(w.saveLabel).toBe('Put me on the tree');
  });
  it('names ending in s and blank names never break', () => {
    expect(placementWording('Chris', 'M', false, true).carsLabel).toBe('See Chris’ cars');
    expect(placementWording('  ', null, false, false).title).toBe('Where does this person fit?');
  });
});
