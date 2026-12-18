WORLDVEST BACKEND UPGRADE
=========================

IMPORTANT
- This is an additive schema upgrade. It does not delete your PostgreSQL database.
- Existing countries and existing country columns are retained.
- Existing zero-valued demo fields remain placeholders. Do not show them as actual economic values.
- New economic, investment and trade data are stored separately with source and year metadata.
- No investment/trade records are fabricated. The endpoints return an empty list until verified records are imported.

FILES
- app/models.py
- app/schemas.py
- app/seed.py
- app/main.py
- migrate_additive.py

BACKUP FIRST
From PowerShell (Docker container name and DB values based on your current setup):
docker exec -e PGPASSWORD=worldvest_local_password worldvest-postgres pg_dump -U worldvest -d worldvest -F c -f /tmp/worldvest_backup.dump
docker cp worldvest-postgres:/tmp/worldvest_backup.dump .\worldvest_backup.dump

INSTALL/REPLACE
1. Keep your existing app/database.py unchanged.
2. Copy the four files in app/ into your existing backend/app/ folder, replacing those files.
3. Copy migrate_additive.py into your backend/ folder.
4. From backend folder, activate your venv:
   .\.venv\Scripts\Activate.ps1
5. Run:
   python migrate_additive.py
6. Start API:
   uvicorn app.main:app --reload
7. Open:
   http://127.0.0.1:8000/docs

NEW ENDPOINTS
GET  /api/v1/dashboard/overview
GET  /api/v1/countries
GET  /api/v1/countries/{iso3}/indicators
GET  /api/v1/countries/{iso3}/history
POST /api/v1/data/economic-observations
GET  /api/v1/investments
POST /api/v1/investments
GET  /api/v1/trade
POST /api/v1/trade
GET  /api/v1/comparison
GET  /api/v1/markets/fx

DATA INGESTION
The POST endpoints are intended for verified data imported from official sources.
Every record requires a source name; source_url is optional but recommended.
Do not enter estimates or demo numbers as real observations.

LIMITATIONS
- This upgrade provides storage and query APIs for investment and trade records; it does NOT yet automatically download UNCTAD/UN Comtrade datasets.
- World Bank endpoints are not automatically ingested. The earlier observed WAF block means availability from your network/host is not guaranteed.
- Frankfurter provides latest available reference FX rates, not real-time trading quotes.
- AI assistant, risk scoring and ML forecasting are not implemented by this backend upgrade.
- SQLAlchemy create_all is additive and does not modify existing columns. This upgrade deliberately avoids altering your existing countries table.
