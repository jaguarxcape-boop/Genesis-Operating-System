import os
import sys
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")
django.setup()

from portal.services.ai_service import AIService
import requests

def test_failover():
    config = AIService.get_provider_config()
    print("Config:", {k: v for k, v in config.items() if 'key' not in k or not v})
    providers = AIService._provider_order(config)
    print("Providers ordered:", providers)

    # Let's monkeypatch gemini request to raise 429
    def mock_gemini(*args, **kwargs):
        raise requests.exceptions.HTTPError("429 Too Many Requests")
    
    AIService._gemini_request = mock_gemini

    def mock_nvidia(*args, **kwargs):
        return '{"student_id": "123", "score": 95}'

    AIService._nvidia_request = mock_nvidia

    print("Testing generate_chat_json...")
    res, err, prov = AIService.generate_chat_json("hello", "sys")
    print("Result:", res, "Error:", err, "Provider:", prov)

if __name__ == "__main__":
    test_failover()

