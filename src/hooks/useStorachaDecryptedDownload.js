import { useState, useRef } from 'react';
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
import { extract } from '@ucanto/core/delegation'
import { create as createEncryptionClient } from '@storacha/encrypt-upload-client';
import { createGenericLitAdapter } from '@storacha/encrypt-upload-client/factories.node'
import { useAuth } from '../context/AuthContext';

/**
 * The Storage Service Identifier which will verify the delegation.
 */
const STORAGE_SERVICE_DID = 'did:web:up.storacha.network';
const STORAGE_SERVICE_URL = 'https://up.storacha.network';

function useStorachaDecryptedDownload() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [decryptedUrl, setDecryptedUrl] = useState(null);
  const [decryptedContent, setDecryptedContent] = useState('');
  const clientRef = useRef(null);
  const [proof, setProof] = useState(null);
  const { services, setupServices } = useAuth();

  // Helper to parse base64 CAR proof
  const parseProof = async (data) => {
    if (!data) throw new Error('No proof data provided');
    return Proof.parse(data);
  };

  // Initialize Storacha client ONCE
  const getOrCreateStorachaClient = async () => {
    if (clientRef.current) return clientRef.current;
    const agentPk = import.meta.env.VITE_AGENT_PK || '';
    if (!agentPk) throw new Error('Agent private key not set in VITE_AGENT_PK');
    const principal = Signer.parse(agentPk);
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

  // Load delegation and set proof
  const loadDelegation = async (delegation) => {
    setLoading(true);
    setError('');
    try {
      const proof = await parseProof(delegation);
      setProof(proof);
      const client = await getOrCreateStorachaClient();
      await client.addProof(proof);
      // Optionally: set space if needed
    } catch (err) {
      setError('Invalid delegation or failed to load proof: ' + err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Decrypt file using encryptedClient.retrieveAndDecryptFile
  const decryptFile = async (cid, delegation, primaryPKP, authMethod, litClient) => {
    console.log('Decrypting file with CID:', cid);
    setLoading(true);
    setError('');
    setDecryptedUrl(null);
    setDecryptedContent('');
    try {
      const client = await getOrCreateStorachaClient();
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

      const res = await extract(delegation)
      if (res.error) {
        throw new Error(`Failed to extract delegation: ${res.error.message}`)
      }
      const decryptDelegation = res.ok

      const decryptionCapability = decryptDelegation.capabilities.find(
        (c) => c.can === 'space/content/decrypt'
      )
      if (!decryptionCapability) {
        throw new Error('Failed to find decryption capability')
      }

      const spaceDID = /** @type {`did:key:${string}`} */ (
        decryptionCapability.with
      )

      const decryptionConfig = {
        pkpPublicKey: primaryPKP.pkpPublicKey,
        authData: authMethod,
        decryptDelegation: decryptDelegation,
        spaceDID
      }

      console.log('decryptionConfig:', decryptionConfig);

      const paymentManager = await litClient.getPaymentManager({
        account: primaryPKP.pkpEthAddress,
      })

      const balance = await paymentManager.getBalance({
        userAddress: primaryPKP.pkpEthAddress,
      })

      console.log('Current Balance: ', balance.totalBalance)

      const result = await encryptedClient.retrieveAndDecryptFile(cid, decryptionConfig);
      const reader = result.stream.getReader()
      const decoder = new TextDecoder()
      let content = ''

      let done = false
      while (!done) {
        const { value, done: isDone } = await reader.read()
        done = isDone
        if (value) {
          content += decoder.decode(value, { stream: true })
        }
      }
      console.log('Decrypted content:', content);
      setDecryptedContent(content);
    } catch (err) {
      console.error('Error in decryptFile:', err);
      setError('Failed to decrypt file: ' + err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    error,
    decryptedUrl,
    decryptedContent,
    loadDelegation,
    decryptFile,
    setError,
    setDecryptedUrl,
    setDecryptedContent,
  };
}

export default useStorachaDecryptedDownload; 