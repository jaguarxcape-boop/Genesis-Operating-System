import re
import json

def _parse_json(text):
    if not isinstance(text, str):
        return None
    text = text.strip()
    
    # Try direct parse
    if text.startswith('```'):
        text = re.sub(r'^```(?:json)?\s*', '', text)
        text = re.sub(r'\s*```$', '', text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
        
    # Try finding markdown blocks anywhere
    match = re.search(r'```(?:json)?\s*(.*?)\s*```', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(1))
        except json.JSONDecodeError:
            pass
            
    # Try finding the outermost array or object
    match = re.search(r'(\[.*\]|\{.*\})', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(1))
        except json.JSONDecodeError:
            pass
            
    return None

test_cases = [
    "Here is the JSON:\n```json\n[{\"id\": 1}]\n```",
    "```\n[{\"id\": 1}]\n```",
    "[{\"id\": 1}]",
    "Sure! Here is the data: [{\"id\": 1}] Hope this helps!"
]

for tc in test_cases:
    print(f"Parsing: {tc[:20]}... -> {_parse_json(tc)}")

