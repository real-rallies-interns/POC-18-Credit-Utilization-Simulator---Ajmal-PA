"use client";

import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, 
  Info, 
  Download, 
  Plus, 
  Trash2, 
  AlertCircle, 
  TrendingUp, 
  RefreshCw, 
  CheckCircle2, 
  PiggyBank, 
  CircleDollarSign, 
  X
} from "lucide-react";
import ReactECharts from "echarts-for-react";

// --- CLIENT-SIDE LOCAL MATH FALLBACKS (The Mock Fallback Guardrail) ---

interface Tradeline {
  id: number;
  lender: string;
  type: string;
  credit_limit: number;
  current_balance: number;
  apr: number;
}

const DEFAULT_TRADELINES: Tradeline[] = [
  { id: 1, lender: "Apex Card Platinum", type: "Credit Card", credit_limit: 150000, current_balance: 45000, apr: 19.99 },
  { id: 2, lender: "Nova Retail Line", type: "Line of Credit", credit_limit: 50000, current_balance: 35000, apr: 24.99 },
  { id: 3, lender: "Prime Visa Signature", type: "Credit Card", credit_limit: 200000, current_balance: 20000, apr: 14.99 },
  { id: 4, lender: "Horizon Loan", type: "Personal Loan", credit_limit: 300000, current_balance: 120000, apr: 8.5 }
];

function localCalculateScore(utilization: number) {
  let score = 850;
  if (utilization <= 0) {
    score = 850;
  } else if (utilization <= 10) {
    score = 850 - 50 * (utilization / 10.0);
  } else if (utilization <= 30) {
    score = 800 - 100 * ((utilization - 10.0) / 20.0);
  } else if (utilization <= 50) {
    score = 700 - 100 * ((utilization - 30.0) / 20.0);
  } else if (utilization <= 75) {
    score = 600 - 150 * ((utilization - 50.0) / 25.0);
  } else {
    score = 450 - 150 * (Math.min(utilization, 100.0) - 75.0) / 25.0;
  }
  
  score = Math.max(300, Math.min(850, Math.round(score)));

  let band = "Very Poor";
  let color = "#7F1D1D";
  let desc = "Severe overutilization. Over 75% limits exhausted. High default probability.";

  if (score >= 800) {
    band = "Excellent";
    color = "#10B981";
    desc = "Exceptional low-risk utilization profile. Highly favored by bureaus.";
  } else if (score >= 700) {
    band = "Good";
    color = "#38BDF8";
    desc = "Healthy revolving balance ratio. Demonstrates responsible management.";
  } else if (score >= 600) {
    band = "Fair";
    color = "#F59E0B";
    desc = "Approaching high-utilization alert thresholds. Potential negative impact.";
  } else if (score >= 450) {
    band = "Poor";
    color = "#EF4444";
    desc = "High leverage indicating elevated risk. Strongly advise paying down balance.";
  }

  return { score, band, color, description: desc };
}

function localRepaymentIntelligence(extra: number, strategy: string, trades: Tradeline[]) {
  const totalLimit = trades.reduce((sum, t) => sum + t.credit_limit, 0);
  const initialBalance = trades.reduce((sum, t) => sum + t.current_balance, 0);
  const initialUtil = totalLimit > 0 ? (initialBalance / totalLimit) * 100 : 0;
  const initialScore = localCalculateScore(initialUtil);

  const activeTrades = trades.map(t => ({ ...t })).filter(t => t.current_balance > 0);
  const allocations: { [key: number]: number } = {};
  trades.forEach(t => { allocations[t.id] = 0; });

  let remExtra = extra;
  if (remExtra > 0 && activeTrades.length > 0) {
    if (strategy === "avalanche") {
      activeTrades.sort((a, b) => b.apr - a.apr);
      for (const t of activeTrades) {
        if (remExtra <= 0) break;
        const pay = Math.min(remExtra, t.current_balance);
        allocations[t.id] = pay;
        remExtra -= pay;
      }
    } else if (strategy === "snowball") {
      activeTrades.sort((a, b) => a.current_balance - b.current_balance);
      for (const t of activeTrades) {
        if (remExtra <= 0) break;
        const pay = Math.min(remExtra, t.current_balance);
        allocations[t.id] = pay;
        remExtra -= pay;
      }
    } else {
      let tradesToPay = [...activeTrades];
      while (remExtra > 0 && tradesToPay.length > 0) {
        const share = remExtra / tradesToPay.length;
        let updated = false;
        const nextTradesToPay: typeof activeTrades = [];
        for (const t of tradesToPay) {
          const maxPayable = t.current_balance - allocations[t.id];
          if (maxPayable <= 0) continue;
          const pay = Math.min(share, maxPayable);
          allocations[t.id] += pay;
          remExtra -= pay;
          updated = true;
          if (allocations[t.id] < t.current_balance) {
            nextTradesToPay.push(t);
          }
        }
        if (!updated || Math.abs(remExtra) < 0.01) break;
        tradesToPay = nextTradesToPay;
      }
    }
  }

  const details = trades.map(t => {
    const paid = allocations[t.id];
    const newBal = t.current_balance - paid;
    return {
      id: t.id,
      lender: t.lender,
      apr: t.apr,
      limit: t.credit_limit,
      initial_balance: t.current_balance,
      amount_paid: Math.round(paid * 100) / 100,
      remaining_balance: Math.round(newBal * 100) / 100,
      remaining_utilization: Math.round((t.credit_limit > 0 ? (newBal / t.credit_limit) * 100 : 0) * 100) / 100
    };
  });

  const newTotalBalance = details.reduce((sum, d) => sum + d.remaining_balance, 0);
  const newUtil = totalLimit > 0 ? (newTotalBalance / totalLimit) * 100 : 0;
  const newScore = localCalculateScore(newUtil);

  return {
    initial: {
      balance: initialBalance,
      utilization: Math.round(initialUtil * 100) / 100,
      ...initialScore
    },
    optimized: {
      balance: newTotalBalance,
      utilization: Math.round(newUtil * 100) / 100,
      ...newScore
    },
    allocated_payment: Math.round((extra - remExtra) * 100) / 100,
    unallocated_payment: Math.round(remExtra * 100) / 100,
    allocations: details
  };
}

function localHistoricalTrend(extra: number, strategy: string, trades: Tradeline[]) {
  const totalLimit = trades.reduce((sum, t) => sum + t.credit_limit, 0);
  const months = 12;
  const minPaymentPct = 0.03;

  const sqBalances = { ...trades.reduce((acc, t) => ({ ...acc, [t.id]: t.current_balance }), {} as { [key: number]: number }) };
  const optBalances = { ...trades.reduce((acc, t) => ({ ...acc, [t.id]: t.current_balance }), {} as { [key: number]: number }) };

  const sqHistory = [];
  const optHistory = [];

  for (let month = 1; month <= months; month++) {
    // SQ
    let sqTotalBal = 0;
    trades.forEach(t => {
      let bal = sqBalances[t.id];
      if (bal > 0) {
        let minPay = Math.max(15.0, bal * minPaymentPct);
        minPay = Math.min(minPay, bal);
        sqBalances[t.id] = bal - minPay;
      }
      sqTotalBal += sqBalances[t.id];
    });
    const sqUtil = totalLimit > 0 ? (sqTotalBal / totalLimit) * 100 : 0;
    const sqScore = localCalculateScore(sqUtil).score;
    sqHistory.push({ month: `M${month}`, balance: sqTotalBal, utilization: sqUtil, score: sqScore });

    // OPT
    const tempOptBalances: { [key: number]: number } = {};
    trades.forEach(t => {
      let bal = optBalances[t.id];
      if (bal > 0) {
        let minPay = Math.max(15.0, bal * minPaymentPct);
        minPay = Math.min(minPay, bal);
        tempOptBalances[t.id] = bal - minPay;
      } else {
        tempOptBalances[t.id] = 0;
      }
    });

    let remExtra = extra;
    const activeOptTrades = trades
      .map(t => ({ id: t.id, balance: tempOptBalances[t.id], apr: t.apr }))
      .filter(t => t.balance > 0);

    if (remExtra > 0 && activeOptTrades.length > 0) {
      if (strategy === "avalanche") {
        activeOptTrades.sort((a, b) => b.apr - a.apr);
        for (const t of activeOptTrades) {
          if (remExtra <= 0) break;
          const pay = Math.min(remExtra, t.balance);
          tempOptBalances[t.id] -= pay;
          remExtra -= pay;
        }
      } else if (strategy === "snowball") {
        activeOptTrades.sort((a, b) => a.balance - b.balance);
        for (const t of activeOptTrades) {
          if (remExtra <= 0) break;
          const pay = Math.min(remExtra, t.balance);
          tempOptBalances[t.id] -= pay;
          remExtra -= pay;
        }
      } else {
        let tradesToPay = [...activeOptTrades];
        const allocations: { [key: number]: number } = {};
        activeOptTrades.forEach(t => { allocations[t.id] = 0; });

        while (remExtra > 0 && tradesToPay.length > 0) {
          const share = remExtra / tradesToPay.length;
          let updated = false;
          const nextTradesToPay: typeof activeOptTrades = [];
          for (const t of tradesToPay) {
            const maxPayable = t.balance - allocations[t.id];
            if (maxPayable <= 0) continue;
            const pay = Math.min(share, maxPayable);
            allocations[t.id] += pay;
            remExtra -= pay;
            updated = true;
            if (allocations[t.id] < t.balance) {
              nextTradesToPay.push(t);
            }
          }
          if (!updated || Math.abs(remExtra) < 0.01) break;
          tradesToPay = nextTradesToPay;
        }
        Object.keys(allocations).forEach(tidStr => {
          const tid = Number(tidStr);
          tempOptBalances[tid] -= allocations[tid];
        });
      }
    }

    let optTotalBal = 0;
    trades.forEach(t => {
      optBalances[t.id] = tempOptBalances[t.id];
      optTotalBal += optBalances[t.id];
    });

    const optUtil = totalLimit > 0 ? (optTotalBal / totalLimit) * 100 : 0;
    const optScore = localCalculateScore(optUtil).score;
    optHistory.push({ month: `M${month}`, balance: optTotalBal, utilization: optUtil, score: optScore });
  }

  return {
    total_limit: totalLimit,
    status_quo: sqHistory,
    optimized: optHistory
  };
}

export default function CreditSimulator() {
  const [tradelines, setTradelines] = useState<Tradeline[]>([]);
  const [loading, setLoading] = useState(true);
  const [isBackend, setIsBackend] = useState(false);
  const [currency, setCurrency] = useState<"USD" | "INR">("INR");
  const [strategy, setStrategy] = useState("avalanche");
  const [extraPayment, setExtraPayment] = useState(15000);
  
  // Custom modified balances and limits for simulation sliders
  const [simBalances, setSimBalances] = useState<{ [key: string]: number }>({});
  const [simLimits, setSimLimits] = useState<{ [key: string]: number }>({});

  // Calculation results
  const [simResults, setSimResults] = useState<any>(null);
  const [repaymentData, setRepaymentData] = useState<any>(null);
  const [trendData, setTrendData] = useState<any>(null);

  // Modals / forms
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCard, setNewCard] = useState({
    lender: "",
    type: "Credit Card",
    credit_limit: 100000,
    current_balance: 30000,
    apr: 18.0
  });

  const API_BASE = "http://127.0.0.1:8080/api/v1/credit";

  // Currency utility formatter
  const formatVal = (val: number) => {
    if (currency === "INR") {
      return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val);
    } else {
      // Scale down by a factor of 80 for reasonable looking USD conversion
      const usdVal = val / 80;
      return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(usdVal);
    }
  };

  // Fetch initial tradelines
  const fetchTradelines = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/tradelines`);
      if (!response.ok) throw new Error("Backend offline");
      const data = await response.json();
      setTradelines(data);
      setIsBackend(true);
      
      // Initialize simulation sliders
      const initBals: any = {};
      const initLims: any = {};
      data.forEach((t: Tradeline) => {
        initBals[t.id] = t.current_balance;
        initLims[t.id] = t.credit_limit;
      });
      setSimBalances(initBals);
      setSimLimits(initLims);
    } catch (err) {
      console.log("Using local mock data engine...");
      setIsBackend(false);
      setTradelines(DEFAULT_TRADELINES);
      
      const initBals: any = {};
      const initLims: any = {};
      DEFAULT_TRADELINES.forEach((t) => {
        initBals[t.id] = t.current_balance;
        initLims[t.id] = t.credit_limit;
      });
      setSimBalances(initBals);
      setSimLimits(initLims);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTradelines();
  }, []);

  // Update simulation whenever slider values change
  useEffect(() => {
    if (tradelines.length === 0) return;

    const runSimulation = async () => {
      if (isBackend) {
        try {
          // 1. Run Simulator
          const simRes = await fetch(`${API_BASE}/simulate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ balances: simBalances, limits: simLimits })
          });
          const simJson = await simRes.json();
          setSimResults(simJson);

          // 2. Run Repayment Advisor
          const repRes = await fetch(`${API_BASE}/repayment-intelligence`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ extra_payment: extraPayment, strategy })
          });
          const repJson = await repRes.json();
          setRepaymentData(repJson);

          // 3. Run Historical Trend simulation
          const trendRes = await fetch(`${API_BASE}/historical-trend`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ extra_payment: extraPayment, strategy })
          });
          const trendJson = await trendRes.json();
          setTrendData(trendJson);
        } catch (e) {
          console.warn("Backend failed mid-session, reverting to local engine");
          setIsBackend(false);
          triggerLocalMath();
        }
      } else {
        triggerLocalMath();
      }
    };

    const triggerLocalMath = () => {
      // Re-calculate local simulation
      const totalLimit = tradelines.reduce((sum, t) => sum + (simLimits[t.id] !== undefined ? simLimits[t.id] : t.credit_limit), 0);
      const totalBalance = tradelines.reduce((sum, t) => sum + (simBalances[t.id] !== undefined ? simBalances[t.id] : t.current_balance), 0);
      const baseLimit = tradelines.reduce((sum, t) => sum + t.credit_limit, 0);
      const baseBalance = tradelines.reduce((sum, t) => sum + t.current_balance, 0);

      const baseUtil = baseLimit > 0 ? (baseBalance / baseLimit) * 100 : 0;
      const simUtil = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;

      const baseScore = localCalculateScore(baseUtil);
      const simScore = localCalculateScore(simUtil);

      setSimResults({
        baseline: {
          total_limit: baseLimit,
          total_balance: baseBalance,
          utilization: Math.round(baseUtil * 100) / 100,
          ...baseScore
        },
        simulated: {
          total_limit: totalLimit,
          total_balance: totalBalance,
          utilization: Math.round(simUtil * 100) / 100,
          ...simScore
        }
      });

      // Recalculate local repayment intelligence
      const rep = localRepaymentIntelligence(extraPayment, strategy, tradelines);
      setRepaymentData(rep);

      // Recalculate local historical trend
      const trend = localHistoricalTrend(extraPayment, strategy, tradelines);
      setTrendData(trend);
    };

    const debouncedRun = setTimeout(runSimulation, 100);
    return () => clearTimeout(debouncedRun);
  }, [simBalances, simLimits, extraPayment, strategy, tradelines, isBackend]);

  // Handle Add Tradeline
  const handleAddTradeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCard.lender) return;

    if (isBackend) {
      try {
        const res = await fetch(`${API_BASE}/tradelines`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newCard)
        });
        if (res.ok) {
          setShowAddModal(false);
          fetchTradelines();
        }
      } catch (err) {
        setIsBackend(false);
        addLocalCard();
      }
    } else {
      addLocalCard();
    }
  };

  const addLocalCard = () => {
    const nextId = tradelines.length > 0 ? Math.max(...tradelines.map(t => t.id)) + 1 : 1;
    const added: Tradeline = {
      id: nextId,
      lender: newCard.lender,
      type: newCard.type,
      credit_limit: newCard.credit_limit,
      current_balance: newCard.current_balance,
      apr: newCard.apr
    };
    const updated = [...tradelines, added];
    setTradelines(updated);
    setSimBalances(prev => ({ ...prev, [nextId]: newCard.current_balance }));
    setSimLimits(prev => ({ ...prev, [nextId]: newCard.credit_limit }));
    setShowAddModal(false);
  };

  // Handle Delete Tradeline
  const handleDeleteTradeline = async (id: number) => {
    if (isBackend) {
      try {
        const res = await fetch(`${API_BASE}/tradelines/${id}`, { method: "DELETE" });
        if (res.ok) fetchTradelines();
      } catch (err) {
        setIsBackend(false);
        deleteLocalCard(id);
      }
    } else {
      deleteLocalCard(id);
    }
  };

  const deleteLocalCard = (id: number) => {
    const updated = tradelines.filter(t => t.id !== id);
    setTradelines(updated);
    const newBals = { ...simBalances };
    const newLims = { ...simLimits };
    delete newBals[id];
    delete newLims[id];
    setSimBalances(newBals);
    setSimLimits(newLims);
  };

  // Export CSV Data
  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "ID,Lender,Type,Limit,Current Balance,APR,Utilization\n";
    
    tradelines.forEach(t => {
      const util = t.credit_limit > 0 ? (t.current_balance / t.credit_limit * 100).toFixed(2) : 0;
      csvContent += `${t.id},"${t.lender}","${t.type}",${t.credit_limit},${t.current_balance},${t.apr},${util}%\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "credit_tradelines_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Gauge configuration
  const getGaugeOption = () => {
    if (!simResults) return {};
    const score = simResults.simulated.score;
    const color = simResults.simulated.color;
    const band = simResults.simulated.band;

    return {
      series: [
        {
          type: "gauge",
          startAngle: 180,
          endAngle: 0,
          min: 300,
          max: 850,
          splitNumber: 5,
          radius: "95%",
          center: ["50%", "70%"],
          axisLine: {
            lineStyle: {
              width: 8,
              color: [
                [0.27, "#EF4444"], // Poor (300-450)
                [0.54, "#F59E0B"], // Fair (450-600)
                [0.72, "#EAB308"], // Good (600-700)
                [0.91, "#38BDF8"], // Very Good (700-800)
                [1, "#10B981"]     // Excellent (800-850)
              ]
            }
          },
          pointer: {
            icon: "path://M12.8,0.7l12,20c0.6,1,0.6,2.2,0,3.2C24.2,25,23.1,25.6,22,25.6H2c-1.1,0-2.2-0.6-2.8-1.7C-1.4,22.9-1.4,21.7-0.8,20.7l12-20C11.7-0.2,12.3-0.2,12.8,0.7z",
            width: 10,
            length: "70%",
            offsetCenter: [0, "-10%"],
            itemStyle: { color: color }
          },
          axisTick: { distance: 1, length: 5, lineStyle: { color: "#1F2937", width: 1 } },
          splitLine: { distance: 1, length: 10, lineStyle: { color: "#1F2937", width: 2 } },
          axisLabel: { color: "#9CA3AF", fontSize: 10, distance: 12 },
          detail: {
            valueAnimation: true,
            formatter: () => `{score|${score}}\n{band|${band}}`,
            rich: {
              score: { fontSize: 36, fontWeight: "bold", color: "#F3F4F6", padding: [10, 0, 5, 0] },
              band: { fontSize: 14, color: color, fontWeight: "500" }
            },
            offsetCenter: [0, "30%"]
          },
          data: [{ value: score }]
        }
      ]
    };
  };

  // Trend chart configuration
  const getTrendOption = () => {
    if (!trendData) return {};
    const months = trendData.status_quo.map((d: any) => d.month);
    const sqScores = trendData.status_quo.map((d: any) => d.score);
    const optScores = trendData.optimized.map((d: any) => d.score);

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0B1117",
        borderColor: "#1F2937",
        textStyle: { color: "#F3F4F6" }
      },
      legend: {
        data: ["Status Quo (Min Pay)", `${strategy.charAt(0).toUpperCase() + strategy.slice(1)} Strategy`],
        textStyle: { color: "#9CA3AF" },
        bottom: 0
      },
      grid: { top: "10%", left: "5%", right: "5%", bottom: "15%", containLabel: true },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: months,
        axisLine: { lineStyle: { color: "#1F2937" } },
        axisLabel: { color: "#9CA3AF" }
      },
      yAxis: {
        type: "value",
        min: 300,
        max: 850,
        axisLine: { lineStyle: { color: "#1F2937" } },
        axisLabel: { color: "#9CA3AF" },
        splitLine: { lineStyle: { color: "rgba(31, 41, 55, 0.5)" } }
      },
      series: [
        {
          name: "Status Quo (Min Pay)",
          type: "line",
          data: sqScores,
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#EF4444", width: 2, type: "dashed" },
          itemStyle: { color: "#EF4444" }
        },
        {
          name: `${strategy.charAt(0).toUpperCase() + strategy.slice(1)} Strategy`,
          type: "line",
          data: optScores,
          smooth: true,
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { color: "#38BDF8", width: 3 },
          itemStyle: { color: "#38BDF8" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(56, 189, 248, 0.2)" },
                { offset: 1, color: "rgba(56, 189, 248, 0)" }
              ]
            }
          }
        }
      ]
    };
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#030712] font-sans selection:bg-[#38BDF8] selection:text-[#030712]">
      {/* Top Disclaimer Bar */}
      <div className="bg-[#0B1117] border-b border-[#1F2937] py-2 px-4 flex items-center justify-between text-xs text-[#9CA3AF]">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#EAB308]" />
          <span>
            <strong>Educational Simulation Sandbox:</strong> Non-actual model mimicking consumer credit sensitivity. Ingests CFPB and FRED data methodologies. Not financial advice.
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${isBackend ? "bg-[#10B981]" : "bg-[#F59E0B]"}`} />
            {isBackend ? "FastAPI + DuckDB Live" : "Local Mock Engine Fallback"}
          </span>
          <span className="bg-[#1F2937] text-[#38BDF8] px-2 py-0.5 rounded font-mono text-[10px]">
            ZOHO-ID: POC-18
          </span>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex flex-col lg:flex-row">
        
        {/* LEFT: Main Stage (70%) */}
        <main className="w-full lg:w-[70%] border-r border-[#1F2937] p-6 space-y-6 overflow-y-auto">
          
          {/* Header Row */}
          <div className="flex items-center justify-between border-b border-[#1F2937] pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8] tracking-widest uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Banking Intelligence</span>
              </div>
              <h1 className="text-2xl font-bold text-[#F3F4F6] mt-1">Credit Utilization Simulator</h1>
            </div>
            <div className="flex items-center gap-3">
              {/* Currency Selector */}
              <div className="bg-[#0B1117] p-1 rounded-lg border border-[#1F2937] flex gap-1">
                <button 
                  onClick={() => setCurrency("INR")}
                  className={`px-3 py-1 text-xs rounded transition-all font-semibold ${currency === "INR" ? "bg-[#38BDF8] text-[#030712]" : "text-[#9CA3AF] hover:text-[#F3F4F6]"}`}
                >
                  ₹ INR
                </button>
                <button 
                  onClick={() => setCurrency("USD")}
                  className={`px-3 py-1 text-xs rounded transition-all font-semibold ${currency === "USD" ? "bg-[#38BDF8] text-[#030712]" : "text-[#9CA3AF] hover:text-[#F3F4F6]"}`}
                >
                  $ USD
                </button>
              </div>
              
              {/* Reset Button */}
              <button 
                onClick={fetchTradelines}
                className="p-2 bg-[#0B1117] hover:bg-[#1F2937] border border-[#1F2937] rounded-lg text-[#9CA3AF] hover:text-[#38BDF8] transition-colors"
                title="Reset Simulators"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Top Grid: Gauge & Slider adjustments */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Score Gauge Card */}
            <div className="bg-[#0B1117] border border-[#1F2937] rounded-xl p-5 flex flex-col items-center justify-center relative min-h-[300px]">
              <div className="absolute top-4 left-4 flex items-center gap-1.5 text-xs text-[#9CA3AF]">
                <Info className="w-3.5 h-3.5" />
                <span>Theoretical Credit Band</span>
              </div>
              
              {simResults ? (
                <div className="w-full h-[240px] mt-4">
                  <ReactECharts option={getGaugeOption()} style={{ height: "100%", width: "100%" }} />
                </div>
              ) : (
                <div className="text-sm text-[#9CA3AF] flex items-center gap-2">
                  <RefreshCw className="animate-spin w-4 h-4 text-[#38BDF8]" />
                  Calculating...
                </div>
              )}
            </div>

            {/* Live Sliders Card */}
            <div className="bg-[#0B1117] border border-[#1F2937] rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#F3F4F6] border-b border-[#1F2937] pb-2 flex justify-between items-center">
                <span>Play with the Levers (Live Sliders)</span>
                <span className="text-xs font-normal text-[#9CA3AF]">Adjust current revolving values</span>
              </h2>

              {tradelines.length === 0 ? (
                <div className="text-center py-10 text-sm text-[#9CA3AF]">No tradelines initialized. Add cards below.</div>
              ) : (
                <div className="space-y-4 max-h-[220px] overflow-y-auto pr-1">
                  {tradelines.map(t => {
                    const currentBal = simBalances[t.id] ?? t.current_balance;
                    const currentLim = simLimits[t.id] ?? t.credit_limit;
                    const cardUtil = currentLim > 0 ? (currentBal / currentLim) * 100 : 0;
                    
                    return (
                      <div key={t.id} className="space-y-1.5 border-b border-[#1F2937]/50 pb-3 last:border-0 last:pb-0">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#D1D5DB]">{t.lender} ({t.type})</span>
                          <span className={`${cardUtil > 75 ? "text-[#EF4444]" : cardUtil > 30 ? "text-[#F59E0B]" : "text-[#10B981]"} font-mono`}>
                            {cardUtil.toFixed(0)}% Util
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#9CA3AF]">
                              <span>Balance</span>
                              <span className="font-mono">{formatVal(currentBal)}</span>
                            </div>
                            <input 
                              type="range"
                              min="0"
                              max={currentLim}
                              step={Math.round(currentLim / 50)}
                              value={currentBal}
                              onChange={(e) => setSimBalances(prev => ({ ...prev, [t.id]: parseFloat(e.target.value) }))}
                              className="w-full accent-[#38BDF8] bg-[#1F2937] h-1.5 rounded-lg appearance-none cursor-pointer"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#9CA3AF]">
                              <span>Limit</span>
                              <span className="font-mono">{formatVal(currentLim)}</span>
                            </div>
                            <input 
                              type="range"
                              min="10000"
                              max="500000"
                              step="5000"
                              value={currentLim}
                              onChange={(e) => setSimLimits(prev => ({ ...prev, [t.id]: parseFloat(e.target.value) }))}
                              className="w-full accent-[#818CF8] bg-[#1F2937] h-1.5 rounded-lg appearance-none cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          {/* Tradelines Table Manager */}
          <div className="bg-[#0B1117] border border-[#1F2937] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1F2937] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F3F4F6]">Tradelines Database Manager</h3>
                <p className="text-xs text-[#9CA3AF]">DuckDB inventory of active consumer credit accounts</p>
              </div>
              <button 
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-1 text-xs bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#030712] font-semibold px-3 py-1.5 rounded-lg transition-colors shadow-sm shadow-[#38BDF8]/20"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tradeline
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1F2937] text-[#9CA3AF]">
                    <th className="py-2.5 px-3">Lender</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Limit</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3 text-right">APR</th>
                    <th className="py-2.5 px-3 text-right">Current Util</th>
                    <th className="py-2.5 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2937]/50">
                  {tradelines.map(t => {
                    const currentBal = simBalances[t.id] ?? t.current_balance;
                    const currentLim = simLimits[t.id] ?? t.credit_limit;
                    const cardUtil = currentLim > 0 ? (currentBal / currentLim) * 100 : 0;

                    return (
                      <tr key={t.id} className="hover:bg-[#1F2937]/20 transition-colors">
                        <td className="py-3 px-3 font-medium text-[#F3F4F6]">{t.lender}</td>
                        <td className="py-3 px-3 text-[#9CA3AF]">
                          <span className="bg-[#1F2937] px-2 py-0.5 rounded text-[10px]">
                            {t.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">{formatVal(currentLim)}</td>
                        <td className="py-3 px-3 text-right font-mono">{formatVal(currentBal)}</td>
                        <td className="py-3 px-3 text-right font-mono text-[#818CF8]">{t.apr}%</td>
                        <td className="py-3 px-3 text-right font-mono">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            cardUtil > 70 ? "bg-[#EF4444]/15 text-[#EF4444]" : 
                            cardUtil > 30 ? "bg-[#F59E0B]/15 text-[#F59E0B]" : 
                            "bg-[#10B981]/15 text-[#10B981]"
                          }`}>
                            {cardUtil.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button 
                            onClick={() => handleDeleteTradeline(t.id)}
                            className="p-1 text-[#9CA3AF] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded transition-all"
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historical Trend Projection */}
          <div className="bg-[#0B1117] border border-[#1F2937] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#38BDF8]" />
                12-Month "What-If" History Projection
              </h3>
              <p className="text-xs text-[#9CA3AF]">Simulating standard payment behavior (Status Quo) vs. Targeted Payment Plans</p>
            </div>

            <div className="w-full h-[260px]">
              {trendData ? (
                <ReactECharts option={getTrendOption()} style={{ height: "100%", width: "100%" }} />
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-[#9CA3AF] gap-2">
                  <RefreshCw className="animate-spin w-4 h-4 text-[#38BDF8]" />
                  Modeling trends...
                </div>
              )}
            </div>
          </div>

        </main>

        {/* RIGHT: Intelligence Sidebar (30%) */}
        <aside className="w-full lg:w-[30%] p-6 space-y-6 bg-[#0B1117]/50 flex flex-col justify-between">
          
          <div className="space-y-6">
            
            {/* SECTION A: Title & Real-Time Overall Metric */}
            <div className="space-y-2">
              <span className="text-[10px] tracking-wider font-semibold text-[#9CA3AF] uppercase">Consolidated Status</span>
              <div className="bg-[#0B1117] border border-[#1F2937] p-5 rounded-xl glow-cyan-active transition-glow relative overflow-hidden">
                <div className="absolute right-0 top-0 w-24 h-24 bg-[#38BDF8]/5 blur-2xl rounded-full" />
                <h4 className="text-xs text-[#9CA3AF]">Total Revolving Utilization</h4>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-4xl font-extrabold text-[#F3F4F6] tracking-tight font-mono">
                    {simResults ? simResults.simulated.utilization.toFixed(1) : "0.0"}%
                  </span>
                  
                  {simResults && (
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                      simResults.simulated.utilization > 50 ? "bg-[#EF4444]/15 text-[#EF4444]" : 
                      simResults.simulated.utilization > 30 ? "bg-[#F59E0B]/15 text-[#F59E0B]" : 
                      "bg-[#10B981]/15 text-[#10B981]"
                    }`}>
                      {simResults.simulated.band}
                    </span>
                  )}
                </div>

                {/* Progress bar */}
                <div className="w-full bg-[#1F2937] h-2 rounded-full mt-4 overflow-hidden">
                  <div 
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(simResults?.simulated.utilization ?? 0, 100)}%`,
                      backgroundColor: simResults?.simulated.color ?? "#1F2937"
                    }}
                  />
                </div>
                <div className="flex justify-between text-[9px] text-[#9CA3AF] mt-1.5 font-mono">
                  <span>0%</span>
                  <span>30% Standard</span>
                  <span>75% High Risk</span>
                  <span>100%</span>
                </div>
              </div>
            </div>

            {/* SECTION D: Functional Filters & Repayment sandbox */}
            <div className="bg-[#0B1117] border border-[#1F2937] p-5 rounded-xl space-y-4">
              <h3 className="text-xs font-bold text-[#F3F4F6] tracking-wider uppercase border-b border-[#1F2937] pb-2 flex items-center gap-1.5">
                <PiggyBank className="w-4 h-4 text-[#818CF8]" />
                Repayment Strategizer
              </h3>
              
              <div className="space-y-3.5">
                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Monthly Extra Payment</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-[#9CA3AF] font-mono">
                      {currency === "INR" ? "₹" : "$"}
                    </span>
                    <input 
                      type="number"
                      value={currency === "INR" ? extraPayment : Math.round(extraPayment / 80)}
                      onChange={(e) => {
                        const rawVal = parseFloat(e.target.value) || 0;
                        setExtraPayment(currency === "INR" ? rawVal : rawVal * 80);
                      }}
                      className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 pl-7 pr-3 text-xs text-[#F3F4F6] font-mono focus:outline-none focus:border-[#38BDF8] glow-cyan-active transition-glow"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Payoff Strategy</label>
                  <select 
                    value={strategy}
                    onChange={(e) => setStrategy(e.target.value)}
                    className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#818CF8]"
                  >
                    <option value="avalanche">Avalanche (Highest APR first)</option>
                    <option value="snowball">Snowball (Lowest Balance first)</option>
                    <option value="equal">Equal Distribution</option>
                  </select>
                </div>

                {repaymentData && repaymentData.optimized && (
                  <div className="bg-[#030712] p-3.5 rounded-lg border border-[#1F2937] space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9CA3AF]">Simulated Impact:</span>
                      <span className="font-semibold text-[#38BDF8] flex items-center gap-1">
                        {repaymentData.initial.score} → {repaymentData.optimized.score}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9CA3AF]">New Total Util:</span>
                      <span className="font-mono font-semibold text-[#10B981]">
                        {repaymentData.optimized.utilization.toFixed(1)}%
                      </span>
                    </div>

                    <div className="border-t border-[#1F2937]/50 pt-2 mt-2 space-y-1">
                      <span className="text-[9px] text-[#9CA3AF] uppercase block font-semibold">Priority Allocations:</span>
                      {repaymentData.allocations.filter((a: any) => a.amount_paid > 0).map((a: any) => (
                        <div key={a.id} className="flex justify-between text-[10px]">
                          <span className="text-[#D1D5DB] truncate max-w-[120px]">{a.lender}</span>
                          <span className="font-mono text-[#38BDF8] font-medium">+{formatVal(a.amount_paid)}</span>
                        </div>
                      ))}
                      {repaymentData.allocations.filter((a: any) => a.amount_paid > 0).length === 0 && (
                        <span className="text-[10px] text-[#9CA3AF] italic">All balances are currently zero.</span>
                      )}
                    </div>
                  </div>
                )}

              </div>
            </div>

            {/* SECTION B: Why This Matters */}
            <div className="bg-[#0B1117] border border-[#1F2937] p-5 rounded-xl space-y-2.5">
              <h3 className="text-xs font-bold text-[#F3F4F6] tracking-wider uppercase flex items-center gap-1.5">
                <CircleDollarSign className="w-4 h-4 text-[#38BDF8]" />
                Why This Matters (The 30% Gold Standard)
              </h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Utilization ratio measures the proportion of credit limit currently consumed. Maintaining utilization **below 30%** signaling robust liquidity, keeping default premiums low. 
              </p>
              <div className="bg-[#1F2937]/30 p-2.5 rounded border border-[#1F2937] text-[10px] text-[#38BDF8] font-mono">
                Formula: (Total Balances / Total Limits) × 100
              </div>
            </div>

            {/* SECTION C: Who Controls the Rail */}
            <div className="bg-[#0B1117] border border-[#1F2937] p-5 rounded-xl space-y-2">
              <h3 className="text-xs font-bold text-[#F3F4F6] tracking-wider uppercase flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                Who Controls the Rail?
              </h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Creditors transmit balance updates monthly to reporting bureaus (FICO, CIBIL, Equifax, Experian). These nodes run proprietary calculations to determine credit limits and rate spreads.
              </p>
            </div>

          </div>

          {/* SECTION E: Download Sample Data */}
          <div className="pt-6">
            <button 
              onClick={handleExportCSV}
              className="w-full flex items-center justify-center gap-2 bg-[#0B1117] hover:bg-[#1F2937] border border-[#1F2937] text-[#F3F4F6] py-2.5 rounded-xl text-xs font-semibold transition-colors hover:text-[#38BDF8] glow-cyan-active"
            >
              <Download className="w-4 h-4" />
              Download Synthetic Tradeline CSV
            </button>
          </div>

        </aside>

      </div>

      {/* ADD TRADELINE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#030712]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1117] border border-[#1F2937] rounded-xl max-w-md w-full p-6 space-y-4 relative">
            <button 
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-base font-bold text-[#F3F4F6]">Add Synthetic Tradeline</h3>
              <p className="text-xs text-[#9CA3AF]">Insert a new simulated card/loan into the model</p>
            </div>

            <form onSubmit={handleAddTradeline} className="space-y-3.5">
              <div>
                <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Lender / Card Name</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Chase Sapphire, SBI Card"
                  value={newCard.lender}
                  onChange={(e) => setNewCard(prev => ({ ...prev, lender: e.target.value }))}
                  className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Type</label>
                  <select 
                    value={newCard.type}
                    onChange={(e) => setNewCard(prev => ({ ...prev, type: e.target.value }))}
                    className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#38BDF8]"
                  >
                    <option value="Credit Card">Credit Card</option>
                    <option value="Line of Credit">Line of Credit</option>
                    <option value="Personal Loan">Personal Loan</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">APR (%)</label>
                  <input 
                    type="number"
                    step="0.01"
                    min="0"
                    value={newCard.apr}
                    onChange={(e) => setNewCard(prev => ({ ...prev, apr: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#38BDF8] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Credit Limit</label>
                  <input 
                    type="number"
                    min="1000"
                    value={newCard.credit_limit}
                    onChange={(e) => setNewCard(prev => ({ ...prev, credit_limit: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#38BDF8] font-mono"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-[#9CA3AF] uppercase block mb-1">Current Balance</label>
                  <input 
                    type="number"
                    min="0"
                    value={newCard.current_balance}
                    onChange={(e) => setNewCard(prev => ({ ...prev, current_balance: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-[#030712] border border-[#1F2937] rounded-lg py-2 px-3 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#38BDF8] font-mono"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button 
                  type="submit"
                  className="w-full bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#030712] py-2.5 rounded-lg text-xs font-semibold transition-colors shadow-md shadow-[#38BDF8]/20"
                >
                  Confirm & Insert Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
