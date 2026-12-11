// The OpenAPI contract, parsed once. It is served at /api/v1/openapi.json and gives the
// version for the API-Version header and the scenario list, so neither can drift from it.
import { readFileSync } from 'node:fs';

import { parse } from 'yaml';

const source = readFileSync(new URL('../../openapi.yaml', import.meta.url), 'utf8');

export const contract = parse(source);

export const API_VERSION = contract.info.version;
