
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from .database import get_db
from .models import (
    Country,
    EconomicObservation,
    InvestmentRecord,
    TradeRecord,
)

router = APIRouter(
    prefix="/api/v1/risk-analysis",
    tags=["Country Risk Analysis"],
)


def latest_economic(db, iso3, keywords, codes=None):
    query = (
        db.query(EconomicObservation)
        .filter(EconomicObservation.iso3 == iso3)
    )

    records = query.order_by(
        EconomicObservation.year.desc()
    ).all()

    for record in records:
        label = record.label.lower()
        code = record.indicator_code.lower()

        code_match = codes and code in [
            item.lower() for item in codes
        ]

        label_match = any(
            keyword in label for keyword in keywords
        )

        if code_match or label_match:
            return {
                "value": record.value,
                "year": record.year,
                "unit": record.unit,
                "source": record.source,
                "source_url": record.source_url,
                "label": record.label,
            }

    return None


def get_investment_data(db, iso3):
    records = (
        db.query(InvestmentRecord)
        .filter(InvestmentRecord.iso3 == iso3)
        .order_by(InvestmentRecord.year.desc())
        .limit(100)
        .all()
    )

    if not records:
        return None

    latest_year = max(record.year for record in records)

    latest_records = [
        record for record in records
        if record.year == latest_year
    ]

    inflows = sum(
        record.value_usd
        for record in latest_records
        if record.flow.lower() == "inflow"
    )

    outflows = sum(
        record.value_usd
        for record in latest_records
        if record.flow.lower() == "outflow"
    )

    return {
        "year": latest_year,
        "inflows_usd": inflows,
        "outflows_usd": outflows,
        "source": sorted(set(
            record.source for record in latest_records
        )),
        "records": len(latest_records),
    }


def get_trade_data(db, iso3):
    records = (
        db.query(TradeRecord)
        .filter(TradeRecord.reporter_iso3 == iso3)
        .order_by(TradeRecord.year.desc())
        .limit(200)
        .all()
    )

    if not records:
        return None

    latest_year = max(record.year for record in records)

    latest_records = [
        record for record in records
        if record.year == latest_year
    ]

    exports = sum(
        record.value_usd
        for record in latest_records
        if record.flow.lower() == "export"
    )

    imports = sum(
        record.value_usd
        for record in latest_records
        if record.flow.lower() == "import"
    )

    return {
        "year": latest_year,
        "exports_usd": exports,
        "imports_usd": imports,
        "trade_balance_usd": exports - imports,
        "records": len(latest_records),
        "source": sorted(set(
            record.source for record in latest_records
        )),
        "coverage_note": (
            "Calculated from stored trade records only. "
            "The result may be incomplete if source imports "
            "or partner coverage are incomplete."
        ),
    }


def evaluate_indicator(name, item):
    if item is None:
        return {
            "indicator": name,
            "status": "insufficient_data",
            "value": None,
            "risk_points": None,
            "explanation": "No matching source observation is available.",
        }

    value = float(item["value"])

    if name == "gdp_growth":
        if value < 0:
            points = 3
            status = "high"
            explanation = "Negative GDP growth indicates economic contraction."
        elif value < 2:
            points = 2
            status = "moderate"
            explanation = "GDP growth is relatively low."
        else:
            points = 0
            status = "low"
            explanation = "GDP growth is not triggering the configured risk threshold."

    elif name == "inflation":
        if value >= 10:
            points = 3
            status = "high"
            explanation = "High inflation may weaken purchasing power and economic stability."
        elif value >= 5:
            points = 2
            status = "moderate"
            explanation = "Elevated inflation may create economic pressure."
        elif value < 0:
            points = 2
            status = "moderate"
            explanation = "Negative inflation may indicate deflation."
        else:
            points = 0
            status = "low"
            explanation = "Inflation is not triggering the configured risk threshold."

    elif name == "gdp_per_capita":
        if value < 1500:
            points = 3
            status = "high"
            explanation = "Low GDP per capita indicates lower average economic output per person."
        elif value < 5000:
            points = 2
            status = "moderate"
            explanation = "GDP per capita is below the configured reference threshold."
        else:
            points = 0
            status = "low"
            explanation = "GDP per capita is above the configured reference threshold."

    else:
        return {
            "indicator": name,
            "status": "insufficient_data",
            "value": value,
            "risk_points": None,
            "explanation": "No scoring rule is configured.",
        }

    return {
        "indicator": name,
        "status": status,
        "value": value,
        "year": item["year"],
        "unit": item["unit"],
        "source": item["source"],
        "source_url": item.get("source_url"),
        "risk_points": points,
        "explanation": explanation,
    }


@router.get("/{iso3}")
def country_risk_analysis(
    iso3: str,
    db: Session = Depends(get_db),
):
    iso3 = iso3.upper()

    country = (
        db.query(Country)
        .filter(Country.iso3 == iso3)
        .first()
    )

    if not country:
        raise HTTPException(
            status_code=404,
            detail="Country not found.",
        )

    economic = {
        "gdp_growth": latest_economic(
            db,
            iso3,
            ["gdp growth", "economic growth"],
            ["NY.GDP.MKTP.KD.ZG"],
        ),
        "inflation": latest_economic(
            db,
            iso3,
            ["inflation", "consumer prices"],
            ["FP.CPI.TOTL.ZG"],
        ),
        "gdp_per_capita": latest_economic(
            db,
            iso3,
            ["gdp per capita"],
            ["NY.GDP.PCAP.CD"],
        ),
    }

    investment = get_investment_data(db, iso3)
    trade = get_trade_data(db, iso3)

    indicators = [
        evaluate_indicator(name, item)
        for name, item in economic.items()
    ]

    # FDI is displayed as supporting information.
    # It is not scored without a reliable country-size denominator
    # and a comparable historical series.
    fdi = None

    if investment:
        fdi = {
            "year": investment["year"],
            "inflows_usd": investment["inflows_usd"],
            "outflows_usd": investment["outflows_usd"],
            "source": investment["source"],
            "records": investment["records"],
            "status": "informational_only",
        }

    # Trade balance is informational until coverage is verified.
    trade_result = None

    if trade:
        trade_result = {
            **trade,
            "status": "informational_only",
        }

    scored = [
        item for item in indicators
        if item["risk_points"] is not None
    ]

    missing_count = len(indicators) - len(scored)

    total_points = sum(
        item["risk_points"] for item in scored
    )

    if len(scored) < 2:
        overall_status = "insufficient_data"
        overall_label = "Insufficient Data"
    elif total_points >= 6:
        overall_status = "high"
        overall_label = "High Risk"
    elif total_points >= 3:
        overall_status = "moderate"
        overall_label = "Moderate Risk"
    else:
        overall_status = "low"
        overall_label = "Low Risk"

    return {
        "success": True,
        "country": {
            "name": country.name,
            "iso3": country.iso3,
            "region": country.region,
            "currency": country.currency,
        },
        "risk_assessment": {
            "status": overall_status,
            "label": overall_label,
            "score": total_points if len(scored) >= 2 else None,
            "maximum_score": 9,
            "indicators_scored": len(scored),
            "indicators_missing": missing_count,
            "methodology": (
                "Rule-based screening using GDP growth, inflation "
                "and GDP per capita. This is an educational "
                "indicator screen, not a credit rating or investment recommendation."
            ),
        },
        "indicators": indicators,
        "investment_information": fdi,
        "trade_information": trade_result,
        "data_coverage": {
            "economic_indicators_available": len(scored),
            "economic_indicators_expected": 3,
            "investment_records_available": (
                investment["records"] if investment else 0
            ),
            "trade_records_available": (
                trade["records"] if trade else 0
            ),
        },
    }
