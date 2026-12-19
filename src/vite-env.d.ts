/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base path the router runs under; set by a deploy, absent locally. */
  readonly VITE_BASE_PATH?: string;
  /** The site address; set by each deploy workflow. */
  readonly VITE_SITE_URL?: string;
  /** Commit SHA and run number of the build; set by each deploy workflow. */
  readonly VITE_BUILD_SHA?: string;
  readonly VITE_BUILD_RUN?: string;
  /** `aan` builds the feedback form (acceptance, previews and the dev server only). */
  readonly VITE_FEEDBACK?: string;
  /** `aan` shows the scenario switch: acc, previews and the dev server; never the stable build. */
  readonly VITE_SCENARIOS?: string;
}

/** Release number from package.json, injected by vite.config.js (also for Vitest). */
declare const __APP_VERSION__: string;
