import { verifyAdminLogin } from '../../../../_lib/adminAuth';
import { jsonResponse, notFoundResponse } from '../../../../_lib/crypto';
import { Env } from '../../../../_lib/types';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method !== 'POST') {
    return notFoundResponse();
  }

  let body: { passcode?: string };
  try {
    body = (await request.json()) as { passcode?: string };
  } catch {
    return notFoundResponse();
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : '';
  if (!passcode) {
    return notFoundResponse();
  }

  const result = await verifyAdminLogin(request, env, passcode);
  if (!result.ok) {
    return result.response;
  }

  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': result.cookieHeader,
  });
};
