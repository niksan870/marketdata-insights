import logging
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from tenacity import RetryError, retry, retry_if_exception, stop_after_attempt, wait_exponential

from .ai import generate_summary
from .config import settings
from .db import init_coins_db, resolve_coin, resolve_id, seed_from_coingecko, suggest as db_suggest

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_coins_db(settings.db_path)
    await seed_from_coingecko()
    yield


app = FastAPI(title="market-data", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE_TTL = 60  # seconds
_cache: dict = {}

NEGATIVE_CACHE_TTL = 300  # 5 min
_negative_cache: dict[str, float] = {}  # coingecko_id → failure timestamp


class AssetSnapshot(BaseModel):
    symbol: str
    name: str
    price_usd: float
    change_24h_pct: float = 0.0
    market_cap_usd: float | None
    source: str
    last_updated: str
    sentiment: str | None = None
    ai_summary: str | None = None
    ai_disclaimer: str | None = None


def _is_retryable(exc: BaseException) -> bool:
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code in (429, 500, 502, 503)
    return isinstance(exc, httpx.RequestError)


@retry(stop=stop_after_attempt(3), wait=wait_exponential(min=2, max=8),
       retry=retry_if_exception(_is_retryable))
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


@app.get("/suggest")
async def suggest(q: str = Query(min_length=2, max_length=50)):
    return db_suggest(q)


@app.get("/market/{symbol}", response_model=AssetSnapshot)
async def get_snapshot(symbol: str, id: str | None = Query(None), ai: bool = Query(False)):
    coin_info = resolve_coin(symbol, coingecko_id=id)
    coingecko_id = id or (coin_info["id"] if coin_info else None) or resolve_id(symbol) or symbol.lower()
    cache_key = (coingecko_id, ai)
    now = time.time()

    if cache_key in _cache:
        snapshot, fetched_at = _cache[cache_key]
        if now - fetched_at < CACHE_TTL:
            return snapshot

    if coingecko_id in _negative_cache:
        if now - _negative_cache[coingecko_id] < NEGATIVE_CACHE_TTL:
            raise HTTPException(status_code=404, detail=f"Symbol '{symbol}' not found on CoinGecko")
        del _negative_cache[coingecko_id]

    try:
        raw = await fetch_from_coingecko(coingecko_id)
    except RetryError:
        _negative_cache[coingecko_id] = time.time()
        raise HTTPException(status_code=502, detail="CoinGecko API unavailable — try again later")
    if not raw or coingecko_id not in raw:
        _negative_cache[coingecko_id] = time.time()
        raise HTTPException(status_code=404, detail=f"Symbol '{symbol}' not found on CoinGecko")

    coin = raw[coingecko_id]
    if not coin:
        _negative_cache[coingecko_id] = now
        raise HTTPException(status_code=404, detail=f"No data for '{symbol}'")

    snapshot = AssetSnapshot(
        symbol=symbol.upper(),
        name=coin_info["name"] if coin_info else symbol.upper(),
        price_usd=coin.get("usd") or 0.0,
        change_24h_pct=coin.get("usd_24h_change") or 0.0,
        market_cap_usd=coin.get("usd_market_cap"),
        source="coingecko",
        last_updated=datetime.now(timezone.utc).isoformat(),
    )

    if ai and settings.ai_provider != "none":
        try:
            ai_fields = await generate_summary(snapshot.model_dump())
            snapshot = snapshot.model_copy(update=ai_fields)
        except Exception as exc:
            logging.getLogger(__name__).warning("AI summary failed: %s", exc)

    _cache[cache_key] = (snapshot, now)
    return snapshot
