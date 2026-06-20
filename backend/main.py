from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional
import pandas as pd
import duckdb
from .database import init_db, get_connection

app = FastAPI(
    title="Real Rails: Credit Utilization Simulator API",
    description="Educational credit intelligence API modeling utilization and repayment sensitivity.",
    version="1.0.0"
)

# Enable CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize database on startup
@app.on_event("startup")
def startup_event():
    init_db()

# Models
class Tradeline(BaseModel):
    id: int
    lender: str
    type: str
    credit_limit: float
    current_balance: float
    apr: float

class TradelineCreate(BaseModel):
    lender: str = Field(..., example="Apex Card Platinum")
    type: str = Field(..., example="Credit Card")
    credit_limit: float = Field(..., gt=0, example=150000.0)
    current_balance: float = Field(..., ge=0, example=45000.0)
    apr: float = Field(..., ge=0, example=19.99)

class SimulationRequest(BaseModel):
    balances: dict  # Map of tradeline_id (str) -> new_balance (float)
    limits: dict    # Map of tradeline_id (str) -> new_limit (float)

class RepaymentRequest(BaseModel):
    extra_payment: float = Field(..., ge=0, example=5000.0)
    strategy: str = Field("avalanche", example="avalanche") # avalanche, snowball, equal

# Helper: Compute theoretical score from utilization
def calculate_theoretical_score(utilization_pct: float) -> dict:
    # Scale from 300 to 850
    # Excellent: <= 10% (800-850)
    # Good: 10.01% - 30% (700-799)
    # Fair: 30.01% - 50% (600-699)
    # Poor: 50.01% - 75% (450-599)
    # Very Poor: > 75% (300-449)
    
    if utilization_pct <= 0:
        score = 850
    elif utilization_pct <= 10:
        score = 850 - 50 * (utilization_pct / 10.0)
    elif utilization_pct <= 30:
        score = 800 - 100 * ((utilization_pct - 10.0) / 20.0)
    elif utilization_pct <= 50:
        score = 700 - 100 * ((utilization_pct - 30.0) / 20.0)
    elif utilization_pct <= 75:
        score = 600 - 150 * ((utilization_pct - 50.0) / 25.0)
    else:
        score = 450 - 150 * (min(utilization_pct, 100.0) - 75.0) / 25.0
        
    score = max(300, min(850, int(round(score))))
    
    if score >= 800:
        band = "Excellent"
        color = "#10B981" # Green
        desc = "Exceptional low-risk utilization profile. Highly favored by bureaus."
    elif score >= 700:
        band = "Good"
        color = "#38BDF8" # Electric Cyan
        desc = "Healthy revolving balance ratio. Demonstrates responsible management."
    elif score >= 600:
        band = "Fair"
        color = "#F59E0B" # Amber
        desc = "Approaching high-utilization alert thresholds. Potential negative impact."
    elif score >= 450:
        band = "Poor"
        color = "#EF4444" # Red
        desc = "High leverage indicating elevated risk. Strongly advise paying down balance."
    else:
        band = "Very Poor"
        color = "#7F1D1D" # Dark Red
        desc = "Severe overutilization. Over 75% limits exhausted. High default probability."
        
    return {
        "score": score,
        "band": band,
        "color": color,
        "description": desc
    }

@app.get("/api/v1/credit/tradelines", response_model=List[Tradeline])
def get_tradelines():
    conn = get_connection()
    try:
        res = conn.execute("SELECT id, lender, type, credit_limit, current_balance, apr FROM tradelines ORDER BY id").fetchall()
        return [
            Tradeline(id=r[0], lender=r[1], type=r[2], credit_limit=r[3], current_balance=r[4], apr=r[5])
            for r in res
        ]
    finally:
        conn.close()

@app.post("/api/v1/credit/tradelines", response_model=Tradeline)
def add_tradeline(trade: TradelineCreate):
    conn = get_connection()
    try:
        # Get next ID
        res = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM tradelines").fetchone()
        next_id = res[0]
        conn.execute("""
            INSERT INTO tradelines (id, lender, type, credit_limit, current_balance, apr)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (next_id, trade.lender, trade.type, trade.credit_limit, trade.current_balance, trade.apr))
        return Tradeline(id=next_id, lender=trade.lender, type=trade.type, credit_limit=trade.credit_limit, current_balance=trade.current_balance, apr=trade.apr)
    finally:
        conn.close()

@app.put("/api/v1/credit/tradelines/{id}", response_model=Tradeline)
def update_tradeline(id: int, trade: TradelineCreate):
    conn = get_connection()
    try:
        exists = conn.execute("SELECT COUNT(*) FROM tradelines WHERE id = ?", (id,)).fetchone()[0]
        if not exists:
            raise HTTPException(status_code=404, detail="Tradeline not found")
        conn.execute("""
            UPDATE tradelines
            SET lender = ?, type = ?, credit_limit = ?, current_balance = ?, apr = ?
            WHERE id = ?
        """, (trade.lender, trade.type, trade.credit_limit, trade.current_balance, trade.apr, id))
        return Tradeline(id=id, lender=trade.lender, type=trade.type, credit_limit=trade.credit_limit, current_balance=trade.current_balance, apr=trade.apr)
    finally:
        conn.close()

@app.delete("/api/v1/credit/tradelines/{id}")
def delete_tradeline(id: int):
    conn = get_connection()
    try:
        exists = conn.execute("SELECT COUNT(*) FROM tradelines WHERE id = ?", (id,)).fetchone()[0]
        if not exists:
            raise HTTPException(status_code=404, detail="Tradeline not found")
        conn.execute("DELETE FROM tradelines WHERE id = ?", (id,))
        return {"status": "success", "message": f"Tradeline {id} deleted successfully"}
    finally:
        conn.close()

@app.post("/api/v1/credit/simulate")
def simulate_scenario(req: SimulationRequest):
    conn = get_connection()
    try:
        # Load baseline tradelines
        df = conn.execute("SELECT id, credit_limit, current_balance FROM tradelines").df()
        if df.empty:
            return {"error": "No tradelines found in database"}
        
        # Calculate baseline stats
        base_total_limit = df["credit_limit"].sum()
        base_total_balance = df["current_balance"].sum()
        base_utilization = (base_total_balance / base_total_limit * 100.0) if base_total_limit > 0 else 0.0
        base_metrics = calculate_theoretical_score(base_utilization)
        
        # Build simulated dataframe
        sim_df = df.copy()
        for idx, row in sim_df.iterrows():
            tid = str(int(row["id"]))
            if tid in req.balances:
                sim_df.at[idx, "current_balance"] = max(0.0, float(req.balances[tid]))
            if tid in req.limits:
                sim_df.at[idx, "credit_limit"] = max(1.0, float(req.limits[tid]))
                
        sim_total_limit = sim_df["credit_limit"].sum()
        sim_total_balance = sim_df["current_balance"].sum()
        sim_utilization = (sim_total_balance / sim_total_limit * 100.0) if sim_total_limit > 0 else 0.0
        sim_metrics = calculate_theoretical_score(sim_utilization)
        
        return {
            "baseline": {
                "total_limit": base_total_limit,
                "total_balance": base_total_balance,
                "utilization": round(base_utilization, 2),
                **base_metrics
            },
            "simulated": {
                "total_limit": sim_total_limit,
                "total_balance": sim_total_balance,
                "utilization": round(sim_utilization, 2),
                **sim_metrics
            }
        }
    finally:
        conn.close()

@app.post("/api/v1/credit/repayment-intelligence")
def calculate_repayment_intelligence(req: RepaymentRequest):
    conn = get_connection()
    try:
        # Fetch current tradelines
        res = conn.execute("SELECT id, lender, type, credit_limit, current_balance, apr FROM tradelines").fetchall()
        if not res:
            return {"error": "No tradelines found"}
            
        tradelines = [
            {"id": r[0], "lender": r[1], "type": r[2], "credit_limit": r[3], "current_balance": r[4], "apr": r[5]}
            for r in res
        ]
        
        # Calculate base stats
        total_limit = sum(t["credit_limit"] for t in tradelines)
        initial_balance = sum(t["current_balance"] for t in tradelines)
        initial_utilization = (initial_balance / total_limit * 100.0) if total_limit > 0 else 0.0
        initial_score_data = calculate_theoretical_score(initial_utilization)
        
        # Repayment logic
        extra = req.extra_payment
        strategy = req.strategy.lower()
        
        # Filter for tradelines with active balance to pay off
        active_trades = [t for t in tradelines if t["current_balance"] > 0]
        allocations = {t["id"]: 0.0 for t in tradelines}
        
        if extra > 0 and active_trades:
            if strategy == "avalanche":
                # Sort by APR descending
                sorted_trades = sorted(active_trades, key=lambda x: x["apr"], reverse=True)
                for t in sorted_trades:
                    if extra <= 0:
                        break
                    pay = min(extra, t["current_balance"])
                    allocations[t["id"]] = pay
                    extra -= pay
            elif strategy == "snowball":
                # Sort by balance ascending
                sorted_trades = sorted(active_trades, key=lambda x: x["current_balance"])
                for t in sorted_trades:
                    if extra <= 0:
                        break
                    pay = min(extra, t["current_balance"])
                    allocations[t["id"]] = pay
                    extra -= pay
            else: # Equal distribution
                rem_extra = extra
                trades_to_pay = list(active_trades)
                while rem_extra > 0 and trades_to_pay:
                    share = rem_extra / len(trades_to_pay)
                    new_trades_to_pay = []
                    for t in trades_to_pay:
                        max_payable = t["current_balance"] - allocations[t["id"]]
                        if max_payable <= 0:
                            continue
                        pay = min(share, max_payable)
                        allocations[t["id"]] += pay
                        rem_extra -= pay
                        if allocations[t["id"]] < t["current_balance"]:
                            new_trades_to_pay.append(t)
                    # Break if no updates could be made (prevent infinite loop)
                    if len(trades_to_pay) == len(new_trades_to_pay) and abs(rem_extra - extra) < 0.01:
                        break
                    trades_to_pay = new_trades_to_pay
                    
        # Construct output
        details = []
        new_total_balance = 0.0
        for t in tradelines:
            paid = allocations[t["id"]]
            new_bal = t["current_balance"] - paid
            new_total_balance += new_bal
            details.append({
                "id": t["id"],
                "lender": t["lender"],
                "apr": t["apr"],
                "limit": t["credit_limit"],
                "initial_balance": t["current_balance"],
                "amount_paid": round(paid, 2),
                "remaining_balance": round(new_bal, 2),
                "remaining_utilization": round((new_bal / t["credit_limit"] * 100.0) if t["credit_limit"] > 0 else 0.0, 2)
            })
            
        new_utilization = (new_total_balance / total_limit * 100.0) if total_limit > 0 else 0.0
        new_score_data = calculate_theoretical_score(new_utilization)
        
        return {
            "initial": {
                "balance": initial_balance,
                "utilization": round(initial_utilization, 2),
                **initial_score_data
            },
            "optimized": {
                "balance": new_total_balance,
                "utilization": round(new_utilization, 2),
                **new_score_data
            },
            "allocated_payment": round(req.extra_payment - extra, 2),
            "unallocated_payment": round(extra, 2),
            "allocations": details
        }
    finally:
        conn.close()

@app.post("/api/v1/credit/historical-trend")
def simulate_historical_trend(req: RepaymentRequest):
    conn = get_connection()
    try:
        res = conn.execute("SELECT id, lender, type, credit_limit, current_balance, apr FROM tradelines").fetchall()
        if not res:
            return {"error": "No tradelines found"}
            
        base_trades = [
            {"id": r[0], "lender": r[1], "type": r[2], "credit_limit": r[3], "current_balance": r[4], "apr": r[5]}
            for r in res
        ]
        
        total_limit = sum(t["credit_limit"] for t in base_trades)
        
        # Monthly simulation parameters
        months = 12
        min_payment_pct = 0.03 # 3% minimum payment
        
        # Scenario 1: Status Quo (Only paying minimum payments, zero new spending)
        sq_balances = {t["id"]: t["current_balance"] for t in base_trades}
        sq_history = []
        
        # Scenario 2: Optimized (Paying minimum payment on all, then applying extra payment to target)
        opt_balances = {t["id"]: t["current_balance"] for t in base_trades}
        opt_history = []
        
        # Run Month-by-Month simulation
        for month in range(1, months + 1):
            # --- STATUS QUO ---
            sq_total_bal = 0.0
            for t in base_trades:
                bal = sq_balances[t["id"]]
                if bal > 0:
                    min_pay = max(15.0, bal * min_payment_pct) # 15.0 minimum default pay
                    min_pay = min(min_pay, bal)
                    sq_balances[t["id"]] = bal - min_pay
                sq_total_bal += sq_balances[t["id"]]
                
            sq_util = (sq_total_bal / total_limit * 100.0) if total_limit > 0 else 0.0
            sq_score = calculate_theoretical_score(sq_util)["score"]
            sq_history.append({"month": f"M{month}", "balance": round(sq_total_bal, 2), "utilization": round(sq_util, 2), "score": sq_score})
            
            # --- OPTIMIZED ---
            # 1. Pay minimum payments first
            temp_opt_balances = {}
            total_min_paid = 0.0
            for t in base_trades:
                bal = opt_balances[t["id"]]
                if bal > 0:
                    min_pay = max(15.0, bal * min_payment_pct)
                    min_pay = min(min_pay, bal)
                    temp_opt_balances[t["id"]] = bal - min_pay
                    total_min_paid += min_pay
                else:
                    temp_opt_balances[t["id"]] = 0.0
            
            # 2. Distribute Extra Payment on remaining balances
            extra = req.extra_payment
            strategy = req.strategy.lower()
            
            active_opt_trades = [{"id": t["id"], "balance": temp_opt_balances[t["id"]], "apr": t["apr"]} for t in base_trades if temp_opt_balances[t["id"]] > 0]
            
            if extra > 0 and active_opt_trades:
                if strategy == "avalanche":
                    sorted_trades = sorted(active_opt_trades, key=lambda x: x["apr"], reverse=True)
                    for t in sorted_trades:
                        if extra <= 0:
                            break
                        pay = min(extra, t["balance"])
                        temp_opt_balances[t["id"]] -= pay
                        extra -= pay
                elif strategy == "snowball":
                    sorted_trades = sorted(active_opt_trades, key=lambda x: x["balance"])
                    for t in sorted_trades:
                        if extra <= 0:
                            break
                        pay = min(extra, t["balance"])
                        temp_opt_balances[t["id"]] -= pay
                        extra -= pay
                else: # Equal distribution
                    rem_extra = extra
                    trades_to_pay = list(active_opt_trades)
                    allocations = {t["id"]: 0.0 for t in active_opt_trades}
                    while rem_extra > 0 and trades_to_pay:
                        share = rem_extra / len(trades_to_pay)
                        new_trades_to_pay = []
                        for t in trades_to_pay:
                            max_payable = t["balance"] - allocations[t["id"]]
                            if max_payable <= 0:
                                continue
                            pay = min(share, max_payable)
                            allocations[t["id"]] += pay
                            rem_extra -= pay
                            if allocations[t["id"]] < t["balance"]:
                                new_trades_to_pay.append(t)
                        if len(trades_to_pay) == len(new_trades_to_pay) and abs(rem_extra - extra) < 0.01:
                            break
                        trades_to_pay = new_trades_to_pay
                    for tid, paid in allocations.items():
                        temp_opt_balances[tid] -= paid
                        
            opt_total_bal = sum(temp_opt_balances.values())
            opt_balances = temp_opt_balances.copy()
            
            opt_util = (opt_total_bal / total_limit * 100.0) if total_limit > 0 else 0.0
            opt_score = calculate_theoretical_score(opt_util)["score"]
            opt_history.append({"month": f"M{month}", "balance": round(opt_total_bal, 2), "utilization": round(opt_util, 2), "score": opt_score})
            
        return {
            "total_limit": total_limit,
            "status_quo": sq_history,
            "optimized": opt_history
        }
    finally:
        conn.close()
