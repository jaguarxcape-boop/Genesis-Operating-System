import os
import sys

# Fake the environ so we can test without django overhead
os.environ['AI_PROVIDER'] = 'auto'
os.environ['GEMINI_API_KEY'] = 'fake_gemini'
os.environ['NVIDIA_API_KEY'] = 'fake_nvidia'

# we don't need django for this, ai_service is pretty isolated except for logging
import logging
logging.basicConfig(level=logging.INFO)

# We need to mock requests
import requests
import json

class MockResponse:
    def __init__(self, json_data, status_code, text=""):
        self.json_data = json_data
        self.status_code = status_code
        self.text = text
    def json(self):
        return self.json_data
    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.exceptions.HTTPError(f"{self.status_code} Client Error")

def mock_post(url, *args, **kwargs):
    if "generativelanguage" in url:
        return MockResponse(None, 429, "Too Many Requests")
    elif "nvidia" in url:
        return MockResponse(None, 400, "Bad Request")

requests.post = mock_post

# Now import AIService
sys.path.insert(0, os.path.abspath('c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal'))
from portal.services.ai_service import AIService

res, err, prov = AIService.generate_chat_json("hello", "sys")
print("Result:", res)
print("Error:", err)
print("Provider:", prov)

