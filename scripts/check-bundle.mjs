#!/usr/bin/env node
// check-bundle.mjs: fails when dist/ contains details that must stay on the server.
//
// The PA API is the only part that talks to Operaton; its address and login never belong
// in what the browser downloads. Run after `npm run build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = 'dist';
// The git server address and the GITLAB_ settings belong to the feedback API alone, so they are
// forbidden in every build. The feedback form itself (its text, route and captcha) is allowed
// only in a build made with VITE_FEEDBACK=aan, the acceptance build.
const FORBIDDEN = [
  'operaton.open-regels.nl',
  'localhost:8081',
  'demo:demo',
  'git.open-regels.nl',
  'GITLAB_',
];
const FEEDBACK_VERBODEN = ['Feedback geven', '/feedback', 'altcha'];

const verbodenLijst = (feedback) => (feedback ? FORBIDDEN : [...FORBIDDEN, ...FEEDBACK_VERBODEN]);

/**
 * The forbidden strings found in the given files: `bestanden` are `{ pad, tekst }`, and the
 * feedback strings count too unless `feedback` is true. The default is the stable-safe one.
 */
export const zoekVerboden = (bestanden, { feedback = false } = {}) => {
  const verboden = verbodenLijst(feedback);
  return bestanden.flatMap(({ pad, tekst }) =>
    verboden.filter((waarde) => tekst.includes(waarde)).map((waarde) => ({ pad, waarde }))
  );
};

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

function main() {
  const feedback = process.env.VITE_FEEDBACK === 'aan';

  let list;
  try {
    list = files(DIST);
  } catch {
    console.error(`check-bundle: ${DIST}/ not found. Run npm run build first.`);
    process.exit(1);
  }

  const hits = zoekVerboden(
    list.map((pad) => ({ pad, tekst: readFileSync(pad, 'latin1') })),
    { feedback }
  );

  if (hits.length > 0) {
    for (const { pad, waarde } of hits)
      console.error(`check-bundle: ${relative('.', pad)} contains ${waarde}`);
    process.exit(1);
  }

  console.log(
    `check-bundle: ${list.length} files in ${DIST}/, none contains ${verbodenLijst(feedback).join(' or ')}.`
  );
}

// Run as a command, not when a test imports zoekVerboden.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
