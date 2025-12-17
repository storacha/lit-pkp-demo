import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { GoogleAuthenticator } from '@lit-protocol/auth';
import { useMintPKP } from '../hooks/useMintPKP';
import { LIT_CONFIG } from '../utils/lit';
import useLitServiceSetup from '../hooks/useLitServiceSetup';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // State hooks - keep them together at the top
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [primaryPKP, setPrimaryPKP] = useState(null);
  const [recoveryPKP, setRecoveryPKP] = useState(null);
  const [primaryAuthMethod, setPrimaryAuthMethod] = useState(null);
  const [recoveryAuthMethod, setRecoveryAuthMethod] = useState(null);
  const [error, setError] = useState(null);

  // Refs - keep them together
  const litClientRef = useRef(null);
  const hasAuthenticated = useRef(false);

  // Minting hooks - keep them together
  const { mintPKP: mintPrimaryPKP, loading: mintPrimaryLoading, error: mintPrimaryError } = useMintPKP(false);
  const { mintPKP: mintRecoveryPKP, loading: mintRecoveryLoading, error: mintRecoveryError } = useMintPKP(true);

  // Acquire Lit services via the centralized hook
  const {
    services,
    isInitializing: servicesInitializing,
    error: servicesError,
    setupServices,
    clearServices,
    isReady: isServicesReady,
  } = useLitServiceSetup({ autoSetup: true });

  // Mirror the litClient into a ref for existing code paths that expect it
  useEffect(() => {
    if (services && services.litClient) {
      litClientRef.current = services.litClient;
    }
  }, [services]);

  useEffect(() => {
    if (servicesError) {
      console.error('Failed to initialize Lit services:', servicesError);
      setError(servicesError);
    }
  }, [servicesError]);

  // Shared PKP minting handler
  const handlePKPMinting = async (authMethod, pkp, mintFunction, setPKPFunction, storageKeys, isPrimary = true) => {
    const pkpType = isPrimary ? 'primary' : 'recovery';
    
    console.log(`[AuthContext] Checking ${pkpType} PKP minting conditions:`, {
      hasAuthMethod: !!authMethod,
      hasPKP: !!pkp,
      authMethodType: authMethod?.authMethodType,
      hasAccessToken: !!authMethod?.accessToken,
      hasAuthMethodId: !!authMethod?.authMethodId
    });

    if (authMethod && !pkp) {
      try {
        console.log(`[AuthContext] Starting ${pkpType} PKP minting process`);
        setIsLoading(true);

        // Ensure litClient is available before minting. Prefer the services.litClient
        // (acquired via useLitServiceSetup). If not yet initialized, attempt to
        // initialize via setupServices().
        let litClient = litClientRef.current;
        if (!litClient) {
          console.log('[AuthContext] litClient not found in ref, checking services...');
          if (services && services.litClient) {
            litClient = services.litClient;
            litClientRef.current = litClient;
          } else {
            // Try to initialize services (this will no-op if already running)
            try {
              console.log('[AuthContext] litClient not found in services, initializing services...');
              const s = await setupServices();
              litClient = s.litClient;
              litClientRef.current = litClient;
            } catch (e) {
              console.error('[AuthContext] Failed to acquire litClient before minting:', e);
              throw e;
            }
          }
        }

        // Pass litClient to minting function
        const mintedPKP = await mintFunction(authMethod, litClient);
        console.log(`[AuthContext] ${isPrimary ? 'Primary' : 'Recovery'} PKP minted successfully:`, mintedPKP);
        
        setPKPFunction(mintedPKP);
        
        if (isPrimary) {
          setIsAuthenticated(true);
        }
        
        // Store PKP data in localStorage
        localStorage.setItem(storageKeys.pkp, JSON.stringify(mintedPKP));
        localStorage.setItem(storageKeys.authMethod, JSON.stringify(authMethod));
      } catch (err) {
        console.error(`[AuthContext] Failed to mint ${pkpType} PKP:`, err);
        setError(err);
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Handle primary PKP minting
  useEffect(() => {
    handlePKPMinting(
      primaryAuthMethod,
      primaryPKP,
      mintPrimaryPKP,
      setPrimaryPKP,
      { pkp: 'primaryPKP', authMethod: 'primaryAuthMethod' },
      true
    );
  }, [primaryAuthMethod, primaryPKP, mintPrimaryPKP]);

  // Handle recovery PKP minting
  useEffect(() => {
    handlePKPMinting(
      recoveryAuthMethod,
      recoveryPKP,
      mintRecoveryPKP,
      setRecoveryPKP,
      { pkp: 'recoveryPKP', authMethod: 'recoveryAuthMethod' },
      false
    );
  }, [recoveryAuthMethod, recoveryPKP, mintRecoveryPKP]);

  // Load PKP data from localStorage on mount
  useEffect(() => {
    const loadPKPData = () => {
      try {
        const storedPrimaryPKP = localStorage.getItem('primaryPKP');
        const storedRecoveryPKP = localStorage.getItem('recoveryPKP');
        const storedPrimaryAuthMethod = localStorage.getItem('primaryAuthMethod');
        const storedRecoveryAuthMethod = localStorage.getItem('recoveryAuthMethod');

        if (storedPrimaryPKP && storedPrimaryPKP !== "undefined") {
          console.log('primaryPKP found in localStorage: ', storedPrimaryPKP);
          setPrimaryPKP(JSON.parse(storedPrimaryPKP));
          setIsAuthenticated(true);
          hasAuthenticated.current = true;
        }
        if (storedRecoveryPKP) {
          setRecoveryPKP(JSON.parse(storedRecoveryPKP));
        }
        if (storedPrimaryAuthMethod) {
          setPrimaryAuthMethod(JSON.parse(storedPrimaryAuthMethod));
        }
        if (storedRecoveryAuthMethod) {
          setRecoveryAuthMethod(JSON.parse(storedRecoveryAuthMethod));
        }
      } catch (err) {
        console.error('Failed to load PKP data from localStorage:', err);
        setError(err);
      } finally {
        setIsLoading(false);
      }
    };

    loadPKPData();
  }, []);

  // Shared setup function for PKP authentication
  const setupPKP = async (isPrimary = true) => {
    const pkpType = isPrimary ? 'primary' : 'recovery';
    const setAuthMethod = isPrimary ? setPrimaryAuthMethod : setRecoveryAuthMethod;
    
    try {
      setIsLoading(true);
      setError(null);
      
      console.log(`[AuthContext] Setting up ${pkpType} PKP with GoogleAuthenticator...`);
      console.log('[AuthContext] Using Login Server:', LIT_CONFIG.loginServerUrl);
      
      // Use GoogleAuthenticator v8 API
      const authData = await GoogleAuthenticator.authenticate(
        LIT_CONFIG.loginServerUrl
      );
      
      console.log(`[AuthContext] ✅ Google authentication successful (${isPrimary ? 'Primary' : 'Recovery'} PKP)`);
      console.log('[AuthContext] AuthData received:', {
        authMethodType: authData.authMethodType,
        hasAccessToken: !!authData.accessToken,
        hasAuthMethodId: !!authData.authMethodId
      });
      
      // Store authData - this will trigger PKP minting via useEffect
      setAuthMethod({
        authMethodType: authData.authMethodType,
        accessToken: authData.accessToken,
        authMethodId: authData.authMethodId,
      });
      
    } catch (err) {
      console.error(`[AuthContext] Failed to setup ${pkpType} PKP:`, err);
      setError(err);
      setIsLoading(false);
    }
  };

  // Setup functions
  const setupPrimaryPKP = () => setupPKP(true);
  const setupRecoveryPKP = () => setupPKP(false);

  const logout = () => {
    setIsAuthenticated(false);
    setPrimaryPKP(null);
    setRecoveryPKP(null);
    setPrimaryAuthMethod(null);
    setRecoveryAuthMethod(null);
    hasAuthenticated.current = false;
    
    // Clear localStorage
    localStorage.removeItem('primaryPKP');
    localStorage.removeItem('recoveryPKP');
    localStorage.removeItem('primaryAuthMethod');
    localStorage.removeItem('recoveryAuthMethod');
    
    // Use window.location for navigation
    window.location.href = '/';
  };

  const value = {
    isAuthenticated,
    isLoading,
    error,
    primaryPKP,
    recoveryPKP,
    primaryAuthMethod,
    recoveryAuthMethod,
    setupPrimaryPKP,
    setupRecoveryPKP,
    logout,
    // Lit services info
    services,
    isServicesReady,
    setupServices,
    clearServices,
    servicesInitializing
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
} 