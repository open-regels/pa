// The request the ALTCHA widget makes for its challenge (feedback, acc only). The widget fetches
// the challenge itself; it is given this function as its `fetch`, so the request still goes
// through src/api/: it asks for Dutch, as every request to the API must (without it a browser
// set to English gets 406), and the challenge is checked against the contract before the
// widget sees it.
import { AltchaUitdaging } from './schemas';

/** Like `fetch`, for the widget's challenge request. A refusal is passed on as it is. */
export async function altchaFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Accept-Language', 'nl');
  const response = await fetch(input, { ...init, headers });
  if (!response.ok) return response;

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  const uitdaging = AltchaUitdaging.safeParse(body);
  // The widget shows its own error state for any status of 400 or higher.
  if (!uitdaging.success) return new Response(null, { status: 502 });
  return Response.json(uitdaging.data);
}
