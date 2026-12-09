"""The findings rewrite. Talks to Ollama, or to any OpenAI-style API when the backend URL contains
/v1 or an API key is set. Raises ConnectionError / RuntimeError with sentences the UI can show."""
import httpx

SYSTEM = (
    "You are a careful data analyst writing for a research audience. "
    "You will be given findings that were already computed from a dataset. "
    "Rewrite them as one short paragraph of plain prose. "
    "Use only the numbers and relationships given. Invent nothing. "
    "Do not claim causation: these are associations. "
    "Do not add caveats that were not provided. Keep it under 120 words."
)


async def write(prompt, model, backend, api_key="", timeout=120.0):
    openai = "/v1" in backend or bool(api_key)
    async with httpx.AsyncClient(timeout=timeout) as client:
        try:
            if openai:
                url = backend if backend.endswith("/chat/completions") else backend.rstrip("/") + "/chat/completions"
                r = await client.post(url, headers={"Authorization": f"Bearer {api_key}"} if api_key else {},
                                      json={"model": model, "temperature": 0.2, "stream": False,
                                            "messages": [{"role": "system", "content": SYSTEM},
                                                         {"role": "user", "content": prompt}]})
                r.raise_for_status()
                return r.json()["choices"][0]["message"]["content"]
            r = await client.post(backend + "/api/generate",
                                  json={"model": model, "system": SYSTEM, "prompt": prompt,
                                        "stream": False, "options": {"temperature": 0.2}})
            r.raise_for_status()
            return r.json().get("response", "")
        except httpx.ConnectError:
            raise ConnectionError(f"Could not reach the model backend at {backend}. Is it running?")
        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"The backend replied {e.response.status_code}: {e.response.text[:200]}")
