from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="pricing_engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "pricing_engine"}


@app.get("/pricing/{symbol}")
async def get_pricing(symbol: str):
    # Stub — replace with real market API integration
    return {
        "symbol": symbol.upper(),
        "name": f"{symbol.upper()} Asset",
        "price": 0.0,
        "currency": "USD",
        "change_24h": 0.0,
        "market_cap": 0,
        "volume_24h": 0,
        "last_updated": datetime.now(timezone.utc).isoformat(),
        "source": "stub",
    }
