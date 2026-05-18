import logging
import sqlite3
import threading
import time
from contextlib import contextmanager

import httpx

logger = logging.getLogger(__name__)

_DB_PATH: str = "/data/coins.db"
_lock = threading.Lock()

# In-memory list loaded from SQLite at startup — serves all /suggest requests
coins_list: list[dict] = []

REFRESH_INTERVAL = 86400  # 24 hours


@contextmanager
def _get_conn():
    conn = sqlite3.connect(_DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def init_coins_db(db_path: str) -> None:
    global _DB_PATH
    _DB_PATH = db_path

    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS coins (
                id     TEXT PRIMARY KEY,
                symbol TEXT NOT NULL,
                name   TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS meta (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        conn.commit()

    _load_into_memory()


def _load_into_memory() -> None:
    global coins_list
    with _get_conn() as conn:
        rows = conn.execute("SELECT id, symbol, name FROM coins").fetchall()
    coins_list = [{"id": r["id"], "symbol": r["symbol"], "name": r["name"]} for r in rows]
    logger.info("Loaded %d coins into memory", len(coins_list))


def _needs_refresh() -> bool:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT value FROM meta WHERE key = 'last_refresh'"
        ).fetchone()
    if row is None:
        return True
    return time.time() - float(row["value"]) > REFRESH_INTERVAL


async def seed_from_coingecko() -> None:
    if not _needs_refresh():
        logger.info("Coins list is fresh, skipping CoinGecko fetch")
        return

    logger.info("Fetching coins list from CoinGecko...")
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get("https://api.coingecko.com/api/v3/coins/list")
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPStatusError, httpx.RequestError) as exc:
        logger.warning("Could not refresh coins list: %s — using cached data", exc)
        return

    if not isinstance(data, list):
        logger.warning("Unexpected coins list format: %s", type(data))
        return

    with _lock:
        with _get_conn() as conn:
            conn.execute("DELETE FROM coins")
            conn.executemany(
                "INSERT INTO coins (id, symbol, name) VALUES (?, ?, ?)",
                [(c["id"], c["symbol"], c["name"]) for c in data],
            )
            conn.execute(
                "INSERT OR REPLACE INTO meta (key, value) VALUES ('last_refresh', ?)",
                (str(time.time()),),
            )
            conn.commit()

    _load_into_memory()
    logger.info("Seeded %d coins from CoinGecko", len(data))


def suggest(query: str, limit: int = 10) -> list[dict]:
    q = query.lower()
    matches = []
    for coin in coins_list:
        sym = coin["symbol"].lower()
        name = coin["name"].lower()
        if sym.startswith(q) or name.startswith(q):
            exact = sym == q
            matches.append((not exact, len(coin["name"]), coin))
    matches.sort(key=lambda m: (m[0], m[1]))
    return [m[2] for m in matches[:limit]]


def resolve_coin(symbol: str, coingecko_id: str | None = None) -> dict | None:
    """Resolve a symbol or CoinGecko ID to the full coin dict (id, symbol, name).
    For symbol lookups, returns the match with the shortest name (canonical coin heuristic)."""
    if coingecko_id:
        for coin in coins_list:
            if coin["id"] == coingecko_id:
                return coin
        return None
    upper = symbol.upper()
    best = None
    for coin in coins_list:
        if coin["symbol"].upper() == upper:
            if best is None or len(coin["name"]) < len(best["name"]):
                best = coin
    return best


def resolve_id(symbol: str) -> str | None:
    """Resolve a symbol (e.g. 'BTC') to a CoinGecko ID (e.g. 'bitcoin').
    Returns the match with the shortest name (canonical coin heuristic), or None."""
    upper = symbol.upper()
    best = None
    for coin in coins_list:
        if coin["symbol"].upper() == upper:
            if best is None or len(coin["name"]) < len(best["name"]):
                best = coin
    return best["id"] if best else None
