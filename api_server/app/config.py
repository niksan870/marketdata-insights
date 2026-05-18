from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    keycloak_issuer: str = "http://localhost:8080/realms/market-insights"
    keycloak_jwks_url: str = "http://keycloak:8080/realms/market-insights/protocol/openid-connect/certs"
    pricing_engine_url: str = "http://market-data:8001"
    db_path: str = "/data/watchlist.db"

    class Config:
        env_file = ".env"


settings = Settings()
