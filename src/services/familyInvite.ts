import { supabase } from '@/lib/supabase';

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
