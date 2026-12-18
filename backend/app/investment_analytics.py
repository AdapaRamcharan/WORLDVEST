from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, case

from .database import get_db
from .models import InvestmentRecord, Country


router = APIRouter(
    prefix="/api/v1/investment-intelligence",
    tags=["Investment Intelligence"],
)


# --------------------------------------------------
# COMMON HELPERS
# --------------------------------------------------

def validate_iso3(iso3: str) -> str:
    code = iso3.strip().upper()

    if len(code) != 3 or not code.isalpha():
        raise HTTPException(
            status_code=400,
            detail="Country code must be a valid three-letter ISO code.",
        )

    return code


def get_country(db: Session, iso3: str):
    country = (
        db.query(Country)
        .filter(Country.iso3 == iso3)
        .first()
    )

    if not country:
        raise HTTPException(
            status_code=404,
            detail=f"Country {iso3} not found.",
        )

    return country


def total_records_query(db: Session, iso3: str):
    """
    Use country-level total records for aggregate calculations.

    Sector-level records are excluded to avoid adding sector
    breakdowns on top of an already reported national total.
    """
    return (
        db.query(InvestmentRecord)
        .filter(
            InvestmentRecord.iso3 == iso3,
            func.lower(
                func.coalesce(InvestmentRecord.sector, "all sectors")
            ).in_(["all sectors", ""]),
        )
    )


def calculate_totals(records):
    inflows = [
        row.value_usd
        for row in records
        if row.flow.lower() == "inflow"
    ]

    outflows = [
        row.value_usd
        for row in records
        if row.flow.lower() == "outflow"
    ]

    inflow_total = sum(inflows)
    outflow_total = sum(outflows)

    # Only calculate the conventional inflows-minus-outflows
    # balance when outflow observations are non-negative amounts.
    can_calculate_balance = all(value >= 0 for value in outflows)

    return {
        "inflows_usd": inflow_total,
        "outflows_usd": outflow_total,
        "net_flow_usd": (
            inflow_total - outflow_total
            if can_calculate_balance and outflows
            else None
        ),
        "net_flow_status": (
            "CALCULATED"
            if can_calculate_balance and outflows
            else "NOT_CALCULATED_SIGNED_OUTFLOWS"
            if outflows
            else "INSUFFICIENT_DATA"
        ),
        "inflow_records": len(inflows),
        "outflow_records": len(outflows),
    }


# --------------------------------------------------
# INVESTMENT SUMMARY
# --------------------------------------------------

@router.get("/{iso3}/summary")
def investment_summary(
    iso3: str,
    start_year: int = Query(1960, ge=1960, le=2100),
    end_year: int = Query(2100, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)
    country = get_country(db, code)

    if start_year > end_year:
        raise HTTPException(
            status_code=400,
            detail="start_year cannot be greater than end_year.",
        )

    records = (
        total_records_query(db, code)
        .filter(
            InvestmentRecord.year.between(start_year, end_year)
        )
        .order_by(InvestmentRecord.year)
        .all()
    )

    totals = calculate_totals(records)

    years = sorted({row.year for row in records})
    sources = sorted({row.source for row in records if row.source})

    return {
        "country": {
            "iso3": country.iso3,
            "name": country.name,
            "region": country.region,
        },
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "summary": totals,
        "coverage": {
            "record_count": len(records),
            "years_available": years,
            "first_year": min(years) if years else None,
            "latest_year": max(years) if years else None,
            "sources": sources,
            "data_status": (
                "SOURCE_DATA_AVAILABLE"
                if records
                else "NO_DATA_LOADED"
            ),
        },
        "data_notes": [
            "Values are stored in the original reported US-dollar units.",
            "Negative observations are preserved.",
            "Sector-level records are excluded from national totals.",
            "Net flow is calculated only when outflow observations are non-negative.",
            "Results depend on the coverage of imported records.",
        ],
    }


# --------------------------------------------------
# YEAR-BY-YEAR INVESTMENT HISTORY
# --------------------------------------------------

@router.get("/{iso3}/history")
def investment_history(
    iso3: str,
    start_year: int = Query(2010, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    flow: str | None = None,
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)
    get_country(db, code)

    if start_year > end_year:
        raise HTTPException(
            status_code=400,
            detail="start_year cannot be greater than end_year.",
        )

    if flow:
        flow = flow.lower()

        if flow not in {"inflow", "outflow"}:
            raise HTTPException(
                status_code=400,
                detail="flow must be inflow or outflow.",
            )

    query = (
        total_records_query(db, code)
        .filter(
            InvestmentRecord.year.between(start_year, end_year)
        )
    )

    if flow:
        query = query.filter(
            InvestmentRecord.flow == flow
        )

    records = query.order_by(
        InvestmentRecord.year,
        InvestmentRecord.flow,
    ).all()

    grouped = {}

    for row in records:
        year_data = grouped.setdefault(
            row.year,
            {
                "year": row.year,
                "inflows_usd": 0,
                "outflows_usd": 0,
                "inflow_records": 0,
                "outflow_records": 0,
            },
        )

        if row.flow.lower() == "inflow":
            year_data["inflows_usd"] += row.value_usd
            year_data["inflow_records"] += 1

        elif row.flow.lower() == "outflow":
            year_data["outflows_usd"] += row.value_usd
            year_data["outflow_records"] += 1

    history = []

    for year in sorted(grouped):
        item = grouped[year]

        if item["outflow_records"] > 0:
            item["net_flow_usd"] = (
                item["inflows_usd"] - item["outflows_usd"]
                if item["outflows_usd"] >= 0
                else None
            )
        else:
            item["net_flow_usd"] = None

        history.append(item)

    return {
        "iso3": code,
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "count": len(history),
        "data_status": (
            "SOURCE_DATA_AVAILABLE"
            if history
            else "NO_DATA_LOADED"
        ),
        "history": history,
        "unit": "Current US dollars",
    }


# --------------------------------------------------
# SECTOR-WISE INVESTMENT
# --------------------------------------------------

@router.get("/{iso3}/sectors")
def investment_sectors(
    iso3: str,
    flow: str | None = None,
    year: int | None = Query(None, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    code = validate_iso3(iso3)
    get_country(db, code)

    if flow:
        flow = flow.lower()

        if flow not in {"inflow", "outflow"}:
            raise HTTPException(
                status_code=400,
                detail="flow must be inflow or outflow.",
            )

    query = (
        db.query(
            InvestmentRecord.sector,
            InvestmentRecord.flow,
            func.sum(InvestmentRecord.value_usd).label("total_usd"),
            func.count(InvestmentRecord.id).label("record_count"),
        )
        .filter(
            InvestmentRecord.iso3 == code,
            InvestmentRecord.sector.isnot(None),
            InvestmentRecord.sector != "",
            func.lower(InvestmentRecord.sector) != "all sectors",
        )
    )

    if flow:
        query = query.filter(
            InvestmentRecord.flow == flow
        )

    if year:
        query = query.filter(
            InvestmentRecord.year == year
        )

    rows = (
        query
        .group_by(
            InvestmentRecord.sector,
            InvestmentRecord.flow,
        )
        .order_by(
            InvestmentRecord.sector,
            InvestmentRecord.flow,
        )
        .all()
    )

    return {
        "iso3": code,
        "year": year,
        "flow": flow,
        "unit": "Current US dollars",
        "count": len(rows),
        "data_status": (
            "SOURCE_DATA_AVAILABLE"
            if rows
            else "NO_SECTOR_DATA_LOADED"
        ),
        "sectors": [
            {
                "sector": row.sector,
                "flow": row.flow,
                "value_usd": float(row.total_usd or 0),
                "record_count": row.record_count,
            }
            for row in rows
        ],
        "notice": (
            "Sector results include only records with a sector "
            "classification. They are not inferred from national totals."
        ),
    }


# --------------------------------------------------
# MULTI-COUNTRY INVESTMENT COMPARISON
# --------------------------------------------------

@router.get("/comparison")
def investment_comparison(
    countries: str = Query("IND,USA,CHN"),
    flow: str = Query("inflow"),
    start_year: int = Query(2010, ge=1960, le=2100),
    end_year: int = Query(2025, ge=1960, le=2100),
    db: Session = Depends(get_db),
):
    if start_year > end_year:
        raise HTTPException(
            status_code=400,
            detail="start_year cannot be greater than end_year.",
        )

    flow = flow.lower()

    if flow not in {"inflow", "outflow"}:
        raise HTTPException(
            status_code=400,
            detail="flow must be inflow or outflow.",
        )

    codes = list(
        dict.fromkeys(
            validate_iso3(item)
            for item in countries.split(",")
            if item.strip()
        )
    )

    if not codes or len(codes) > 10:
        raise HTTPException(
            status_code=400,
            detail="Select between 1 and 10 countries.",
        )

    country_rows = (
        db.query(Country)
        .filter(Country.iso3.in_(codes))
        .all()
    )

    country_map = {
        country.iso3: country
        for country in country_rows
    }

    results = []

    for code in codes:
        country = country_map.get(code)

        if not country:
            results.append({
                "iso3": code,
                "country": None,
                "value_usd": None,
                "record_count": 0,
                "data_status": "COUNTRY_NOT_FOUND",
            })
            continue

        query = (
            total_records_query(db, code)
            .filter(
                InvestmentRecord.flow == flow,
                InvestmentRecord.year.between(
                    start_year,
                    end_year,
                ),
            )
        )

        records = query.all()

        results.append({
            "iso3": code,
            "country": country.name,
            "value_usd": sum(
                row.value_usd for row in records
            ),
            "record_count": len(records),
            "years_available": sorted({
                row.year for row in records
            }),
            "data_status": (
                "SOURCE_DATA_AVAILABLE"
                if records
                else "NO_DATA_LOADED"
            ),
        })

    return {
        "flow": flow,
        "period": {
            "start_year": start_year,
            "end_year": end_year,
        },
        "unit": "Current US dollars",
        "countries": results,
        "notice": (
            "Comparison totals use available country-level records "
            "only. Missing observations are not treated as zero."
        ),
    }