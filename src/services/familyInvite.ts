import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
import { shareInvite, type ShareInviteResult } from '@/utils/inviteLink';

/**
 * Reads the family's CURRENT invite token from the server.
 *
 * Why not use the family object Settings already has: that copy comes
 * from RootNavigator's `useFamily()` instance. When someone taps "Reset
 * invite link" on the Family Tree, only the Tree screen's own instance
 * learns the new token — RootNavigator's copy keeps the OLD, now-dead
 * token until the app restarts. Sharing from Settings with that copy
 * would send relatives a link that no longer works. One read on tap
 * (members can read their own family under RLS, migration 0007) always
 * gives the live token, whatever happened elsewhere in the app.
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
 * desktop browser). Used by the onboarding celebration card and the
 * "car saved" screen (v2 slice 6) — both used to share the start-up copy
 * of the token, which is dead after "Reset invite link". Analytics is
 * best-effort and never blocks the share.
 */
export async function shareLiveInvite(familyId: string, source: string): Promise<ShareInviteResult> {
  const token = await fetchCurrentInviteToken(familyId);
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
