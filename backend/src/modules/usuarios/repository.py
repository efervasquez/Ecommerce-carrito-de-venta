"""Capa Repository para administracion de usuarios (HU-12)."""

from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.auth.models import Usuario


class UsuariosRepository:
    """Consultas y persistencia administrativa sobre la tabla usuarios."""

    async def listar(
        self,
        session: AsyncSession,
        *,
        q: Optional[str] = None,
        rol: Optional[str] = None,
        estado: Optional[str] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[Usuario], int]:
        filters = []
        if q:
            pattern = f"%{q.strip().lower()}%"
            filters.append(func.lower(Usuario.email).like(pattern))
        if rol:
            filters.append(Usuario.rol == rol)
        if estado:
            filters.append(Usuario.estado == estado)

        count_stmt = select(func.count(Usuario.id))
        items_stmt = select(Usuario)
        for condition in filters:
            count_stmt = count_stmt.where(condition)
            items_stmt = items_stmt.where(condition)

        total = int((await session.scalar(count_stmt)) or 0)
        items_stmt = (
            items_stmt.order_by(Usuario.creado_en.desc(), Usuario.id.desc())
            .limit(limit)
            .offset(offset)
        )
        items = list((await session.execute(items_stmt)).scalars().all())
        return items, total

    async def get_by_id(
        self, session: AsyncSession, usuario_id: int
    ) -> Optional[Usuario]:
        return await session.get(Usuario, usuario_id)

    async def get_by_email_ci(
        self, session: AsyncSession, email: str
    ) -> Optional[Usuario]:
        stmt = select(Usuario).where(func.lower(Usuario.email) == email.strip().lower())
        return (await session.execute(stmt)).scalar_one_or_none()

    async def lock_active_admin_ids(self, session: AsyncSession) -> list[int]:
        """Bloqueo pesimista para proteccion anti-lockout concurrente (H-03)."""
        stmt = (
            select(Usuario.id)
            .where(Usuario.rol == "admin", Usuario.estado == "activo")
            .with_for_update()
        )
        return [int(uid) for uid in (await session.execute(stmt)).scalars().all()]
