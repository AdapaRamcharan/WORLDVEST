from sqlalchemy.orm import Session
from .models import Country

# These are directory/reference rows only. Zero values are placeholders.
DEMO_COUNTRIES = [
    dict(iso3="IND", name="India", region="South Asia", currency="INR"),
    dict(iso3="USA", name="United States", region="North America", currency="USD"),
    dict(iso3="CHN", name="China", region="East Asia", currency="CNY"),
    dict(iso3="DEU", name="Germany", region="Europe", currency="EUR"),
    dict(iso3="JPN", name="Japan", region="East Asia", currency="JPY"),
]

def seed_database(db: Session):
    existing = {row.iso3 for row in db.query(Country).all()}
    for item in DEMO_COUNTRIES:
        if item["iso3"] not in existing:
            db.add(Country(
                **item,
                gdp_usd_bn=0,
                gdp_growth_pct=0,
                inflation_pct=0,
                fdi_usd_bn=0,
                exports_usd_bn=0,
                imports_usd_bn=0,
                is_demo=True,
            ))
    db.commit()
