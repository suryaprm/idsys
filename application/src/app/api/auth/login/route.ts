import { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateUser, SESSION_COOKIE_NAME } from '@/lib/auth';
import { compileRbacProfile } from '@/lib/rbac';
import { handleApiError, ok } from '@/lib/apiResponse';

const loginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const { payload, token } = await authenticateUser(body.username.trim(), body.password);
    const rbac = await compileRbacProfile(payload);

    const res = ok({
      user: payload,
      authorizedCompanies: rbac.authorizedCompanies,
      activeMenusCount: rbac.menus.length,
      redirectTo: '/dashboard',
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
