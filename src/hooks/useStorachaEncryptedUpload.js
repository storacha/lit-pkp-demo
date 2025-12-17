import { useState, useEffect, useRef } from 'react';
import * as Client from '@storacha/client';
import * as Proof from '@storacha/client/proof';
import { DID } from '@ucanto/core';
import {
  accessServiceConnection,
  uploadServiceConnection,
  filecoinServiceConnection,
  gatewayServiceConnection,
} from '@storacha/client/service';
import { StoreMemory } from '@storacha/client/stores/memory';
import * as Signer from '@ucanto/principal/ed25519';
import { create as createEncryptionClient } from '@storacha/encrypt-upload-client';
import { createGenericLitAdapter } from '@storacha/encrypt-upload-client/factories.node'
import { useAuth } from '../context/AuthContext';

/**
 * The Storage Service Identifier which will verify the delegation.
 */
const STORAGE_SERVICE_DID = 'did:web:up.storacha.network';
const STORAGE_SERVICE_URL = 'https://up.storacha.network';

function useStorachaEncryptedUpload() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [space, setSpace] = useState(null); // space object
  const [spaceDid, setSpaceDid] = useState('');
  const [spaceName, setSpaceName] = useState('');
  const [cid, setCid] = useState('');
  const [proof, setProof] = useState(null);
  const clientRef = useRef(null);
  const { services, setupServices } = useAuth();

  // Initialize Storacha client ONCE
  const getOrCreateStorachaClient = async () => {
    if (clientRef.current) return clientRef.current;
    const agentPk = import.meta.env.VITE_AGENT_PK || '';
    if (!agentPk) throw new Error('Agent private key not set in VITE_AGENT_PK');
    const principal = Signer.parse(agentPk);
    console.log(`Using agent: ${principal.did()}`)
    const store = new StoreMemory();
    const serviceDID = DID.parse(STORAGE_SERVICE_DID);
    const serviceURL = new URL(STORAGE_SERVICE_URL)
    const serviceConf = {
      access: accessServiceConnection({ id: serviceDID, url: serviceURL }),
      upload: uploadServiceConnection({ id: serviceDID, url: serviceURL }),
      filecoin: filecoinServiceConnection({ id: serviceDID, url: serviceURL }),
      gateway: gatewayServiceConnection(),
    };
    const receiptsEndpoint = new URL(`${STORAGE_SERVICE_URL}/receipt/`)
    const client = await Client.create({ principal, store, serviceConf, receiptsEndpoint });
    clientRef.current = client;
    return client;
  };

  // Step 1: Load delegation and set space
  const loadDelegation = async (delegation) => {
    setLoading(true);
    setError('');
    try {
      console.log('Loading storacha client for agent...');
      const client = await getOrCreateStorachaClient();
      console.log('principal created: ', client.agent.did())
      console.log('agent connection: ', client.agent.connection)
      console.log('Loading space delegation...');
      const proof = await Proof.parse(delegation);
      setProof(proof);
      const spaceObj = await client.addSpace(proof);
      await client.setCurrentSpace(spaceObj.did());
      console.log('Loaded space:', client.currentSpace());
      console.log('proofs: ', client.proofs())
      setSpace(spaceObj);
      setSpaceDid(spaceObj.did());
      if (spaceObj.name) setSpaceName(spaceObj.name);
      return spaceObj.did();
    } catch (err) {
      setError('Invalid delegation or failed to load space: ' + err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Encrypt and upload file
  const encryptAndUpload = async (file, litClient) => {
    setLoading(true);
    setError('');
    setCid('');
    try {
      const client = await getOrCreateStorachaClient();
      await client.setCurrentSpace(spaceDid);
      // Acquire authManager from centralized services if available
      let authManager = services?.authManager;
      if (!authManager) {
        const s = await setupServices();
        authManager = s?.authManager;
      }
      const encryptedClient = await createEncryptionClient({
        storachaClient: client,
        cryptoAdapter: createGenericLitAdapter(litClient, authManager),
      });
      
      // Read and log file content
      const fileContent = await file.text();
      console.log('File content:', fileContent);
      console.log('Uploading file:', file);
      await client.addProof(proof);
      console.log('proofs: ', client.proofs())

      const encryptionConfig = {
        issuer: client.agent.issuer,
        spaceDID: spaceDid,
        proofs: [proof]
      }

      console.log('Encryption config:', encryptionConfig);
      console.log('Receipts endpoint:', client._receiptsEndpoint);
      const result = await encryptedClient.encryptAndUploadFile(file, encryptionConfig);
      console.log('Upload result CID:', result);
      setCid(result.toString());
      return result.toString();
    } catch (err) {
      setError('Failed to encrypt and upload file: ' + err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Auto-load delegation from env var on mount
  useEffect(() => {
    let envDelegation = import.meta.env.VITE_DELEGATION_CAR_BASE64;
    if (envDelegation) {
      loadDelegation(envDelegation).catch(() => { });
    }
  }, []);

  return {
    loading,
    error,
    space,
    spaceDid,
    spaceName,
    cid,
    proof,
    loadDelegation,
    encryptAndUpload,
    setError,
    setCid,
    setSpace,
  };
}

export default useStorachaEncryptedUpload; 