from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class Pet(TimestampMixin, Base):
    """One Tomigotchi per patient. XP is credited from completed sessions, at most once per day."""
    __tablename__ = "pets"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(40), default="Tomi")
    species: Mapped[str] = mapped_column(String(20), default="sprout")
    xp: Mapped[int] = mapped_column(Integer, default=0)
    last_fed_on: Mapped[date | None] = mapped_column(Date)
