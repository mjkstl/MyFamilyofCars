import { createContext, useContext } from 'react';
import type { Member } from '@/types/database';

/**
 * The signed-in person's member row, provided once by RootNavigator.
 *
 * Why a context and not `useFamily()`: `useFamily` keeps its own state
 * and fetches from Supabase every time a component using it mounts. The
 * header avatar appears on every screen, so calling `useFamily` there
 * would add one network round-trip per screen. RootNavigator already
 * holds the member, so it shares it here instead.
 */
export const CurrentMemberContext = createContext<Member | null>(null);

export function useCurrentMember(): Member | null {
  return useContext(CurrentMemberContext);
}
