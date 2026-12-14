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

for (const waarde of ['Feedback geven', '/feedback', 'altcha']) {
  test(`${waarde} is a hit when feedback is off, by default too`, () => {
    const verwacht = [{ pad: 'dist/assets/index.js', waarde }];
    assert.deepEqual(zoekVerboden(bestand(`x ${waarde} y`), { feedback: false }), verwacht);
    assert.deepEqual(zoekVerboden(bestand(`x ${waarde} y`)), verwacht);
  });

  test(`${waarde} is no hit when feedback is on`, () => {
    assert.deepEqual(zoekVerboden(bestand(`x ${waarde} y`), { feedback: true }), []);
  });
}

for (const waarde of ['git.open-regels.nl', 'GITLAB_']) {
  test(`${waarde} is a hit either way`, () => {
    for (const feedback of [true, false]) {
      assert.deepEqual(zoekVerboden(bestand(`x ${waarde} y`), { feedback }), [
        { pad: 'dist/assets/index.js', waarde },
      ]);
    }
  });
}
