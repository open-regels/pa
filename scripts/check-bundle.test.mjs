import assert from 'node:assert/strict';
import { test } from 'node:test';

import { zoekVerboden } from './check-bundle.mjs';

const bestand = (tekst) => [{ pad: 'dist/assets/index.js', tekst }];

for (const waarde of ['operaton.open-regels.nl', 'localhost:8081', 'demo:demo']) {
  test(`${waarde} is a hit`, () => {
    assert.deepEqual(zoekVerboden(bestand(`x ${waarde} y`)), [
      { pad: 'dist/assets/index.js', waarde },
    ]);
  });
}

test('a clean file is no hit', () => {
  assert.deepEqual(zoekVerboden(bestand('Persoonlijke Assistent')), []);
});
