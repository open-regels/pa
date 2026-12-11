// Routes requests to handlers. The route table is built from the contract: each operation
// that has a handler in resources/index.js becomes a route, so a later task adds a handler by
// operationId and nothing here changes. Tests and both hosts (Azure Functions and the Vite
// dev server) share this one entry point.
import { handlers } from '../resources/index.js';
import { contract } from './contract.js';
import {
  errorName,
  getHeader,
  json,
  LANGUAGE,
  problem,
  ProblemError,
  standardHeaders,
} from './http.js';

export const BASE_PATH = '/api/v1';

// The texts equal the contract's generic 404 and 500 examples.
const NOT_FOUND = ['Niet gevonden', undefined, 'Ga terug en probeer het opnieuw.'];
const SERVER_ERROR = ['Er ging iets mis', undefined, 'Probeer het later opnieuw.'];

const getOpenapi = async () => json(200, contract, { 'access-control-allow-origin': '*' });

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** The route table: one entry per contract operation that has a handler. */
export function routesFromContract(registry) {
  const all = { getOpenapi, ...registry };
  return Object.entries(contract.paths).flatMap(([pattern, item]) =>
    METHODS.filter((m) => item[m] && all[item[m].operationId]).map((m) => ({
      method: m.toUpperCase(),
      pattern,
      operationId: item[m].operationId,
      handler: all[item[m].operationId],
    }))
  );
}

// '/loonheffingskorting/{bronId}' → /^\/loonheffingskorting\/([^/]+)$/ with names ['bronId'].
function compile(pattern) {
  const names = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      const param = segment.match(/^\{(\w+)\}$/);
      if (!param) return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(param[1]);
      return '([^/]+)';
    })
    .join('/');
  return { regex: new RegExp(`^${source}$`), names };
}

// Operations that answer in any language: the contract is meant to be read by tools.
const LANGUAGE_FREE = new Set(['getOpenapi']);

// Only Dutch is offered. Language negotiation as in RFC 9110: Dutch is acceptable when `nl`,
// `nl-*` or `*` has q above 0, so a browser's own header works. An explicit `nl` or `nl-*`
// with q=0 refuses Dutch, whatever `*` says. A missing or empty header means any language.
function acceptsDutch(headers) {
  const value = getHeader(headers, 'Accept-Language')?.trim();
  if (!value) return true;
  const ranges = value
    .split(',')
    .map((item) => {
      const [range, ...params] = item.split(';').map((part) => part.trim().toLowerCase());
      const q = params.find((p) => p.startsWith('q='));
      return { range, quality: q === undefined ? 1 : Number(q.slice(2)) };
    })
    // Empty list items are ignored (RFC 9110, 5.6.1); a header of only those means any.
    .filter(({ range }) => range !== '');
  if (ranges.length === 0) return true;
  const explicit = ranges.filter(
    ({ range }) => range === LANGUAGE || range.startsWith(`${LANGUAGE}-`)
  );
  if (explicit.some(({ quality }) => !(quality > 0))) return false;
  const wildcard = ranges.filter(({ range }) => range === '*');
  return [...explicit, ...wildcard].some(({ quality }) => quality > 0);
}

// A path segment that is not valid percent-encoding names nothing: null, so the route's 404.
function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}

const notFound = () => problem(404, ...NOT_FOUND);

// Whatever a handler returns, the response carries the standard headers and a content type;
// handler headers may add to them, not drop them.
function normalise(response) {
  const headers = { ...response.headers };
  const has = (name) => Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());
  if (!has('Content-Type') && response.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  return { ...response, headers: { ...headers, ...standardHeaders() } };
}

export function createHandler(table) {
  const compiled = table.map((route) => ({ ...route, ...compile(route.pattern) }));

  return async function handle(request, env = {}) {
    try {
      const path = request.path.startsWith(BASE_PATH) ? request.path.slice(BASE_PATH.length) : null;
      const route =
        path === null
          ? undefined
          : compiled.find((r) => r.method === request.method && r.regex.test(path));

      if (!LANGUAGE_FREE.has(route?.operationId) && !acceptsDutch(request.headers)) {
        return problem(
          406,
          'Taal niet beschikbaar',
          'Deze gegevens zijn alleen in het Nederlands beschikbaar.',
          'Bekijk deze pagina in het Nederlands.'
        );
      }

      // A known path with a method the contract does not declare is a 404 as well: the
      // contract is the single declaration of what the API answers.
      if (!route) return notFound();

      const values = route.regex.exec(path).slice(1).map(decodeSegment);
      if (values.includes(null)) return notFound();
      const params = Object.fromEntries(route.names.map((name, i) => [name, values[i]]));
      const response = await route.handler(
        { ...request, params, operationId: route.operationId },
        env
      );
      return normalise(response);
    } catch (error) {
      if (error instanceof ProblemError) return error.toResponse();
      // Log the error's name only: its message or stack can contain request data.
      console.error('[pa-api] unhandled error:', errorName(error));
      return problem(500, ...SERVER_ERROR);
    }
  };
}

export const handle = createHandler(routesFromContract(handlers));
