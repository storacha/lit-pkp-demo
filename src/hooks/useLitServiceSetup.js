/**
 * useLitServiceSetup
 *
 * This hook centralizes acquisition of the Lit client and Auth Manager singletons and exposes
 * setup/teardown helpers for components.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { getLitClient } from '../utils/lit';
import getAuthManager from '../utils/authManager';

/**
 * @typedef {Object} LitServices
 * @property {any} litClient - The initialized Lit client instance
 * @property {any} authManager - The initialized AuthManager instance
 */

/**
 * @typedef {Object} LitServiceSetupConfig
 * @property {string} [appName]
 * @property {string} [networkName]
 * @property {any} [network]
 * @property {boolean} [autoSetup]
 */

/**
 * Hook for setting up Lit Protocol services
 * @param {LitServiceSetupConfig} [config]
 * @returns {{services: LitServices|null, isInitializing: boolean, error: string|null, setupServices: function(): Promise<LitServices>, clearServices: function, isReady: boolean}}
 */
export const useLitServiceSetup = (config = {}) => {
  const [services, setServices] = useState(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [error, setError] = useState(null);

  // Use ref to track if services are being initialized to prevent multiple calls
  const initializingRef = useRef(false);

  const setupServices = useCallback(async () => {
    // Prevent multiple simultaneous initialization attempts
    if (initializingRef.current) {
      throw new Error('Services are already being initialized');
    }

    try {
      initializingRef.current = true;
      setIsInitializing(true);
      setError(null);

      console.log('🚀 Starting Lit Protocol service setup...');

      // Step 1: Obtain Lit Client via centralized helper
      console.log('📡 Acquiring Lit Client via getLitClient()');
      const litClient = await getLitClient();
      console.log('✅ Lit Client acquired successfully');

      // Step 2: Use centralized Auth Manager singleton
      console.log('🔐 Obtaining Auth Manager via getAuthManager()');
      const authManager = getAuthManager();
      console.log('✅ Auth Manager obtained successfully');

      const newServices = { litClient, authManager };
      setServices(newServices);

      console.log(`🎉 All Lit Protocol services initialized successfully. `);
      return newServices;
    } catch (err) {
      const errorMessage = `Failed to initialize Lit Protocol services: ${err?.message || err}`;
      console.error('❌', errorMessage, err);
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsInitializing(false);
      initializingRef.current = false;
    }
  }, [config]);

  const clearServices = useCallback(() => {
    console.log('🧹 Clearing Lit Protocol services...');
    setServices(null);
    setError(null);
  }, []);

  // Auto-setup on mount if requested
  useEffect(() => {
    if (config.autoSetup && !services && !isInitializing) {
      setupServices().catch(console.error);
    }
  }, [config.autoSetup, services, isInitializing, setupServices]);

  return {
    services,
    isInitializing,
    error,
    setupServices,
    clearServices,
    isReady: !!(services && services.litClient && services.authManager),
  };
};

export default useLitServiceSetup;