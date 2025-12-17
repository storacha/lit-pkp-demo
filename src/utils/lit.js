import { nagaTest } from '@lit-protocol/networks';
import { createLitClient } from '@lit-protocol/lit-client';

/** @type {Awaited<ReturnType<typeof createLitClient>>} */
let litClientInstance = null;

export const LIT_CONFIG = {
  /**
   * Auth Service URL
   * Handles PKP minting and gas fee sponsorship for the demo
   */
  authServiceUrl: import.meta.env.VITE_AUTH_SERVICE_URL || 
    'https://naga-test-auth-service.getlit.dev',
  
  /**
   * Login Server URL
   * Handles OAuth flows (Google, Discord, etc.)
   */
  loginServerUrl: import.meta.env.VITE_LOGIN_SERVER_URL || 
    'https://login.litgateway.com',
};

export async function getLitClient() {
  if (!litClientInstance) {
    console.log("[%cLitUtils%c] Initializing LitClient...", "font-weight:bold;", "font-weight:normal;");
    console.log("[%cLitUtils%c] Network: nagaTest", "font-weight:bold;", "font-weight:normal;");
    console.log("[%cLitUtils%c] Auth Service URL:", "font-weight:bold;", "font-weight:normal;", LIT_CONFIG.authServiceUrl);
    console.log("[%cLitUtils%c] Login Server URL:", "font-weight:bold;", "font-weight:normal;", LIT_CONFIG.loginServerUrl);
    
    litClientInstance = await createLitClient({
      network: nagaTest
    });
    console.log("[%cLitUtils%c] ✅ LitClient connected successfully.", "font-weight:bold;color:green;", "font-weight:normal;color:green;");
  }
  return litClientInstance;
}