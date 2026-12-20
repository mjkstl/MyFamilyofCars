/**
 * Settings → Invite link (v2 slice 5) must share the LIVE token from the
 * server, never the copy RootNavigator loaded at start-up (that copy goes
 * stale after "Reset invite link" on the Family Tree).
 */
import { fetchCurrentInviteToken, lookupInviteFamilyName, shareLiveInvite } from '@/services/familyInvite';

const mockSingle = jest.fn();
const mockRpc = jest.fn();
const mockShare = jest.fn();
jest.mock('@/utils/inviteLink', () => ({ shareInvite: (token: string) => mockShare(token) }));
jest.mock('@/services/analytics', () => ({ trackEvent: () => Promise.resolve(true) }));
const calls: { table?: string; columns?: string; eq?: [string, string] } = {};

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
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

describe('shareLiveInvite (onboarding celebration + car saved, slice 6)', () => {
  beforeEach(() => {
    mockSingle.mockReset();
    mockShare.mockReset();
  });

  it('shares the token read from the server just now', async () => {
    mockSingle.mockResolvedValue({ data: { invite_token: 'livetoken456' }, error: null });
    mockShare.mockResolvedValue('shared');
    await expect(shareLiveInvite('fam-9', 'test')).resolves.toBe('shared');
    expect(mockShare).toHaveBeenCalledWith('livetoken456');
  });

  it('does not open the share sheet when the token cannot be read', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await expect(shareLiveInvite('fam-9', 'test')).rejects.toBeTruthy();
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('hands the token it read to onToken (slice 7: keeps the shared store current)', async () => {
    mockSingle.mockResolvedValue({ data: { invite_token: 'resetOnAnotherPhone' }, error: null });
    mockShare.mockResolvedValue('shared');
    const onToken = jest.fn();
    await shareLiveInvite('fam-9', 'settings', onToken);
    expect(onToken).toHaveBeenCalledWith('fam-9', 'resetOnAnotherPhone');
    expect(onToken.mock.invocationCallOrder[0]).toBeLessThan(mockShare.mock.invocationCallOrder[0]);
  });

  it('does not call onToken when the read fails', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: 'offline' } });
    const onToken = jest.fn();
    await expect(shareLiveInvite('fam-9', 'settings', onToken)).rejects.toBeTruthy();
    expect(onToken).not.toHaveBeenCalled();
  });
});

describe('lookupInviteFamilyName (personal welcome)', () => {
  beforeEach(() => mockRpc.mockReset());

  it('calls the existing lookup_invite function and returns the name', async () => {
    mockRpc.mockResolvedValue({ data: [{ family_id: 'f', family_name: 'The Keegans' }], error: null });
    await expect(lookupInviteFamilyName('abc123')).resolves.toBe('The Keegans');
    expect(mockRpc).toHaveBeenCalledWith('lookup_invite', { p_code: 'abc123' });
  });

  it('returns null (generic welcome) for an unknown/revoked invite or an error', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await expect(lookupInviteFamilyName('dead')).resolves.toBeNull();
    mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await expect(lookupInviteFamilyName('x')).resolves.toBeNull();
    mockRpc.mockRejectedValue(new Error('network'));
    await expect(lookupInviteFamilyName('x')).resolves.toBeNull();
  });
});
