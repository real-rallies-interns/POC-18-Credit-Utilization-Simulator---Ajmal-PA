# POC-18 · Credit Utilization Simulator
**Real Rails Intelligence Platform — Open Banking / Credit Intelligence**

> **Educational Simulation Sandbox** — Non-actual model mimicking consumer credit sensitivity. Ingests CFPB and FRED data methodologies. Not financial advice.

---

## Overview

The Credit Utilization Simulator is a full-stack educational intelligence tool that allows users to "play with the levers" of their credit health in a sandbox environment. See the immediate theoretical impact of different repayment and spending scenarios without affecting actual bureau records.

### Key Features
- 🎛️ **Live Sliders** — Adjust balance and credit limit per tradeline, see score band shift instantly
- 📊 **Score Gauge** — FICO-inspired theoretical credit score band (300–850)
- 📈 **12-Month Projection** — Status Quo (min payments) vs. targeted repayment strategy
- 💳 **Tradeline Manager** — Add/delete synthetic credit accounts backed by DuckDB
- 🧮 **Repayment Strategizer** — Avalanche, Snowball, or Equal distribution
- 🔄 **Offline Fallback** — Full local JavaScript math engine if backend is unavailable
- 💱 **INR / USD Toggle** — Currency display switcher

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, TypeScript, Tailwind CSS v4 |
| Charts | Apache ECharts (`echarts-for-react`) |
| Icons | Lucide React |
| Backend | FastAPI, Python 3.13 |
| Database | DuckDB (in-memory + file-backed) |
| Models | Pydantic v2 |
| Testing | Pytest, HTTPX |

---

## Project Structure

```
ajmal/
├── backend/
│   ├── main.py          # FastAPI app — all API endpoints
│   ├── database.py      # DuckDB connection + seed data
│   ├── requirements.txt # Python dependencies
│   └── test_api.py      # Pytest unit tests
├── src/
│   └── app/
│       ├── page.tsx     # Main dashboard (all components)
│       ├── layout.tsx   # Root layout with metadata
│       └── globals.css  # Real Rails DNA theme
├── public/
├── package.json
└── next.config.ts
```

---

## Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+

### 1. Backend Setup

```bash
# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\activate        # Windows
# source venv/bin/activate     # Mac/Linux

# Install dependencies
pip install -r backend/requirements.txt

# Start the FastAPI server
uvicorn backend.main:app --host 127.0.0.1 --port 8080 --reload
```

Backend runs at: `http://127.0.0.1:8080`

### 2. Frontend Setup

```bash
# Install dependencies
npm install

# Start the Next.js dev server
npm run dev -- --port 3000
```

Frontend runs at: `http://localhost:3000`

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/credit/tradelines` | List all synthetic tradelines |
| `POST` | `/api/v1/credit/tradelines` | Add a new tradeline |
| `PUT` | `/api/v1/credit/tradelines/{id}` | Update a tradeline |
| `DELETE` | `/api/v1/credit/tradelines/{id}` | Remove a tradeline |
| `POST` | `/api/v1/credit/simulate` | Simulate balance/limit changes |
| `POST` | `/api/v1/credit/repayment-intelligence` | Calculate payoff impact |
| `POST` | `/api/v1/credit/historical-trend` | 12-month what-if projection |

Interactive docs: `http://127.0.0.1:8080/docs`

---

## Running Tests

```bash
.\venv\Scripts\activate
python -m pytest
```

Expected: `4 passed`

---

## Design System (Real Rails DNA)

| Token | Value | Usage |
|---|---|---|
| Background | `#030712` | Obsidian Black — page background |
| Surface | `#0B1117` | Deep Navy Grey — cards |
| Accent Primary | `#38BDF8` | Electric Cyan — active states |
| Accent Secondary | `#818CF8` | Indigo — secondary overlays |
| Border | `#1F2937` | Slate-800 — card borders |

---

## Data Sources

- **CFPB** — Consumer Financial Protection Bureau standard score bands
- **FRED** — Federal Reserve Economic Data, historical utilization relationships
- All data is **synthetic** — no real consumer bureau records are used

---

*Built as part of the Real Rails Internship Program — PoC #18*