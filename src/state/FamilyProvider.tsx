import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { PostgrestError } from '@supabase/supabase-js';

import { ensureAnonymousSession, supabase } from '@/lib/supabase';
import { recordReferralAttribution, trackEvent } from '@/services/analytics';
import { checkFamilyName, familyReducer, initialFamilyState, type FamilyState } from '@/state/familyState';
import type { Family, Member } from '@/types/database';

/**
 * FamilyProvider — the ONE place the app keeps "your family" and "you"
 * (v2 slice 7). Replaces the old `useFamily()` hook, which every caller
 * ran separately, so each screen had its own copy that went stale (see
 * `familyState.ts`). Wrapped around RootNavigator in App.tsx, so
 * onboarding is inside it too.
 *
 * Read it with:
 *   useCurrentFamily() / useCurrentMember()  — just the data (most screens)
 *   useFamilyStore()                         — data + actions
 *
 * Joining is two steps on purpose. `createFamily` / `joinFamily` SAVE
 * the family on this device but do not PUBLISH it to the app. If joining
 * published right away, RootNavigator would swap Onboarding for the tree
 * at once and the joiner would never see "Where do you fit?" (slice 6).
 * Onboarding calls `adopt(...)` when it is really finished.
 *
 * Supabase calls and error texts are carried over unchanged from the old
 * `src/hooks/useFamily.ts`.
 */

const STORAGE_KEYS = {
  familyId: 'familyofcars.familyId',
  memberId: 'familyofcars.memberId',
} as const;

// Web keeps the family in memory only (no AsyncStorage persistence there).
let webSessionFamily: { family: Family; member: Member } | null = null;

export type FamilySession = { family: Family; member: Member };

/**
 * Wraps a Supabase/PostgREST error with the real code and details visible,
 * e.g. "adding you as the first member failed (42501): new row violates
 * row-level security policy for table "members"". A generic
 * "something went wrong" message is what turned a config problem into an
 * hours-long DevTools investigation last time — this makes the actual
 * cause visible on screen the moment it happens, every time.
 */
function toDescriptiveError(pgErr: PostgrestError, action: string): Error {
  const codePart = pgErr.code ? ` (${pgErr.code})` : '';
  const hintPart = pgErr.hint ? ` Hint: ${pgErr.hint}` : '';
  const detailsPart = pgErr.details ? ` Details: ${pgErr.details}` : '';
  return new Error(`${action} failed${codePart}: ${pgErr.message}.${hintPart}${detailsPart}`);
}

/** Reads the saved family + member. null = nothing saved (→ onboarding). */
async function readSavedSession(): Promise<FamilySession | null> {
  await ensureAnonymousSession();
  if (Platform.OS === 'web') return webSessionFamily;
  const [familyId, memberId] = await Promise.all([
    AsyncStorage.getItem(STORAGE_KEYS.familyId),
    AsyncStorage.getItem(STORAGE_KEYS.memberId),
  ]);
  if (!familyId || !memberId) return null;
  const [{ data: family, error: famErr }, { data: member, error: memErr }] = await Promise.all([
    supabase.from('families').select('*').eq('id', familyId).single(),
    supabase.from('members').select('*').eq('id', memberId).single(),
  ]);
  if (famErr || memErr) throw famErr ?? memErr;
  return { family: family as Family, member: member as Member };
}

async function saveSession(session: FamilySession) {
  await AsyncStorage.setItem(STORAGE_KEYS.familyId, session.family.id);
  await AsyncStorage.setItem(STORAGE_KEYS.memberId, session.member.id);
  if (Platform.OS === 'web') webSessionFamily = session;
}

function patchWebFamily(familyId: string, patch: Partial<Family>) {
  if (Platform.OS === 'web' && webSessionFamily?.family.id === familyId) {
    webSessionFamily = { ...webSessionFamily, family: { ...webSessionFamily.family, ...patch } };
  }
}

export interface FamilyStore extends FamilyState {
  /** Re-read from the server. `quiet` keeps the screen as it is (no
   * spinner) and ignores a failure instead of sending you to onboarding. */
  refresh: (options?: { quiet?: boolean }) => Promise<void>;
  /** Creates the family + your member row and saves it on this device.
   * Does NOT publish — call `adopt` when onboarding is finished. */
  createFamily: (familyName: string, yourDisplayName: string, avatarUri?: string | null) => Promise<FamilySession>;
  /** Joins with an invite and saves it on this device. Does NOT publish. */
  joinFamily: (inviteCode: string, yourDisplayName: string) => Promise<FamilySession>;
  /** Publishes a created/joined family to the whole app. */
  adopt: (session: FamilySession) => void;
  /** Renames the family on the server, then everywhere in the app. */
  renameFamily: (name: string) => Promise<Family>;
  /** Revokes the current invite and issues a new one (migration 0007). */
  rotateInvite: (familyId: string) => Promise<string>;
  /** Stores an invite token read live from the server (it may have been
   * reset on another phone). No-op when unchanged. */
  syncInviteToken: (familyId: string, token: string) => void;
  /** Forgets the family on this device. */
  resetFamily: () => Promise<void>;
}

const FamilyStoreContext = createContext<FamilyStore | null>(null);

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(familyReducer, initialFamilyState);
  const refresh = useCallback(async (options?: { quiet?: boolean }) => {
    const quiet = !!options?.quiet;
    if (!quiet) dispatch({ type: 'loading' });
    try {
      const session = await readSavedSession();
      if (quiet && !session) return;
      dispatch({ type: 'loaded', family: session?.family ?? null, currentMember: session?.member ?? null });
    } catch (err) {
      if (quiet) return;
      dispatch({ type: 'failed', error: err instanceof Error ? err.message : 'Failed to load family.' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createFamily = useCallback(async (familyName: string, yourDisplayName: string, avatarUri?: string | null) => {
    const session = await ensureAnonymousSession();
    if (!session) throw new Error('No auth session.');

    const { data: family, error: famErr } = await supabase
      .from('families')
      .insert({ name: familyName, created_by: session.user.id })
      .select()
      .single();
    if (famErr) throw toDescriptiveError(famErr, 'creating the family');

    // Re-confirm the session immediately before this insert rather than
    // reusing the `session` captured above. If a background token refresh
    // (or a second ensureAnonymousSession caller) swapped the active
    // session in between these two awaited calls, this guarantees the
    // user_id we send here matches the auth.uid() the request will
    // actually carry, instead of a possibly-stale value.
    const freshSession = await ensureAnonymousSession();
    if (!freshSession) throw new Error('No auth session.');

    const { data: member, error: memErr } = await supabase
      .from('members')
      .insert({
        family_id: family.id,
        display_name: yourDisplayName,
        relationship: 'Me',
        user_id: freshSession.user.id,
      })
      .select()
      .single();
    if (memErr) throw toDescriptiveError(memErr, 'adding you as the first member');

    let memberWithAvatar = member as Member;
    if (avatarUri) {
      const response = await fetch(avatarUri);
      if (!response.ok) throw new Error(`Could not read the member photo (${response.status}).`);
      const avatarPath = `members/${member.id}/${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from('car-photos')
        .upload(avatarPath, await response.arrayBuffer(), {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (uploadErr) throw uploadErr;
      const { data: publicUrl } = supabase.storage
        .from('car-photos')
        .getPublicUrl(avatarPath);
      const { data: updatedMember, error: avatarErr } = await supabase
        .from('members')
        .update({ avatar_url: publicUrl.publicUrl })
        .eq('id', member.id)
        .select()
        .single();
      if (avatarErr) throw avatarErr;
      memberWithAvatar = updatedMember as Member;
    }

    const result: FamilySession = { family: family as Family, member: memberWithAvatar };
    await saveSession(result);
    await trackEvent('family_created', {}, family.id);
    await recordReferralAttribution(family.id);
    return result;
  }, []);

  const joinFamily = useCallback(async (inviteCode: string, yourDisplayName: string) => {
    const session = await ensureAnonymousSession();
    if (!session) throw new Error('No auth session.');

    const code = inviteCode.trim().toLowerCase();
    const displayName = yourDisplayName.trim();
    const INVITE_NOT_FOUND = 'Invite code not found — double-check it and try again.';

    // ONE server-side call validates the invite and adds this session
    // as a member (see 0008_close_family_access_gaps.sql). The client
    // never inserts into `members` itself, so there is no way to join a
    // family without a valid invite. The function is idempotent —
    // retrying after a dropped connection returns the same member
    // instead of creating a second one.
    const { data: joined, error: joinErr } = await supabase.rpc('join_family_with_invite', {
      p_code: code,
      p_display_name: displayName,
    });
    if (joinErr?.code === 'P0002') throw new Error(INVITE_NOT_FOUND);
    if (joinErr) throw toDescriptiveError(joinErr, 'joining the family');
    if (!joined) throw new Error('Joining the family returned no result. Please try again.');
    const member = joined as Member;

    // Only now — after the step above has made this session a real
    // member — does normal RLS ("families are visible to their creator
    // or members") permit reading the full family row.
    const { data: family, error: famErr } = await supabase
      .from('families')
      .select('*')
      .eq('id', member.family_id)
      .single();
    if (famErr || !family) throw new Error('Joined the family, but couldn\u2019t load its details. Try refreshing.');

    const result: FamilySession = { family: family as Family, member };
    await saveSession(result);
    await trackEvent('invite_accepted', {}, family.id);
    return result;
  }, []);

  const adopt = useCallback(
    (session: FamilySession) => {
      dispatch({ type: 'adopted', family: session.family, currentMember: session.member });
      // The joiner's "Where do you fit?" step may have updated their own
      // member row after joining; pick that up quietly in the background.
      void refresh({ quiet: true });
    },
    [refresh]
  );

  const family = state.family;
  const renameFamily = useCallback(async (name: string) => {
    if (!family) throw new Error('No family is loaded.');
    const check = checkFamilyName(name, family.name);
    if (!check.ok) throw new Error(check.error);
    if (check.unchanged) return family;
    // Allowed by the policy "families can be renamed by their creator or
    // members" (0001_init.sql). Only `name` is sent.
    const { data, error } = await supabase
      .from('families')
      .update({ name: check.name })
      .eq('id', family.id)
      .select()
      .single();
    if (error) throw error;
    if (!data) throw new Error('The new name was not saved. Please try again.');
    const saved = data as Family;
    patchWebFamily(saved.id, { name: saved.name });
    dispatch({ type: 'familyUpdated', family: saved });
    return saved;
  }, [family]);

  /** Invalidates the family's current invite (both the legacy code and
   * any previously-shared token) and issues a fresh high-entropy token.
   * See 0007_secure_family_invite_access.sql — rotation IS revocation
   * here, not a separate step. */
  const rotateInvite = useCallback(async (familyId: string) => {
    const { data: newToken, error } = await supabase.rpc('revoke_and_rotate_invite', {
      p_family_id: familyId,
    });
    if (error) throw error;
    const token = newToken as string;
    patchWebFamily(familyId, { invite_token: token, invite_code: null });
    dispatch({ type: 'inviteToken', familyId, token });
    return token;
  }, []);

  const syncInviteToken = useCallback((familyId: string, token: string) => {
    if (webSessionFamily?.family.id === familyId && webSessionFamily.family.invite_token !== token) {
      patchWebFamily(familyId, { invite_token: token, invite_code: null });
    }
    dispatch({ type: 'inviteToken', familyId, token });
  }, []);

  const resetFamily = useCallback(async () => {
    await AsyncStorage.multiRemove([STORAGE_KEYS.familyId, STORAGE_KEYS.memberId]);
    webSessionFamily = null;
    dispatch({ type: 'cleared' });
  }, []);

  const value = useMemo<FamilyStore>(
    () => ({
      ...state,
      refresh,
      createFamily,
      joinFamily,
      adopt,
      renameFamily,
      rotateInvite,
      syncInviteToken,
      resetFamily,
    }),
    [state, refresh, createFamily, joinFamily, adopt, renameFamily, rotateInvite, syncInviteToken, resetFamily]
  );

  return <FamilyStoreContext.Provider value={value}>{children}</FamilyStoreContext.Provider>;
}

/** Family data + actions. Throws if used outside FamilyProvider, so a
 * missing provider shows up at once instead of as a silent null. */
export function useFamilyStore(): FamilyStore {
  const store = useContext(FamilyStoreContext);
  if (!store) throw new Error('useFamilyStore must be used inside <FamilyProvider> (App.tsx).');
  return store;
}

export function useCurrentFamily(): Family | null {
  return useFamilyStore().family;
}

export function useCurrentMember(): Member | null {
  return useFamilyStore().currentMember;
}
