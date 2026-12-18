import re
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from .database import get_db
from .models import (
    Country,
    EconomicObservation,
    InvestmentRecord,
    TradeRecord,
)

router = APIRouter(
    prefix="/api/v1/assistant",
    tags=["WORLDVEST AI Assistant"],
)


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=1000)


def find_country(question: str, db: Session):
    countries = db.query(Country).all()
    q = question.lower()

    for country in countries:
        if country.iso3.lower() in q:
            return country

    for country in countries:
        if country.name.lower() in q:
            return country

    return None


def get_economic_data(db: Session, iso3: str):
    rows = (
        db.query(EconomicObservation)
        .filter(EconomicObservation.iso3 == iso3)
        .order_by(
            EconomicObservation.indicator_code,
            desc(EconomicObservation.year),
        )
        .all()
    )

    latest = {}

    for row in rows:
        if row.indicator_code not in latest:
            latest[row.indicator_code] = row

    return list(latest.values())


def get_trade_data(db: Session, iso3: str):
    rows = (
        db.query(
            TradeRecord.flow,
            func.sum(TradeRecord.value_usd),
            func.count(TradeRecord.id),
            func.max(TradeRecord.year),
        )
        .filter(TradeRecord.reporter_iso3 == iso3)
        .group_by(TradeRecord.flow)
        .all()
    )

    return {
        flow.lower(): {
            "value_usd": float(value or 0),
            "records": count,
            "latest_year": year,
        }
        for flow, value, count, year in rows
    }


def get_investment_data(db: Session, iso3: str):
    rows = (
        db.query(
            InvestmentRecord.flow,
            func.sum(InvestmentRecord.value_usd),
            func.count(InvestmentRecord.id),
            func.max(InvestmentRecord.year),
        )
        .filter(InvestmentRecord.iso3 == iso3)
        .group_by(InvestmentRecord.flow)
        .all()
    )

    return {
        flow.lower(): {
            "value_usd": float(value or 0),
            "records": count,
            "latest_year": year,
        }
        for flow, value, count, year in rows
    }


@router.post("/ask")
def ask_assistant(
    request: AssistantQuestion,
    db: Session = Depends(get_db),
):
    question = request.question.strip()
    q = question.lower()

    country = find_country(question, db)

    if not country:
        return {
            "success": True,
            "answer": (
                "I couldn't identify a country in your question. "
                "Please mention a country name or ISO3 code, "
                "such as India or IND."
            ),
            "data": None,
            "sources": [],
        }

    iso3 = country.iso3

    economic = get_economic_data(db, iso3)
    trade = get_trade_data(db, iso3)
    investment = get_investment_data(db, iso3)

    results = []
    sources = set()

    if any(word in q for word in [
        "gdp", "growth", "inflation", "population",
        "economic", "economy", "per capita"
    ]):
        for item in economic:
            results.append({
                "indicator": item.label,
                "value": item.value,
                "unit": item.unit,
                "year": item.year,
                "source": item.source,
            })
            sources.add(item.source)

    if any(word in q for word in [
        "trade", "export", "exports", "import", "imports"
    ]):
        for flow, item in trade.items():
            results.append({
                "category": f"Trade {flow}",
                **item,
            })
        sources.add("UN Comtrade")

    if any(word in q for word in [
        "investment", "fdi", "inflow", "outflow"
    ]):
        for flow, item in investment.items():
            results.append({
                "category": f"FDI {flow}",
                **item,
            })
        sources.add("World Bank Open Data")

    if not results:
        results = [
            {
                "category": "Economic indicators",
                "available_indicators": len(economic),
            },
            {
                "category": "Trade",
                "available_records": sum(
                    item["records"] for item in trade.values()
                ),
            },
            {
                "category": "Investment",
                "available_records": sum(
                    item["records"] for item in investment.values()
                ),
            },
        ]

    if not results or all(
        item.get("available_indicators", 0) == 0
        and item.get("available_records", 0) == 0
        for item in results
    ):
        answer = (
            f"I found {country.name}, but the database currently "
            "does not contain enough information to answer this question."
        )
    else:
        answer = (
            f"Here is the information available for {country.name} "
            f"({iso3}) in the WORLDVEST database. "
            "The figures below reflect the records currently stored; "
            "they may not represent complete national coverage."
        )

    return {
        "success": True,
        "country": {
            "name": country.name,
            "iso3": iso3,
            "region": country.region,
            "currency": country.currency,
        },
        "answer": answer,
        "data": results,
        "sources": sorted(sources),
        "data_note": (
            "Values are database-backed. Check each record's year and "
            "source before using it for investment decisions."
        ),
    }