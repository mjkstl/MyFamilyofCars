import { generationDelta, layoutFamilyTree, nodeHeightFor, relationshipWord, thumbRows, thumbsPerRow, TREE, type TreeLayout } from '@/utils/familyTreeLayout';
import type { Member } from '@/types/database';

let seq = 0;
function person(display_name: string, relationship: string | null = null, parent_member_id: string | null = null): Member {
  seq += 1;
  return {
    id: `m-${display_name.toLowerCase().replace(/\s+/g, '-')}`,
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

const nodeWith = (layout: TreeLayout, name: string) => layout.nodes.find((n) => n.members.some((m) => m.display_name === name))!;
const row = (layout: TreeLayout, name: string) => (nodeWith(layout, name).y - TREE.padding) / TREE.rowHeight;

describe('relationshipWord / generationDelta', () => {
  it('normalises case, "my", hyphens and trailing names', () => {
    expect(relationshipWord('My Dad')).toBe('dad');
    expect(relationshipWord('Step-Mom')).toBe('stepmom');
    expect(relationshipWord('Grandpa Joe')).toBe('grandpa');
    expect(relationshipWord('Great Grandma Jo')).toBe('greatgrandma');
    expect(relationshipWord(null)).toBe('');
  });
  it('maps words to rows relative to the anchor', () => {
    expect(generationDelta('Dad')).toBe(-1);
    expect(generationDelta('aunt')).toBe(-1);
    expect(generationDelta('Grandma')).toBe(-2);
    expect(generationDelta('daughter')).toBe(1);
    expect(generationDelta('Wife')).toBe(0);
    expect(generationDelta('best friend')).toBeUndefined();
  });
});

describe('layoutFamilyTree', () => {
  it('empty family → empty layout, no crash', () => {
    const layout = layoutFamilyTree({ members: [], anchorId: null });
    expect(layout.nodes).toHaveLength(0);
    expect(layout.focusX).toBeNull();
  });

  it('places a typical family from relationship words alone (no parent links in the data)', () => {
    const me = person('Malcolm');
    const members = [me, person('Ashley', 'Wife'), person('Joe', 'Dad'), person('Rose', 'Mom'), person('Kate', 'Sister'), person('Mila', 'Daughter'), person('Grandma Bea', 'Grandma')];
    const layout = layoutFamilyTree({ members, anchorId: me.id, focusMemberId: me.id });

    // Couples share one node.
    expect(nodeWith(layout, 'Malcolm').members.map((m) => m.display_name)).toEqual(['Malcolm', 'Ashley']);
    expect(nodeWith(layout, 'Joe').members.map((m) => m.display_name)).toEqual(['Joe', 'Rose']);
    // Rows: grandma 0, parents 1, me/sister 2, daughter 3.
    expect(row(layout, 'Grandma Bea')).toBe(0);
    expect(row(layout, 'Joe')).toBe(1);
    expect(row(layout, 'Malcolm')).toBe(2);
    expect(row(layout, 'Kate')).toBe(2);
    expect(row(layout, 'Mila')).toBe(3);
    // Every node is inside the canvas and none overlap in the same row.
    for (const a of layout.nodes) {
      expect(a.x).toBeGreaterThanOrEqual(TREE.padding);
      expect(a.x + a.width).toBeLessThanOrEqual(layout.width);
      for (const b of layout.nodes) {
        if (a === b || a.y !== b.y) continue;
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x).toBe(true);
      }
    }
    // Lines join parents to children: something connects each generation.
    expect(layout.lines.length).toBeGreaterThan(0);
    expect(layout.focusX).not.toBeNull();
  });

  it('a real parent_member_id beats the relationship word', () => {
    const me = person('Malcolm');
    const leo = person('Leo', 'Grandpa', me.id); // word says grandpa, link says my child
    const layout = layoutFamilyTree({ members: [me, leo], anchorId: me.id });
    expect(row(layout, 'Leo')).toBe(row(layout, 'Malcolm') + 1);
  });

  it('links to someone outside the family, self-links and cycles do not crash or loop', () => {
    const a = person('A', null, 'm-b');
    const b = person('B', null, 'm-a');
    const c = person('C', null, 'm-c');
    const d = person('D', null, 'not-in-family');
    const layout = layoutFamilyTree({ members: [a, b, c, d], anchorId: a.id });
    expect(layout.nodes).toHaveLength(4);
    expect(Number.isFinite(layout.width)).toBe(true);
  });

  it('adds the "Add child" node one row under the chosen person, after their children', () => {
    const me = person('Malcolm');
    const kid = person('Davis', 'Son');
    const layout = layoutFamilyTree({ members: [me, kid], anchorId: me.id, addChildForId: me.id });
    const add = layout.nodes.find((n) => n.kind === 'add')!;
    expect(add.parentMemberId).toBe(me.id);
    expect(add.y).toBe(nodeWith(layout, 'Davis').y);
    expect(add.x).toBeGreaterThan(nodeWith(layout, 'Davis').x);
  });

  it('unknown words sit in the anchor row as their own branch', () => {
    const me = person('Malcolm');
    const layout = layoutFamilyTree({ members: [me, person('Pat', 'Godmother')], anchorId: me.id });
    expect(row(layout, 'Pat')).toBe(row(layout, 'Malcolm'));
  });
});

describe('every car shows on the tree (photos wrap, 2026-11-29)', () => {
  it('2 photos per row for one person, 3 for a couple', () => {
    expect(thumbsPerRow(TREE.soloWidth)).toBe(2);
    expect(thumbsPerRow(TREE.coupleWidth)).toBe(3);
  });
  it('rows grow with cars, capped at maxThumbs', () => {
    expect(thumbRows(0, TREE.soloWidth)).toBe(1);
    expect(thumbRows(2, TREE.soloWidth)).toBe(1);
    expect(thumbRows(3, TREE.soloWidth)).toBe(2);
    expect(thumbRows(3, TREE.coupleWidth)).toBe(1);
    expect(thumbRows(50, TREE.soloWidth)).toBe(TREE.maxThumbs / 2);
    expect(nodeHeightFor(3, TREE.soloWidth)).toBe(TREE.nodeHeight + TREE.thumbH + TREE.thumbGap);
  });
  it('without car counts every position is exactly as before', () => {
    const fam = [person('Malcolm', 'Me'), person('Dad', 'Dad'), person('Leo', 'Son')];
    const before = layoutFamilyTree({ members: fam, anchorId: fam[0].id });
    expect(before.nodes.every((n) => n.height === TREE.nodeHeight)).toBe(true);
    expect(row(before, 'Dad')).toBe(0);
    expect(row(before, 'Malcolm')).toBe(1);
    expect(row(before, 'Leo')).toBe(2);
  });
  it('a 3-car person gets a taller node and the next generation moves down, no overlap', () => {
    const fam = [person('Malcolm', 'Me'), person('Dad', 'Dad'), person('Leo', 'Son')];
    const counts = new Map([[fam[0].id, 3]]);
    const plain = layoutFamilyTree({ members: fam, anchorId: fam[0].id });
    const tall = layoutFamilyTree({ members: fam, anchorId: fam[0].id, carCounts: counts });
    const extra = TREE.thumbH + TREE.thumbGap;
    expect(nodeWith(tall, 'Malcolm').height).toBe(TREE.nodeHeight + extra);
    expect(nodeWith(tall, 'Dad').y).toBe(nodeWith(plain, 'Dad').y);
    expect(nodeWith(tall, 'Malcolm').y).toBe(nodeWith(plain, 'Malcolm').y);
    expect(nodeWith(tall, 'Leo').y).toBe(nodeWith(plain, 'Leo').y + extra);
    const m = nodeWith(tall, 'Malcolm');
    expect(nodeWith(tall, 'Leo').y).toBeGreaterThan(m.y + m.height);
    expect(tall.height).toBe(plain.height + extra);
  });
});

describe('fitZoom (tree canvas opening zoom)', () => {
  // Imported here so the layout tests above stay free of React Native.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fitZoom, READABLE_ZOOM } = require('@/components/FamilyTreeCanvas');
  it('a tree that fits opens at 100%, never larger', () => expect(fitZoom(358, 300)).toBe(1));
  it('a slightly wide tree shrinks to fit', () => expect(fitZoom(358, 440)).toBe(0.8));
  it('a very wide tree stays readable and pans instead', () => expect(fitZoom(288, 900)).toBe(READABLE_ZOOM));
  it('before layout (0 width) defaults to 100%', () => expect(fitZoom(0, 500)).toBe(1));
});

describe('pinch / button zoom maths', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { clampZoom, stepZoom, focalScroll, MIN_ZOOM, MAX_ZOOM } = require('@/components/FamilyTreeCanvas');
  it('pinch is clamped to 50%–140%', () => {
    expect(clampZoom(0.1)).toBe(MIN_ZOOM);
    expect(clampZoom(9)).toBe(MAX_ZOOM);
    expect(clampZoom(0.87)).toBe(0.87);
  });
  it('+/− step to the next level from an in-between pinched zoom', () => {
    expect(stepZoom(0.87, 1)).toBe(1);
    expect(stepZoom(0.87, -1)).toBe(0.8);
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
  });
  it('keeps the point under the fingers still while zooming', () => {
    // Canvas point under a finger at 100pt, scrolled 50pt, zoom 1 → point 150.
    // At zoom 2 it sits at 300, so scroll must be 300 − 100 = 200.
    expect(focalScroll({ scroll: 50, focal: 100, oldZ: 1, newZ: 2, oldPad: 0, newPad: 0, contentSize: 2000, frameSize: 350 })).toBe(200);
  });
  it('never scrolls past the edges', () => {
    expect(focalScroll({ scroll: 0, focal: 10, oldZ: 1, newZ: 0.5, oldPad: 0, newPad: 0, contentSize: 300, frameSize: 350 })).toBe(0);
    expect(focalScroll({ scroll: 900, focal: 300, oldZ: 1, newZ: 1.4, oldPad: 0, newPad: 0, contentSize: 1200, frameSize: 350 })).toBe(850);
  });
});
