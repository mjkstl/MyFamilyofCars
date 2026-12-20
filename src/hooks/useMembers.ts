import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Member, ParentLinkConfidence } from '@/types/database';
import { inferParentLink } from '@/utils/relationshipInference';
import { placementPatch, type PlacementChoice } from '@/utils/onboarding';

export function useMembers(familyId: string | undefined) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!familyId) return;
    setLoading(true);
    const { data, error: err } = await supabase
      .from('members')
      .select('*')
      .eq('family_id', familyId)
      .order('created_at', { ascending: true });
    if (err) setError(err.message);
    else setMembers((data ?? []) as Member[]);
    setLoading(false);
  }, [familyId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /**
   * Adds a new member, using relationship-term + name inference to suggest
   * (but not silently commit) a parent_member_id link. Returns the
   * inference result so the UI can show a one-tap confirm, or a manual
   * picker when confidence is low.
   */
  const addMemberWithInference = useCallback(
    async (params: {
      displayName: string;
      relationshipLabel: string;
      referenceName?: string;
      enteredByMemberId: string | null;
      avatarUri?: string | null;
    }) => {
      if (!familyId) throw new Error('No family loaded.');

      const inference = inferParentLink(
        params.relationshipLabel,
        params.referenceName,
        members,
        params.enteredByMemberId
      );

      const { data, error: err } = await supabase
        .from('members')
        .insert({
          family_id: familyId,
          display_name: params.displayName,
          relationship: params.relationshipLabel,
          parent_member_id: inference.confidence === 'high' ? inference.suggestedParent?.id ?? null : null,
          parent_link_confidence: inference.confidence,
          // High-confidence links still wait for the user's tap in the UI
          // before being marked confirmed — insert defaults to false.
          parent_link_confirmed: false,
        })
        .select()
        .single();

      if (err) throw err;
      if (params.avatarUri) {
        const response = await fetch(params.avatarUri);
        if (!response.ok) throw new Error(`Could not read the member photo (${response.status}).`);
        const path = `members/${data.id}/${Date.now()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('car-photos')
          .upload(path, await response.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
        if (uploadErr) throw uploadErr;
        const avatarUrl = supabase.storage.from('car-photos').getPublicUrl(path).data.publicUrl;
        const { error: avatarErr } = await supabase.from('members').update({ avatar_url: avatarUrl }).eq('id', data.id);
        if (avatarErr) throw avatarErr;
      }
      await refresh();
      return { member: data as Member, inference };
    },
    [familyId, members, refresh]
  );

  /**
   * v2 slice 3 — the tree's "Add child" node. The person tapped is the
   * parent, so the link is known for certain: saved straight into
   * parent_member_id as a confirmed manual link (existing columns; no
   * schema change).
   */
  const addChildMember = useCallback(
    async (params: { displayName: string; relationshipLabel: string; parentMemberId: string }) => {
      if (!familyId) throw new Error('No family loaded.');
      if (!members.some((m) => m.id === params.parentMemberId)) throw new Error('That person is not in this family.');
      const { data, error: err } = await supabase
        .from('members')
        .insert({
          family_id: familyId,
          display_name: params.displayName,
          relationship: params.relationshipLabel || 'Child',
          parent_member_id: params.parentMemberId,
          parent_link_confidence: 'manual',
          parent_link_confirmed: true,
        })
        .select()
        .single();
      if (err) throw err;
      await refresh();
      return data as Member;
    },
    [familyId, members, refresh]
  );

  const confirmParentLink = useCallback(
    async (memberId: string, parentMemberId: string | null, confidence: ParentLinkConfidence) => {
      const { error: err } = await supabase
        .from('members')
        .update({
          parent_member_id: parentMemberId,
          parent_link_confidence: confidence,
          parent_link_confirmed: true,
        })
        .eq('id', memberId);
      if (err) throw err;
      await refresh();
    },
    [refresh]
  );

  /**
   * Puts ONE person on the tree: their own row, nobody else's.
   *   - v2 slice 6: a joiner's "Where do you fit?" answer (memberId = self).
   *   - Tree round 4: anyone in the family placing someone from the
   *     "Not on the tree yet" shelf (memberId = that person).
   * Allowed by the existing "members can be updated by family members"
   * policy (0001_init.sql; 0008 only forbids moving a row to another
   * family) — no new policy, RPC or migration. A parent pick is written
   * exactly like `addChildMember`: manual + confirmed. `placementPatch`
   * refuses a parent outside the family and any loop.
   *
   * The `.eq('family_id', …)` is belt-and-braces: the row must be in the
   * family on screen, even if a stale list were ever passed in.
   */
  const placeMember = useCallback(
    async (memberId: string, choice: PlacementChoice, anchorId: string | null | undefined) => {
      if (!familyId) throw new Error('No family loaded.');
      if (!members.some((m) => m.id === memberId)) throw new Error('That person isn’t in this family any more — close this and try again.');
      const patch = placementPatch(choice, memberId, members, anchorId);
      const { data, error: err } = await supabase
        .from('members')
        .update(patch)
        .eq('id', memberId)
        .eq('family_id', familyId)
        .select('id');
      if (err) throw err;
      // RLS hides a row you may not update: the request "succeeds" with
      // nothing changed. Say so instead of pretending it saved.
      if (Array.isArray(data) && data.length === 0) throw new Error('Nothing was saved — you may not be allowed to change this person. Reopen the app and try again.');
      await refresh();
    },
    [familyId, members, refresh]
  );

  const updateMember = useCallback(async (memberId: string, displayName: string, avatarUri?: string | null) => {
    let avatarUrl: string | null | undefined;
    if (avatarUri && !avatarUri.startsWith('http')) {
      const response = await fetch(avatarUri);
      if (!response.ok) throw new Error(`Could not read the member photo (${response.status}).`);
      const path = `members/${memberId}/${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from('car-photos')
        .upload(path, await response.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
      if (uploadErr) throw uploadErr;
      avatarUrl = supabase.storage.from('car-photos').getPublicUrl(path).data.publicUrl;
    }

    const { error: updateErr } = await supabase
      .from('members')
      .update({ display_name: displayName.trim(), ...(avatarUrl ? { avatar_url: avatarUrl } : {}) })
      .eq('id', memberId);
    if (updateErr) throw updateErr;
    await refresh();
  }, [refresh]);

  return { members, loading, error, refresh, addMemberWithInference, addChildMember, confirmParentLink, placeMember, updateMember };
}
