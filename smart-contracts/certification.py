#!/usr/bin/env python3
"""
AgriChain Certification Smart Contract
Handles organic certification issuance, verification, and revocation
Built with PyTeal for Algorand blockchain
"""

from pyteal import *
from typing import Dict, Any

class CertificationContract:
    """
    Smart contract for managing organic and sustainable farming certifications.
    Handles certificate issuance by authorized bodies, verification by consumers,
    and maintains an immutable record of all certifications.
    """
    
    # Global state keys
    TOTAL_CERTIFICATES = Bytes("total_certs")
    CONTRACT_ADMIN = Bytes("admin")
    
    # Certificate state keys (stored with cert_id prefix)
    CERT_FARMER = Bytes("farmer")
    CERT_TYPE = Bytes("type")
    CERT_ISSUER = Bytes("issuer")
    CERT_STATUS = Bytes("status")
    CERT_ISSUE_DATE = Bytes("issue_date")
    CERT_EXPIRY_DATE = Bytes("expiry_date")
    CERT_HASH = Bytes("hash")
    CERT_METADATA = Bytes("metadata")
    CERT_VERIFICATION_COUNT = Bytes("verifications")
    
    # Authorized issuer state (issuer_address -> authorized)
    ISSUER_AUTHORIZED = Bytes("authorized")
    ISSUER_NAME = Bytes("name")
    ISSUER_REPUTATION = Bytes("reputation")
    
    # Application call methods
    METHOD_ADD_ISSUER = Bytes("add_issuer")
    METHOD_REMOVE_ISSUER = Bytes("remove_issuer")
    METHOD_ISSUE_CERTIFICATE = Bytes("issue_certificate")
    METHOD_REVOKE_CERTIFICATE = Bytes("revoke_certificate")
    METHOD_VERIFY_CERTIFICATE = Bytes("verify_certificate")
    METHOD_UPDATE_REPUTATION = Bytes("update_reputation")
    
    # Certificate types
    TYPE_ORGANIC = Bytes("organic")
    TYPE_SUSTAINABLE = Bytes("sustainable")
    TYPE_FAIR_TRADE = Bytes("fair_trade")
    TYPE_NON_GMO = Bytes("non_gmo")
    TYPE_BIODYNAMIC = Bytes("biodynamic")
    
    # Certificate status values
    STATUS_ACTIVE = Bytes("active")
    STATUS_EXPIRED = Bytes("expired")
    STATUS_REVOKED = Bytes("revoked")
    STATUS_PENDING = Bytes("pending")

    def approval_program(self):
        """Main approval program for the certification contract"""
        
        # Handle application creation (initialization)
        on_create = Seq([
            App.globalPut(self.TOTAL_CERTIFICATES, Int(0)),
            App.globalPut(self.CONTRACT_ADMIN, Txn.sender()),
            Return(Int(1))
        ])
        
        # Add authorized certificate issuer (admin only)
        add_issuer = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            
            issuer_address := Txn.application_args[1],
            issuer_name := Txn.application_args[2],
            
            # Authorize issuer
            App.globalPut(Concat(issuer_address, self.ISSUER_AUTHORIZED), Int(1)),
            App.globalPut(Concat(issuer_address, self.ISSUER_NAME), issuer_name),
            App.globalPut(Concat(issuer_address, self.ISSUER_REPUTATION), Int(100)),  # Start with 100% reputation
            
            Log(Concat(Bytes("ISSUER_ADDED:"), issuer_address)),
            Return(Int(1))
        ])
        
        # Remove authorized certificate issuer (admin only)
        remove_issuer = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            
            issuer_address := Txn.application_args[1],
            
            # Remove authorization
            App.globalDel(Concat(issuer_address, self.ISSUER_AUTHORIZED)),
            App.globalDel(Concat(issuer_address, self.ISSUER_NAME)),
            App.globalDel(Concat(issuer_address, self.ISSUER_REPUTATION)),
            
            Log(Concat(Bytes("ISSUER_REMOVED:"), issuer_address)),
            Return(Int(1))
        ])
        
        # Issue a new certificate
        issue_certificate = Seq([
            Assert(Txn.application_args.length() >= Int(7)),
            
            # Verify sender is authorized issuer
            Assert(App.globalGet(Concat(Txn.sender(), self.ISSUER_AUTHORIZED)) == Int(1)),
            
            # Generate unique certificate ID
            cert_id := App.globalGet(self.TOTAL_CERTIFICATES),
            App.globalPut(self.TOTAL_CERTIFICATES, cert_id + Int(1)),
            
            farmer_address := Txn.application_args[1],
            cert_type := Txn.application_args[2],
            expiry_timestamp := Btoi(Txn.application_args[3]),
            cert_hash := Txn.application_args[4],
            metadata := Txn.application_args[5],
            
            # Validate certificate type
            Assert(Or(
                cert_type == self.TYPE_ORGANIC,
                cert_type == self.TYPE_SUSTAINABLE,
                cert_type == self.TYPE_FAIR_TRADE,
                cert_type == self.TYPE_NON_GMO,
                cert_type == self.TYPE_BIODYNAMIC
            )),
            
            # Validate expiry date is in the future
            Assert(expiry_timestamp > Global.latest_timestamp()),
            
            # Store certificate information
            App.globalPut(Concat(Itob(cert_id), self.CERT_FARMER), farmer_address),
            App.globalPut(Concat(Itob(cert_id), self.CERT_TYPE), cert_type),
            App.globalPut(Concat(Itob(cert_id), self.CERT_ISSUER), Txn.sender()),
            App.globalPut(Concat(Itob(cert_id), self.CERT_STATUS), self.STATUS_ACTIVE),
            App.globalPut(Concat(Itob(cert_id), self.CERT_ISSUE_DATE), Global.latest_timestamp()),
            App.globalPut(Concat(Itob(cert_id), self.CERT_EXPIRY_DATE), expiry_timestamp),
            App.globalPut(Concat(Itob(cert_id), self.CERT_HASH), cert_hash),
            App.globalPut(Concat(Itob(cert_id), self.CERT_METADATA), metadata),
            App.globalPut(Concat(Itob(cert_id), self.CERT_VERIFICATION_COUNT), Int(0)),
            
            Log(Concat(Bytes("CERTIFICATE_ISSUED:"), Itob(cert_id), Bytes(":"), cert_type)),
            Return(Int(1))
        ])
        
        # Revoke a certificate
        revoke_certificate = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            cert_id := Btoi(Txn.application_args[1]),
            issuer := App.globalGet(Concat(Itob(cert_id), self.CERT_ISSUER)),
            
            # Verify sender is original issuer or admin
            Assert(Or(
                Txn.sender() == issuer,
                Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)
            )),
            
            # Verify certificate exists and is active
            current_status := App.globalGet(Concat(Itob(cert_id), self.CERT_STATUS)),
            Assert(current_status == self.STATUS_ACTIVE),
            
            # Revoke certificate
            App.globalPut(Concat(Itob(cert_id), self.CERT_STATUS), self.STATUS_REVOKED),
            
            Log(Concat(Bytes("CERTIFICATE_REVOKED:"), Itob(cert_id))),
            Return(Int(1))
        ])
        
        # Verify a certificate (anyone can call this)
        verify_certificate = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            cert_id := Btoi(Txn.application_args[1]),
            
            # Check if certificate exists
            farmer := App.globalGet(Concat(Itob(cert_id), self.CERT_FARMER)),
            Assert(farmer != Bytes("")),
            
            current_status := App.globalGet(Concat(Itob(cert_id), self.CERT_STATUS)),
            expiry_date := App.globalGet(Concat(Itob(cert_id), self.CERT_EXPIRY_DATE)),
            
            # Update status if expired
            If(And(
                current_status == self.STATUS_ACTIVE,
                Global.latest_timestamp() > expiry_date
            )).Then(
                App.globalPut(Concat(Itob(cert_id), self.CERT_STATUS), self.STATUS_EXPIRED)
            ),
            
            # Increment verification counter
            verification_count := App.globalGet(Concat(Itob(cert_id), self.CERT_VERIFICATION_COUNT)),
            App.globalPut(Concat(Itob(cert_id), self.CERT_VERIFICATION_COUNT), verification_count + Int(1)),
            
            Log(Concat(Bytes("CERTIFICATE_VERIFIED:"), Itob(cert_id))),
            Return(Int(1))
        ])
        
        # Update issuer reputation (admin only)
        update_reputation = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            
            issuer_address := Txn.application_args[1],
            new_reputation := Btoi(Txn.application_args[2]),
            
            # Verify issuer is authorized
            Assert(App.globalGet(Concat(issuer_address, self.ISSUER_AUTHORIZED)) == Int(1)),
            
            # Validate reputation score (0-100)
            Assert(And(new_reputation >= Int(0), new_reputation <= Int(100))),
            
            # Update reputation
            App.globalPut(Concat(issuer_address, self.ISSUER_REPUTATION), new_reputation),
            
            Log(Concat(Bytes("REPUTATION_UPDATED:"), issuer_address, Bytes(":"), Itob(new_reputation))),
            Return(Int(1))
        ])
        
        # Check certificate validity (read-only operation)
        check_validity = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            cert_id := Btoi(Txn.application_args[1]),
            
            # Get certificate details
            farmer := App.globalGet(Concat(Itob(cert_id), self.CERT_FARMER)),
            current_status := App.globalGet(Concat(Itob(cert_id), self.CERT_STATUS)),
            expiry_date := App.globalGet(Concat(Itob(cert_id), self.CERT_EXPIRY_DATE)),
            issuer := App.globalGet(Concat(Itob(cert_id), self.CERT_ISSUER)),
            
            # Check if certificate is valid
            is_valid := And(
                farmer != Bytes(""),  # Certificate exists
                current_status == self.STATUS_ACTIVE,  # Not revoked
                Global.latest_timestamp() <= expiry_date,  # Not expired
                App.globalGet(Concat(issuer, self.ISSUER_AUTHORIZED)) == Int(1)  # Issuer still authorized
            ),
            
            Log(Concat(Bytes("VALIDITY_CHECK:"), Itob(cert_id), Bytes(":"), Itob(is_valid))),
            Return(Int(1))
        ])
        
        # Get certificate details for crop
        get_crop_certificates = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            farmer_address := Txn.application_args[1],
            
            # This would typically iterate through all certificates for a farmer
            # For simplicity, we'll log the request
            Log(Concat(Bytes("CERTIFICATES_REQUESTED:"), farmer_address)),
            Return(Int(1))
        ])
        
        # Main program logic
        program = Cond(
            [Txn.application_id() == Int(0), on_create],
            [Txn.on_completion() == OnCall.DeleteApplication, Return(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN))],
            [Txn.on_completion() == OnCall.UpdateApplication, Return(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN))],
            [Txn.on_completion() == OnCall.CloseOut, Return(Int(1))],
            [Txn.on_completion() == OnCall.OptIn, Return(Int(1))],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_ADD_ISSUER
            ), add_issuer],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_REMOVE_ISSUER
            ), remove_issuer],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_ISSUE_CERTIFICATE
            ), issue_certificate],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_REVOKE_CERTIFICATE
            ), revoke_certificate],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_VERIFY_CERTIFICATE
            ), verify_certificate],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_UPDATE_REPUTATION
            ), update_reputation],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == Bytes("check_validity")
            ), check_validity],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == Bytes("get_crop_certificates")
            ), get_crop_certificates]
        )
        
        return program

    def clear_state_program(self):
        """Clear state program - always allows clearing"""
        return Return(Int(1))

    def get_contract_schema(self):
        """Get the contract's state schema"""
        return {
            'globalInts': 75,      # Certificate IDs, timestamps, reputation scores
            'globalBytes': 200,    # Addresses, hashes, metadata
            'localInts': 0,        # No local state needed
            'localBytes': 0
        }

def compile_contract():
    """Compile the certification contract"""
    contract = CertificationContract()
    
    approval_program = compileTeal(contract.approval_program(), Mode.Application, version=8)
    clear_program = compileTeal(contract.clear_state_program(), Mode.Application, version=8)
    
    return {
        'approval_program': approval_program,
        'clear_program': clear_program,
        'schema': contract.get_contract_schema()
    }

if __name__ == "__main__":
    # Compile and save the contract
    compiled = compile_contract()
    
    # Save approval program
    with open('certification_approval.teal', 'w') as f:
        f.write(compiled['approval_program'])
    
    # Save clear program
    with open('certification_clear.teal', 'w') as f:
        f.write(compiled['clear_program'])
    
    print("✅ Certification contract compiled successfully!")
    print(f"Schema: {compiled['schema']}")