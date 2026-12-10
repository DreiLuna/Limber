"""Tomigotchi companion pet, one per patient."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "pets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("species", sa.String(20), nullable=False),
        sa.Column("xp", sa.Integer(), nullable=False),
        sa.Column("last_fed_on", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_pets_user_id", "pets", ["user_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_pets_user_id", table_name="pets")
    op.drop_table("pets")
