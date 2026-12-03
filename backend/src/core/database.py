import asyncio
from typing import AsyncGenerator, Optional, Tuple
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import declarative_base

from src.config import get_settings

Base = declarative_base()

_engine: Optional[AsyncEngine] = None
_engine_config: Optional[Tuple[str, int, int, bool]] = None
_engine_loop: Optional[asyncio.AbstractEventLoop] = None
_sessionmaker: Optional[async_sessionmaker[AsyncSession]] = None
_sessionmaker_engine: Optional[AsyncEngine] = None


def _current_running_loop() -> Optional[asyncio.AbstractEventLoop]:
    try:
        return asyncio.get_running_loop()
    except RuntimeError:
        return None


def get_engine() -> AsyncEngine:
    global _engine, _engine_config, _engine_loop
    settings = get_settings()
    config_key = (
        settings.database_url,
        settings.mysql_pool_size,
        settings.mysql_max_overflow,
        settings.log_level.upper() == "DEBUG",
    )
    current_loop = _current_running_loop()

    # KAN-14: invalidar el engine cacheado si cambia la configuracion de BD o el event loop activo.
    loop_changed = (
        _engine_loop is not None
        and (
            _engine_loop.is_closed()
            or (current_loop is not None and current_loop is not _engine_loop)
        )
    )

    if _engine is None or _engine_config != config_key or loop_changed:
        _engine = create_async_engine(
            settings.database_url,
            pool_size=settings.mysql_pool_size,
            max_overflow=settings.mysql_max_overflow,
            pool_pre_ping=True,
            pool_recycle=3600,
            echo=config_key[3],
        )
        _engine_config = config_key
        _engine_loop = current_loop
    elif _engine_loop is None and current_loop is not None:
        _engine_loop = current_loop

    return _engine


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    global _sessionmaker, _sessionmaker_engine
    engine = get_engine()
    if _sessionmaker is None or _sessionmaker_engine is not engine:
        _sessionmaker = async_sessionmaker(
            bind=engine,
            expire_on_commit=False,
            class_=AsyncSession,
        )
        _sessionmaker_engine = engine
    return _sessionmaker


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """Dependency provider para sesiones asincronas de SQLAlchemy."""
    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        try:
            yield session
        finally:
            await session.close()
