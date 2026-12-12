"""add rir rpe aproximaciones and feedback columns

Revision ID: g3b4c5d6e7f8
Revises: f2a3b4c5d6e7
Create Date: 2026-12-11 21:05:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'g3b4c5d6e7f8'
down_revision: Union[str, Sequence[str], None] = 'f2a3b4c5d6e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _safe_add_column(table: str, column: sa.Column) -> None:
    try:
        op.add_column(table, column)
    except Exception:
        pass


def upgrade() -> None:
    # Entrenadores
    _safe_add_column('entrenadores', sa.Column('config_entrenamiento', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True))
    _safe_add_column('entrenadores', sa.Column('config_visibilidad_alumno', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True))

    # Rutinas Ejercicios
    _safe_add_column('rutinas_ejercicios', sa.Column('series_aproximacion', sa.Integer(), server_default=sa.text('0'), nullable=False))
    _safe_add_column('rutinas_ejercicios', sa.Column('detalle_aproximacion', sa.String(), nullable=True))
    _safe_add_column('rutinas_ejercicios', sa.Column('reps_min', sa.Integer(), nullable=True))
    _safe_add_column('rutinas_ejercicios', sa.Column('reps_max', sa.Integer(), nullable=True))
    _safe_add_column('rutinas_ejercicios', sa.Column('tipo_intensidad', sa.String(), nullable=True))
    _safe_add_column('rutinas_ejercicios', sa.Column('valor_intensidad_objetivo', sa.Float(), nullable=True))

    # Entrenamiento Sesiones
    _safe_add_column('entrenamiento_sesiones', sa.Column('srpe', sa.Integer(), nullable=True))
    _safe_add_column('entrenamiento_sesiones', sa.Column('comentario_alumno', sa.String(), nullable=True))
    _safe_add_column('entrenamiento_sesiones', sa.Column('reporto_molestia', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    _safe_add_column('entrenamiento_sesiones', sa.Column('detalle_molestia', sa.JSON(), nullable=True))
    _safe_add_column('entrenamiento_sesiones', sa.Column('alerta_molestia_resuelta', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    _safe_add_column('entrenamiento_sesiones', sa.Column('notas_ejercicios', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True))

    # Entrenamiento Sets Reales
    try:
        op.alter_column('entrenamiento_sets_reales', 'rpe', type_=sa.Float(), existing_nullable=True)
    except Exception:
        pass
    _safe_add_column('entrenamiento_sets_reales', sa.Column('rir', sa.Float(), nullable=True))
    _safe_add_column('entrenamiento_sets_reales', sa.Column('tipo_serie', sa.String(), server_default=sa.text("'efectiva'"), nullable=False))
    _safe_add_column('entrenamiento_sets_reales', sa.Column('orden_serie', sa.Integer(), nullable=True))
    _safe_add_column('entrenamiento_sets_reales', sa.Column('nota_alumno', sa.String(), nullable=True))


def downgrade() -> None:
    pass
