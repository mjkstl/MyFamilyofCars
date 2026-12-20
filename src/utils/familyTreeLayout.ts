import type { Member } from '@/types/database';

/**
 * Lays out the Family Tree "generations canvas" (v2 slice 3, mockup
 * hf-tree). Pure function, no React, so every rule here is unit-tested.
 *
 * WHY THIS IS MORE THAN "follow parent_member_id"
 * ------------------------------------------------
 * The schema has `parent_member_id`, but as of 2026-11-29 the app never
 * fills it in: "Add member" asks for a name and a relationship word only,
 * and the parent guess in relationshipInference.ts needs a second
 * "reference name" the form never sends. So real families have no links.
 * A layout built from the column alone would put everyone in one flat
 * row. The rules, in order:
 *
 *   1. A real `parent_member_id` (pointing at someone in this family)
 *      always wins. The "Add child" node on the canvas writes these.
 *   2. Otherwise the person's relationship word places them, relative to
 *      the ANCHOR (the family's creator — the person who typed most of
 *      the relationship words): Mom/Dad one row up, Son/Daughter one row
 *      down, Grandma two rows up, Brother/Spouse/Cousin the same row,
 *      Aunt/Uncle one row up, Niece/Nephew one row down. Unknown words
 *      land in the anchor's row — but since Tree round 4 the Tree screen
 *      takes such people OFF the canvas first (splitPlacedMembers) and
 *      shows them on a "Not on the tree yet" shelf.
 *   3. Display-only couples: the anchor + their spouse, and up to two
 *      Mom/Dad words, and up to two grandparent words, each share one
 *      node ("Joe & Rose" in the mockup). Nothing is written back.
 *   4. Display-only links: the anchor and their brothers/sisters hang
 *      under the Mom/Dad couple; sons/daughters hang under the anchor;
 *      the Mom/Dad couple hangs under the grandparents.
 *
 * Everything is in canvas points at zoom 1; the canvas scales it.
 */

/** Size constants shared with FamilyTreeCanvas so lines meet the nodes. */
export const TREE = {
  soloWidth: 100,
  coupleWidth: 152,
  addWidth: 80,
  /** Height of one node: avatar + name + car photos. */
  nodeHeight: 110,
  /** Bottom of the avatar slot. Lines leave from here and run BEHIND
   * the name/photos (they have a white backing), so a name that wraps
   * to 2 lines can never have a line drawn through it. */
  avatarBottom: 56,
  /** Distance from one generation's node tops to the next. */
  rowHeight: 158,
  /** Horizontal gap between neighbouring subtrees. */
  gap: 12,
  padding: 20,
  line: 2,
  /** Car photo tiles on a node (FamilyTreeCanvas draws them). */
  thumbW: 44,
  thumbH: 30,
  thumbGap: 4,
  /** Photos wrap onto more rows so EVERY car shows (Malcolm, iPhone
   * 2026-11-29: "people will need to see the car thumbnails for all
   * cars"). Past this many the last tile says "+N", so one prolific
   * collector can't push the next generation off screen. */
  maxThumbs: 12,
} as const;

/** Photo tiles per row: 2 across one person's node, 3 across a couple's. */
export function thumbsPerRow(nodeWidth: number): number {
  return Math.max(1, Math.floor((nodeWidth - 8 + TREE.thumbGap) / (TREE.thumbW + TREE.thumbGap)));
}

/** Rows of photo tiles a node needs for `carCount` cars (at least 1). */
export function thumbRows(carCount: number, nodeWidth: number): number {
  const shown = Math.min(Math.max(0, carCount), TREE.maxThumbs);
  return Math.max(1, Math.ceil(shown / thumbsPerRow(nodeWidth)));
}

/** Node height: the base height plus one tile row per extra row of cars. */
export function nodeHeightFor(carCount: number, nodeWidth: number): number {
  return TREE.nodeHeight + (thumbRows(carCount, nodeWidth) - 1) * (TREE.thumbH + TREE.thumbGap);
}

const PARENT_WORDS = new Set(['dad', 'father', 'mom', 'mother', 'mum', 'parent', 'stepdad', 'stepmom', 'stepfather', 'stepmother']);
const GRANDPARENT_WORDS = new Set(['grandpa', 'grandfather', 'grandma', 'grandmother', 'granddad', 'grandad', 'granny', 'nana', 'papa', 'grandparent']);
const SIBLING_WORDS = new Set(['brother', 'sister', 'sibling', 'stepbrother', 'stepsister']);
const SPOUSE_WORDS = new Set(['spouse', 'husband', 'wife', 'partner']);
const CHILD_WORDS = new Set(['son', 'daughter', 'child', 'kid', 'stepson', 'stepdaughter']);

/** Rows relative to the anchor. Negative = older. */
const GENERATION_DELTA: Record<string, number> = {
  me: 0,
  self: 0,
  you: 0,
  cousin: 0,
  aunt: -1,
  uncle: -1,
  niece: 1,
  nephew: 1,
  grandson: 2,
  granddaughter: 2,
  grandchild: 2,
  greatgrandpa: -3,
  greatgrandma: -3,
};
PARENT_WORDS.forEach((w) => (GENERATION_DELTA[w] = -1));
GRANDPARENT_WORDS.forEach((w) => (GENERATION_DELTA[w] = -2));
SIBLING_WORDS.forEach((w) => (GENERATION_DELTA[w] = 0));
SPOUSE_WORDS.forEach((w) => (GENERATION_DELTA[w] = 0));
CHILD_WORDS.forEach((w) => (GENERATION_DELTA[w] = 1));

/**
 * "My Dad" → "dad", "Step-Mom" → "stepmom", "Great Grandma Jo" →
 * "greatgrandma", "Grandpa Joe" → "grandpa". Returns '' when there is
 * no word. Only the first one or two words are used so a name typed
 * after the relationship does not break the match.
 */
export function relationshipWord(label: string | null | undefined): string {
  const words = (label ?? '')
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words[0] === 'my') words.shift();
  if (words.length === 0) return '';
  const two = `${words[0]}${words[1] ?? ''}`;
  if (words[1] && GENERATION_DELTA[two] !== undefined) return two;
  if (words[0] === 'great' && words[1]) return `great${words[1]}`;
  return words[0];
}

/** Row offset from the anchor for a relationship word, or undefined if unknown. */
export function generationDelta(label: string | null | undefined): number | undefined {
  return GENERATION_DELTA[relationshipWord(label)];
}

/**
 * Tree round 4 (Malcolm, iPhone 2026-12-14, "The Keegan's", 10 people):
 * Ashley, Vivie, V, J and Dad had no parent link and no relationship
 * word this file knows, so rule 2 dropped each into the anchor's row as
 * its own root — a row of names beside him with no lines. That isn't a
 * place on the tree; it's "we don't know yet".
 *
 * Someone is UNPLACED when ALL of these are true:
 *   - they are not the anchor;
 *   - they have no usable parent link (one pointing at someone else in
 *     this family — a link to a stranger or to themselves doesn't count);
 *   - their relationship word is unknown to GENERATION_DELTA (blank too);
 *   - nobody in the family has a usable parent link pointing at THEM
 *     (otherwise taking them off would cut their linked children loose).
 *
 * The screen draws only `placed` on the canvas and shows `unplaced` on a
 * "Not on the tree yet" shelf. Both keep the input order (oldest first).
 */
export function splitPlacedMembers(
  members: readonly Member[],
  anchorId: string | null | undefined,
): { placed: Member[]; unplaced: Member[] } {
  const byId = new Map(members.map((m) => [m.id, m]));
  const anchor = (anchorId && byId.get(anchorId)) || members[0] || null;
  const usableParentId = (m: Member): string | null =>
    m.parent_member_id && m.parent_member_id !== m.id && byId.has(m.parent_member_id) ? m.parent_member_id : null;
  const hasLinkedChild = new Set<string>();
  members.forEach((m) => {
    const p = usableParentId(m);
    if (p) hasLinkedChild.add(p);
  });
  const placed: Member[] = [];
  const unplaced: Member[] = [];
  for (const m of members) {
    const onTree =
      (anchor !== null && m.id === anchor.id) ||
      usableParentId(m) !== null ||
      generationDelta(m.relationship) !== undefined ||
      hasLinkedChild.has(m.id);
    (onTree ? placed : unplaced).push(m);
  }
  return { placed, unplaced };
}

export interface TreeNode {
  /** Stable id: the first member's id (or `add:<memberId>`). */
  id: string;
  kind: 'people' | 'add';
  /** One or two people (empty for the "Add child" node). */
  members: Member[];
  /** For kind 'add': whose child would be added. */
  parentMemberId?: string;
  generation: number;
  /** Top-left corner on the canvas, zoom 1. */
  x: number;
  y: number;
  width: number;
  /** Grows with extra rows of car photos (see nodeHeightFor). */
  height: number;
}

/** A straight line segment, already in canvas points. */
export interface TreeLine {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TreeLayout {
  nodes: TreeNode[];
  lines: TreeLine[];
  width: number;
  height: number;
  /** Centre x of the node holding `focusMemberId`, for initial scroll. */
  focusX: number | null;
}

export interface TreeLayoutInput {
  /** All members, oldest first (the order useMembers returns). */
  members: Member[];
  /** The person relationship words are relative to (family creator). */
  anchorId: string | null;
  /** Where to put the "Add child" node, if anywhere (usually you). */
  addChildForId?: string | null;
  /** Usually you: reported back as `focusX`. */
  focusMemberId?: string | null;
  /** Cars per member id — makes nodes with many cars taller. Optional:
   * without it every node is the base height (as before). */
  carCounts?: ReadonlyMap<string, number>;
}

export function layoutFamilyTree({ members, anchorId, addChildForId, focusMemberId, carCounts }: TreeLayoutInput): TreeLayout {
  const byId = new Map(members.map((m) => [m.id, m]));
  const order = new Map(members.map((m, i) => [m.id, i]));
  const anchor = (anchorId && byId.get(anchorId)) || members[0] || null;

  /** A real parent link, ignoring links to strangers or to oneself. */
  const explicitParent = (m: Member): Member | null => {
    const p = m.parent_member_id ? byId.get(m.parent_member_id) : undefined;
    return p && p.id !== m.id ? p : null;
  };

  // ---- 1. Generation per member (cycle-safe) --------------------------
  const generation = new Map<string, number>();
  const generationOf = (m: Member, visiting: Set<string> = new Set()): number => {
    const known = generation.get(m.id);
    if (known !== undefined) return known;
    let value: number;
    const parent = explicitParent(m);
    if (parent && !visiting.has(parent.id)) {
      visiting.add(m.id);
      value = generationOf(parent, visiting) + 1;
    } else if (anchor && m.id === anchor.id) {
      value = 0;
    } else {
      value = generationDelta(m.relationship) ?? 0;
    }
    generation.set(m.id, value);
    return value;
  };
  members.forEach((m) => generationOf(m));

  // ---- 2. Display-only couples ---------------------------------------
  const unlinked = (m: Member) => !explicitParent(m) && (!anchor || m.id !== anchor.id);
  const wordOf = (m: Member) => relationshipWord(m.relationship);
  const takeTwo = (pred: (m: Member) => boolean) => members.filter((m) => unlinked(m) && pred(m)).slice(0, 2);

  const parentsGroup = takeTwo((m) => PARENT_WORDS.has(wordOf(m)));
  const grandparentsGroup = takeTwo((m) => GRANDPARENT_WORDS.has(wordOf(m)));
  const spouse = anchor ? members.find((m) => unlinked(m) && SPOUSE_WORDS.has(wordOf(m)) && generationOf(m) === generationOf(anchor)) : undefined;
  const anchorGroup = anchor ? (spouse ? [anchor, spouse] : [anchor]) : [];

  const nodeOfMember = new Map<string, TreeNode>();
  const nodes: TreeNode[] = [];
  const addNode = (group: Member[]) => {
    const fresh = group.filter((m) => !nodeOfMember.has(m.id));
    if (fresh.length === 0) return;
    const node: TreeNode = {
      id: fresh[0].id,
      kind: 'people',
      members: fresh,
      generation: Math.min(...fresh.map((m) => generationOf(m))),
      x: 0,
      y: 0,
      width: fresh.length > 1 ? TREE.coupleWidth : TREE.soloWidth,
      height: TREE.nodeHeight,
    };
    node.height = nodeHeightFor(
      fresh.reduce((sum, m) => sum + (carCounts?.get(m.id) ?? 0), 0),
      node.width,
    );
    fresh.forEach((m) => nodeOfMember.set(m.id, node));
    nodes.push(node);
  };
  // A couple only forms if both people sit in the same row.
  const sameRow = (group: Member[]) =>
    group.length < 2 || generationOf(group[0]) === generationOf(group[1]) ? [group] : group.map((m) => [m]);
  sameRow(anchorGroup).forEach(addNode);
  sameRow(parentsGroup).forEach(addNode);
  sameRow(grandparentsGroup).forEach(addNode);
  members.forEach((m) => addNode([m]));

  // ---- 3. Parent node for every node (explicit, then display-only) ----
  const parentNodeOf = new Map<string, TreeNode>();
  const parentsNode = parentsGroup[0] ? nodeOfMember.get(parentsGroup[0].id) : undefined;
  const grandparentsNode = grandparentsGroup[0] ? nodeOfMember.get(grandparentsGroup[0].id) : undefined;
  const anchorNode = anchor ? nodeOfMember.get(anchor.id) : undefined;

  const createsCycle = (child: TreeNode, parent: TreeNode) => {
    let cursor: TreeNode | undefined = parent;
    for (let guard = 0; cursor && guard < nodes.length + 1; guard++) {
      if (cursor === child) return true;
      cursor = parentNodeOf.get(cursor.id);
    }
    return false;
  };

  for (const node of nodes) {
    let parent: TreeNode | undefined;
    for (const m of node.members) {
      const p = explicitParent(m);
      if (p) {
        parent = nodeOfMember.get(p.id);
        break;
      }
    }
    if (!parent) {
      const words = node.members.map(wordOf);
      const isAnchorNode = node === anchorNode;
      if (isAnchorNode || words.some((w) => SIBLING_WORDS.has(w))) parent = parentsNode;
      else if (words.some((w) => CHILD_WORDS.has(w))) parent = anchorNode;
      else if (node === parentsNode) parent = grandparentsNode;
    }
    // A display-only link must still go exactly one row down, never into
    // its own subtree.
    if (parent && parent !== node && parent.generation === node.generation - 1 && !createsCycle(node, parent)) {
      parentNodeOf.set(node.id, parent);
    } else if (parent && parent !== node && node.members.some((m) => explicitParent(m)) && !createsCycle(node, parent)) {
      parentNodeOf.set(node.id, parent);
    }
  }

  // ---- 4. "Add child" pseudo-node -------------------------------------
  const addFor = addChildForId ? byId.get(addChildForId) : undefined;
  const addParentNode = addFor ? nodeOfMember.get(addFor.id) : undefined;
  if (addFor && addParentNode) {
    const add: TreeNode = {
      id: `add:${addFor.id}`,
      kind: 'add',
      members: [],
      parentMemberId: addFor.id,
      generation: addParentNode.generation + 1,
      x: 0,
      y: 0,
      width: TREE.addWidth,
      height: TREE.nodeHeight,
    };
    nodes.push(add);
    parentNodeOf.set(add.id, addParentNode);
  }

  // ---- 5. Tidy layout: subtrees side by side, rows by generation -------
  const childrenOf = new Map<string, TreeNode[]>();
  for (const node of nodes) {
    const parent = parentNodeOf.get(node.id);
    if (!parent) continue;
    const list = childrenOf.get(parent.id) ?? [];
    list.push(node);
    childrenOf.set(parent.id, list);
  }
  const rank = (n: TreeNode) => (n.kind === 'add' ? Number.MAX_SAFE_INTEGER : Math.min(...n.members.map((m) => order.get(m.id) ?? 0)));
  childrenOf.forEach((list) => list.sort((a, b) => rank(a) - rank(b)));

  const minGeneration = nodes.length ? Math.min(...nodes.map((n) => n.generation)) : 0;
  // Each generation starts below the TALLEST node of the one above, so a
  // person with many cars pushes the next row down instead of overlapping
  // it. With base-height nodes this is exactly the old fixed rowHeight.
  const maxGeneration = nodes.length ? Math.max(...nodes.map((n) => n.generation)) : 0;
  const rowTop = new Map<number, number>();
  let rowCursor = TREE.padding;
  for (let g = minGeneration; g <= maxGeneration; g++) {
    rowTop.set(g, rowCursor);
    const inRow = nodes.filter((n) => n.generation === g);
    const tallest = inRow.length ? Math.max(...inRow.map((n) => n.height)) : TREE.nodeHeight;
    rowCursor += TREE.rowHeight + (tallest - TREE.nodeHeight);
  }
  const subtreeWidth = new Map<string, number>();
  const measure = (node: TreeNode): number => {
    const kids = childrenOf.get(node.id) ?? [];
    const kidsWidth = kids.reduce((sum, k) => sum + measure(k), 0) + TREE.gap * Math.max(0, kids.length - 1);
    const w = Math.max(node.width, kidsWidth);
    subtreeWidth.set(node.id, w);
    return w;
  };
  const place = (node: TreeNode, left: number) => {
    const w = subtreeWidth.get(node.id) ?? node.width;
    node.x = left + (w - node.width) / 2;
    node.y = rowTop.get(node.generation) ?? TREE.padding;
    const kids = childrenOf.get(node.id) ?? [];
    const kidsWidth = kids.reduce((sum, k) => sum + (subtreeWidth.get(k.id) ?? 0), 0) + TREE.gap * Math.max(0, kids.length - 1);
    let cursor = left + (w - kidsWidth) / 2;
    for (const kid of kids) {
      place(kid, cursor);
      cursor += (subtreeWidth.get(kid.id) ?? 0) + TREE.gap;
    }
  };

  // Roots: the anchor's family first (whatever its top is), then the rest
  // oldest-row first, then in the order people were added.
  const topOf = (node: TreeNode): TreeNode => {
    let cursor = node;
    for (let guard = 0; parentNodeOf.get(cursor.id) && guard <= nodes.length; guard++) cursor = parentNodeOf.get(cursor.id)!;
    return cursor;
  };
  const anchorRoot = anchorNode ? topOf(anchorNode) : undefined;
  const roots = nodes
    .filter((n) => !parentNodeOf.has(n.id))
    .sort((a, b) => {
      if (a === anchorRoot) return -1;
      if (b === anchorRoot) return 1;
      return a.generation - b.generation || rank(a) - rank(b);
    });
  let left = TREE.padding;
  for (const root of roots) {
    measure(root);
    place(root, left);
    left += (subtreeWidth.get(root.id) ?? root.width) + TREE.gap * 2;
  }

  // ---- 6. Connector lines (elbows: down, across, down) ----------------
  const lines: TreeLine[] = [];
  const half = TREE.line / 2;
  childrenOf.forEach((kids, parentId) => {
    const parent = nodes.find((n) => n.id === parentId);
    if (!parent || kids.length === 0) return;
    const px = parent.x + parent.width / 2;
    // Starts under the avatar and passes behind the label block. (Was
    // nodeHeight + 2: a couple's name wrapping to 2 lines pushed the
    // car line below that point and the line ran through "7 cars".)
    const top = parent.y + TREE.avatarBottom;
    const busY = Math.min(...kids.map((k) => k.y)) - 22;
    if (busY <= top) return;
    lines.push({ x: px - half, y: top, width: TREE.line, height: busY - top });
    const xs = kids.map((k) => k.x + k.width / 2).concat(px);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    if (maxX - minX > 0) lines.push({ x: minX - half, y: busY - half, width: maxX - minX + TREE.line, height: TREE.line });
    for (const kid of kids) {
      const kx = kid.x + kid.width / 2;
      lines.push({ x: kx - half, y: busY, width: TREE.line, height: kid.y - busY - 2 });
    }
  });

  const width = nodes.length ? Math.max(...nodes.map((n) => n.x + n.width)) + TREE.padding : TREE.padding * 2;
  const height = nodes.length ? Math.max(...nodes.map((n) => n.y + n.height)) + TREE.padding : TREE.padding * 2;
  const focusNode = focusMemberId ? nodeOfMember.get(focusMemberId) : undefined;

  return { nodes, lines, width, height, focusX: focusNode ? focusNode.x + focusNode.width / 2 : null };
}
