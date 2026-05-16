import time

import httpx
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .auth import get_current_user
from .config import settings

app = FastAPI(title="api_server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE_TTL = 60  # seconds
_cache: dict = {}


@app.get("/health")
async def health():
    return {"status": "ok", "service": "api_server"}


@app.get("/api/asset/{symbol}")
async def get_asset(symbol: str, user: dict = Depends(get_current_user)):
    sym = symbol.upper()
    now = time.time()

    if sym in _cache:
        data, fetched_at = _cache[sym]
        if now - fetched_at < CACHE_TTL:
            return data

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            resp = await client.get(f"{settings.pricing_engine_url}/market/{sym}")
            resp.raise_for_status()
            data = resp.json()
            _cache[sym] = (data, now)
            return data
        except httpx.HTTPStatusError as exc:
            raise HTTPException(status_code=exc.response.status_code, detail=str(exc))
        except httpx.RequestError as exc:
            raise HTTPException(status_code=503, detail=f"market-data unavailable: {exc}")
