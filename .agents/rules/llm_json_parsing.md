---
name: robust-llm-json
description: Enforces robust JSON extraction when calling external LLM APIs (especially Nvidia/Llama).
---

# LLM JSON Parsing Rule

When implementing or modifying functions that parse JSON responses from external LLMs (such as Nvidia NIM, OpenAI, or Anthropic), **never assume the model will return strictly valid JSON**, even if instructed to do so in the prompt.

Models (especially open-weight models like Llama) frequently prepend or append conversational padding (e.g., "Here is your data:").

**Requirements:**
1. Always implement robust regex-based extraction as a fallback.
2. Search for markdown code blocks (````json ... ````) anywhere in the text.
3. If no markdown blocks exist, search for the outermost JSON array (`[...]`) or object (`{...}`).
4. Never rely solely on `json.loads(text.strip())`.

