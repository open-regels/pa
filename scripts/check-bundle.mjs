#!/usr/bin/env node
// check-bundle.mjs: fails when dist/ contains details that must stay on the server.
//
// The PA API is the only part that talks to Operaton; its address and login never belong
// in what the browser downloads. Run after `npm run build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = 'dist';
const FORBIDDEN = ['operaton.open-regels.nl', 'localhost:8081', 'demo:demo'];

/** The forbidden strings found in the given files: `bestanden` are `{ pad, tekst }`. */
export const zoekVerboden = (bestanden) =>
  bestanden.flatMap(({ pad, tekst }) =>
    FORBIDDEN.filter((waarde) => tekst.includes(waarde)).map((waarde) => ({ pad, waarde }))
  );

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

function main() {
  let list;
  try {
    list = files(DIST);
  } catch {
    console.error(`check-bundle: ${DIST}/ not found. Run npm run build first.`);
    process.exit(1);
  }

  const hits = zoekVerboden(list.map((pad) => ({ pad, tekst: readFileSync(pad, 'latin1') })));

  if (hits.length > 0) {
    for (const { pad, waarde } of hits)
      console.error(`check-bundle: ${relative('.', pad)} contains ${waarde}`);
    process.exit(1);
  }

  console.log(
    `check-bundle: ${list.length} files in ${DIST}/, none contains ${FORBIDDEN.join(' or ')}.`
  );
}

// Run as a command, not when a test imports zoekVerboden.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
