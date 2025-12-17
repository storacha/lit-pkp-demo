import { useCallback } from 'react';
import { useState } from 'react';
import { LIT_CONFIG } from '../utils/lit';

export function useMintPKP(isRecovery = false) {
  const [pkp, setPkp] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const mintPKP = useCallback(async (authMethod, litClient) => {
    if (!authMethod) {
      console.error('[useMintPKP] No auth method provided for PKP minting');
      return;
    }

    if (!litClient) {
      console.error('[useMintPKP] No litClient provided for PKP minting');
      return;
    }

    // Set loading state before any async operations
    setLoading(true);
    setError(null);

    try {
      // Check if PKP already exists for this auth method
      console.log('[useMintPKP] Checking for existing PKPs...', {
        authMethodType: authMethod.authMethodType,
        hasAccessToken: !!authMethod.accessToken,
        hasAuthMethodId: !!authMethod.authMethodId,
        isRecovery
      });

      const { pkps } = await litClient.viewPKPsByAuthData({
        authData: {
          authMethodType: authMethod.authMethodType,
          accessToken: authMethod.accessToken,
          authMethodId: authMethod.authMethodId,
        },
        pagination: {
          pageSize: 10,
          cursor: null,
        },
      });

      // If PKP exists, return it
      if (pkps && pkps.length > 0) {
        console.log('[useMintPKP] Found existing PKP:', pkps);
        const selectedPkp = pkps[pkps.length - 1]; // Use the last PKP if multiple exist
        const existingPKP = {
          tokenId: selectedPkp.tokenId.toString(),
          pkpPublicKey: selectedPkp.pubkey,
          pkpEthAddress: selectedPkp.ethAddress,
          isRecovery
        };
        console.log('[useMintPKP] Using existing PKP:', existingPKP);
        setPkp(existingPKP);
        return existingPKP;
      }

      // No existing PKP found, mint a new one
      console.log('[useMintPKP] No existing PKP found, minting new one via Auth Service...');
      console.log('[useMintPKP] Starting PKP minting process...', { 
        authMethodType: authMethod.authMethodType,
        isRecovery,
        hasAccessToken: !!authMethod.accessToken,
        hasAuthMethodId: !!authMethod.authMethodId
      });

      const mintResult = await litClient.authService.mintWithAuth({
        authData: {
          authMethodType: authMethod.authMethodType,
          accessToken: authMethod.accessToken,
          authMethodId: authMethod.authMethodId,
        },
        scopes: ["sign-anything"],
        authServiceBaseUrl: LIT_CONFIG.authServiceUrl
      });

      console.log('[useMintPKP] PKP mint transaction submitted:', mintResult);

      // Query again to get the PKP in the expected PKPData format
      console.log('[useMintPKP] Querying for newly minted PKP...');
      const { pkps: newPkps } = await litClient.viewPKPsByAuthData({
        authData: {
          authMethodType: authMethod.authMethodType,
          accessToken: authMethod.accessToken,
          authMethodId: authMethod.authMethodId,
        },
        pagination: {
          pageSize: 10,
          cursor: null,
        },
      });

      if (!newPkps || newPkps.length === 0) {
        throw new Error('PKP minting succeeded but PKP not found in query');
      }

      const selectedPkp = newPkps[newPkps.length - 1]; // Use the last PKP if multiple exist
      console.log('[useMintPKP] Successfully retrieved newly minted PKP:', selectedPkp);
      console.log('[useMintPKP] PKP minting successful:', {
        tokenId: selectedPkp.tokenId.toString(),
        pkpPublicKey: selectedPkp.pubkey,
        ethAddress: selectedPkp.ethAddress,
        isRecovery
      });

      const pkp = {
        tokenId: selectedPkp.tokenId.toString(),
        pkpPublicKey: selectedPkp.pubkey,
        pkpEthAddress: selectedPkp.ethAddress,
        isRecovery
      };

      setPkp(pkp);
      return pkp;
    } catch (err) {
      console.error('[useMintPKP] Error minting PKP:', err);
      setError(err);
      throw err;
    } finally {
      // Keep loading state true until the component using this hook updates its state
      // This ensures the loading spinner stays visible during the entire process
      setTimeout(() => setLoading(false), 100);
    }
  }, [isRecovery]);

  return { pkp, loading, error, mintPKP };
} 