import { describe, expect, it } from 'vitest';

import { DEFAULT_SCENARIO, resolveScenario } from './scenario.js';

const on = { PA_SCENARIOS: 'on' };

describe('resolveScenario', () => {
  it('defaults to bram', () => {
    expect(DEFAULT_SCENARIO).toBe('bram');
    expect(resolveScenario({}, on)).toBe('bram');
    expect(resolveScenario({})).toBe('bram');
  });

  it('honours the header only when PA_SCENARIOS is on', () => {
    const headers = { 'X-PA-Scenario': 'lh-ontbreekt' };
    expect(resolveScenario(headers, on)).toBe('lh-ontbreekt');
    expect(resolveScenario(headers, {})).toBe('bram');
    expect(resolveScenario(headers, { PA_SCENARIOS: 'off' })).toBe('bram');
    expect(resolveScenario(headers, { PA_SCENARIOS: 'true' })).toBe('bram');
  });

  it.each(['bram', 'lhk-een', 'lhk-onbekend', 'lh-ontbreekt'])('accepts %s', (name) => {
    expect(resolveScenario({ 'X-PA-Scenario': name }, on)).toBe(name);
  });

  it('reads the header case-insensitively', () => {
    expect(resolveScenario({ 'x-pa-scenario': 'lhk-een' }, on)).toBe('lhk-een');
  });

  it('falls back to bram for an unknown scenario', () => {
    expect(resolveScenario({ 'X-PA-Scenario': 'alle-bronnen' }, on)).toBe('bram');
    expect(resolveScenario({ 'X-PA-Scenario': 'constructor' }, on)).toBe('bram');
  });
});
