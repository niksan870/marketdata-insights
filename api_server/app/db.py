import sqlite3
from datetime import datetime, timezone

from .config import settings

_conn: sqlite3.Connection | None = None


def _get_conn() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        _conn = sqlite3.connect(settings.db_path, check_same_thread=False)
        _conn.execute("PRAGMA journal_mode=WAL")
    return _conn


def init_db() -> None:
    conn = _get_conn()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS watchlist (
            user_id      TEXT NOT NULL,
            symbol       TEXT NOT NULL,
            coingecko_id TEXT,
            added_at     TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (user_id, coingecko_id)
        )
        """
    )
    # Migration: add coingecko_id column if missing (existing DBs)
    cursor = conn.execute("PRAGMA table_info(watchlist)")
    columns = {row[1] for row in cursor.fetchall()}
    if "coingecko_id" not in columns:
        conn.execute("ALTER TABLE watchlist ADD COLUMN coingecko_id TEXT")
    conn.execute("UPDATE watchlist SET coingecko_id = LOWER(symbol) WHERE coingecko_id IS NULL")
    conn.commit()


def get_watchlist(user_id: str) -> list[dict]:
    conn = _get_conn()
    rows = conn.execute(
        "SELECT symbol, coingecko_id FROM watchlist WHERE user_id = ? ORDER BY added_at",
        (user_id,),
    ).fetchall()
    return [{"symbol": r[0], "coingecko_id": r[1]} for r in rows]


def count_watchlist(user_id: str) -> int:
    conn = _get_conn()
    row = conn.execute(
        "SELECT COUNT(*) FROM watchlist WHERE user_id = ?", (user_id,)
    ).fetchone()
    return row[0]


def add_to_watchlist(user_id: str, symbol: str, coingecko_id: str | None = None) -> None:
    effective_id = coingecko_id or symbol.lower()
    conn = _get_conn()
    if count_watchlist(user_id) >= 10:
        raise ValueError("Watchlist is full")
    conn.execute(
        "INSERT OR IGNORE INTO watchlist (user_id, symbol, coingecko_id, added_at) VALUES (?, ?, ?, ?)",
        (user_id, symbol, effective_id, datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()


def remove_from_watchlist(user_id: str, coingecko_id: str) -> bool:
    conn = _get_conn()
    # Try by coingecko_id first
    cursor = conn.execute(
        "DELETE FROM watchlist WHERE user_id = ? AND coingecko_id = ?",
        (user_id, coingecko_id),
    )
    if cursor.rowcount == 0:
        # Fallback: legacy rows where coingecko_id is NULL — match by symbol
        cursor = conn.execute(
            "DELETE FROM watchlist WHERE user_id = ? AND symbol = ? AND coingecko_id IS NULL",
            (user_id, coingecko_id.upper()),
        )
    conn.commit()
    return cursor.rowcount > 0
