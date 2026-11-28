"""JWT verification and identity extraction using asymmetric JWKS from Neon Auth."""

import logging
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, Request
from jwt import PyJWKClient

from app.core.config import Settings, get_settings

logger = logging.getLogger("wastevisor.auth")

_jwks_clients: dict[str, PyJWKClient] = {}


def get_jwks_client(jwks_url: str) -> PyJWKClient:
    """Return a cached PyJWKClient for the given JWKS endpoint."""
    if jwks_url not in _jwks_clients:
        _jwks_clients[jwks_url] = PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=3600)
    return _jwks_clients[jwks_url]


def verify_neon_jwt(token: str, settings: Settings) -> str:
    """Verify an asymmetric JWT using Neon Auth JWKS and return subject (user_id)."""
    jwks_url = settings.neon_auth_jwks_url
    if not jwks_url:
        logger.error("Token verification requested but NEON_AUTH_BASE_URL is not set.")
        raise HTTPException(
            status_code=503,
            detail="Authentication service is not configured.",
        )

    try:
        jwks_client = get_jwks_client(jwks_url)
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["EdDSA", "RS256", "ES256"],
            options={"verify_exp": True, "verify_aud": False},
        )
    except jwt.ExpiredSignatureError as exc:
        logger.info("Rejected expired JWT: %s", exc)
        raise HTTPException(
            status_code=401,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        logger.info("Rejected invalid JWT: %s", exc)
        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token.",
        ) from exc
    except Exception as exc:
        logger.warning("JWKS lookup or verification failed: %s", exc)
        raise HTTPException(
            status_code=401,
            detail="Could not verify authentication credentials.",
        ) from exc

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id.strip():
        raise HTTPException(
            status_code=401,
            detail="Token payload is missing a valid user identifier.",
        )
    return str(user_id)


def get_optional_user_id(
    request: Request,
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> str | None:
    """Return verified user_id if Bearer token is provided; return None for guest mode."""
    if not authorization:
        return None

    cleaned = authorization.strip()
    if not cleaned:
        return None

    if not cleaned.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Invalid Authorization header format. Expected 'Bearer <token>'.",
        )

    token = cleaned.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(
            status_code=401,
            detail="Missing bearer token in Authorization header.",
        )

    settings = getattr(request.app.state, "settings", None) or get_settings()
    return verify_neon_jwt(token, settings)


def get_required_user_id(
    user_id: Annotated[str | None, Depends(get_optional_user_id)],
) -> str:
    """Enforce authentication and return verified user_id; raises 401 for guests."""
    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Authentication required for this operation.",
        )
    return user_id
