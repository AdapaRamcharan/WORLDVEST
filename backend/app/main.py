
from datetime import datetime
from urllib.request import urlopen
from urllib.error import URLError, HTTPError
from urllib.parse import urlencode
import json
import os
import re

from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from .database import Base, engine, get_db, SessionLocal
from .models import (
    Country,
    EconomicObservation,
    InvestmentRecord,
    TradeRecord,
    ExchangeRate,
)
from .schemas import (
    CountryOut,
    EconomicObservationCreate,
    InvestmentCreate,
    TradeCreate,
)
from .seed import seed_database

# --------------------------------------------------
# ROUTER IMPORTS
# --------------------------------------------------

from .data_import import router as data_import_router
from .comtrade_import import router as comtrade_import_router
from .trade_analytics import router as trade_analytics_router
from .investment_import import router as investment_import_router
from .investment_analytics import router as investment_analytics_router

# Updated WORLDVEST AI Assistant
from .assistant_api import router as ai_assistant_router
from .risk_analytics import router as risk_analytics_router


# --------------------------------------------------
# INITIALIZATION
# --------------------------------------------------

load_dotenv()
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="WORLDVEST API",
    version="4.0.0",
    description=(
        "Global Investment, Trade and Economic "
        "Intelligence Platform"
    ),
)

# Register all application modules
app.include_router(data_import_router)
app.include_router(comtrade_import_router)
app.include_router(trade_analytics_router)
app.include_router(investment_import_router)
app.include_router(investment_analytics_router)
app.include_router(ai_assistant_router)
app.include_router(risk_analytics_router)


# --------------------------------------------------
# CORS
# --------------------------------------------------

origins = [
    item.strip()
    for item in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173"
    ).split(",")
    if item.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# CONSTANTS
# --------------------------------------------------

WORLD_BANK_BASE = "https://api.worldbank.org/v2"

INDICATORS = {
    "gdp_usd": (
        "NY.GDP.MKTP.CD",
        "GDP",
        "Current US dollars",
    ),
    "gdp_per_capita": (
        "NY.GDP.PCAP.CD",
        "GDP per capita",
        "Current US dollars",
    ),
    "gdp_growth": (
        "NY.GDP.MKTP.KD.ZG",
        "GDP growth",
        "Percent",
    ),
    "inflation": (
        "FP.CPI.TOTL.ZG",
        "Inflation",
        "Percent",
    ),
    "population": (
        "SP.POP.TOTL",
        "Population",
        "People",
    ),
    "fdi_usd": (
        "BX.KLT.DINV.CD.WD",
        "FDI net inflows",
        "Current US dollars",
    ),
    "exports_usd": (
        "NE.EXP.GNFS.CD",
        "Exports of goods and services",
        "Current US dollars",
    ),
    "imports_usd": (
        "NE.IMP.GNFS.CD",
        "Imports of goods and services",
        "Current US dollars",
    ),
}

ISO3 = re.compile(r"^[A-Z]{3}$")


# --------------------------------------------------
# STARTUP
# --------------------------------------------------

@app.on_event("startup")
def startup():
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()


# --------------------------------------------------
# COMMON HELPERS
# --------------------------------------------------

def validate_iso3(code: str) -> str:
    code = code.strip().upper()

    if not ISO3.fullmatch(code):
        raise HTTPException(
            status_code=400,
            detail="Country code must be a three-letter ISO code.",
        )

    return code


def get_country_or_404(db: Session, iso3: str):
    country = db.scalar(
        select(Country).where(Country.iso3 == iso3)
    )

    if not country:
        raise HTTPException(
            status_code=404,
            detail="Country not found.",
        )

    return country


def fetch_world_bank(
    iso3: str,
    indicator_code: str,
    start_year: int,
    end_year: int,
):
    params = urlencode({
        "format": "json",
        "date": f"{start_year}:{end_year}",
        "per_page": 100,
    })

    url = (
        f"{WORLD_BANK_BASE}/country/{iso3}/"
        f"indicator/{indicator_code}?{params}"
    )

    try:
        with urlopen(url, timeout=18) as response:
            payload = json.loads(
                response.read().decode("utf-8")
            )

        if not isinstance(payload, list) or len(payload) < 2:
            return []

        return [
            {
                "year": int(row["date"]),
                "value": float(row["value"]),
            }
            for row in (payload[1] or [])
            if row.get("value") is not None
        ]

    except HTTPError as exc:
        raise HTTPException(
            502,
            f"World Bank provider returned HTTP {exc.code}.",
        )

    except (URLError, TimeoutError):
        raise HTTPException(
            502,
            "World Bank provider is unavailable or timed out.",
        )

    except (json.JSONDecodeError, ValueError, TypeError, KeyError):
        raise HTTPException(
            502,
            "World Bank returned an invalid response.",
        )


# --------------------------------------------------
# ROOT AND HEALTH
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "name": "WORLDVEST API",
        "status": "running",
        "version": "4.0.0",
        "modules": [
            "Country Intelligence",
            "World Bank Data Import",
            "UN Comtrade Import",
            "Trade Intelligence",
            "Investment Data Import",
            "Investment Intelligence",
            "Country Comparison",
            "Global Currency Markets",
            "Dashboard Overview",
            "AI Assistant",
            "Country Risk Analysis",
        ],
        "data_sources": [
            "World Bank Open Data",
            "UN Comtrade Public Preview API",
            "Frankfurter API",
        ],
        "notice": (
            "Only stored source observations are presented as "
            "source data. Missing datasets are not estimated."
        ),
    }


@app.get("/api/v1/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(select(1))

        return {
            "status": "healthy",
            "database": "connected",
        }

    except Exception:
        raise HTTPException(
            503,
            "Database connection failed.",
        )


# --------------------------------------------------
# COUNTRY DIRECTORY
# --------------------------------------------------

@app.get(
    "/api/v1/countries",
    response_model=list[CountryOut],
)
def countries(
    q: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Country).order_by(Country.name)
    rows = db.scalars(stmt).all()

    if q:
        term = q.strip().lower()

        rows = [
            row for row in rows
            if term in row.name.lower()
            or term.upper() in row.iso3
        ]

    return rows


@app.get(
    "/api/v1/countries/{iso3}",
    response_model=CountryOut,
)
def country_detail(
    iso3: str,
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)
    return get_country_or_404(db, code)


# --------------------------------------------------
# COUNTRY ECONOMIC INDICATORS
# --------------------------------------------------

@app.get("/api/v1/countries/{iso3}/indicators")
def country_indicators(
    iso3: str,
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)
    results = {}

    for key, (indicator_code, label, unit) in INDICATORS.items():
        row = db.scalar(
            select(EconomicObservation)
            .where(
                EconomicObservation.iso3 == code,
                EconomicObservation.indicator_code == indicator_code,
            )
            .order_by(EconomicObservation.year.desc())
            .limit(1)
        )

        results[key] = {
            "label": label,
            "value": row.value if row else None,
            "unit": unit,
            "year": row.year if row else None,
            "source": row.source if row else None,
            "status": (
                "stored_source_observation"
                if row else "not_loaded"
            ),
        }

    return {
        "iso3": code,
        "indicators": results,
    }


@app.get("/api/v1/countries/{iso3}/history")
def country_history(
    iso3: str,
    start_year: int = Query(2015, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)

    if start_year > end_year:
        raise HTTPException(
            400,
            "start_year cannot exceed end_year.",
        )

    rows = db.scalars(
        select(EconomicObservation)
        .where(
            EconomicObservation.iso3 == code,
            EconomicObservation.indicator_code.in_([
                INDICATORS["gdp_usd"][0],
                INDICATORS["gdp_growth"][0],
            ]),
            EconomicObservation.year.between(
                start_year,
                end_year,
            ),
        )
        .order_by(EconomicObservation.year)
    ).all()

    by_year = {}

    for row in rows:
        item = by_year.setdefault(
            row.year,
            {"year": row.year},
        )

        if row.indicator_code == INDICATORS["gdp_usd"][0]:
            item["gdp_usd"] = row.value

        elif row.indicator_code == INDICATORS["gdp_growth"][0]:
            item["gdp_growth_pct"] = row.value

    return {
        "iso3": code,
        "source": "Stored source observations",
        "data_status": (
            "SOURCE_DATA" if rows else "NO_DATA_LOADED"
        ),
        "history": [
            by_year[year] for year in sorted(by_year)
        ],
    }


# --------------------------------------------------
# ECONOMIC OBSERVATION MANAGEMENT
# --------------------------------------------------

@app.post("/api/v1/data/economic-observations")
def add_economic_observation(
    payload: EconomicObservationCreate,
    db: Session = Depends(get_db),
):
    code = validate_iso3(payload.iso3)
    get_country_or_404(db, code)

    row = db.scalar(
        select(EconomicObservation).where(
            EconomicObservation.iso3 == code,
            EconomicObservation.indicator_code == payload.indicator_code,
            EconomicObservation.year == payload.year,
        )
    )

    values = payload.model_dump()
    values["iso3"] = code

    if row:
        for key, value in values.items():
            setattr(row, key, value)

        row.retrieved_at = datetime.utcnow()
    else:
        row = EconomicObservation(**values)
        db.add(row)

    db.commit()
    db.refresh(row)

    return {
        "status": "saved",
        "id": row.id,
        "source": row.source,
    }


# --------------------------------------------------
# INVESTMENT RECORDS
# --------------------------------------------------

@app.get("/api/v1/investments")
def investments(
    iso3: str | None = None,
    year: int | None = Query(None, ge=1960, le=2100),
    flow: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(InvestmentRecord).order_by(
        InvestmentRecord.year.desc()
    )

    if iso3:
        stmt = stmt.where(
            InvestmentRecord.iso3 == validate_iso3(iso3)
        )

    if year:
        stmt = stmt.where(
            InvestmentRecord.year == year
        )

    if flow:
        flow = flow.lower()

        if flow not in {"inflow", "outflow"}:
            raise HTTPException(
                400,
                "flow must be inflow or outflow.",
            )

        stmt = stmt.where(
            InvestmentRecord.flow == flow
        )

    rows = db.scalars(stmt.limit(1000)).all()

    return {
        "items": [
            {
                "id": row.id,
                "iso3": row.iso3,
                "year": row.year,
                "flow": row.flow,
                "value_usd": row.value_usd,
                "sector": row.sector,
                "source": row.source,
                "source_url": row.source_url,
            }
            for row in rows
        ],
        "count": len(rows),
        "data_status": (
            "SOURCE_DATA" if rows else "NO_DATA_LOADED"
        ),
        "notice": (
            "Only imported source records are shown; "
            "no figures are fabricated."
        ),
    }


@app.post("/api/v1/investments")
def add_investment(
    payload: InvestmentCreate,
    db: Session = Depends(get_db),
):
    code = validate_iso3(payload.iso3)
    get_country_or_404(db, code)

    row = InvestmentRecord(
        **{
            **payload.model_dump(),
            "iso3": code,
        }
    )

    db.add(row)
    db.commit()
    db.refresh(row)

    return {
        "status": "saved",
        "id": row.id,
        "source": row.source,
    }


# --------------------------------------------------
# INTERNATIONAL TRADE RECORDS
# --------------------------------------------------

@app.get("/api/v1/trade")
def trade(
    reporter_iso3: str | None = None,
    partner_iso3: str | None = None,
    year: int | None = Query(None, ge=1960, le=2100),
    flow: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(TradeRecord).order_by(
        TradeRecord.year.desc()
    )

    if reporter_iso3:
        stmt = stmt.where(
            TradeRecord.reporter_iso3 == validate_iso3(reporter_iso3)
        )

    if partner_iso3:
        stmt = stmt.where(
            TradeRecord.partner_iso3 == validate_iso3(partner_iso3)
        )

    if year:
        stmt = stmt.where(TradeRecord.year == year)

    if flow:
        flow = flow.lower()

        if flow not in {"import", "export"}:
            raise HTTPException(
                400,
                "flow must be import or export.",
            )

        stmt = stmt.where(TradeRecord.flow == flow)

    rows = db.scalars(stmt.limit(2000)).all()

    return {
        "items": [
            {
                "id": row.id,
                "reporter_iso3": row.reporter_iso3,
                "partner_iso3": row.partner_iso3,
                "year": row.year,
                "flow": row.flow,
                "commodity": row.commodity,
                "value_usd": row.value_usd,
                "source": row.source,
                "source_url": row.source_url,
            }
            for row in rows
        ],
        "count": len(rows),
        "data_status": (
            "SOURCE_DATA" if rows else "NO_DATA_LOADED"
        ),
        "notice": (
            "Only imported source records are shown; "
            "no figures are fabricated."
        ),
    }


@app.post("/api/v1/trade")
def add_trade(
    payload: TradeCreate,
    db: Session = Depends(get_db),
):
    reporter = validate_iso3(payload.reporter_iso3)

    partner = (
        validate_iso3(payload.partner_iso3)
        if payload.partner_iso3 else None
    )

    row = TradeRecord(
        **{
            **payload.model_dump(),
            "reporter_iso3": reporter,
            "partner_iso3": partner,
        }
    )

    db.add(row)
    db.commit()
    db.refresh(row)

    return {
        "status": "saved",
        "id": row.id,
        "source": row.source,
    }


# --------------------------------------------------
# COUNTRY COMPARISON
# --------------------------------------------------

@app.get("/api/v1/comparison")
def comparison(
    countries: str = "IND,USA,CHN",
    db: Session = Depends(get_db),
):
    codes = list(dict.fromkeys(
        validate_iso3(code.strip())
        for code in countries.split(",")
        if code.strip()
    ))

    if not codes or len(codes) > 10:
        raise HTTPException(
            400,
            "Select between 1 and 10 country codes.",
        )

    rows = db.scalars(
        select(Country).where(Country.iso3.in_(codes))
    ).all()

    found = {row.iso3 for row in rows}

    observations = db.scalars(
        select(EconomicObservation)
        .where(EconomicObservation.iso3.in_(codes))
        .order_by(EconomicObservation.year.desc())
    ).all()

    latest = {}

    for item in observations:
        key = (item.iso3, item.indicator_code)

        if key not in latest:
            latest[key] = {
                "value": item.value,
                "year": item.year,
                "label": item.label,
                "unit": item.unit,
                "source": item.source,
            }

    return {
        "countries": [
            {
                "iso3": row.iso3,
                "name": row.name,
                "region": row.region,
                "currency": row.currency,
                "is_demo": row.is_demo,
                "indicators": {
                    key: latest.get((row.iso3, meta[0]))
                    for key, meta in INDICATORS.items()
                },
            }
            for row in rows
        ],
        "missing_country_codes": [
            code for code in codes if code not in found
        ],
        "data_status": (
            "SOURCE_DATA" if observations else "NO_DATA_LOADED"
        ),
    }


# --------------------------------------------------
# DASHBOARD OVERVIEW
# --------------------------------------------------

@app.get("/api/v1/dashboard/overview")
def dashboard_overview(
    db: Session = Depends(get_db),
):
    country_count = db.scalar(
        select(func.count(Country.id))
    ) or 0

    economic_count = db.scalar(
        select(func.count(EconomicObservation.id))
    ) or 0

    investment_count = db.scalar(
        select(func.count(InvestmentRecord.id))
    ) or 0

    trade_count = db.scalar(
        select(func.count(TradeRecord.id))
    ) or 0

    return {
        "countries_tracked": country_count,
        "economic_observations": economic_count,
        "investment_records": investment_count,
        "trade_records": trade_count,
        "data_status": (
            "SOURCE_DATA_AVAILABLE"
            if any([
                economic_count,
                investment_count,
                trade_count,
            ])
            else "REFERENCE_DIRECTORY_ONLY"
        ),
        "metrics": [
            {
                "label": "Countries tracked",
                "value": country_count,
                "unit": "countries",
            },
            {
                "label": "Economic observations",
                "value": economic_count,
                "unit": "records",
            },
            {
                "label": "Investment records",
                "value": investment_count,
                "unit": "records",
            },
            {
                "label": "Trade records",
                "value": trade_count,
                "unit": "records",
            },
        ],
    }


# --------------------------------------------------
# GLOBAL CURRENCY MARKETS
# --------------------------------------------------

@app.get("/api/v1/markets/fx")
def currency_rates(
    base: str = "USD",
    symbols: str = "INR,EUR,GBP,JPY",
):
    base = base.upper()

    currency_list = [
        item.strip().upper()
        for item in symbols.split(",")
        if item.strip()
    ]

    if not re.fullmatch(r"[A-Z]{3}", base) or not currency_list:
        raise HTTPException(
            400,
            "Invalid currency code or symbols.",
        )

    if (
        len(currency_list) > 20
        or any(
            not re.fullmatch(r"[A-Z]{3}", item)
            for item in currency_list
        )
    ):
        raise HTTPException(
            400,
            "Provide up to 20 valid three-letter currency codes.",
        )

    params = urlencode({
        "base": base,
        "symbols": ",".join(currency_list),
    })

    url = f"https://api.frankfurter.dev/v1/latest?{params}"

    try:
        with urlopen(url, timeout=15) as response:
            data = json.loads(
                response.read().decode("utf-8")
            )

        return {
            "source": "Frankfurter API",
            "data_status": "LATEST_AVAILABLE_REFERENCE_RATES",
            "base": data["base"],
            "date": data["date"],
            "rates": data["rates"],
            "notice": (
                "Daily reference rates, not tick-by-tick "
                "live trading quotes."
            ),
        }

    except HTTPError as exc:
        raise HTTPException(
            502,
            f"Currency provider returned HTTP {exc.code}.",
        )

    except (URLError, TimeoutError):
        raise HTTPException(
            502,
            "Currency provider unavailable.",
        )

    except (json.JSONDecodeError, KeyError, TypeError):
        raise HTTPException(
            502,
            "Invalid currency provider response.",
        )
