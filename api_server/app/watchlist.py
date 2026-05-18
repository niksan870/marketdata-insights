import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from .auth import get_current_user
from .config import settings
from .db import add_to_watchlist, count_watchlist, get_watchlist, remove_from_watchlist

router = APIRouter(prefix="/api/watchlist", tags=["watchlist"])

LIMIT = 3


def _response(user_id: str) -> dict:
    items = get_watchlist(user_id)
    return {"items": items, "count": len(items), "limit": LIMIT}


@router.get("")
async def list_watchlist(user: dict = Depends(get_current_user)):
    return _response(user["sub"])


@router.post("/{symbol}")
async def add_symbol(symbol: str, coingecko_id: str | None = Query(None), user: dict = Depends(get_current_user)):
    sym = symbol.upper()
    user_id = user["sub"]

    if count_watchlist(user_id) >= LIMIT:
        raise HTTPException(status_code=400, detail=f"Watchlist is full ({LIMIT}/{LIMIT})")

    # Validate symbol exists on CoinGecko via market-data service
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            params = {"id": coingecko_id} if coingecko_id else {}
            resp = await client.get(f"{settings.pricing_engine_url}/market/{sym}", params=params)
        except httpx.RequestError:
            raise HTTPException(status_code=503, detail="market-data unavailable")
        if resp.status_code == 404:
            raise HTTPException(status_code=404, detail="Symbol not found on CoinGecko")
        if not resp.is_success:
            raise HTTPException(status_code=502, detail="Market data service error")

    try:
        add_to_watchlist(user_id, sym, coingecko_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return _response(user_id)


@router.delete("/{coingecko_id}")
async def delete_symbol(coingecko_id: str, user: dict = Depends(get_current_user)):
    user_id = user["sub"]

    if not remove_from_watchlist(user_id, coingecko_id):
        raise HTTPException(status_code=404, detail="Symbol not in watchlist")

    return _response(user_id)
