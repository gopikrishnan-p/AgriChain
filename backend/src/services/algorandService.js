const algosdk = require('algosdk');
const { performance } = require('perf_hooks');

/**
 * Algorand Service - Handles all blockchain interactions
 * Provides methods for connecting to Algorand network, managing accounts,
 * and interacting with smart contracts for crop tracking and payments
 */
class AlgorandService {
  constructor() {
    this.algodClient = null;
    this.indexerClient = null;
    this.network = process.env.ALGORAND_NETWORK || 'testnet';
    this.isConnected = false;
    
    // Smart contract app IDs
    this.appIds = {
      cropTracking: process.env.CROP_TRACKING_APP_ID || null,
      payment: process.env.PAYMENT_APP_ID || null,
      certification: process.env.CERTIFICATION_APP_ID || null
    };

    this.initialize();
  }

  /**
   * Initialize Algorand client connections
   */
  async initialize() {
    try {
      const server = process.env.ALGORAND_SERVER || 'https://testnet-api.algonode.cloud';
      const indexerServer = process.env.ALGORAND_INDEXER || 'https://testnet-idx.algonode.cloud';
      const port = process.env.ALGORAND_PORT || 443;
      const token = process.env.ALGORAND_TOKEN || '';

      // Initialize Algod client for transactions
      this.algodClient = new algosdk.Algodv2(token, server, port);
      
      // Initialize Indexer client for queries
      this.indexerClient = new algosdk.Indexer(token, indexerServer, port);

      // Test connection
      await this.testConnection();
      
      console.log(`✅ Connected to Algorand ${this.network} network`);
      this.isConnected = true;
    } catch (error) {
      console.error('❌ Failed to connect to Algorand network:', error.message);
      throw new Error(`Algorand connection failed: ${error.message}`);
    }
  }

  /**
   * Test the connection to Algorand network
   */
  async testConnection() {
    try {
      const status = await this.algodClient.status().do();
      const nodeVersion = await this.algodClient.versionsCheck().do();
      
      console.log(`Algorand node version: ${nodeVersion.genesis_id}`);
      console.log(`Current round: ${status['last-round']}`);
      
      return {
        connected: true,
        network: nodeVersion.genesis_id,
        currentRound: status['last-round']
      };
    } catch (error) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  /**
   * Create a new Algorand account
   * @returns {Object} Account object with private key, public key, and address
   */
  createAccount() {
    const account = algosdk.generateAccount();
    return {
      privateKey: algosdk.secretKeyToMnemonic(account.sk),
      publicKey: account.pk,
      address: account.addr
    };
  }

  /**
   * Get account information from the blockchain
   * @param {string} address - Account address
   * @returns {Object} Account information
   */
  async getAccountInfo(address) {
    try {
      const accountInfo = await this.algodClient.accountInformation(address).do();
      return {
        address: accountInfo.address,
        balance: accountInfo.amount / 1000000, // Convert microAlgos to Algos
        minBalance: accountInfo['min-balance'] / 1000000,
        assets: accountInfo.assets || [],
        apps: accountInfo['apps-local-state'] || [],
        createdApps: accountInfo['created-apps'] || []
      };
    } catch (error) {
      throw new Error(`Failed to get account info: ${error.message}`);
    }
  }

  /**
   * Fund account with Algos (testnet only)
   * @param {string} address - Account address to fund
   * @param {number} amount - Amount in Algos
   */
  async fundAccount(address, amount = 10) {
    if (this.network !== 'testnet') {
      throw new Error('Account funding only available on testnet');
    }

    try {
      // Use Algorand testnet faucet
      const response = await fetch(`https://dispenser.testnet.aws.algodev.network/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `account=${address}`
      });

      if (!response.ok) {
        throw new Error('Faucet request failed');
      }

      console.log(`✅ Successfully funded account ${address} with ${amount} Algos`);
      return true;
    } catch (error) {
      throw new Error(`Failed to fund account: ${error.message}`);
    }
  }

  /**
   * Send payment transaction
   * @param {string} fromPrivateKey - Sender's private key mnemonic
   * @param {string} toAddress - Receiver's address
   * @param {number} amount - Amount in Algos
   * @param {string} note - Optional note
   * @returns {string} Transaction ID
   */
  async sendPayment(fromPrivateKey, toAddress, amount, note = '') {
    try {
      const fromAccount = algosdk.mnemonicToSecretKey(fromPrivateKey);
      const suggestedParams = await this.algodClient.getTransactionParams().do();

      const transaction = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
        from: fromAccount.addr,
        to: toAddress,
        amount: amount * 1000000, // Convert Algos to microAlgos
        note: note ? new TextEncoder().encode(note) : undefined,
        suggestedParams
      });

      const signedTxn = transaction.signTxn(fromAccount.sk);
      const txId = transaction.txID().toString();

      await this.algodClient.sendRawTransaction(signedTxn).do();
      await this.waitForConfirmation(txId);

      console.log(`✅ Payment sent: ${txId}`);
      return txId;
    } catch (error) {
      throw new Error(`Payment failed: ${error.message}`);
    }
  }

  /**
   * Call smart contract application
   * @param {string} privateKey - Caller's private key mnemonic
   * @param {number} appId - Application ID
   * @param {Array} appArgs - Application arguments
   * @param {Array} accounts - Additional accounts
   * @param {Array} foreignApps - Foreign applications
   * @param {Array} foreignAssets - Foreign assets
   * @returns {string} Transaction ID
   */
  async callSmartContract(privateKey, appId, appArgs = [], accounts = [], foreignApps = [], foreignAssets = []) {
    try {
      const account = algosdk.mnemonicToSecretKey(privateKey);
      const suggestedParams = await this.algodClient.getTransactionParams().do();

      // Convert string arguments to Uint8Array
      const encodedArgs = appArgs.map(arg => 
        typeof arg === 'string' ? new TextEncoder().encode(arg) : arg
      );

      const transaction = algosdk.makeApplicationCallTxnFromObject({
        from: account.addr,
        appIndex: appId,
        onComplete: algosdk.OnApplicationComplete.NoOpOC,
        appArgs: encodedArgs,
        accounts: accounts,
        foreignApps: foreignApps,
        foreignAssets: foreignAssets,
        suggestedParams
      });

      const signedTxn = transaction.signTxn(account.sk);
      const txId = transaction.txID().toString();

      await this.algodClient.sendRawTransaction(signedTxn).do();
      await this.waitForConfirmation(txId);

      console.log(`✅ Smart contract call successful: ${txId}`);
      return txId;
    } catch (error) {
      throw new Error(`Smart contract call failed: ${error.message}`);
    }
  }

  /**
   * Deploy smart contract application
   * @param {string} privateKey - Creator's private key mnemonic
   * @param {Uint8Array} approvalProgram - Compiled approval program
   * @param {Uint8Array} clearProgram - Compiled clear program
   * @param {Object} schema - Application schema
   * @returns {number} Application ID
   */
  async deploySmartContract(privateKey, approvalProgram, clearProgram, schema) {
    try {
      const account = algosdk.mnemonicToSecretKey(privateKey);
      const suggestedParams = await this.algodClient.getTransactionParams().do();

      const transaction = algosdk.makeApplicationCreateTxnFromObject({
        from: account.addr,
        approvalProgram: approvalProgram,
        clearProgram: clearProgram,
        numLocalInts: schema.localInts || 0,
        numLocalByteSlices: schema.localBytes || 0,
        numGlobalInts: schema.globalInts || 0,
        numGlobalByteSlices: schema.globalBytes || 0,
        suggestedParams
      });

      const signedTxn = transaction.signTxn(account.sk);
      const txId = transaction.txID().toString();

      await this.algodClient.sendRawTransaction(signedTxn).do();
      const result = await this.waitForConfirmation(txId);

      const appId = result['application-index'];
      console.log(`✅ Smart contract deployed with App ID: ${appId}`);
      return appId;
    } catch (error) {
      throw new Error(`Smart contract deployment failed: ${error.message}`);
    }
  }

  /**
   * Get application state (global or local)
   * @param {number} appId - Application ID
   * @param {string} address - Account address (for local state)
   * @returns {Object} Application state
   */
  async getApplicationState(appId, address = null) {
    try {
      if (address) {
        // Get local state
        const accountInfo = await this.algodClient.accountInformation(address).do();
        const localState = accountInfo['apps-local-state'].find(app => app.id === appId);
        return this.parseApplicationState(localState ? localState['key-value'] : []);
      } else {
        // Get global state
        const appInfo = await this.algodClient.getApplicationByID(appId).do();
        return this.parseApplicationState(appInfo.params['global-state'] || []);
      }
    } catch (error) {
      throw new Error(`Failed to get application state: ${error.message}`);
    }
  }

  /**
   * Parse application state from base64 encoded key-value pairs
   * @param {Array} keyValuePairs - Raw key-value pairs from blockchain
   * @returns {Object} Parsed state object
   */
  parseApplicationState(keyValuePairs) {
    const state = {};
    
    keyValuePairs.forEach(pair => {
      const key = Buffer.from(pair.key, 'base64').toString();
      let value;
      
      if (pair.value.type === 1) {
        // Byte string
        value = Buffer.from(pair.value.bytes, 'base64').toString();
      } else {
        // Integer
        value = pair.value.uint;
      }
      
      state[key] = value;
    });
    
    return state;
  }

  /**
   * Wait for transaction confirmation
   * @param {string} txId - Transaction ID
   * @param {number} timeout - Timeout in rounds (default: 4)
   * @returns {Object} Confirmed transaction
   */
  async waitForConfirmation(txId, timeout = 4) {
    const start = performance.now();
    
    try {
      const status = await this.algodClient.status().do();
      let lastRound = status['last-round'];
      
      while (true) {
        const pendingInfo = await this.algodClient.pendingTransactionInformation(txId).do();
        
        if (pendingInfo['confirmed-round'] !== null && pendingInfo['confirmed-round'] > 0) {
          const end = performance.now();
          console.log(`Transaction ${txId} confirmed in round ${pendingInfo['confirmed-round']} (${(end - start).toFixed(2)}ms)`);
          return pendingInfo;
        }
        
        lastRound++;
        await this.algodClient.statusAfterBlock(lastRound).do();
        
        // Check timeout
        const currentStatus = await this.algodClient.status().do();
        if (currentStatus['last-round'] > lastRound + timeout) {
          throw new Error(`Transaction ${txId} not confirmed after ${timeout} rounds`);
        }
      }
    } catch (error) {
      throw new Error(`Failed to confirm transaction ${txId}: ${error.message}`);
    }
  }

  /**
   * Get transaction details
   * @param {string} txId - Transaction ID
   * @returns {Object} Transaction details
   */
  async getTransactionDetails(txId) {
    try {
      const transaction = await this.indexerClient.lookupTransactionByID(txId).do();
      return transaction.transaction;
    } catch (error) {
      throw new Error(`Failed to get transaction details: ${error.message}`);
    }
  }

  /**
   * Get account transactions
   * @param {string} address - Account address
   * @param {number} limit - Number of transactions to return
   * @returns {Array} Array of transactions
   */
  async getAccountTransactions(address, limit = 10) {
    try {
      const transactions = await this.indexerClient
        .lookupAccountTransactions(address)
        .limit(limit)
        .do();
      
      return transactions.transactions;
    } catch (error) {
      throw new Error(`Failed to get account transactions: ${error.message}`);
    }
  }

  /**
   * Search for transactions by application ID
   * @param {number} appId - Application ID
   * @param {number} limit - Number of transactions to return
   * @returns {Array} Array of transactions
   */
  async getApplicationTransactions(appId, limit = 10) {
    try {
      const transactions = await this.indexerClient
        .searchForTransactions()
        .applicationID(appId)
        .limit(limit)
        .do();
      
      return transactions.transactions;
    } catch (error) {
      throw new Error(`Failed to get application transactions: ${error.message}`);
    }
  }

  /**
   * Create atomic transaction group
   * @param {Array} transactions - Array of transactions
   * @returns {Array} Array of signed transactions ready for submission
   */
  createAtomicGroup(transactions) {
    try {
      // Assign group ID to all transactions
      const groupId = algosdk.computeGroupID(transactions);
      transactions.forEach(txn => {
        txn.group = groupId;
      });

      return transactions;
    } catch (error) {
      throw new Error(`Failed to create atomic group: ${error.message}`);
    }
  }

  /**
   * Submit atomic transaction group
   * @param {Array} signedTransactions - Array of signed transactions
   * @returns {string} Group transaction ID
   */
  async submitAtomicGroup(signedTransactions) {
    try {
      const { txId } = await this.algodClient.sendRawTransaction(signedTransactions).do();
      await this.waitForConfirmation(txId);
      
      console.log(`✅ Atomic group submitted: ${txId}`);
      return txId;
    } catch (error) {
      throw new Error(`Failed to submit atomic group: ${error.message}`);
    }
  }

  /**
   * Compile PyTeal source code
   * @param {string} source - PyTeal source code
   * @returns {Uint8Array} Compiled bytecode
   */
  async compilePyTeal(source) {
    try {
      const response = await this.algodClient.compile(source).do();
      return new Uint8Array(Buffer.from(response.result, 'base64'));
    } catch (error) {
      throw new Error(`PyTeal compilation failed: ${error.message}`);
    }
  }

  /**
   * Get network status and information
   * @returns {Object} Network status
   */
  async getNetworkStatus() {
    try {
      const status = await this.algodClient.status().do();
      const params = await this.algodClient.getTransactionParams().do();
      
      return {
        network: this.network,
        connected: this.isConnected,
        currentRound: status['last-round'],
        consensusVersion: status['consensus-version'],
        minFee: params.minFee,
        genesisId: params.genesisID,
        genesisHash: params.genesisHash
      };
    } catch (error) {
      throw new Error(`Failed to get network status: ${error.message}`);
    }
  }
}

module.exports = AlgorandService;