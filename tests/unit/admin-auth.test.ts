import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockGetAal = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: mockGetUser,
      mfa: {
        getAuthenticatorAssuranceLevel: mockGetAal,
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: mockMaybeSingle,
          }),
        }),
      }),
    }),
  }),
}));

describe('lib/admin-auth requireAdminAal2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const { requireAdminAal2 } = await import('@/lib/admin-auth');
    expect(await requireAdminAal2()).toEqual({
      ok: false,
      status: 401,
      error: 'unauthorized',
    });
  });

  it('returns 403 mfa_required when session is aal1', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u-1', email: 'a@example.test' } },
      error: null,
    });
    mockGetAal.mockResolvedValue({
      data: { currentLevel: 'aal1' },
      error: null,
    });
    const { requireAdminAal2 } = await import('@/lib/admin-auth');
    expect(await requireAdminAal2()).toEqual({
      ok: false,
      status: 403,
      error: 'mfa_required',
    });
  });

  it('returns 403 forbidden when aal2 user is not in admin_users', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u-2', email: 'u@example.test' } },
      error: null,
    });
    mockGetAal.mockResolvedValue({
      data: { currentLevel: 'aal2' },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    const { requireAdminAal2 } = await import('@/lib/admin-auth');
    expect(await requireAdminAal2()).toEqual({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
  });

  it('returns ok for verified aal2 admin_users row', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u-admin', email: 'admin@example.test' } },
      error: null,
    });
    mockGetAal.mockResolvedValue({
      data: { currentLevel: 'aal2' },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: 'u-admin', role: 'admin' },
      error: null,
    });
    const { requireAdminAal2 } = await import('@/lib/admin-auth');
    expect(await requireAdminAal2()).toEqual({
      ok: true,
      userId: 'u-admin',
      email: 'admin@example.test',
    });
  });
});
