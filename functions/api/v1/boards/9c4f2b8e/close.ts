import { buildLogoutCookieHeader } from '../../../../_lib/adminAuth';
import { jsonResponse, notFoundResponse } from '../../../../_lib/crypto';
import { Env } from '../../../../_lib/types';

export const onRequest: PagesFunction<Env> = async ({ request }) => {
  if (request.method !== 'POST') {
    return notFoundResponse();
  }
  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': buildLogoutCookieHeader(request),
  });
};
