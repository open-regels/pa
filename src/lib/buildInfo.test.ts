import { afterEach, describe, expect, it, vi } from 'vitest';

import { getBuildInfo } from './buildInfo';

// getBuildInfo reads import.meta.env on every call rather than capturing it at module scope,
// which is what lets vi.stubEnv reach it.
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// The release number is injected by vite.config.js as __APP_VERSION__. Stubbing the global keeps
// these cases independent of whatever package.json says today.
const VERSION = '2026.12.0';

const SHA = 'c80d7d7a1c4e2b7d3f8a9016c5d4e2b7a3f81c40';

describe('getBuildInfo', () => {
  it('labels a build that carries both a SHA and a run number', () => {
    vi.stubGlobal('__APP_VERSION__', VERSION);
    vi.stubEnv('VITE_BUILD_SHA', SHA);
    vi.stubEnv('VITE_BUILD_RUN', '4');

    const info = getBuildInfo();

    expect(info.isTracked).toBe(true);
    expect(info.label).toBe('v2026.12.0 · build c80d7d7 · #4');
    expect(info.version).toBe(VERSION);
  });

  it('keeps the full SHA alongside the short one, for copying', () => {
    vi.stubGlobal('__APP_VERSION__', VERSION);
    vi.stubEnv('VITE_BUILD_SHA', SHA);
    vi.stubEnv('VITE_BUILD_RUN', '4');

    const info = getBuildInfo();

    expect(info.sha).toBe(SHA);
    expect(info.shortSha).toBe('c80d7d7');
    expect(info.run).toBe('4');
  });

  it('falls back to "lokale build" when nothing was injected', () => {
    vi.stubGlobal('__APP_VERSION__', '');
    vi.stubEnv('VITE_BUILD_SHA', undefined);
    vi.stubEnv('VITE_BUILD_RUN', undefined);

    const info = getBuildInfo();

    expect(info.isTracked).toBe(false);
    expect(info.label).toBe('lokale build');
    expect(info.sha).toBe('');
  });

  // Half-configured counts as untracked: a run number without a commit implies a provenance the
  // bundle does not have, and a SHA without a run number cannot tell two builds apart.
  it('treats a run number without a SHA as untracked', () => {
    vi.stubGlobal('__APP_VERSION__', '');
    vi.stubEnv('VITE_BUILD_SHA', undefined);
    vi.stubEnv('VITE_BUILD_RUN', '4');

    expect(getBuildInfo().label).toBe('lokale build');
  });

  it('treats a SHA without a run number as untracked', () => {
    vi.stubGlobal('__APP_VERSION__', '');
    vi.stubEnv('VITE_BUILD_SHA', SHA);
    vi.stubEnv('VITE_BUILD_RUN', undefined);

    expect(getBuildInfo().label).toBe('lokale build');
  });

  // Blank must count as absent, or the band would read "build  · #".
  it('treats blank and whitespace-only values as absent', () => {
    vi.stubGlobal('__APP_VERSION__', '');
    vi.stubEnv('VITE_BUILD_SHA', '   ');
    vi.stubEnv('VITE_BUILD_RUN', '');

    expect(getBuildInfo().isTracked).toBe(false);
    expect(getBuildInfo().label).toBe('lokale build');
  });

  it('trims surrounding whitespace off injected values', () => {
    vi.stubGlobal('__APP_VERSION__', VERSION);
    vi.stubEnv('VITE_BUILD_SHA', ` ${SHA} `);
    vi.stubEnv('VITE_BUILD_RUN', ' 4 ');

    const info = getBuildInfo();

    expect(info.sha).toBe(SHA);
    expect(info.label).toBe('v2026.12.0 · build c80d7d7 · #4');
  });

  it('uses the whole SHA when it is shorter than seven characters', () => {
    vi.stubGlobal('__APP_VERSION__', '');
    vi.stubEnv('VITE_BUILD_SHA', 'abc12');
    vi.stubEnv('VITE_BUILD_RUN', '7');

    expect(getBuildInfo().label).toBe('build abc12 · #7');
  });

  describe('release number', () => {
    it('puts the version in front of an untracked build', () => {
      vi.stubGlobal('__APP_VERSION__', VERSION);
      vi.stubEnv('VITE_BUILD_SHA', undefined);
      vi.stubEnv('VITE_BUILD_RUN', undefined);

      expect(getBuildInfo().label).toBe('v2026.12.0 · lokale build');
    });

    it('leaves the v-part out when there is no version', () => {
      vi.stubGlobal('__APP_VERSION__', '');
      vi.stubEnv('VITE_BUILD_SHA', SHA);
      vi.stubEnv('VITE_BUILD_RUN', '4');

      const info = getBuildInfo();

      expect(info.version).toBe('');
      expect(info.label).toBe('build c80d7d7 · #4');
    });

    it('does not throw when the define is missing altogether', () => {
      vi.stubGlobal('__APP_VERSION__', undefined);
      vi.stubEnv('VITE_BUILD_SHA', undefined);
      vi.stubEnv('VITE_BUILD_RUN', undefined);

      expect(getBuildInfo().label).toBe('lokale build');
    });
  });
});
