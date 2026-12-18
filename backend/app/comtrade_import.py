
from datetime import datetime
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Country, TradeRecord


router = APIRouter(
    prefix="/api/v1/data/import/comtrade",
    tags=["UN Comtrade Import"],
)

COMTRADE_BASE = "https://comtradeapi.un.org/public/v1/preview"


def fetch_comtrade(
    reporter_code: int,
    year: int,
    flow_code: str,
):
    params = urlencode({
        "reporterCode": reporter_code,
        "period": year,
        "partnerCode": 0,
        "cmdCode": "TOTAL",
        "flowCode": flow_code,
    })

    url = f"{COMTRADE_BASE}/C/A/HS?{params}"

    request = Request(
        url,
        headers={
            "User-Agent": "WORLDVEST/1.0",
            "Accept": "application/json",
        },
    )

    try:
        with urlopen(request, timeout=35) as response:
            payload = json.loads(
                response.read().decode("utf-8")
            )

        if not isinstance(payload, dict):
            raise ValueError("Unexpected UN Comtrade response.")

        rows = payload.get("data", [])

        if not isinstance(rows, list):
            raise ValueError("Invalid UN Comtrade data format.")

        return rows, url

    except HTTPError as exc:
        raise RuntimeError(
            f"UN Comtrade HTTP error: {exc.code}"
        ) from exc

    except (URLError, TimeoutError) as exc:
        raise RuntimeError(
            "UN Comtrade connection failed or timed out."
        ) from exc

    except (json.JSONDecodeError, ValueError, TypeError) as exc:
        raise RuntimeError(
            "UN Comtrade returned an invalid response."
        ) from exc


@router.post("/{iso3}")
def import_trade_data(
    iso3: str,
    reporter_code: int = Query(
        ...,
        ge=1,
        le=999,
        description="UN Comtrade numeric reporter code",
    ),
    start_year: int = Query(2020, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    code = iso3.strip().upper()

    if len(code) != 3 or not code.isalpha():
        raise HTTPException(
            400,
            "Provide a valid three-letter ISO3 country code.",
        )

    if start_year > end_year:
        raise HTTPException(
            400,
            "start_year cannot exceed end_year.",
        )

    country = db.scalar(
        select(Country).where(Country.iso3 == code)
    )

    if not country:
        raise HTTPException(
            404,
            f"{code} is not in the WORLDVEST country directory.",
        )

    results = []

    inserted_total = 0
    updated_total = 0
    received_total = 0

    flows = {
        "X": "export",
        "M": "import",
    }

    for year in range(start_year, end_year + 1):

        for flow_code, flow_name in flows.items():

            try:
                rows, source_url = fetch_comtrade(
                    reporter_code,
                    year,
                    flow_code,
                )

                received_total += len(rows)

                for item in rows:

                    value = item.get("primaryValue")

                    if value is None:
                        continue

                    value = float(value)

                    if value < 0:
                        raise ValueError(
                            "Unexpected negative trade value."
                        )

                    existing = db.scalar(
                        select(TradeRecord).where(
                            TradeRecord.reporter_iso3 == code,
                            TradeRecord.partner_iso3.is_(None),
                            TradeRecord.year == year,
                            TradeRecord.flow == flow_name,
                            TradeRecord.commodity == "TOTAL",
                        )
                    )

                    if existing:
                        existing.value_usd = value
                        existing.source = "UN Comtrade"
                        existing.source_url = source_url
                        existing.retrieved_at = datetime.utcnow()
                        updated_total += 1

                    else:
                        db.add(TradeRecord(
                            reporter_iso3=code,
                            partner_iso3=None,
                            year=year,
                            flow=flow_name,
                            commodity="TOTAL",
                            value_usd=value,
                            source="UN Comtrade",
                            source_url=source_url,
                            retrieved_at=datetime.utcnow(),
                        ))

                        inserted_total += 1

                db.commit()

                results.append({
                    "year": year,
                    "flow": flow_name,
                    "status": "success",
                    "records_received": len(rows),
                })

            except Exception as exc:

                db.rollback()

                results.append({
                    "year": year,
                    "flow": flow_name,
                    "status": "failed",
                    "error": str(exc),
                })

    successful = sum(
        1 for item in results
        if item["status"] == "success"
    )

    failed = len(results) - successful

    overall_status = (
        "success" if failed == 0
        else "partial_success" if successful > 0
        else "failed"
    )

    return {
        "status": overall_status,
        "country": country.name,
        "iso3": code,
        "reporter_code": reporter_code,
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "source": "UN Comtrade Public Preview API",
        "summary": {
            "requests_made": len(results),
            "requests_succeeded": successful,
            "requests_failed": failed,
            "observations_received": received_total,
            "records_inserted": inserted_total,
            "records_updated": updated_total,
        },
        "results": results,
        "notice": (
            "These records represent total imports and exports "
            "with the world partner aggregate. They are not "
            "bilateral partner breakdowns. Public preview data "
            "is subject to provider limits and availability."
        ),
    }
