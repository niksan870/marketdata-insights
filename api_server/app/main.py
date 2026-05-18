import time
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .auth import get_current_user
from .config import settings
from .db import init_db
from .watchlist import router as watchlist_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="api_server", lifespan=lifespan)
app.include_router(watchlist_router)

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


@app.get("/api/suggest")
async def suggest(q: str, user: dict = Depends(get_current_user)):
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            resp = await client.get(
                f"{settings.pricing_engine_url}/suggest",
                params={"q": q},
            )
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as exc:
            raise HTTPException(status_code=exc.response.status_code, detail=str(exc))
        except httpx.RequestError as exc:
            raise HTTPException(status_code=503, detail=f"market-data unavailable: {exc}")


@app.get("/api/asset/{symbol}")
async def get_asset(symbol: str, id: str | None = Query(None), ai: bool = Query(False), user: dict = Depends(get_current_user)):
    sym = symbol.upper()
    cache_key = (id or sym, ai)
    now = time.time()

    if cache_key in _cache:
        data, fetched_at = _cache[cache_key]
        if now - fetched_at < CACHE_TTL:
            return data

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            params: dict = {}
            if id:
                params["id"] = id
            if ai:
                params["ai"] = "true"
            resp = await client.get(f"{settings.pricing_engine_url}/market/{sym}", params=params)
        except httpx.RequestError:
            raise HTTPException(status_code=503, detail="Market data service unavailable")
        if resp.status_code == 404:
            raise HTTPException(status_code=404, detail="Symbol not found")
        if not resp.is_success:
            raise HTTPException(status_code=502, detail="Could not fetch price data — try again later")
        data = resp.json()
        _cache[cache_key] = (data, now)
        return data
