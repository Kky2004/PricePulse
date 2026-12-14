"""add user_id to search_history

Revision ID: a1f3c9d2e7b4
Revises: c371231d6fff
Create Date: 2026-12-14

Existing rows keep user_id = NULL. They belong to no one and are never shown.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a1f3c9d2e7b4"
down_revision: Union[str, Sequence[str], None] = "c371231d6fff"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "search_history",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_index(op.f("ix_search_history_user_id"), "search_history", ["user_id"])
    op.create_foreign_key(
        "fk_search_history_user_id_users",
        "search_history",
        "users",
        ["user_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint("fk_search_history_user_id_users", "search_history", type_="foreignkey")
    op.drop_index(op.f("ix_search_history_user_id"), table_name="search_history")
    op.drop_column("search_history", "user_id")
