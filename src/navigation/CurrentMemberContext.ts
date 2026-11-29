import { createContext, useContext } from 'react';
import type { Family, Member } from '@/types/database';

/**
 * The signed-in person's member row and family, provided once by
 * RootNavigator.
 *
 * Why a context and not `useFamily()`: `useFamily` keeps its own state
 * and fetches from Supabase every time a component using it mounts. The
 * header avatar appears on every screen, and Add Car opens many times a
 * session, so calling `useFamily` there would add a network round-trip
 * each time. RootNavigator already holds both, so it shares them here.
 */
export const CurrentMemberContext = createContext<Member | null>(null);
export const CurrentFamilyContext = createContext<Family | null>(null);

export function useCurrentMember(): Member | null {
  return useContext(CurrentMemberContext);
}

export function useCurrentFamily(): Family | null {
  return useContext(CurrentFamilyContext);
}
