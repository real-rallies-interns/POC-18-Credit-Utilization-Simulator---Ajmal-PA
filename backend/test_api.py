from fastapi.testclient import TestClient
from backend.main import app, calculate_theoretical_score
from backend.database import init_db

client = TestClient(app)

def test_score_calculation():
    # Test excellent range
    metrics = calculate_theoretical_score(5.0)
    assert metrics["band"] == "Excellent"
    assert 800 <= metrics["score"] <= 850
    
    # Test good range
    metrics = calculate_theoretical_score(20.0)
    assert metrics["band"] == "Good"
    assert 700 <= metrics["score"] <= 799

    # Test fair range
    metrics = calculate_theoretical_score(40.0)
    assert metrics["band"] == "Fair"
    assert 600 <= metrics["score"] <= 699

    # Test poor range
    metrics = calculate_theoretical_score(60.0)
    assert metrics["band"] == "Poor"
    assert 450 <= metrics["score"] <= 599

    # Test very poor range
    metrics = calculate_theoretical_score(85.0)
    assert metrics["band"] == "Very Poor"
    assert 300 <= metrics["score"] <= 449

def test_get_tradelines():
    init_db()
    response = client.get("/api/v1/credit/tradelines")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 4
    assert data[0]["lender"] == "Apex Card Platinum"

def test_simulate_scenario():
    init_db()
    # Fetch tradelines to get IDs
    res = client.get("/api/v1/credit/tradelines").json()
    tid = str(res[0]["id"])
    
    payload = {
        "balances": {tid: 0.0}, # Zero balance on first card
        "limits": {}
    }
    response = client.post("/api/v1/credit/simulate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "baseline" in data
    assert "simulated" in data
    assert data["simulated"]["total_balance"] < data["baseline"]["total_balance"]
    assert data["simulated"]["score"] >= data["baseline"]["score"]

def test_repayment_intelligence():
    init_db()
    payload = {
        "extra_payment": 20000.0,
        "strategy": "avalanche"
    }
    response = client.post("/api/v1/credit/repayment-intelligence", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["allocated_payment"] == 20000.0
    assert len(data["allocations"]) >= 4
