"""add whatsapp reminders config and log table

Revision ID: i5d6e7f8a9b0
Revises: h4c5d6e7f8a9
Create Date: 2026-12-19 12:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'i5d6e7f8a9b0'
down_revision: Union[str, Sequence[str], None] = 'h4c5d6e7f8a9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _safe_add_column(table: str, column: sa.Column) -> None:
    try:
        op.add_column(table, column)
    except Exception:
        pass


def upgrade() -> None:
    _safe_add_column(
        'entrenadores',
        sa.Column('config_whatsapp', sa.JSON(), server_default=sa.text("'{}'::json"), nullable=True),
    )

    op.create_table(
        'whatsapp_recordatorios_log',
        sa.Column('id_log', postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('id_entrenador', postgresql.UUID(as_uuid=True), sa.ForeignKey('entrenadores.id_usuario'), nullable=False),
        sa.Column('id_alumno', postgresql.UUID(as_uuid=True), sa.ForeignKey('alumnos.id_usuario'), nullable=False),
        sa.Column('tipo_regla', sa.String(), nullable=False),
        sa.Column('origen', sa.String(), nullable=False, server_default=sa.text("'automatico'")),
        sa.Column('ciclo_referencia', sa.String(), nullable=True),
        sa.Column('anio_mes', sa.String(), nullable=False),
        sa.Column('telefono', sa.String(), nullable=True),
        sa.Column('mensaje_enviado', sa.String(), nullable=False),
        sa.Column('estado', sa.String(), nullable=False),
        sa.Column('error_detalle', sa.String(), nullable=True),
        sa.Column('fecha_envio', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
    )
    op.create_index('idx_wa_log_coach_mes', 'whatsapp_recordatorios_log', ['id_entrenador', 'anio_mes'])
    op.create_index('idx_wa_log_dedup', 'whatsapp_recordatorios_log', ['id_alumno', 'tipo_regla', 'ciclo_referencia'])
    op.create_index('idx_wa_log_alumno_fecha', 'whatsapp_recordatorios_log', ['id_alumno', 'fecha_envio'])


def downgrade() -> None:
    op.drop_index('idx_wa_log_alumno_fecha', table_name='whatsapp_recordatorios_log')
    op.drop_index('idx_wa_log_dedup', table_name='whatsapp_recordatorios_log')
    op.drop_index('idx_wa_log_coach_mes', table_name='whatsapp_recordatorios_log')
    op.drop_table('whatsapp_recordatorios_log')
    try:
        op.drop_column('entrenadores', 'config_whatsapp')
    except Exception:
        pass
