import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

// GET /api/v1/me — current user, preferences, and streak snapshot.
export const GET = withAuth(async (_request, user) => {
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);

  const [profile, streak, profileSettings] = await Promise.all([
    services.account.getProfile(user.userId),
    services.streak.getSnapshot(user.userId),
    services.social.getSettings(user.userId),
  ]);

  return createSuccessResponse({
    user: {
      ...(profile?.user ?? { id: user.userId, email: user.email, timezone: null }),
      displayName: profileSettings.storedDisplayName,
    },
    preferences: profile?.preferences ?? null,
    streak,
    onboarded: profile?.preferences !== null && profile?.preferences !== undefined,
  });
});
