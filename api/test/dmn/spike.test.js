import { expect, test } from 'vitest';
import { deploy, evaluate, readFixture } from './engine.js';

test('a list of contexts goes in and one context comes out', async () => {
  await deploy('spike', [{ name: 'spike.dmn', xml: await readFixture('spike.dmn') }]);
  const uit = await evaluate('spike', {
    bronnen: [{ bruto: 12000 }, { bruto: 20000.5 }],
    peildatum: '2026-08-31',
  });
  expect(uit.resultaat).toEqual({
    aantal: 2,
    totaal: 32000.5,
    maandenNaPeildatum: 4,
    perBron: [12000, 20000.5],
  });
});
