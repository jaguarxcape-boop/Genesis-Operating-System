import requests
import math
from decimal import Decimal
from django.conf import settings

class PaystackService:
    """
    Platform-level Paystack Integration Service.
    Uses global platform keys for all institutional transactions.
    """
    BASE_URL = "https://api.paystack.co"

    def __init__(self, secret_key=None):
        self.secret_key = secret_key or settings.PAYSTACK_SECRET_KEY
        self.headers = {
            "Authorization": f"Bearer {self.secret_key}",
            "Content-Type": "application/json"
        }

    @staticmethod
    def calculate_fee(amount):
        """
        Calculates the incremental platform service fee.
        Logic: GH₵ 0.60 for every GH₵ 50 block.
        Example: 10 -> 0.60, 60 -> 1.20, 110 -> 1.80
        """
        amount_float = float(amount)
        if amount_float <= 0:
            return Decimal('0.00')
        
        # math.ceil(10 / 50) = 1 -> 0.60
        # math.ceil(60 / 50) = 2 -> 1.20
        blocks = math.ceil(amount_float / 50.0)
        fee = Decimal(str(blocks * 0.60))
        return fee

    def initialize_transaction(self, email, amount, metadata=None, reference=None):
        """
        Initializes a transaction on Paystack.
        Returns the authorization URL and reference.
        """
        fee = self.calculate_fee(amount)
        total_amount_ghs = amount + fee
        # Paystack expects amount in Kobo/Pesewas (integer)
        amount_in_pesewas = int(total_amount_ghs * 100)

        url = f"{self.BASE_URL}/transaction/initialize"
        
        metadata = metadata or {}
        metadata.update({
            "platform_fee": float(fee),
            "base_amount": float(amount),
            "currency": "GHS"
        })

        payload = {
            "email": email,
            "amount": amount_in_pesewas,
            "currency": "GHS",
            "metadata": metadata,
            "channels": ["card", "mobile_money"]
        }
        if reference:
            payload["reference"] = reference

        response = requests.post(url, headers=self.headers, json=payload)
        return response.json()

    def verify_transaction(self, reference):
        """
        Confirms the status of a transaction with Paystack.
        """
        url = f"{self.BASE_URL}/transaction/verify/{reference}"
        response = requests.get(url, headers=self.headers)
        return response.json()
