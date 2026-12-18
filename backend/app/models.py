from datetime import datetime, date
from sqlalchemy import (
    String, Float, Integer, Boolean, Date, DateTime, ForeignKey,
    UniqueConstraint, Index, Text
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base


class Country(Base):
    __tablename__ = "countries"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    iso3: Mapped[str] = mapped_column(String(3), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100), index=True)
    region: Mapped[str] = mapped_column(String(80))
    currency: Mapped[str] = mapped_column(String(8))
    # Retained for compatibility with the existing database/frontend.
    # These are demo/reference fields, not the authoritative observation store.
    gdp_usd_bn: Mapped[float] = mapped_column(Float, default=0)
    gdp_growth_pct: Mapped[float] = mapped_column(Float, default=0)
    inflation_pct: Mapped[float] = mapped_column(Float, default=0)
    fdi_usd_bn: Mapped[float] = mapped_column(Float, default=0)
    exports_usd_bn: Mapped[float] = mapped_column(Float, default=0)
    imports_usd_bn: Mapped[float] = mapped_column(Float, default=0)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)


class EconomicObservation(Base):
    __tablename__ = "economic_observations"
    __table_args__ = (
        UniqueConstraint("iso3", "indicator_code", "year", name="uq_econ_iso_indicator_year"),
        Index("ix_econ_iso_indicator", "iso3", "indicator_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    iso3: Mapped[str] = mapped_column(String(3), index=True)
    indicator_code: Mapped[str] = mapped_column(String(80), index=True)
    label: Mapped[str] = mapped_column(String(160))
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(80))
    year: Mapped[int] = mapped_column(Integer, index=True)
    source: Mapped[str] = mapped_column(String(120))
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class InvestmentRecord(Base):
    __tablename__ = "investment_records"
    __table_args__ = (
        Index("ix_investment_iso_year", "iso3", "year"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    iso3: Mapped[str] = mapped_column(String(3), index=True)
    year: Mapped[int] = mapped_column(Integer, index=True)
    flow: Mapped[str] = mapped_column(String(20))  # inflow / outflow
    value_usd: Mapped[float] = mapped_column(Float)
    sector: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source: Mapped[str] = mapped_column(String(120))
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class TradeRecord(Base):
    __tablename__ = "trade_records"
    __table_args__ = (
        Index("ix_trade_reporter_year", "reporter_iso3", "year"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reporter_iso3: Mapped[str] = mapped_column(String(3), index=True)
    partner_iso3: Mapped[str | None] = mapped_column(String(3), nullable=True, index=True)
    year: Mapped[int] = mapped_column(Integer, index=True)
    flow: Mapped[str] = mapped_column(String(20))  # import / export
    commodity: Mapped[str | None] = mapped_column(String(160), nullable=True)
    value_usd: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(120))
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ExchangeRate(Base):
    __tablename__ = "exchange_rates"
    __table_args__ = (
        UniqueConstraint("base", "quote", "rate_date", name="uq_fx_pair_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    base: Mapped[str] = mapped_column(String(3), index=True)
    quote: Mapped[str] = mapped_column(String(3), index=True)
    rate: Mapped[float] = mapped_column(Float)
    rate_date: Mapped[date] = mapped_column(Date, index=True)
    source: Mapped[str] = mapped_column(String(120), default="Frankfurter API")
    retrieved_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
