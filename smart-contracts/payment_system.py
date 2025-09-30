#!/usr/bin/env python3
"""
AgriChain Payment System Smart Contract
Handles automatic payments to farmers based on delivery confirmation
Built with PyTeal for Algorand blockchain
"""

from pyteal import *
from typing import Dict, Any

class PaymentContract:
    """
    Smart contract for handling automatic payments to farmers.
    Manages escrow payments, delivery confirmations, and dispute resolution.
    """
    
    # Global state keys
    TOTAL_PAYMENTS = Bytes("total_payments")
    CONTRACT_ADMIN = Bytes("admin")
    ARBITER = Bytes("arbiter")
    
    # Payment state keys (stored with payment_id prefix)
    PAYMENT_BUYER = Bytes("buyer")
    PAYMENT_FARMER = Bytes("farmer")
    PAYMENT_CROP_ID = Bytes("crop_id")
    PAYMENT_AMOUNT = Bytes("amount")
    PAYMENT_STATUS = Bytes("status")
    PAYMENT_TIMESTAMP = Bytes("timestamp")
    PAYMENT_DELIVERY_DATE = Bytes("delivery_date")
    PAYMENT_CONDITIONS = Bytes("conditions")
    PAYMENT_ESCROW_AMOUNT = Bytes("escrow_amount")
    PAYMENT_DISPUTE_REASON = Bytes("dispute_reason")
    
    # Application call methods
    METHOD_CREATE_PAYMENT = Bytes("create_payment")
    METHOD_FUND_ESCROW = Bytes("fund_escrow")
    METHOD_CONFIRM_DELIVERY = Bytes("confirm_delivery")
    METHOD_RELEASE_PAYMENT = Bytes("release_payment")
    METHOD_RAISE_DISPUTE = Bytes("raise_dispute")
    METHOD_RESOLVE_DISPUTE = Bytes("resolve_dispute")
    METHOD_REFUND_BUYER = Bytes("refund_buyer")
    
    # Payment status values
    STATUS_CREATED = Bytes("created")
    STATUS_FUNDED = Bytes("funded")
    STATUS_IN_TRANSIT = Bytes("in_transit")
    STATUS_DELIVERED = Bytes("delivered")
    STATUS_COMPLETED = Bytes("completed")
    STATUS_DISPUTED = Bytes("disputed")
    STATUS_RESOLVED = Bytes("resolved")
    STATUS_REFUNDED = Bytes("refunded")

    def approval_program(self):
        """Main approval program for the payment contract"""
        
        # Handle application creation (initialization)
        on_create = Seq([
            App.globalPut(self.TOTAL_PAYMENTS, Int(0)),
            App.globalPut(self.CONTRACT_ADMIN, Txn.sender()),
            Return(Int(1))
        ])
        
        # Set arbiter for dispute resolution (admin only)
        set_arbiter = Seq([
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            Assert(Txn.application_args.length() == Int(2)),
            App.globalPut(self.ARBITER, Txn.application_args[1]),
            Return(Int(1))
        ])
        
        # Create a new payment agreement
        create_payment = Seq([
            Assert(Txn.application_args.length() >= Int(6)),
            
            # Generate unique payment ID
            payment_id := App.globalGet(self.TOTAL_PAYMENTS),
            App.globalPut(self.TOTAL_PAYMENTS, payment_id + Int(1)),
            
            # Store payment information
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_BUYER), Txn.sender()),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_FARMER), Txn.application_args[1]),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_CROP_ID), Btoi(Txn.application_args[2])),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_AMOUNT), Btoi(Txn.application_args[3])),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_CREATED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_CONDITIONS), Txn.application_args[4]),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_ESCROW_AMOUNT), Int(0)),
            
            Log(Concat(Bytes("PAYMENT_CREATED:"), Itob(payment_id))),
            Return(Int(1))
        ])
        
        # Fund escrow (payment transaction must be in group)
        fund_escrow = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            Assert(Global.group_size() >= Int(2)),
            
            payment_id := Btoi(Txn.application_args[1]),
            buyer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_BUYER)),
            amount := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_AMOUNT)),
            
            # Verify sender is the buyer
            Assert(Txn.sender() == buyer),
            
            # Verify payment status
            Assert(App.globalGet(Concat(Itob(payment_id), self.PAYMENT_STATUS)) == self.STATUS_CREATED),
            
            # Verify payment transaction in group
            payment_txn := Gtxn[0],
            Assert(payment_txn.type_enum() == TxnType.Payment),
            Assert(payment_txn.sender() == buyer),
            Assert(payment_txn.receiver() == Global.current_application_address()),
            Assert(payment_txn.amount() >= amount),
            
            # Update status and escrow amount
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_FUNDED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_ESCROW_AMOUNT), payment_txn.amount()),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("ESCROW_FUNDED:"), Itob(payment_id))),
            Return(Int(1))
        ])
        
        # Confirm delivery (both buyer and farmer must confirm)
        confirm_delivery = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            payment_id := Btoi(Txn.application_args[1]),
            buyer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_BUYER)),
            farmer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_FARMER)),
            
            # Verify sender is buyer or farmer
            Assert(Or(Txn.sender() == buyer, Txn.sender() == farmer)),
            
            # Verify payment is funded
            Assert(App.globalGet(Concat(Itob(payment_id), self.PAYMENT_STATUS)) == self.STATUS_FUNDED),
            
            # Update status
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_DELIVERED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_DELIVERY_DATE), Global.latest_timestamp()),
            
            Log(Concat(Bytes("DELIVERY_CONFIRMED:"), Itob(payment_id))),
            Return(Int(1))
        ])
        
        # Release payment to farmer (automatic after delivery confirmation)
        release_payment = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            payment_id := Btoi(Txn.application_args[1]),
            farmer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_FARMER)),
            escrow_amount := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_ESCROW_AMOUNT)),
            
            # Verify payment is delivered
            Assert(App.globalGet(Concat(Itob(payment_id), self.PAYMENT_STATUS)) == self.STATUS_DELIVERED),
            
            # Verify sufficient balance
            Assert(Balance(Global.current_application_address()) >= escrow_amount),
            
            # Transfer payment to farmer
            InnerTxnBuilder.Begin(),
            InnerTxnBuilder.SetFields({
                TxnField.type_enum: TxnType.Payment,
                TxnField.receiver: farmer,
                TxnField.amount: escrow_amount - Int(1000),  # Keep min balance
                TxnField.fee: Int(1000)
            }),
            InnerTxnBuilder.Submit(),
            
            # Update status
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_COMPLETED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("PAYMENT_RELEASED:"), Itob(payment_id))),
            Return(Int(1))
        ])
        
        # Raise dispute
        raise_dispute = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            
            payment_id := Btoi(Txn.application_args[1]),
            dispute_reason := Txn.application_args[2],
            buyer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_BUYER)),
            farmer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_FARMER)),
            
            # Verify sender is buyer or farmer
            Assert(Or(Txn.sender() == buyer, Txn.sender() == farmer)),
            
            # Verify payment is not already completed
            current_status := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_STATUS)),
            Assert(And(
                current_status != self.STATUS_COMPLETED,
                current_status != self.STATUS_REFUNDED
            )),
            
            # Update status and add dispute reason
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_DISPUTED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_DISPUTE_REASON), dispute_reason),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("DISPUTE_RAISED:"), Itob(payment_id))),
            Return(Int(1))
        ])
        
        # Resolve dispute (arbiter only)
        resolve_dispute = Seq([
            Assert(Txn.application_args.length() >= Int(3)),
            
            payment_id := Btoi(Txn.application_args[1]),
            resolution := Txn.application_args[2],  # "farmer" or "buyer"
            
            # Verify sender is arbiter
            Assert(Txn.sender() == App.globalGet(self.ARBITER)),
            
            # Verify payment is disputed
            Assert(App.globalGet(Concat(Itob(payment_id), self.PAYMENT_STATUS)) == self.STATUS_DISPUTED),
            
            buyer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_BUYER)),
            farmer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_FARMER)),
            escrow_amount := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_ESCROW_AMOUNT)),
            
            If(resolution == Bytes("farmer")).Then(Seq([
                # Release payment to farmer
                InnerTxnBuilder.Begin(),
                InnerTxnBuilder.SetFields({
                    TxnField.type_enum: TxnType.Payment,
                    TxnField.receiver: farmer,
                    TxnField.amount: escrow_amount - Int(1000),
                    TxnField.fee: Int(1000)
                }),
                InnerTxnBuilder.Submit(),
                
                App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_COMPLETED)
            ])).ElseIf(resolution == Bytes("buyer")).Then(Seq([
                # Refund to buyer
                InnerTxnBuilder.Begin(),
                InnerTxnBuilder.SetFields({
                    TxnField.type_enum: TxnType.Payment,
                    TxnField.receiver: buyer,
                    TxnField.amount: escrow_amount - Int(1000),
                    TxnField.fee: Int(1000)
                }),
                InnerTxnBuilder.Submit(),
                
                App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_REFUNDED)
            ])),
            
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("DISPUTE_RESOLVED:"), Itob(payment_id), Bytes(":"), resolution)),
            Return(Int(1))
        ])
        
        # Emergency refund (admin only)
        refund_buyer = Seq([
            Assert(Txn.application_args.length() >= Int(2)),
            
            payment_id := Btoi(Txn.application_args[1]),
            
            # Verify sender is admin
            Assert(Txn.sender() == App.globalGet(self.CONTRACT_ADMIN)),
            
            buyer := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_BUYER)),
            escrow_amount := App.globalGet(Concat(Itob(payment_id), self.PAYMENT_ESCROW_AMOUNT)),
            
            # Refund to buyer
            InnerTxnBuilder.Begin(),
            InnerTxnBuilder.SetFields({
                TxnField.type_enum: TxnType.Payment,
                TxnField.receiver: buyer,
                TxnField.amount: escrow_amount - Int(1000),
                TxnField.fee: Int(1000)
            }),
            InnerTxnBuilder.Submit(),
            
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_STATUS), self.STATUS_REFUNDED),
            App.globalPut(Concat(Itob(payment_id), self.PAYMENT_TIMESTAMP), Global.latest_timestamp()),
            
            Log(Concat(Bytes("EMERGENCY_REFUND:"), Itob(payment_id))),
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
                Txn.application_args[0] == Bytes("set_arbiter")
            ), set_arbiter],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_CREATE_PAYMENT
            ), create_payment],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_FUND_ESCROW
            ), fund_escrow],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_CONFIRM_DELIVERY
            ), confirm_delivery],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_RELEASE_PAYMENT
            ), release_payment],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_RAISE_DISPUTE
            ), raise_dispute],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_RESOLVE_DISPUTE
            ), resolve_dispute],
            [And(
                Txn.on_completion() == OnCall.NoOp,
                Txn.application_args[0] == self.METHOD_REFUND_BUYER
            ), refund_buyer]
        )
        
        return program

    def clear_state_program(self):
        """Clear state program - always allows clearing"""
        return Return(Int(1))

    def get_contract_schema(self):
        """Get the contract's state schema"""
        return {
            'globalInts': 100,     # Payment amounts, IDs, timestamps
            'globalBytes': 150,    # Addresses, conditions, reasons
            'localInts': 0,        # No local state needed
            'localBytes': 0
        }

def compile_contract():
    """Compile the payment contract"""
    contract = PaymentContract()
    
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
    with open('payment_system_approval.teal', 'w') as f:
        f.write(compiled['approval_program'])
    
    # Save clear program
    with open('payment_system_clear.teal', 'w') as f:
        f.write(compiled['clear_program'])
    
    print("✅ Payment system contract compiled successfully!")
    print(f"Schema: {compiled['schema']}")