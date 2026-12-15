"""extender tabla usuarios con columnas RBAC, revocacion inmediata y LPDP

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-14
"""
from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "usuarios",
        sa.Column("consentimiento_datos_en", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "usuarios",
        sa.Column(
            "debe_cambiar_password",
            sa.Boolean(),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "usuarios",
        sa.Column(
            "token_version",
            sa.Integer(),
            nullable=False,
            server_default="1",
        ),
    )
    op.add_column(
        "usuarios",
        sa.Column("creado_por", sa.BigInteger(), nullable=True),
    )
    op.add_column(
        "usuarios",
        sa.Column("actualizado_en", sa.DateTime(), nullable=True),
    )
    op.create_foreign_key(
        "fk_usuarios_creado_por",
        "usuarios",
        "usuarios",
        ["creado_por"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_usuarios_rol_estado",
        "usuarios",
        ["rol", "estado"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_usuarios_rol_estado", table_name="usuarios")
    op.drop_constraint("fk_usuarios_creado_por", "usuarios", type_="foreignkey")
    op.drop_column("usuarios", "actualizado_en")
    op.drop_column("usuarios", "creado_por")
    op.drop_column("usuarios", "token_version")
    op.drop_column("usuarios", "debe_cambiar_password")
    op.drop_column("usuarios", "consentimiento_datos_en")
