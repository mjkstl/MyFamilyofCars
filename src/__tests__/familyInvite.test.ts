/**
 * Settings → Invite link (v2 slice 5) must share the LIVE token from the
 * server, never the copy RootNavigator loaded at start-up (that copy goes
 * stale after "Reset invite link" on the Family Tree).
 */
import { fetchCurrentInviteToken } from '@/services/familyInvite';

const mockSingle = jest.fn();
const calls: { table?: string; columns?: string; eq?: [string, string] } = {};

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      calls.table = table;
      return {
        select: (columns: string) => {
          calls.columns = columns;
          return {
            eq: (col: string, val: string) => {
              calls.eq = [col, val];
              return { single: mockSingle };
            },
          };
        },
      };
    },
  },
}));

describe('fetchCurrentInviteToken', () => {
  beforeEach(() => mockSingle.mockReset());

  it('reads only invite_token for that family', async () => {
    mockSingle.mockResolvedValue({ data: { invite_token: 'freshtoken123' }, error: null });
    await expect(fetchCurrentInviteToken('fam-1')).resolves.toBe('freshtoken123');
    expect(calls).toEqual({ table: 'families', columns: 'invite_token', eq: ['id', 'fam-1'] });
  });

  it('throws on a server error instead of sharing a dead link', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await expect(fetchCurrentInviteToken('fam-1')).rejects.toBeTruthy();
  });

  it('throws when the family has no token', async () => {
    mockSingle.mockResolvedValue({ data: { invite_token: null }, error: null });
    await expect(fetchCurrentInviteToken('fam-1')).rejects.toThrow('no invite link');
  });
});
