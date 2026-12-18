
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select, func, case

from .database import get_db
from .models import (
    Country,
    EconomicObservation,
    InvestmentRecord,
    TradeRecord,
)

router = APIRouter(
    prefix="/api/v1",
    tags=["Country Intelligence"]
)

INDICATORS = {
    "gdp_usd": "NY.GDP.MKTP.CD",
    "gdp_per_capita": "NY.GDP.PCAP.CD",
    "gdp_growth": "NY.GDP.MKTP.KD.ZG",
    "inflation": "FP.CPI.TOTL.ZG",
    "population": "SP.POP.TOTL",
    "fdi_usd": "BX.KLT.DINV.CD.WD",
    "exports_usd": "NE.EXP.GNFS.CD",
    "imports_usd": "NE.IMP.GNFS.CD",
}


def get_country(db: Session, iso3: str):
    code = iso3.upper()

    country = db.scalar(
        select(Country).where(Country.iso3 == code)
    )

    if not country:
        raise HTTPException(
            status_code=404,
            detail=f"Country {code} not found."
        )

    return country


def get_latest_indicators(db: Session, iso3: str):
    observations = db.scalars(
        select(EconomicObservation)
        .where(EconomicObservation.iso3 == iso3)
        .order_by(EconomicObservation.year.desc())
    ).all()

    latest = {}

    for row in observations:
        if row.indicator_code not in latest:
            latest[row.indicator_code] = {
                "value": row.value,
                "label": row.label,
                "unit": row.unit,
                "year": row.year,
                "source": row.source,
                "source_url": row.source_url,
                "status": "SOURCE_DATA",
            }

    result = {}

    for key, indicator_code in INDICATORS.items():
        result[key] = latest.get(
            indicator_code,
            {
                "value": None,
                "year": None,
                "source": None,
                "status": "NOT_LOADED",
            }
        )

    return result


def get_trade_totals(db: Session, iso3: str):
    row = db.query(
        func.coalesce(
            func.sum(
                case(
                    (TradeRecord.flow == "export",
                     TradeRecord.value_usd),
                    else_=0
                )
            ), 0
        ).label("exports"),

        func.coalesce(
            func.sum(
                case(
                    (TradeRecord.flow == "import",
                     TradeRecord.value_usd),
                    else_=0
                )
            ), 0
        ).label("imports"),

        func.count(TradeRecord.id).label("records")

    ).filter(
        TradeRecord.reporter_iso3 == iso3
    ).first()

    exports = float(row.exports or 0)
    imports = float(row.imports or 0)

    return {
        "exports_usd": exports,
        "imports_usd": imports,
        "trade_balance_usd": exports - imports,
        "records_available": row.records,
        "status": "SOURCE_DATA" if row.records else "NOT_LOADED",
    }


def get_investment_totals(db: Session, iso3: str):
    row = db.query(
        func.coalesce(
            func.sum(
                case(
                    (InvestmentRecord.flow == "inflow",
                     InvestmentRecord.value_usd),
                    else_=0
                )
            ), 0
        ).label("inflows"),

        func.coalesce(
            func.sum(
                case(
                    (InvestmentRecord.flow == "outflow",
                     InvestmentRecord.value_usd),
                    else_=0
                )
            ), 0
        ).label("outflows"),

        func.count(InvestmentRecord.id).label("records")

    ).filter(
        InvestmentRecord.iso3 == iso3
    ).first()

    return {
        "inflows_usd": float(row.inflows or 0),
        "outflows_usd": float(row.outflows or 0),
        "records_available": row.records,
        "status": "SOURCE_DATA" if row.records else "NOT_LOADED",
    }


# --------------------------------------------------
# UNIFIED COUNTRY INTELLIGENCE
# --------------------------------------------------

@router.get("/country-intelligence/{iso3}")
def country_intelligence(
    iso3: str,
    db: Session = Depends(get_db)
):
    country = get_country(db, iso3)
    code = country.iso3

    indicators = get_latest_indicators(db, code)
    trade = get_trade_totals(db, code)
    investment = get_investment_totals(db, code)

    economic_loaded = sum(
        1 for item in indicators.values()
        if item["status"] == "SOURCE_DATA"
    )

    return {
        "country": {
            "iso3": country.iso3,
            "name": country.name,
            "region": country.region,
            "currency": country.currency,
            "is_demo": country.is_demo,
        },

        "economic_indicators": indicators,

        "trade_intelligence": trade,

        "investment_intelligence": investment,

        "coverage": {
            "economic_indicators_loaded": economic_loaded,
            "economic_indicators_available": len(INDICATORS),
            "trade_records": trade["records_available"],
            "investment_records": investment["records_available"],
        },

        "data_notice": (
            "Figures are calculated from observations currently stored "
            "in WORLDVEST. Missing data is not estimated. Trade and "
            "investment totals may represent incomplete coverage."
        ),
    }


# --------------------------------------------------
# COUNTRY ECONOMIC HISTORY
# --------------------------------------------------

@router.get("/country-intelligence/{iso3}/economic-history")
def economic_history(
    iso3: str,
    start_year: int = Query(2000, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db)
):
    code = iso3.upper()
    get_country(db, code)

    if start_year > end_year:
        raise HTTPException(
            400,
            "start_year cannot exceed end_year."
        )

    rows = db.scalars(
        select(EconomicObservation)
        .where(
            EconomicObservation.iso3 == code,
            EconomicObservation.year.between(
                start_year, end_year
            ),
            EconomicObservation.indicator_code.in_(
                list(INDICATORS.values())
            )
        )
        .order_by(
            EconomicObservation.year,
            EconomicObservation.indicator_code
        )
    ).all()

    history = {}

    for row in rows:
        year_data = history.setdefault(
            row.year,
            {"year": row.year}
        )

        key = next(
            (
                name for name, indicator_code in INDICATORS.items()
                if indicator_code == row.indicator_code
            ),
            None
        )

        if key:
            year_data[key] = {
                "value": row.value,
                "unit": row.unit,
                "source": row.source,
            }

    return {
        "iso3": code,
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "history": [
            history[year] for year in sorted(history)
        ],
        "records_available": len(rows),
        "data_status": (
            "SOURCE_DATA" if rows else "NO_DATA_LOADED"
        ),
    }


# --------------------------------------------------
# COUNTRY TRADE SUMMARY
# --------------------------------------------------

@router.get("/trade-intelligence/{iso3}/summary")
def trade_summary(
    iso3: str,
    db: Session = Depends(get_db)
):
    country = get_country(db, iso3)
    result = get_trade_totals(db, country.iso3)

    return {
        "country": country.name,
        "iso3": country.iso3,
        **result,
        "data_notice": (
            "Calculated from records currently stored in WORLDVEST. "
            "Coverage may be incomplete."
        )
    }


# --------------------------------------------------
# COUNTRY TRADE HISTORY
# --------------------------------------------------

@router.get("/trade-intelligence/{iso3}/history")
def trade_history(
    iso3: str,
    start_year: int = Query(2000, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db)
):
    code = iso3.upper()
    get_country(db, code)

    if start_year > end_year:
        raise HTTPException(
            400,
            "start_year cannot exceed end_year."
        )

    rows = db.query(
        TradeRecord.year,

        func.sum(
            case(
                (TradeRecord.flow == "export",
                 TradeRecord.value_usd),
                else_=0
            )
        ).label("exports"),

        func.sum(
            case(
                (TradeRecord.flow == "import",
                 TradeRecord.value_usd),
                else_=0
            )
        ).label("imports")

    ).filter(
        TradeRecord.reporter_iso3 == code,
        TradeRecord.year.between(start_year, end_year)
    ).group_by(
        TradeRecord.year
    ).order_by(
        TradeRecord.year
    ).all()

    return {
        "iso3": code,
        "history": [
            {
                "year": row.year,
                "exports_usd": float(row.exports or 0),
                "imports_usd": float(row.imports or 0),
                "trade_balance_usd": float(
                    (row.exports or 0) - (row.imports or 0)
                )
            }
            for row in rows
        ],
        "data_status": (
            "SOURCE_DATA" if rows else "NO_DATA_LOADED"
        ),
    }


# --------------------------------------------------
# TRADE PARTNERS
# --------------------------------------------------

@router.get("/trade-intelligence/{iso3}/partners")
def trade_partners(
    iso3: str,
    flow: str = Query("export"),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    code = iso3.upper()
    get_country(db, code)

    flow = flow.lower()

    if flow not in {"export", "import"}:
        raise HTTPException(
            400,
            "flow must be export or import."
        )

    rows = db.query(
        TradeRecord.partner_iso3,
        func.sum(TradeRecord.value_usd).label("total_value")
    ).filter(
        TradeRecord.reporter_iso3 == code,
        TradeRecord.flow == flow,
        TradeRecord.partner_iso3.isnot(None)
    ).group_by(
        TradeRecord.partner_iso3
    ).order_by(
        func.sum(TradeRecord.value_usd).desc()
    ).limit(limit).all()

    return {
        "iso3": code,
        "flow": flow,
        "partners": [
            {
                "partner_iso3": row.partner_iso3,
                "value_usd": float(row.total_value or 0)
            }
            for row in rows
        ],
        "data_notice": (
            "Partner rankings require bilateral trade records. "
            "Total-world aggregates cannot provide partner rankings."
        )
    }
