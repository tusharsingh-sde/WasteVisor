"""SQLite/PostgreSQL persistence for completed WasteVisor actions and derived totals."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Any, cast
from uuid import uuid4

from sqlalchemy import (
    CursorResult,
    Float,
    Index,
    String,
    create_engine,
    func,
    inspect,
    select,
    text,
    update,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker
from sqlalchemy.pool import StaticPool

from app.schemas.history import (
    CompleteActionResponse,
    EstimateMetric,
    HistoryEntry,
    HistoryResponse,
    ImpactTotals,
    StoredImpact,
)
from app.schemas.knowledge import ActionType, Condition, ImpactFactorTable, KnowledgeBase
from app.services.impact import estimate_action_co2e
from app.services.ranking import resolve_action_rules

DEFAULT_SESSION_ID = "default"


def normalize_database_url(database_url: str) -> str:
    """Normalize PostgreSQL URLs to use the installed psycopg v3 driver."""
    if database_url.startswith("postgres://"):
        return database_url.replace("postgres://", "postgresql+psycopg://", 1)
    if database_url.startswith("postgresql://"):
        return database_url.replace("postgresql://", "postgresql+psycopg://", 1)
    return database_url


class Base(DeclarativeBase):
    """Base metadata for the WasteVisor persistence store."""


class CompletedActionRecord(Base):
    """Persisted user-completed action scoped to an anonymous session or user account."""

    __tablename__ = "completed_actions"
    __table_args__ = (
        Index("ix_completed_actions_session_completed", "session_id", "completed_at"),
        Index("ix_completed_actions_user_completed", "user_id", "completed_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    session_id: Mapped[str] = mapped_column(String(64), index=True, default=DEFAULT_SESSION_ID)
    user_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True, default=None)
    item: Mapped[str] = mapped_column(String(100), index=True)
    condition: Mapped[str] = mapped_column(String(20))
    action_type: Mapped[str] = mapped_column(String(50))
    completed_at: Mapped[datetime] = mapped_column(index=True)
    kg_diverted: Mapped[float] = mapped_column(Float)
    co2e_saved_kg: Mapped[float] = mapped_column(Float)
    recovered_value_inr: Mapped[float] = mapped_column(Float)


class HistoryStore:
    """Synchronous SQLAlchemy repository supporting local SQLite and production PostgreSQL."""

    def __init__(self, database_url: str) -> None:
        normalized_url = normalize_database_url(database_url)
        is_sqlite = normalized_url.startswith("sqlite")
        connect_args = {"check_same_thread": False} if is_sqlite else {}
        if normalized_url.startswith("sqlite:///") and ":memory:" not in normalized_url:
            database_path = Path(normalized_url.removeprefix("sqlite:///"))
            if not database_path.is_absolute():
                database_path = Path.cwd() / database_path
            database_path.parent.mkdir(parents=True, exist_ok=True)

        engine_kwargs: dict[str, Any] = {
            "connect_args": connect_args,
            "pool_pre_ping": not is_sqlite,
        }
        if ":memory:" in normalized_url:
            engine_kwargs["poolclass"] = StaticPool

        self.engine = create_engine(normalized_url, **engine_kwargs)
        self.session_factory = sessionmaker(self.engine, expire_on_commit=False)
        Base.metadata.create_all(self.engine)
        self._ensure_columns()

    def _ensure_columns(self) -> None:
        """Upgrade tables in place by adding session_id or user_id if missing."""
        inspector = inspect(self.engine)
        if not inspector.has_table("completed_actions"):
            return
        columns = {column["name"] for column in inspector.get_columns("completed_actions")}
        with self.engine.begin() as connection:
            if "session_id" not in columns:
                connection.execute(
                    text(
                        "ALTER TABLE completed_actions "
                        "ADD COLUMN session_id VARCHAR(64) NOT NULL DEFAULT 'default'"
                    )
                )
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_completed_actions_session_id "
                        "ON completed_actions (session_id)"
                    )
                )
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_completed_actions_session_completed "
                        "ON completed_actions (session_id, completed_at)"
                    )
                )
            if "user_id" not in columns:
                connection.execute(
                    text(
                        "ALTER TABLE completed_actions "
                        "ADD COLUMN user_id VARCHAR(64)"
                    )
                )
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_completed_actions_user_id "
                        "ON completed_actions (user_id)"
                    )
                )
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_completed_actions_user_completed "
                        "ON completed_actions (user_id, completed_at)"
                    )
                )

    @staticmethod
    def _scope_criteria(session_id: str, user_id: str | None = None) -> Any:
        """Resolve query filter: signed-in users see user_id; guests see unclaimed actions."""
        if user_id:
            return CompletedActionRecord.user_id == user_id
        return (CompletedActionRecord.session_id == session_id) & (
            CompletedActionRecord.user_id.is_(None)
        )

    def complete(
        self,
        item: str,
        condition: Condition,
        action_type: ActionType,
        completed_at: datetime | None,
        recovered_value_inr: float | None,
        knowledge: KnowledgeBase,
        factors: ImpactFactorTable,
        hazard_flags: list[str] | None = None,
        session_id: str = DEFAULT_SESSION_ID,
        user_id: str | None = None,
    ) -> CompleteActionResponse:
        """Persist an eligible action for the given session/user and return updated totals."""
        eligible_rules, _ = resolve_action_rules(item, condition, knowledge, hazard_flags)
        if action_type not in {rule.action for rule in eligible_rules}:
            raise ValueError("The selected action is not eligible for this item and condition.")

        factor = factors.factors[item]
        timestamp = completed_at or datetime.now(UTC)
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=UTC)
        record = CompletedActionRecord(
            id=str(uuid4()),
            session_id=session_id,
            user_id=user_id,
            item=item,
            condition=condition.value,
            action_type=action_type.value,
            completed_at=timestamp,
            kg_diverted=factor.kg_diverted,
            co2e_saved_kg=estimate_action_co2e(factor, action_type, factors),
            recovered_value_inr=recovered_value_inr or 0.0,
        )
        with self.session_factory() as session:
            session.add(record)
            session.commit()
            session.refresh(record)
            history_entry = self._to_history_entry(record)
        return CompleteActionResponse(
            history_entry=history_entry,
            totals=self.get_totals(session_id=session_id, user_id=user_id),
        )

    def list_history(
        self,
        limit: int,
        offset: int,
        session_id: str = DEFAULT_SESSION_ID,
        user_id: str | None = None,
    ) -> HistoryResponse:
        """Return latest completed actions for one session or user in bounded pages."""
        criteria = self._scope_criteria(session_id, user_id)
        with self.session_factory() as session:
            total = (
                session.scalar(
                    select(func.count())
                    .select_from(CompletedActionRecord)
                    .where(criteria)
                )
                or 0
            )
            records = session.scalars(
                select(CompletedActionRecord)
                .where(criteria)
                .order_by(CompletedActionRecord.completed_at.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        return HistoryResponse(
            items=[self._to_history_entry(record) for record in records],
            total=total,
            limit=limit,
            offset=offset,
        )

    def delete_entry(
        self,
        action_id: str,
        session_id: str = DEFAULT_SESSION_ID,
        user_id: str | None = None,
    ) -> bool:
        """Delete one completed action if it belongs to the given session or user."""
        criteria = self._scope_criteria(session_id, user_id)
        with self.session_factory() as session:
            record = session.scalar(
                select(CompletedActionRecord).where(
                    CompletedActionRecord.id == action_id,
                    criteria,
                )
            )
            if record is None:
                return False
            session.delete(record)
            session.commit()
            return True

    def get_totals(
        self,
        session_id: str = DEFAULT_SESSION_ID,
        user_id: str | None = None,
    ) -> ImpactTotals:
        """Aggregate estimates exclusively from stored completed records for one session or user."""
        criteria = self._scope_criteria(session_id, user_id)
        with self.session_factory() as session:
            row = session.execute(
                select(
                    func.coalesce(func.sum(CompletedActionRecord.kg_diverted), 0.0),
                    func.coalesce(func.sum(CompletedActionRecord.co2e_saved_kg), 0.0),
                    func.coalesce(func.sum(CompletedActionRecord.recovered_value_inr), 0.0),
                ).where(criteria)
            ).one()
        return ImpactTotals(
            kg_diverted=EstimateMetric(value=round(float(row[0]), 3)),
            co2e_saved_kg=EstimateMetric(value=round(float(row[1]), 3)),
            recovered_value_inr=EstimateMetric(value=round(float(row[2]), 2)),
        )

    def claim_session(self, session_id: str, user_id: str) -> int:
        """Atomically merge all guest actions for a session into the signed-in user account."""
        with self.session_factory() as session:
            stmt = (
                update(CompletedActionRecord)
                .where(
                    CompletedActionRecord.session_id == session_id,
                    CompletedActionRecord.user_id.is_(None),
                )
                .values(user_id=user_id)
            )
            result = session.execute(stmt)
            session.commit()
            return int(cast(CursorResult[Any], result).rowcount)

    @staticmethod
    def _to_history_entry(record: CompletedActionRecord) -> HistoryEntry:
        """Convert a database row into the public typed response."""
        return HistoryEntry(
            id=record.id,
            item=record.item,
            condition=Condition(record.condition),
            action_type=ActionType(record.action_type),
            completed_at=record.completed_at,
            impact=StoredImpact(
                kg_diverted=record.kg_diverted,
                co2e_saved_kg=record.co2e_saved_kg,
                is_estimate=True,
            ),
            recovered_value_inr=EstimateMetric(value=record.recovered_value_inr),
        )
