
from datetime import datetime
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json
import re
import time

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Country, InvestmentRecord

router = APIRouter(
    prefix="/api/v1/data/import/investments",
    tags=["Investment Data Import"]
)

WORLD_BANK_BASE = "https://api.worldbank.org/v2"
REQUEST_TIMEOUT = 45
MAX_RETRIES = 3

FDI_INDICATORS = {
    "inflow": "BX.KLT.DINV.CD.WD",
    "outflow": "BM.KLT.DINV.CD.WD",
}


def request_world_bank(url: str):
    """
    Request World Bank data with automatic retries.

    Retries temporary network errors, rate limits and server errors.
    """

    headers = {
        "User-Agent": "WORLDVEST/1.0 (Economic Research Platform)",
        "Accept": "application/json",
    }

    last_error = None

    for attempt in range(MAX_RETRIES):
        request = Request(url, headers=headers)

        try:
            with urlopen(request, timeout=REQUEST_TIMEOUT) as response:
                payload = json.loads(
                    response.read().decode("utf-8")
                )

            if not isinstance(payload, list) or len(payload) < 2:
                raise RuntimeError(
                    "World Bank returned an unexpected response format."
                )

            if isinstance(payload[0], dict) and payload[0].get("message"):
                raise RuntimeError(
                    f"World Bank API message: {payload[0]['message']}"
                )

            return payload

        except HTTPError as exc:
            last_error = exc

            # Retry temporary provider errors.
            if exc.code not in {408, 429, 500, 502, 503, 504}:
                raise RuntimeError(
                    f"World Bank returned HTTP {exc.code}."
                ) from exc

        except (URLError, TimeoutError, ConnectionError) as exc:
            last_error = exc

        except json.JSONDecodeError as exc:
            last_error = exc

        if attempt < MAX_RETRIES - 1:
            # 2 seconds, then 4 seconds.
            time.sleep(2 ** (attempt + 1))

    raise RuntimeError(
        f"World Bank request failed after {MAX_RETRIES} attempts: "
        f"{last_error}"
    )


def fetch_fdi(
    iso3: str,
    indicator: str,
    start_year: int,
    end_year: int
):
    """
    Fetch one FDI indicator from the World Bank API.
    Handles multiple API pages.
    """

    params = urlencode({
        "format": "json",
        "date": f"{start_year}:{end_year}",
        "per_page": 1000,
        "page": 1,
    })

    url = (
        f"{WORLD_BANK_BASE}/country/{iso3}/indicator/"
        f"{indicator}?{params}"
    )

    payload = request_world_bank(url)

    metadata = payload[0] or {}
    observations = payload[1] or []

    total_pages = int(metadata.get("pages", 1))

    # Fetch remaining pages with the same retry mechanism.
    for page in range(2, total_pages + 1):
        page_params = urlencode({
            "format": "json",
            "date": f"{start_year}:{end_year}",
            "per_page": 1000,
            "page": page,
        })

        page_url = (
            f"{WORLD_BANK_BASE}/country/{iso3}/indicator/"
            f"{indicator}?{page_params}"
        )

        page_payload = request_world_bank(page_url)
        observations.extend(page_payload[1] or [])

    results = []

    for item in observations:
        value = item.get("value")
        year = item.get("date")

        if value is None or year is None:
            continue

        try:
            results.append({
                "year": int(year),
                "value": float(value),
            })
        except (ValueError, TypeError):
            continue

    return results, url


def import_country_fdi(
    db: Session,
    country: Country,
    start_year: int,
    end_year: int
):
    results = []
    inserted_total = 0
    updated_total = 0

    for flow, indicator in FDI_INDICATORS.items():

        try:
            observations, source_url = fetch_fdi(
                country.iso3,
                indicator,
                start_year,
                end_year,
            )

            inserted = 0
            updated = 0

            for item in observations:

                existing = db.scalar(
                    select(InvestmentRecord).where(
                        InvestmentRecord.iso3 == country.iso3,
                        InvestmentRecord.year == item["year"],
                        InvestmentRecord.flow == flow,
                        InvestmentRecord.sector.is_(None),
                        InvestmentRecord.source == "World Bank Open Data",
                    )
                )

                if existing:
                    existing.value_usd = item["value"]
                    existing.source_url = source_url
                    existing.retrieved_at = datetime.utcnow()
                    updated += 1

                else:
                    db.add(
                        InvestmentRecord(
                            iso3=country.iso3,
                            year=item["year"],
                            flow=flow,
                            value_usd=item["value"],
                            sector=None,
                            source="World Bank Open Data",
                            source_url=source_url,
                            retrieved_at=datetime.utcnow(),
                        )
                    )
                    inserted += 1

            db.commit()

            inserted_total += inserted
            updated_total += updated

            results.append({
                "flow": flow,
                "indicator": indicator,
                "status": "success",
                "received": len(observations),
                "inserted": inserted,
                "updated": updated,
            })

        except Exception as exc:
            db.rollback()

            results.append({
                "flow": flow,
                "indicator": indicator,
                "status": "failed",
                "error": str(exc),
            })

    successful = sum(
        item["status"] == "success"
        for item in results
    )

    if successful == len(FDI_INDICATORS):
        status = "success"
    elif successful > 0:
        status = "partial_success"
    else:
        status = "failed"

    return {
        "country": country.name,
        "iso3": country.iso3,
        "status": status,
        "summary": {
            "flows_requested": len(FDI_INDICATORS),
            "flows_succeeded": successful,
            "records_inserted": inserted_total,
            "records_updated": updated_total,
        },
        "results": results,
    }


@router.post("/world-bank/{iso3}")
def import_country_investments(
    iso3: str,
    start_year: int = Query(2015, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    code = iso3.strip().upper()

    if not re.fullmatch(r"[A-Z]{3}", code):
        raise HTTPException(
            status_code=400,
            detail="Invalid ISO3 country code."
        )

    if start_year > end_year:
        raise HTTPException(
            status_code=400,
            detail="Start year cannot exceed end year."
        )

    country = db.scalar(
        select(Country).where(Country.iso3 == code)
    )

    if not country:
        raise HTTPException(
            status_code=404,
            detail=f"{code} is not in the WORLDVEST country directory."
        )

    result = import_country_fdi(
        db,
        country,
        start_year,
        end_year,
    )

    return {
        **result,
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "source": "World Bank Open Data",
        "notice": (
            "World Bank FDI net inflow and net outflow indicators. "
            "Missing observations are not converted to zero. "
            "Temporary provider errors are retried automatically."
        ),
    }


@router.post("/world-bank/bulk")
def bulk_import_investments(
    start_year: int = Query(2015, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    if start_year > end_year:
        raise HTTPException(
            status_code=400,
            detail="Start year cannot exceed end year."
        )

    countries = db.scalars(
        select(Country)
        .order_by(Country.name)
        .limit(limit)
    ).all()

    results = [
        import_country_fdi(
            db,
            country,
            start_year,
            end_year
        )
        for country in countries
    ]

    return {
        "source": "World Bank Open Data",
        "countries_processed": len(results),
        "successful": sum(
            item["status"] == "success"
            for item in results
        ),
        "partial_success": sum(
            item["status"] == "partial_success"
            for item in results
        ),
        "failed": sum(
            item["status"] == "failed"
            for item in results
        ),
        "results": results,
    }
