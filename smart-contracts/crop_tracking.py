#!/usr/bin/env python3
"""
AgriChain Crop Tracking Smart Contract
Handles crop registration, ownership tracking, and supply chain management
Built with PyTeal for Algorand blockchain
"""

from pyteal import *
from typing import Dict, Any

class CropTrackingContract:
    """
    Smart contract for tracking crops through the agricultural supply chain.
    Manages crop registration, status updates, ownership transfers, and quality verification.
    """
    
    # Global state keys
    TOTAL_CROPS = Bytes("total_crops")
    CONTRACT_ADMIN = Bytes("admin")
    CERTIFICATION_AUTHORITY = Bytes("cert_auth")
    
    # Crop state keys (stored with crop_id prefix)
    CROP_FARMER = Bytes("farmer")
    CROP_TYPE = Bytes("type")
    CROP_QUANTITY = Bytes("quantity")
    CROP_STATUS = Bytes("status")
    CROP_LOCATION = Bytes("location")
    CROP_TIMESTAMP = Bytes("timestamp")
    CROP_OWNER = Bytes("owner")
    CROP_PRICE = Bytes("price")
    CROP_ORGANIC = Bytes("organic")
    CROP_CERTIFICATION = Bytes("certification")
    
    # Application call methods
    METHOD_REGISTER_CROP = Bytes("register_crop")
    METHOD_UPDATE_STATUS = Bytes("update_status")
    METHOD_TRANSFER_OWNERSHIP = Bytes("transfer_ownership")
    METHOD_SET_PRICE = Bytes("set_price")
    METHOD_ADD_CERTIFICATION = Bytes("add_certification")
    METHOD_UPDATE_LOCATION = Bytes("update_location")
    
    # Crop status values
    STATUS_PLANTED = Bytes("planted")
    STATUS_GROWING = Bytes("growing")
    STATUS_HARVESTED = Bytes("harvested")
    STATUS_PROCESSED = Bytes("processed")
    STATUS_SHIPPED = Bytes("shipped")
    STATUS_DELIVERED = Bytes("delivered")
    STATUS_SOLD = Bytes("sold")

    def approval_program(self):
        """Main approval program for the crop tracking contract"""
        
        # Handle application creation (initialization)
        on_create = Seq([
            App.globalPut(self.TOTAL_CROPS, Int(0)),
            App.globalPut(self.CONTRACT_ADMIN, Txn.sender()),
            Return(Int(1))
        ])
        
        # Set certification authority (admin only)
        set_cert_authority = Seq([
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            Assert(Txn.application_args.length() == Int(2)),
            App.globalPut(self.CERTIFICATION_AUTHORITY, Txn.application_args[1]),
            Return(Int(1))
        ])
        
        # Register a new crop
        register_crop = Seq([
            # Validate input parameters
            Assert(Txn.application_args.length() >= Int(6)),
            
            # Generate unique crop ID
            crop_id := App.globalGet(self.TOTAL_CROPS),
            App.globalPut(self.TOTAL_CROPS, crop_id + Int(1)),
            
            # Store crop information
            App.globalPut(Concat(Itob(crop_id), self.CROP_FARMER), Txn.sender()),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TYPE), Txn.application_args[1]),
            App.globalPut(Concat(Itob(crop_id), self.CROP_QUANTITY), Btoi(Txn.application_args[2])),
            App.globalPut(Concat(Itob(crop_id), self.CROP_STATUS), self.STATUS_PLANTED),
            App.globalPut(Concat(Itob(crop_id), self.CROP_LOCATION), Txn.application_args[3]),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            App.globalPut(Concat(Itob(crop_id), self.CROP_OWNER), Txn.sender()),
            App.globalPut(Concat(Itob(crop_id), self.CROP_ORGANIC), Btoi(Txn.application_args[4])),
            
            # Log crop registration event
            Log(Concat(Bytes("CROP_REGISTERED:"), Itob(crop_id))),
            Return(Int(1))
        ])
        
        # Update crop status
        update_status = Seq([
            Assert(Txn.application_args.length() >= Int(4)),
            
            crop_id := Btoi(Txn.application_args[1]),
            current_owner := App.globalGet(Concat(Itob(crop_id), self.CROP_OWNER)),
            
            # Verify sender is the current owner or farmer
            Assert(Or(
                Txn.sender() == current_owner,
                Txn.sender() == App.globalGet(Concat(Itob(crop_id), self.CROP_FARMER))
            )),
            
            # Update status and timestamp
            App.globalPut(Concat(Itob(crop_id), self.CROP_STATUS), Txn.application_args[2]),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            
            # Update location if provided
            If(Txn.application_args.length() >= Int(4)).Then(
                App.globalPut(Concat(Itob(crop_id), self.CROP_LOCATION), Txn.application_args[3])
            ),
            
            Log(Concat(Bytes("STATUS_UPDATED:"), Itob(crop_id), Bytes(":"), Txn.application_args[2])),
            Return(Int(1))
        ])
        
        # Transfer crop ownership
        transfer_ownership = Seq([
            Assert(Txn.application_args.length() >= Int(4)),
            
            crop_id := Btoi(Txn.application_args[1]),
            new_owner := Txn.application_args[2],
            price := Btoi(Txn.application_args[3]),
            
            current_owner := App.globalGet(Concat(Itob(crop_id), self.CROP_OWNER)),
            
            # Verify sender is current owner
            Assert(Txn.sender() == current_owner),
            
            # Verify crop exists
            Assert(App.globalGet(Concat(Itob(crop_id), self.CROP_FARMER)) != Bytes("")),
            
            # Update ownership and price
            App.globalPut(Concat(Itob(crop_id), self.CROP_OWNER), new_owner),
            App.globalPut(Concat(Itob(crop_id), self.CROP_PRICE), price),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("OWNERSHIP_TRANSFERRED:"), Itob(crop_id), Bytes(":"), new_owner)),
            Return(Int(1))
        ])
        
        # Set crop price
        set_price = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            
            crop_id := Btoi(Txn.application_args[1]),
            price := Btoi(Txn.application_args[2]),
            
            current_owner := App.globalGet(Concat(Itob(crop_id), self.CROP_OWNER)),
            
            # Verify sender is current owner
            Assert(Txn.sender() == current_owner),
            
            # Update price
            App.globalPut(Concat(Itob(crop_id), self.CROP_PRICE), price),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("PRICE_SET:"), Itob(crop_id), Bytes(":"), Itob(price))),
            Return(Int(1))
        ])
        
        # Add organic certification
        add_certification = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            
            crop_id := Btoi(Txn.application_args[1]),
            certification_hash := Txn.application_args[2],
            
            # Verify sender is certification authority
            Assert(Txn.sender() == App.globalGet(self.CERTIFICATION_AUTHORITY)),
            
            # Add certification
            App.globalPut(Concat(Itob(crop_id), self.CROP_CERTIFICATION), certification_hash),
            App.globalPut(Concat(Itob(crop_id), self.CROP_ORGANIC), Int(1)),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("CERTIFICATION_ADDED:"), Itob(crop_id))),
            Return(Int(1))
        ])
        
        # Update location
        update_location = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            
            crop_id := Btoi(Txn.application_args[1]),
            new_location := Txn.application_args[2],
            
            current_owner := App.globalGet(Concat(Itob(crop_id), self.CROP_OWNER)),
            
            # Verify sender is current owner or farmer
            Assert(Or(
                Txn.sender() == current_owner,
                Txn.sender() == App.globalGet(Concat(Itob(crop_id), self.CROP_FARMER))
            )),
            
            # Update location
            App.globalPut(Concat(Itob(crop_id), self.CROP_LOCATION), new_location),
            App.globalPut(Concat(Itob(crop_id), self.CROP_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("LOCATION_UPDATED:"), Itob(crop_id))),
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
                Txn.application_args[0] == Bytes("set_cert_authority")
            ), set_cert_authority],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_REGISTER_CROP
            ), register_crop],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_UPDATE_STATUS
            ), update_status],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_TRANSFER_OWNERSHIP
            ), transfer_ownership],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_SET_PRICE
            ), set_price],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_ADD_CERTIFICATION
            ), add_certification],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_UPDATE_LOCATION
            ), update_location]
        )
        
        return program

    def clear_state_program(self):
        """Clear state program - always allows clearing"""
        return Return(Int(1))

    def get_contract_schema(self):
        """Get the contract's state schema"""
        return {
            'globalInts': 50,      # Total crops + various counters
            'globalBytes': 200,    # Crop data, addresses, strings
            'localInts': 0,        # No local state needed
            'localBytes': 0
        }

def compile_contract():
    """Compile the crop tracking contract"""
    contract = CropTrackingContract()
    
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
    with open('crop_tracking_approval.teal', 'w') as f:
        f.write(compiled['approval_program'])
    
    # Save clear program
    with open('crop_tracking_clear.teal', 'w') as f:
        f.write(compiled['clear_program'])
    
    print("✅ Crop tracking contract compiled successfully!")
    print(f"Schema: {compiled['schema']}")