// Test helpers: check a response against api/openapi.yaml, and read the contract's examples.
// A response must use a status the operation declares, carry every declared header, have the
// declared content type, and a body that matches the schema.
import { readFileSync } from 'node:fs';

import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import { expect } from 'vitest';

export const contract = parse(readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'));

const CONTRACT_ID = 'pa-contract';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

// OpenAPI 3.0 schemas carry keywords JSON Schema does not know, such as `example`, so strict
// mode is off. Formats like `date`, `date-time`, `uuid` and `uri-reference` are still checked.
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: CONTRACT_ID, components: contract.components });

export const resolveRef = (node) => {
  if (!node?.$ref) return node;
  const path = node.$ref.replace(/^#\//, '').split('/');
  return path.reduce((value, key) => value[key], contract);
};

// Point local refs at the registered contract, so ajv can follow them.
const rewriteRefs = (schema) =>
  JSON.parse(JSON.stringify(schema).replaceAll('"$ref":"#/', `"$ref":"${CONTRACT_ID}#/`));

const compiled = new WeakMap();

/** A validator for a schema from the contract; local refs resolve against the contract. */
export const compileSchema = (schema) => {
  if (!compiled.has(schema)) compiled.set(schema, ajv.compile(rewriteRefs(schema)));
  return compiled.get(schema);
};

/** Every operation in the contract, with its method and path. */
export const operations = () =>
  Object.entries(contract.paths).flatMap(([path, pathItem]) =>
    METHODS.filter((method) => pathItem[method]).map((method) => ({
      path,
      method,
      operation: pathItem[method],
    }))
  );

export const findOperation = (operationId) => {
  const found = operations().find(({ operation }) => operation.operationId === operationId);
  if (!found) throw new Error(`Unknown operationId ${operationId}`);
  return found.operation;
};

const headerValue = (headers, name) => {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
};

const declaredResponse = (operationId, status) =>
  resolveRef(findOperation(operationId).responses[String(status)]);

/**
 * The examples of one response, by name: `{ bram: {...}, 'lh-ontbreekt': {...} }`.
 * Throws when the operation does not declare the status or the response has no body.
 */
export function examplesFor(operationId, status) {
  const declared = declaredResponse(operationId, status);
  if (!declared) throw new Error(`${operationId} does not declare status ${status}`);
  const media = Object.values(declared.content ?? {})[0];
  if (!media) throw new Error(`${operationId} ${status} has no body`);
  return Object.fromEntries(
    Object.entries(media.examples ?? {}).map(([name, example]) => [name, example.value])
  );
}

/** Asserts that `{ status, headers, body }` is a response the contract allows. */
export function expectValidResponse(operationId, response) {
  const declared = declaredResponse(operationId, response.status);
  expect(declared, `${operationId} does not declare status ${response.status}`).toBeDefined();

  // A header the contract marks `required: false` may be absent; every other declared
  // header must be there. A header that is there must match its schema, and API-Version must
  // be the contract's own version.
  for (const [name, reference] of Object.entries(declared.headers ?? {})) {
    const header = resolveRef(reference);
    const value = headerValue(response.headers, name);
    if (value === undefined && header.required === false) continue;
    expect(value, `missing header ${name}`).toBeDefined();
    const validate = compileSchema(header.schema);
    expect(validate(value), `header ${name}: ${value}`).toBe(true);
    if (name === 'API-Version') expect(value, 'API-Version').toBe(contract.info.version);
  }

  // No body: undefined, null or an empty string.
  const declaredContent = Object.entries(declared.content ?? {});
  if (declaredContent.length === 0) {
    expect(response.body || undefined, `${operationId} ${response.status} has no body`).toBe(
      undefined
    );
    return;
  }

  // The media type must be one the response declares, exactly (parameters such as charset
  // aside): a problem response is application/problem+json, never application/json.
  const received = (headerValue(response.headers, 'Content-Type') ?? '').split(';')[0].trim();
  const media = declared.content[received];
  expect(
    media,
    `Content-Type ${received}, declared: ${Object.keys(declared.content).join(', ')}`
  ).toBeDefined();

  const validate = compileSchema(media.schema);
  const valid = validate(response.body);
  expect(valid, JSON.stringify(validate.errors, null, 2)).toBe(true);
}
