import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
import { shareInvite, type ShareInviteResult } from '@/utils/inviteLink';

/**
 * Reads the family's CURRENT invite token from the server.
 *
 * Why this is still needed after slice 7's shared family store: inside
 * this app the store is always up to date now, but another family
 * member can tap "Reset invite link" on THEIR phone. This phone's store
 * would keep the old, dead token until restart, and a share would send
 * relatives a link that no longer works. One read on tap (members can
 * read their own family under RLS, migration 0007) always gives the live
 * token. (History: before slice 7 it also covered this app's own
 * separate family copies — UI notes rows 26 and 34.)
 */
export async function fetchCurrentInviteToken(familyId: string): Promise<string> {
  const { data, error } = await supabase.from('families').select('invite_token').eq('id', familyId).single();
  if (error) throw error;
  const token = (data as { invite_token?: string | null } | null)?.invite_token;
  if (!token) throw new Error('This family has no invite link yet.');
  return token;
}

/**
 * Fetch the LIVE token, then open the share sheet (or copy the link on a
 * desktop browser). Used by Settings, the onboarding celebration card and
 * the "car saved" screen. `onToken` receives the token that was read —
 * callers pass the family store's `syncInviteToken`, so a reset made on
 * another phone also updates this app. Analytics is best-effort and
 * never blocks the share.
 */
export async function shareLiveInvite(
  familyId: string,
  source: string,
  onToken?: (familyId: string, token: string) => void
): Promise<ShareInviteResult> {
  const token = await fetchCurrentInviteToken(familyId);
  onToken?.(familyId, token);
  void trackEvent('invite_opened', { source }, familyId).catch(() => undefined);
  return shareInvite(token);
}

/**
 * Family name for an invite token, BEFORE joining — for the personal
 * welcome "The Keegans invited you" (flows board, flow B). Calls the
 * EXISTING `lookup_invite` function from migration 0007 (granted to
 * anon + authenticated; returns only family id + name for a valid,
 * unrevoked invite). No new RPC or policy. Returns null on any problem
 * so the screen falls back to "You've been invited" — never blocks the
 * join.
 */
export async function lookupInviteFamilyName(token: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('lookup_invite', { p_code: token });
    if (error) return null;
    const row = (Array.isArray(data) ? data[0] : data) as { family_name?: string | null } | null | undefined;
    const name = row?.family_name?.trim();
    return name ? name : null;
  } catch {
    return null;
  }
}
