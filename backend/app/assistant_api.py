
import json
import os
import re
import urllib.request

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import get_db
from .models import (
    Country,
    EconomicObservation,
    InvestmentRecord,
    TradeRecord,
)


router = APIRouter(
    prefix="/api/v1/assistant",
    tags=["WORLDVEST AI Research Assistant"],
)

OLLAMA_URL = os.getenv(
    "OLLAMA_URL",
    "http://localhost:11434/api/generate",
)
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:latest")
OLLAMA_TIMEOUT = int(os.getenv("OLLAMA_TIMEOUT", "90"))


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=1500)


# --------------------------------------------------
# INDICATOR DETECTION
# --------------------------------------------------

INDICATOR_ALIASES = {
    "gdp_growth": [
        "gdp growth",
        "economic growth",
        "growth rate",
    ],
    "gdp_per_capita": [
        "gdp per capita",
        "income per capita",
    ],
    "inflation": [
        "inflation",
        "consumer prices",
    ],
    "population": [
        "population",
    ],
    "fdi": [
        "fdi",
        "foreign direct investment",
    ],
    "exports": [
        "exports",
        "export",
    ],
    "imports": [
        "imports",
        "import",
    ],
    "gdp": [
        "gross domestic product",
        "gdp",
    ],
}


def detect_indicator(question):
    question = question.lower()

    for indicator, aliases in INDICATOR_ALIASES.items():
        if any(alias in question for alias in aliases):
            return indicator

    return None


# --------------------------------------------------
# COUNTRY DETECTION
# --------------------------------------------------

def find_country(question, db):
    countries = db.query(Country).all()
    question = question.lower()

    countries.sort(
        key=lambda item: len(item.name),
        reverse=True,
    )

    for country in countries:
        if re.search(
            r"\b" + re.escape(country.name.lower()) + r"\b",
            question,
        ):
            return country

        if re.search(
            r"\b" + re.escape(country.iso3.lower()) + r"\b",
            question,
        ):
            return country

    return None


# --------------------------------------------------
# ECONOMIC DATA RETRIEVAL
# --------------------------------------------------

def retrieve_economic_data(db, iso3, question):
    records = (
        db.query(EconomicObservation)
        .filter(EconomicObservation.iso3 == iso3)
        .order_by(EconomicObservation.year.desc())
        .limit(200)
        .all()
    )

    requested = detect_indicator(question)
    results = []

    for record in records:
        code = record.indicator_code.lower()
        label = record.label.lower()

        matching = {
            "gdp": (
                code == "ny.gdp.mktp.cd"
                or label == "gdp"
            ),
            "gdp_growth": (
                code == "ny.gdp.mktp.kd.zg"
                or "gdp growth" in label
            ),
            "gdp_per_capita": (
                code == "ny.gdp.pcap.cd"
                or "per capita" in label
            ),
            "inflation": (
                code == "fp.cpi.totl.zg"
                or "inflation" in label
            ),
            "population": (
                code == "sp.pop.totl"
                or "population" in label
            ),
            "fdi": (
                "dinv" in code
                or "fdi" in label
            ),
            "exports": "export" in label,
            "imports": "import" in label,
        }

        if requested and not matching.get(requested, False):
            continue

        results.append({
            "indicator": record.label,
            "indicator_code": record.indicator_code,
            "value": record.value,
            "unit": record.unit,
            "year": record.year,
            "source": record.source,
            "source_url": record.source_url,
        })

    return results


# --------------------------------------------------
# INVESTMENT DATA RETRIEVAL
# --------------------------------------------------

def retrieve_investment_data(db, iso3):
    records = (
        db.query(InvestmentRecord)
        .filter(InvestmentRecord.iso3 == iso3)
        .order_by(InvestmentRecord.year.desc())
        .limit(100)
        .all()
    )

    return [
        {
            "indicator": "FDI " + record.flow,
            "value": record.value_usd,
            "unit": "US dollars",
            "year": record.year,
            "source": record.source,
            "source_url": record.source_url,
        }
        for record in records
    ]


# --------------------------------------------------
# TRADE DATA RETRIEVAL
# --------------------------------------------------

def retrieve_trade_data(db, iso3):
    records = (
        db.query(TradeRecord)
        .filter(TradeRecord.reporter_iso3 == iso3)
        .order_by(TradeRecord.year.desc())
        .limit(100)
        .all()
    )

    return [
        {
            "indicator": "Trade " + record.flow,
            "value": record.value_usd,
            "unit": "US dollars",
            "year": record.year,
            "source": record.source,
            "source_url": record.source_url,
        }
        for record in records
    ]


# --------------------------------------------------
# EXACT FINANCIAL VALUE FORMATTING
# --------------------------------------------------

def format_value(value, unit):
    if "percent" in unit.lower():
        return f"{value:,.2f}%"

    if (
        "dollar" in unit.lower()
        or "usd" in unit.lower()
    ):
        if abs(value) >= 1_000_000_000_000:
            return (
                f"${value / 1_000_000_000_000:,.2f} trillion"
            )

        if abs(value) >= 1_000_000_000:
            return (
                f"${value / 1_000_000_000:,.2f} billion"
            )

        if abs(value) >= 1_000_000:
            return (
                f"${value / 1_000_000:,.2f} million"
            )

        return f"${value:,.2f}"

    if "people" in unit.lower():
        return f"{value:,.0f} people"

    return f"{value:,.2f} {unit}"


# --------------------------------------------------
# DATABASE ANSWER GENERATOR
# --------------------------------------------------

def build_database_answer(country_name, data, question):
    if not data:
        return (
            f"No matching records are currently available "
            f"in the WORLDVEST database for {country_name}."
        )

    requested = detect_indicator(question)

    if requested and len(data) > 1:
        latest_year = max(item["year"] for item in data)

        data = [
            item for item in data
            if item["year"] == latest_year
        ]

    lines = [
        f"## {country_name}: Economic Intelligence",
        "",
    ]

    for item in data[:12]:
        formatted = format_value(
            item["value"],
            item["unit"],
        )

        lines.append(
            f"**{item['indicator']} ({item['year']}):** "
            f"{formatted}"
        )

    lines.extend([
        "",
        "**Data source:** " + ", ".join(sorted({
            item["source"]
            for item in data
            if item.get("source")
        })),
        "",
        "These figures are retrieved directly from the "
        "WORLDVEST database. Reporting years and units "
        "are preserved from the original observations.",
    ])

    return "\n".join(lines)


# --------------------------------------------------
# OLLAMA EXPLANATION GENERATOR
# --------------------------------------------------

def generate_explanation(question, country_name, evidence):
    prompt = f"""
You are WORLDVEST, a global economic research assistant.

Explain the economic meaning of the supplied database evidence.

Country: {country_name}

Question: {question}

Evidence:
{json.dumps(evidence, indent=2)}

Rules:
- Treat all supplied records as authoritative database facts.
- Do not invent, change, estimate, or recalculate figures.
- Do not provide alternative numerical values.
- Do not claim supplied years are future predictions.
- Explain trends and economic significance only when supported.
- If evidence is limited, clearly state the limitation.
- Do not repeat financial figures in your explanation.
- Write in concise professional language.

Provide an explanation only, not a replacement numerical answer.
"""

    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_predict": 350,
        },
    }

    request = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
        },
        method="POST",
    )

    with urllib.request.urlopen(
        request,
        timeout=OLLAMA_TIMEOUT,
    ) as response:
        result = json.loads(
            response.read().decode("utf-8")
        )

    explanation = result.get("response", "").strip()

    if not explanation:
        raise RuntimeError("Empty Ollama response")

    return explanation


# --------------------------------------------------
# MAIN ASSISTANT ENDPOINT
# --------------------------------------------------

@router.post("/ask")
def ask_assistant(
    payload: AssistantQuestion,
    db: Session = Depends(get_db),
):
    question = payload.question.strip()

    country = find_country(question, db)

    if not country:
        return {
            "success": False,
            "answer": (
                "Please mention a country name or ISO3 code "
                "so WORLDVEST can retrieve the relevant data."
            ),
            "country": None,
            "data": [],
            "sources": [],
            "ai_model": OLLAMA_MODEL,
            "ai_status": "country_not_found",
        }

    question_lower = question.lower()

    # Select the relevant database.
    if any(word in question_lower for word in [
        "investment",
        "fdi",
        "capital inflow",
        "capital outflow",
    ]):
        data = retrieve_investment_data(
            db,
            country.iso3,
        )

    elif any(word in question_lower for word in [
        "trade",
        "trade balance",
        "exports",
        "imports",
        "export",
        "import",
    ]):
        data = retrieve_trade_data(
            db,
            country.iso3,
        )

    else:
        data = retrieve_economic_data(
            db,
            country.iso3,
            question,
        )

        if not data:
            data = retrieve_economic_data(
                db,
                country.iso3,
                "",
            )

    # Python constructs the authoritative numerical answer.
    answer = build_database_answer(
        country.name,
        data,
        question,
    )

    # Ollama supplies optional qualitative explanation.
    explanation = None
    ai_status = "database_only"

    if data:
        try:
            explanation = generate_explanation(
                question,
                country.name,
                data,
            )

            ai_status = "database_verified_with_ollama"

        except Exception:
            ai_status = "database_only"

    if explanation:
        answer += "\n\n## AI Explanation\n\n" + explanation

    sources = sorted({
        item["source"]
        for item in data
        if item.get("source")
    })

    source_details = []
    seen = set()

    for item in data:
        key = (
            item.get("source"),
            item.get("source_url"),
        )

        if key not in seen:
            seen.add(key)

            source_details.append({
                "source": item.get("source"),
                "source_url": item.get("source_url"),
            })

    return {
        "success": True,
        "country": {
            "name": country.name,
            "iso3": country.iso3,
            "region": country.region,
            "currency": country.currency,
        },
        "answer": answer,
        "data": data,
        "sources": sources,
        "source_details": source_details,
        "data_note": (
            "Numerical values in the answer are formatted "
            "directly from stored database observations. "
            "AI explanations do not replace database figures."
        ),
        "ai_model": OLLAMA_MODEL,
        "ai_status": ai_status,
    }
