from typing import Literal

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    db_path: str = "/data/coins.db"
    ai_provider: Literal["openai", "anthropic", "none"] = "none"
    ai_api_key: str = ""
    ai_model: str = ""

    class Config:
        env_file = ".env"


settings = Settings()
