# WORLDVEST — Global Investment & Trade Intelligence

A local-first MVP for exploring country economic indicators, FDI, international trade and country comparisons.

## Stack
- Frontend: React + Vite + Tailwind CSS + Recharts + Lucide
- Backend: FastAPI + SQLAlchemy
- Database: PostgreSQL (Docker Compose). SQLite fallback is supported for quick testing.

## Important data note
The included records are **illustrative demo data**, not live market data or official current statistics. The API labels them as demo data. Connect official providers before using the application for research or decisions.

## Requirements
- Node.js 20+
- Python 3.11+
- Docker Desktop (recommended for PostgreSQL)

## 1. Start the database
From the project root:
```bash
docker compose up -d db
```

## 2. Start the backend
Open a terminal:
```bash
cd backend
python -m venv .venv
```
Windows PowerShell:
```powershell
.venv\Scripts\Activate.ps1
```
macOS/Linux:
```bash
source .venv/bin/activate
```
Install and run:
```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
```
API: http://localhost:8000  
Swagger docs: http://localhost:8000/docs

If you don't have Docker/PostgreSQL, copy `backend/.env.example` to `backend/.env` and set:
`DATABASE_URL=sqlite:///./worldvest.db`

## 3. Start the frontend
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the URL printed by Vite, normally http://localhost:5173.

## Main pages
- Global Overview
- Country Intelligence
- Investment Analytics
- International Trade
- Country Comparison

## API endpoints
- `GET /api/v1/dashboard/overview`
- `GET /api/v1/countries`
- `GET /api/v1/countries/{iso3}`
- `GET /api/v1/investments`
- `GET /api/v1/trade`
- `GET /api/v1/comparison?countries=IND,USA,CHN`

## Next development milestones
1. Replace demo records with World Bank and UN Comtrade ingestion.
2. Add user authentication and personal watchlists.
3. Add market-price and FX providers with clear delayed/live labels.
4. Add AI assistant with database-grounded retrieval.
5. Add forecasting only after enough validated historical data exists.

Never commit `.env` files or API keys.
