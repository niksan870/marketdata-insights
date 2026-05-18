from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    db_path: str = "/data/coins.db"

    class Config:
        env_file = ".env"


settings = Settings()
