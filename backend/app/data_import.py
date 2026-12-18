
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Country, EconomicObservation


router = APIRouter(
    prefix="/api/v1/data/import",
    tags=["Data Import"],
)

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


# --------------------------------------------------
# WORLD BANK API FETCH
# --------------------------------------------------

def fetch_indicator(iso3, indicator_code, start_year, end_year):

    params = urlencode({
        "format": "json",
        "date": f"{start_year}:{end_year}",
        "per_page": 1000,
    })

    url = (
        f"{WORLD_BANK_BASE}/country/{iso3}/"
        f"indicator/{indicator_code}?{params}"
    )

    request = Request(
        url,
        headers={
            "User-Agent": "WORLDVEST/1.0",
            "Accept": "application/json",
        },
    )

    try:
        with urlopen(request, timeout=25) as response:
            payload = json.loads(
                response.read().decode("utf-8")
            )

        if not isinstance(payload, list) or len(payload) < 2:
            raise ValueError("Unexpected World Bank response.")

        metadata = payload[0] or {}
        observations = payload[1] or []

        total_pages = int(metadata.get("pages", 1))

        for page in range(2, total_pages + 1):

            page_params = urlencode({
                "format": "json",
                "date": f"{start_year}:{end_year}",
                "per_page": 1000,
                "page": page,
            })

            page_url = (
                f"{WORLD_BANK_BASE}/country/{iso3}/"
                f"indicator/{indicator_code}?{page_params}"
            )

            page_request = Request(
                page_url,
                headers={
                    "User-Agent": "WORLDVEST/1.0",
                    "Accept": "application/json",
                },
            )

            with urlopen(page_request, timeout=25) as response:
                page_data = json.loads(
                    response.read().decode("utf-8")
                )

            if isinstance(page_data, list) and len(page_data) > 1:
                observations.extend(page_data[1] or [])

        result = []

        for item in observations:
            if item.get("value") is not None:
                result.append({
                    "year": int(item["date"]),
                    "value": float(item["value"]),
                })

        return result, url

    except HTTPError as exc:
        raise RuntimeError(
            f"World Bank HTTP error: {exc.code}"
        ) from exc

    except (URLError, TimeoutError) as exc:
        raise RuntimeError(
            "World Bank connection failed or timed out."
        ) from exc

    except (
        json.JSONDecodeError,
        ValueError,
        TypeError,
        KeyError,
    ) as exc:
        raise RuntimeError(
            "World Bank returned an invalid response."
        ) from exc


# --------------------------------------------------
# IMPORT ONE COUNTRY
# --------------------------------------------------

def import_country(db, country, start_year, end_year):

    results = []

    inserted_total = 0
    updated_total = 0
    received_total = 0

    for key, (indicator_code, label, unit) in INDICATORS.items():

        try:
            observations, source_url = fetch_indicator(
                country.iso3,
                indicator_code,
                start_year,
                end_year,
            )

            inserted = 0
            updated = 0

            for observation in observations:

                existing = db.scalar(
                    select(EconomicObservation).where(
                        EconomicObservation.iso3 == country.iso3,
                        EconomicObservation.indicator_code == indicator_code,
                        EconomicObservation.year == observation["year"],
                    )
                )

                if existing:

                    existing.label = label
                    existing.value = observation["value"]
                    existing.unit = unit
                    existing.source = "World Bank Open Data"
                    existing.source_url = source_url
                    existing.retrieved_at = datetime.utcnow()

                    updated += 1

                else:

                    db.add(EconomicObservation(
                        iso3=country.iso3,
                        indicator_code=indicator_code,
                        label=label,
                        value=observation["value"],
                        unit=unit,
                        year=observation["year"],
                        source="World Bank Open Data",
                        source_url=source_url,
                        retrieved_at=datetime.utcnow(),
                    ))

                    inserted += 1

            db.commit()

            inserted_total += inserted
            updated_total += updated
            received_total += len(observations)

            results.append({
                "indicator": key,
                "code": indicator_code,
                "status": "success",
                "received": len(observations),
                "inserted": inserted,
                "updated": updated,
            })

        except Exception as exc:

            db.rollback()

            results.append({
                "indicator": key,
                "code": indicator_code,
                "status": "failed",
                "error": str(exc),
            })

    successful = sum(
        1 for item in results
        if item["status"] == "success"
    )

    status = (
        "success"
        if successful == len(INDICATORS)
        else "partial_success"
        if successful > 0
        else "failed"
    )

    return {
        "country": country.name,
        "iso3": country.iso3,
        "status": status,

        "summary": {
            "indicators_requested": len(INDICATORS),
            "indicators_succeeded": successful,
            "observations_received": received_total,
            "records_inserted": inserted_total,
            "records_updated": updated_total,
        },

        "results": results,
    }


# --------------------------------------------------
# AVAILABLE INDICATORS
# --------------------------------------------------

@router.get("/world-bank/indicators")
def available_indicators():

    return {
        "source": "World Bank Open Data",

        "indicators": [
            {
                "key": key,
                "code": value[0],
                "label": value[1],
                "unit": value[2],
            }

            for key, value in INDICATORS.items()
        ],
    }


# --------------------------------------------------
# BULK COUNTRY IMPORT
# IMPORTANT: Keep this route ABOVE {iso3}
# --------------------------------------------------

@router.post("/world-bank/bulk")
def bulk_import_world_bank(
    start_year: int = Query(2015, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
):

    if start_year > end_year:
        raise HTTPException(
            400,
            "Invalid year range."
        )

    countries = db.scalars(
        select(Country)
        .order_by(Country.name)
        .limit(limit)
    ).all()

    if not countries:
        raise HTTPException(
            404,
            "No countries found in the WORLDVEST directory."
        )

    country_results = []

    for country in countries:

        try:
            result = import_country(
                db,
                country,
                start_year,
                end_year,
            )

            country_results.append(result)

        except Exception as exc:

            db.rollback()

            country_results.append({
                "country": country.name,
                "iso3": country.iso3,
                "status": "failed",
                "error": str(exc),
            })

    successful = sum(
        1 for item in country_results
        if item["status"] == "success"
    )

    partial = sum(
        1 for item in country_results
        if item["status"] == "partial_success"
    )

    failed = sum(
        1 for item in country_results
        if item["status"] == "failed"
    )

    overall_status = (
        "success"
        if failed == 0 and partial == 0
        else "partial_success"
        if successful + partial > 0
        else "failed"
    )

    return {
        "status": overall_status,

        "source": "World Bank Open Data",

        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },

        "summary": {
            "countries_requested": len(countries),
            "countries_successful": successful,
            "countries_partial": partial,
            "countries_failed": failed,

            "total_observations_received": sum(
                item.get("summary", {}).get(
                    "observations_received", 0
                )
                for item in country_results
            ),

            "total_records_inserted": sum(
                item.get("summary", {}).get(
                    "records_inserted", 0
                )
                for item in country_results
            ),

            "total_records_updated": sum(
                item.get("summary", {}).get(
                    "records_updated", 0
                )
                for item in country_results
            ),
        },

        "countries": country_results,

        "notice": (
            "Countries are taken from the existing WORLDVEST directory. "
            "Existing observations are updated, not duplicated. "
            "Missing source observations are not converted to zero."
        ),
    }


# --------------------------------------------------
# SINGLE COUNTRY IMPORT
# Keep this route AFTER the bulk route
# --------------------------------------------------

@router.post("/world-bank/{iso3}")
def import_world_bank_data(
    iso3: str,
    start_year: int = Query(2015, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db),
):

    code = iso3.strip().upper()

    if len(code) != 3 or not code.isalpha():
        raise HTTPException(
            400,
            "Invalid ISO3 country code."
        )

    if start_year > end_year:
        raise HTTPException(
            400,
            "Invalid year range."
        )

    country = db.scalar(
        select(Country).where(Country.iso3 == code)
    )

    if not country:
        raise HTTPException(
            404,
            f"{code} is not in the WORLDVEST country directory."
        )

    result = import_country(
        db,
        country,
        start_year,
        end_year,
    )

    return {
        "status": result["status"],

        "country": country.name,
        "iso3": code,

        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },

        "source": "World Bank Open Data",

        "summary": result["summary"],

        "results": result["results"],

        "notice": (
            "Only source observations are stored. "
            "Missing values are not converted to zero."
        ),
    }
