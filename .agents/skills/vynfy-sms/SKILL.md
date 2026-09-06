---
name: vynfy-sms
description: >-
  Comprehensive integration guide and technical API specification for the Vynfy SMS, OTP, Voice,
  and Webhook communication platform in Ghana. Use when implementing SMS dispatchers, OTP authentication,
  delivery tracking, or balance checks with Vynfy (https://sms.vynfy.com).
---

# Vynfy Communication Infrastructure Guide

## 1. Overview & Connection Details
- **Base URL**: `https://sms.vynfy.com`
- **Authentication**: `X-API-Key: <YOUR_API_KEY>` (in HTTP request headers)
- **Content-Type**: `application/json`
- **Accepted Ghanaian Phone Formats**:
  - `233XXXXXXXXX` (e.g. `233552148347`)
  - `+233XXXXXXXXX` (e.g. `+233552148347`)
  - `0XXXXXXXXX` (e.g. `0552148347`)

---

## 2. Core Endpoints & Payloads

### A. Send SMS (Single or Bulk)
- **Endpoint**: `POST /api/v1/send`
- **Headers**:
  ```http
  X-API-Key: your-api-key-here
  Content-Type: application/json
  ```
- **Request Body**:
  ```json
  {
    "sender": "GenesisOS",
    "recipients": ["233552148347", "0247204741"],
    "message": "Dear Guardian, terminal reports are now ready for review.",
    "metadata": {
      "school_id": "AIS",
      "dispatch_id": "ann-102"
    }
  }
  ```
  - `sender`: Max 11 characters (approved Sender ID).
  - `recipients`: String or array of strings (max 650 characters per message).
  - `metadata`: Optional JSON key-value pairs for tracking.

- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "recipients_count": 2,
      "status": "queued",
      "task_id": "6f461b5a-7d35-4d55-97b0-00e420bf563b"
    },
    "balance": {
      "deducted": 2,
      "remaining": 1357
    }
  }
  ```

### B. Sandbox Testing Mode
- **Endpoint**: `POST /smssandbox/v1/send`
- Uses exact same payload structure as `/api/v1/send`, but messages are simulated (not billed, not delivered to carriers).

### C. Check SMS Balance
- **Endpoint**: `GET /api/v1/check/balance`
- **Headers**: `X-API-Key: your-api-key-here`
- **Response**:
  ```json
  {
    "success": true,
    "balance": 1357.00
  }
  ```

### D. Check Task / Message Delivery Status
- **Endpoint**: `GET /api/v1/status/<task_id>`
- **Headers**: `X-API-Key: your-api-key-here`

### E. OTP Authentication Engine
1. **Generate & Dispatch OTP**:
   - **Endpoint**: `POST /otp/generate`
   - **Body**:
     ```json
     {
       "number": "233552148347",
       "sender_id": "GenesisOS",
       "message": "Your verification code is %otp_code%. Valid for 5 minutes.",
       "otp_type": "numeric",
       "length": 6,
       "expiry": 5,
       "medium": "sms"
     }
     ```
   - *Note*: `%otp_code%` placeholder is required. USSD code fallback (`*928*01#`) is supported.
2. **Verify OTP**:
   - **Endpoint**: `POST /otp/verify`
   - **Body**:
     ```json
     {
       "number": "233552148347",
       "code": "123456"
     }
     ```
   - Max 3 attempts allowed.

### F. Webhook Callbacks & Delivery Receipts
- **Events**: `sent`, `delivered`, `failed`, `expired`
- **Signature Header**: `X-Webhook-Signature` (HMAC-SHA256 of payload body using configured secret)
- **Python Verification**:
  ```python
  import hmac, hashlib, json

  def verify_vynfy_webhook(payload_bytes, signature_header, secret):
      expected = hmac.new(secret.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
      return hmac.compare_digest(signature_header, expected)
  ```

---

## 3. Genesis OS Dispatcher Implementation Pattern
To integrate with Genesis OS (`accounts/otp_dispatchers.py` and `communications/services.py`):

```python
import requests
import logging
from django.conf import settings
from accounts.otp_dispatchers import BaseOTPDispatcher

logger = logging.getLogger('django')

class VynfySMSDispatcher(BaseOTPDispatcher):
    BASE_URL = "https://sms.vynfy.com"

    def __init__(self, api_key=None, sender_id=None):
        self.api_key = api_key or getattr(settings, 'VYNFY_API_KEY', '')
        self.sender_id = (sender_id or getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOS'))[:11]

    def send(self, phone_number, code, user=None):
        message = f"[Genesis OS] Your verification code is {code}. Valid for 5 minutes."
        return self.send_message(phone_number, message)

    def send_message(self, phone_number, message, sender_id=None, metadata=None):
        if getattr(settings, 'MOCK_SMS', False):
            logger.info(f"[MOCK VYNFY SMS] To: {phone_number} | Message: {message}")
            return "mock-task-id-12345"

        url = f"{self.BASE_URL}/api/v1/send"
        headers = {
            "X-API-Key": self.api_key,
            "Content-Type": "application/json"
        }
        
        # Ensure recipient is in list format
        recipients = [phone_number] if isinstance(phone_number, str) else phone_number
        payload = {
            "sender": sender_id or self.sender_id,
            "recipients": recipients,
            "message": message,
        }
        if metadata:
            payload["metadata"] = metadata

        response = requests.post(url, json=payload, headers=headers, timeout=10)
        data = response.json()

        if response.status_code == 200 and data.get("success"):
            return data.get("data", {}).get("task_id")
        
        error_msg = data.get("message") or response.text
        raise Exception(f"Vynfy SMS Error: {error_msg}")
