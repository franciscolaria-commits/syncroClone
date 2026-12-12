"""add anamnesis and pre workout checkin models

Revision ID: h4c5d6e7f8a9
Revises: g3b4c5d6e7f8
Create Date: 2026-12-11 21:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'h4c5d6e7f8a9'
down_revision: Union[str, Sequence[str], None] = 'g3b4c5d6e7f8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _safe_add_column(table: str, column: sa.Column) -> None:
    try:
        op.add_column(table, column)
    except Exception:
        pass


def upgrade() -> None:
    _safe_add_column('entrenadores', sa.Column('config_anamnesis', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True))
    _safe_add_column('entrenadores', sa.Column('config_checkin_pre', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True))

    op.create_table(
        'anamnesis_alumnos',
        sa.Column('id_anamnesis', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('id_alumno', postgresql.UUID(as_uuid=True), sa.ForeignKey('alumnos.id_usuario'), unique=True, nullable=False),
        sa.Column('fecha_creacion', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('fecha_actualizacion', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('objetivo_principal', sa.String(), nullable=True),
        sa.Column('experiencia_previa', sa.String(), nullable=True),
        sa.Column('dias_disponibles', sa.Integer(), nullable=True),
        sa.Column('lesiones_o_molestias', sa.String(), nullable=True),
        sa.Column('habitos_sueno_estres', sa.String(), nullable=True),
        sa.Column('comentario_libre', sa.String(), nullable=True),
        sa.Column('respuestas_personalizadas', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True),
    )

    op.create_table(
        'checkins_pre_entreno',
        sa.Column('id_checkin', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('id_alumno', postgresql.UUID(as_uuid=True), sa.ForeignKey('alumnos.id_usuario'), nullable=False),
        sa.Column('id_sesion', postgresql.UUID(as_uuid=True), sa.ForeignKey('entrenamiento_sesiones.id_sesion'), nullable=True),
        sa.Column('fecha', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('energia', sa.Integer(), nullable=True),
        sa.Column('sueno', sa.Integer(), nullable=True),
        sa.Column('estres', sa.Integer(), nullable=True),
        sa.Column('dolor_muscular', sa.Integer(), nullable=True),
        sa.Column('readiness_score', sa.Float(), nullable=True),
        sa.Column('tiene_molestia', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('zonas_molestia', sa.JSON(), server_default=sa.text("'[]'::json"), nullable=True),
        sa.Column('comentario_libre', sa.String(), nullable=True),
        sa.Column('respuestas_extra', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True),
    )


def downgrade() -> None:
    pass
