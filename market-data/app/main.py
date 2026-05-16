import time
from datetime import datetime, timezone

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from tenacity import retry, stop_after_attempt, wait_exponential

app = FastAPI(title="market-data")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SYMBOL_MAP = {
    "BTC": "bitcoin",
    "ETH": "ethereum",
    "SOL": "solana",
    "DOGE": "dogecoin",
    "ADA": "cardano",
}

CACHE_TTL = 60  # seconds
_cache: dict = {}


class AssetSnapshot(BaseModel):
    symbol: str
    name: str
    price_usd: float
    change_24h_pct: float
    market_cap_usd: float | None
    source: str
    last_updated: str


@retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=4))
async def fetch_from_coingecko(coingecko_id: str) -> dict:
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(
            "https://api.coingecko.com/api/v3/simple/price",
            params={
                "ids": coingecko_id,
                "vs_currencies": "usd",
                "include_24hr_change": "true",
                "include_market_cap": "true",
            },
        )
        resp.raise_for_status()
        return resp.json()


@app.get("/health")
async def health():
    return {"status": "ok", "service": "market-data"}


@app.get("/market/{symbol}", response_model=AssetSnapshot)
async def get_snapshot(symbol: str):
    coingecko_id = SYMBOL_MAP.get(symbol.upper(), symbol.lower())
    now = time.time()

    if coingecko_id in _cache:
        snapshot, fetched_at = _cache[coingecko_id]
        if now - fetched_at < CACHE_TTL:
            return snapshot

    raw = await fetch_from_coingecko(coingecko_id)
    if not raw or coingecko_id not in raw:
        raise HTTPException(status_code=404, detail=f"Symbol '{symbol}' not found on CoinGecko")

    coin = raw[coingecko_id]
    snapshot = AssetSnapshot(
        symbol=symbol.upper(),
        name=symbol.capitalize(),
        price_usd=coin.get("usd", 0.0),
        change_24h_pct=coin.get("usd_24h_change", 0.0),
        market_cap_usd=coin.get("usd_market_cap"),
        source="coingecko",
        last_updated=datetime.now(timezone.utc).isoformat(),
    )
    _cache[coingecko_id] = (snapshot, now)
    return snapshot
