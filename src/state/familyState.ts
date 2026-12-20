import type { Family, Member } from '@/types/database';

/**
 * The ONE family state for the whole app (v2 slice 7).
 *
 * Before slice 7, RootNavigator, the Family Tree, Onboarding and the
 * keepsake (Print preview) screen each kept their own copy of the family
 * from their own `useFamily()` call. A change made through one copy —
 * "Reset invite link" on the Tree, for example — never reached the
 * others until the app restarted (UI notes rows 26, 27, 34). Now
 * `FamilyProvider` holds this state once and every screen reads it.
 *
 * This file is pure (no React, no Supabase) so the rules below are
 * unit-tested: `src/__tests__/familyState.test.ts`.
 */

export interface FamilyState {
  loading: boolean;
  family: Family | null;
  currentMember: Member | null;
  error: string | null;
}

export const initialFamilyState: FamilyState = {
  loading: true,
  family: null,
  currentMember: null,
  error: null,
};

export type FamilyAction =
  /** Start of the first load (shows the start-up spinner). */
  | { type: 'loading' }
  /** A load finished: the saved family, or none (→ onboarding). */
  | { type: 'loaded'; family: Family | null; currentMember: Member | null }
  /** The first load failed. */
  | { type: 'failed'; error: string }
  /** Onboarding finished: publish the family it created or joined. */
  | { type: 'adopted'; family: Family; currentMember: Member }
  /** The server saved a new family row (rename). */
  | { type: 'familyUpdated'; family: Family }
  /** A new or freshly read invite token for this family. */
  | { type: 'inviteToken'; familyId: string; token: string }
  /** "Leave this family" on this device. */
  | { type: 'cleared' };

export function familyReducer(state: FamilyState, action: FamilyAction): FamilyState {
  switch (action.type) {
    case 'loading':
      return { ...state, loading: true, error: null };
    case 'loaded':
      return { loading: false, family: action.family, currentMember: action.currentMember, error: null };
    case 'failed':
      return { loading: false, family: null, currentMember: null, error: action.error };
    case 'adopted':
      return { loading: false, family: action.family, currentMember: action.currentMember, error: null };
    case 'familyUpdated':
      // Guard: a slow reply for a family this device has since left must
      // not overwrite the current one.
      if (!state.family || state.family.id !== action.family.id) return state;
      return { ...state, family: action.family };
    case 'inviteToken': {
      if (!state.family || state.family.id !== action.familyId) return state;
      // Same token → nothing was rotated: keep the same object (no
      // re-render) and keep any legacy short code, which is still valid.
      if (state.family.invite_token === action.token) return state;
      // A different token means a rotation happened (here or on another
      // phone). Rotation revokes the legacy short code too (migration
      // 0007), so the old code is cleared along with the old token.
      return { ...state, family: { ...state.family, invite_token: action.token, invite_code: null } };
    }
    case 'cleared':
      return { loading: false, family: null, currentMember: null, error: null };
    default:
      return state;
  }
}

/**
 * Longest family name the app accepts. The database only requires a
 * non-blank name; 40 characters keeps the Family Tree header to two
 * lines on a 320pt phone. Taste call — easy to change.
 */
export const FAMILY_NAME_MAX = 40;

export type FamilyNameCheck =
  | { ok: true; name: string; unchanged: boolean }
  | { ok: false; error: string };

/** Checks a typed family name before anything is sent to the server. */
export function checkFamilyName(input: string, currentName: string | null | undefined): FamilyNameCheck {
  // Collapse runs of spaces ("The   Keegans" → "The Keegans").
  const name = input.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, error: 'Enter a family name.' };
  if (name.length > FAMILY_NAME_MAX) {
    return { ok: false, error: `Keep it to ${FAMILY_NAME_MAX} characters or fewer (now ${name.length}).` };
  }
  return { ok: true, name, unchanged: name === (currentName ?? '').trim() };
}
