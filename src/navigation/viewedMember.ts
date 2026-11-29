import type { Member } from '@/types/database';

/** Minimal shape of React Navigation's state that this helper reads. */
export type NavStateLike = {
  index?: number;
  routes: { name: string; params?: object; state?: NavStateLike }[];
};

/** Screens whose `params.member` is "the member you are looking at". */
// (Add/Edit car is now one root-level route above the tabs, so it never
// appears inside a tab's state — only the carousel needs checking.)
const MEMBER_SCREENS = new Set(['MemberCarousel']);

/**
 * The member whose cars are on screen right now, if any — used by the
 * centre ＋ so a new car is pre-filled with that person. Walks down the
 * focused route of each nested navigator (tabs → stack → screen).
 * Returns undefined on screens that are about the whole family (Tree
 * home, Our Story); the Add Car screen then defaults to the signed-in
 * member. Pure function so it can be unit-tested.
 */
export function viewedMemberFromState(state: NavStateLike | undefined): Member | undefined {
  let found: Member | undefined;
  let current = state;
  while (current && current.routes.length > 0) {
    const route = current.routes[current.index ?? current.routes.length - 1];
    if (!route) break;
    const member = (route.params as { member?: Member } | undefined)?.member;
    if (MEMBER_SCREENS.has(route.name) && member) found = member;
    current = route.state;
  }
  return found;
}
