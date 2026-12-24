"""add password_changed_at to users, and lowercase stored emails (#155)

Revision ID: 7c68b7465450
Revises: c65fb9763726
Create Date: 2026-12-24 15:22:55.250623

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7c68b7465450'
down_revision: Union[str, None] = 'c65fb9763726'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('password_changed_at', sa.DateTime(timezone=True), nullable=True))
    # Emails are now matched trimmed and lowercased. Normalize stored ones,
    # except where that would collide with another live account (left as is).
    op.execute("""
        UPDATE users SET email = lower(trim(email))
        WHERE email != lower(trim(email))
          AND NOT EXISTS (
            SELECT 1 FROM users other
            WHERE other.id != users.id AND other.deleted_at IS NULL
              AND lower(trim(other.email)) = lower(trim(users.email))
          )
    """)


def downgrade() -> None:
    op.drop_column('users', 'password_changed_at')
