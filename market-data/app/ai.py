import logging

import httpx

from .config import settings

logger = logging.getLogger(__name__)

DEFAULT_MODELS = {
    "openai": "gpt-4o-mini",
    "anthropic": "claude-haiku-4-5-20251001",
}

SYSTEM_PROMPT = (
    "You are a cryptocurrency market analyst. Given market data for a crypto asset, "
    "provide a 2-3 sentence outlook. Classify your sentiment as bullish, bearish, or neutral. "
    "Be concise and data-driven. Do not give financial advice."
)


def _build_user_prompt(snapshot: dict) -> str:
    return (
        f"Asset: {snapshot['name']} ({snapshot['symbol']})\n"
        f"Price: ${snapshot['price_usd']:,.2f}\n"
        f"24h Change: {snapshot['change_24h_pct']:+.2f}%\n"
        f"Market Cap: ${snapshot.get('market_cap_usd') or 0:,.0f}\n\n"
        "Provide your sentiment (bullish/bearish/neutral) and a 2-3 sentence outlook."
    )


async def _call_openai(prompt: str, model: str) -> str:
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.ai_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                "max_tokens": 200,
                "temperature": 0.7,
            },
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]


async def _call_anthropic(prompt: str, model: str) -> str:
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": settings.ai_api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": 200,
                "system": SYSTEM_PROMPT,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
        resp.raise_for_status()
        return resp.json()["content"][0]["text"]


def _parse_sentiment(text: str) -> str:
    lower = text.lower()
    for s in ("bullish", "bearish", "neutral"):
        if s in lower:
            return s
    return "neutral"


async def generate_summary(snapshot: dict) -> dict:
    model = settings.ai_model or DEFAULT_MODELS.get(settings.ai_provider, "")
    prompt = _build_user_prompt(snapshot)

    if settings.ai_provider == "openai":
        text = await _call_openai(prompt, model)
    elif settings.ai_provider == "anthropic":
        text = await _call_anthropic(prompt, model)
    else:
        raise ValueError("AI provider not configured")

    sentiment = _parse_sentiment(text)
    return {
        "sentiment": sentiment,
        "ai_summary": text.strip(),
        "ai_disclaimer": "AI-generated summary — not financial advice.",
    }
