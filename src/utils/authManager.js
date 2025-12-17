import { createAuthManager, storagePlugins } from '@lit-protocol/auth';
import { LIT_CONFIG } from './lit';

/** @type {Awaited<ReturnType<typeof createAuthManager>>} */
let authManagerInstance = null;

/**
 * Returns a singleton Auth Manager configured for the app.
 * Usage:
 * const authManager = getAuthManager();
 */
export function getAuthManager() {
  if (authManagerInstance) return authManagerInstance;

  authManagerInstance = createAuthManager({
    // Use localStorage to persist auth state for the demo
    storage: storagePlugins.localStorage({
      appName: 'lit-pkp-demo',
      networkName: 'naga-test',
    }),
    // Provide the login server base URL so the manager knows where to route
    // OAuth requests. This is optional for Lit-hosted flows but helps when
    // you use a self-hosted login server.
    loginServerBaseUrl: LIT_CONFIG.loginServerUrl,
  });

  return authManagerInstance;
}

export default getAuthManager;
