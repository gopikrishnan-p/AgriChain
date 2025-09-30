#!/usr/bin/env python3
"""
Deploy AgriChain Smart Contracts to Algorand Testnet
This script compiles and deploys all smart contracts for the AgriChain platform
"""

import os
import sys
from pathlib import Path
import json
from algosdk import account, mnemonic
from algosdk.v2client import algod, indexer
from algosdk.future.transaction import ApplicationCreateTxn, wait_for_confirmation
from algosdk import transaction
import base64
from dotenv import load_dotenv

# Add parent directory to path to import contracts
sys.path.append(str(Path(__file__).parent.parent))

from crop_tracking import compile_contract as compile_crop_contract
from payment_system import compile_contract as compile_payment_contract
from certification import compile_contract as compile_certification_contract

class ContractDeployer:
    """Handles deployment of all AgriChain smart contracts"""
    
    def __init__(self):
        load_dotenv()
        
        # Algorand client configuration
        self.algod_address = os.getenv('ALGORAND_SERVER', 'https://testnet-api.algonode.cloud')
        self.algod_token = os.getenv('ALGORAND_TOKEN', '')
        self.indexer_address = os.getenv('ALGORAND_INDEXER', 'https://testnet-idx.algonode.cloud')
        
        # Initialize clients
        self.algod_client = algod.AlgodClient(self.algod_token, self.algod_address)
        self.indexer_client = indexer.IndexerClient(self.algod_token, self.indexer_address)
        
        # Deployer account (should be funded)
        self.deployer_mnemonic = os.getenv('DEPLOYER_MNEMONIC')
        if not self.deployer_mnemonic:
            print("⚠️  DEPLOYER_MNEMONIC not found in environment variables")
            print("Creating new account for deployment...")
            self.deployer_account = account.generate_account()
            self.deployer_mnemonic = mnemonic.from_private_key(self.deployer_account[0])
            print(f"🔑 New deployer account: {self.deployer_account[1]}")
            print(f"🔐 Mnemonic: {self.deployer_mnemonic}")
            print("⚠️  Please fund this account with Algos before deployment")
        else:
            self.deployer_account = mnemonic.to_private_key(self.deployer_mnemonic), mnemonic.to_public_key(self.deployer_mnemonic)
        
        self.deployed_contracts = {}
    
    def compile_program(self, source_code: str) -> bytes:
        """Compile PyTeal source code to bytecode"""
        try:
            compile_response = self.algod_client.compile(source_code)
            return base64.b64decode(compile_response['result'])
        except Exception as e:
            print(f"❌ Compilation error: {e}")
            raise
    
    def deploy_contract(self, contract_name: str, approval_program: str, clear_program: str, schema: dict) -> int:
        """Deploy a smart contract and return the application ID"""
        try:
            print(f"\n🚀 Deploying {contract_name} contract...")
            
            # Compile programs
            approval_bytecode = self.compile_program(approval_program)
            clear_bytecode = self.compile_program(clear_program)
            
            # Get suggested parameters
            suggested_params = self.algod_client.suggested_params()
            
            # Create application transaction
            txn = ApplicationCreateTxn(
                sender=self.deployer_account[1],
                sp=suggested_params,
                on_complete=transaction.OnComplete.NoOpOC,
                approval_program=approval_bytecode,
                clear_program=clear_bytecode,
                global_schema=transaction.StateSchema(
                    num_uints=schema['globalInts'],
                    num_byte_slices=schema['globalBytes']
                ),
                local_schema=transaction.StateSchema(
                    num_uints=schema['localInts'],
                    num_byte_slices=schema['localBytes']
                )
            )
            
            # Sign transaction
            signed_txn = txn.sign(self.deployer_account[0])
            
            # Submit transaction
            tx_id = self.algod_client.send_transaction(signed_txn)
            print(f"📤 Transaction submitted: {tx_id}")
            
            # Wait for confirmation
            confirmed_txn = wait_for_confirmation(self.algod_client, tx_id, 4)
            app_id = confirmed_txn['application-index']
            
            print(f"✅ {contract_name} deployed successfully!")
            print(f"📋 Application ID: {app_id}")
            print(f"🔗 Transaction ID: {tx_id}")
            
            return app_id
            
        except Exception as e:
            print(f"❌ Failed to deploy {contract_name}: {e}")
            raise
    
    def fund_account_testnet(self, address: str) -> bool:
        """Fund account using Algorand testnet faucet"""
        try:
            import requests
            
            print(f"💰 Funding account {address} via testnet faucet...")
            response = requests.post(
                'https://dispenser.testnet.aws.algodev.network/',
                data={'account': address},
                timeout=30
            )
            
            if response.status_code == 200:
                print("✅ Account funded successfully!")
                return True
            else:
                print(f"❌ Funding failed: {response.status_code}")
                return False
                
        except Exception as e:
            print(f"❌ Funding error: {e}")
            return False
    
    def check_account_balance(self, address: str) -> float:
        """Check account balance in Algos"""
        try:
            account_info = self.algod_client.account_info(address)
            balance = account_info['amount'] / 1_000_000  # Convert microAlgos to Algos
            return balance
        except Exception as e:
            print(f"❌ Error checking balance: {e}")
            return 0
    
    def deploy_all_contracts(self):
        """Deploy all AgriChain smart contracts"""
        print("🌱 Starting AgriChain Smart Contract Deployment")
        print("=" * 50)
        
        # Check deployer account balance
        deployer_address = self.deployer_account[1]
        balance = self.check_account_balance(deployer_address)
        print(f"💳 Deployer address: {deployer_address}")
        print(f"💰 Current balance: {balance} Algos")
        
        # Fund account if needed (testnet only)
        if balance < 5:  # Need at least 5 Algos for deployment
            if not self.fund_account_testnet(deployer_address):
                print("❌ Insufficient funds and automatic funding failed")
                print("Please manually fund the deployer account")
                return False
        
        try:
            # Compile contracts
            print("\n📦 Compiling contracts...")
            crop_contract = compile_crop_contract()
            payment_contract = compile_payment_contract()
            certification_contract = compile_certification_contract()
            
            # Deploy Crop Tracking Contract
            crop_app_id = self.deploy_contract(
                "Crop Tracking",
                crop_contract['approval_program'],
                crop_contract['clear_program'],
                crop_contract['schema']
            )
            self.deployed_contracts['crop_tracking'] = crop_app_id
            
            # Deploy Payment System Contract
            payment_app_id = self.deploy_contract(
                "Payment System",
                payment_contract['approval_program'],
                payment_contract['clear_program'],
                payment_contract['schema']
            )
            self.deployed_contracts['payment_system'] = payment_app_id
            
            # Deploy Certification Contract
            certification_app_id = self.deploy_contract(
                "Certification System",
                certification_contract['approval_program'],
                certification_contract['clear_program'],
                certification_contract['schema']
            )
            self.deployed_contracts['certification'] = certification_app_id
            
            # Save deployment information
            self.save_deployment_info()
            
            print("\n🎉 All contracts deployed successfully!")
            print("=" * 50)
            print("📋 Contract Summary:")
            for name, app_id in self.deployed_contracts.items():
                print(f"  {name}: {app_id}")
            
            return True
            
        except Exception as e:
            print(f"\n❌ Deployment failed: {e}")
            return False
    
    def save_deployment_info(self):
        """Save deployment information to file"""
        deployment_info = {
            'network': 'testnet',
            'deployer_address': self.deployer_account[1],
            'deployment_timestamp': int(self.algod_client.status()['last-round']),
            'contracts': self.deployed_contracts
        }
        
        # Save to JSON file
        with open('deployment_info.json', 'w') as f:
            json.dump(deployment_info, f, indent=2)
        
        # Create environment variables file
        env_content = f"""# AgriChain Smart Contract Deployment Information
# Generated automatically - DO NOT EDIT MANUALLY

# Contract App IDs
CROP_TRACKING_APP_ID={self.deployed_contracts.get('crop_tracking', '')}
PAYMENT_APP_ID={self.deployed_contracts.get('payment_system', '')}
CERTIFICATION_APP_ID={self.deployed_contracts.get('certification', '')}

# Deployer Account
DEPLOYER_ADDRESS={self.deployer_account[1]}
DEPLOYER_MNEMONIC="{self.deployer_mnemonic}"

# Network Configuration
ALGORAND_NETWORK=testnet
ALGORAND_SERVER={self.algod_address}
ALGORAND_INDEXER={self.indexer_address}
"""
        
        with open('contract_addresses.env', 'w') as f:
            f.write(env_content)
        
        print(f"📄 Deployment info saved to deployment_info.json")
        print(f"📄 Contract addresses saved to contract_addresses.env")
    
    def verify_deployment(self):
        """Verify that all contracts are deployed and accessible"""
        print("\n🔍 Verifying deployment...")
        
        for contract_name, app_id in self.deployed_contracts.items():
            try:
                app_info = self.algod_client.application_info(app_id)
                print(f"✅ {contract_name} (ID: {app_id}): Accessible")
                
                # Check global state
                global_state = app_info['params'].get('global-state', [])
                print(f"   📊 Global state entries: {len(global_state)}")
                
            except Exception as e:
                print(f"❌ {contract_name} (ID: {app_id}): Error - {e}")
        
        print("✅ Deployment verification complete!")

def main():
    """Main deployment function"""
    try:
        deployer = ContractDeployer()
        
        if deployer.deploy_all_contracts():
            deployer.verify_deployment()
            
            print("\n🎯 Next Steps:")
            print("1. Copy contract_addresses.env to your backend/.env file")
            print("2. Update frontend configuration with contract addresses")
            print("3. Test contract interactions using the backend API")
            print("4. Set up authorized certificate issuers")
            print("5. Configure payment arbiters for dispute resolution")
            
        else:
            print("\n❌ Deployment failed. Please check the errors above.")
            sys.exit(1)
            
    except KeyboardInterrupt:
        print("\n⚠️ Deployment cancelled by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n💥 Unexpected error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()