import time

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError

from .config import settings

security = HTTPBearer()

JWKS_TTL = 300  # seconds — re-fetch keys every 5 minutes
_jwks_cache: dict = {}  # keys: "data", "fetched_at"


def _fetch_jwks() -> dict:
    now = time.time()
    if _jwks_cache and now - _jwks_cache.get("fetched_at", 0) < JWKS_TTL:
        return _jwks_cache["data"]
    resp = httpx.get(settings.keycloak_jwks_url, timeout=10.0)
    resp.raise_for_status()
    data = resp.json()
    _jwks_cache["data"] = data
    _jwks_cache["fetched_at"] = now
    return data


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    token = credentials.credentials
    try:
        jwks = _fetch_jwks()
        payload = jwt.decode(
            token,
            jwks,
            algorithms=["RS256"],
            issuer=settings.keycloak_issuer,
            options={"verify_aud": False},
        )
        return payload
    except ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except JWTError as exc:
        raise HTTPException(status_code=401, detail=f"Invalid token: {exc}")
