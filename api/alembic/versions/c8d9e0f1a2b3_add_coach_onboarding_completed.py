"""add coach onboarding_completado column

Revision ID: c8d9e0f1a2b3
Revises: b7c8d9e0f1a2
Create Date: 2026-11-27 18:35:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8d9e0f1a2b3'
down_revision: Union[str, Sequence[str], None] = 'b7c8d9e0f1a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    try:
        op.add_column(
            'entrenadores',
            sa.Column('onboarding_completado', sa.Boolean(), server_default=sa.text('false'), nullable=False)
        )
        op.execute(sa.text("""
            UPDATE entrenadores
            SET onboarding_completado = TRUE
            WHERE EXISTS (SELECT 1 FROM alumnos WHERE alumnos.id_entrenador = entrenadores.id_usuario)
               OR EXISTS (SELECT 1 FROM rutinas WHERE rutinas.id_entrenador = entrenadores.id_usuario)
               OR EXISTS (SELECT 1 FROM invitaciones WHERE invitaciones.id_entrenador = entrenadores.id_usuario)
        """))
    except Exception:
        pass


def downgrade() -> None:
    try:
        op.drop_column('entrenadores', 'onboarding_completado')
    except Exception:
        pass
