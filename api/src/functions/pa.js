// Azure Functions (programming model v4) adapter: one HTTP function serves the whole API.
// Static Web Apps prefixes managed functions with /api, so the route v1/{*path} answers
// /api/v1/... The core handler does everything else; its settings (PA_SCENARIOS, the
// Operaton address) are the app settings, which Azure puts in process.env.
import { app } from '@azure/functions';

import { handle } from '../core/router.js';

/** Converts an Azure HttpRequest to the core request and the core response back. */
export async function paHandler(request) {
  const method = request.method.toUpperCase();
  const response = await handle(
    {
      method,
      path: new URL(request.url).pathname,
      headers: Object.fromEntries(request.headers.entries()),
      // Azure gives the query string as URLSearchParams; the core takes a plain object.
      query: Object.fromEntries(request.query),
      body: method === 'GET' || method === 'HEAD' ? undefined : await request.text(),
    },
    process.env
  );
  return {
    status: response.status,
    headers: response.headers,
    body: response.body === undefined ? undefined : JSON.stringify(response.body),
  };
}

app.http('pa', {
  route: 'v1/{*path}',
  methods: ['GET', 'POST', 'PUT'],
  authLevel: 'anonymous',
  handler: paHandler,
});
