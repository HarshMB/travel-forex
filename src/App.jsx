import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowRightLeft, 
  RefreshCw, 
  TrendingDown, 
  Plus, 
  Trash2, 
  Calculator, 
  Info, 
  Package, 
  CheckCircle2, 
  AlertTriangle,
  Smartphone,
  Building2,
  Plane,
  Hotel
} from 'lucide-react';

const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳' },
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', flag: '🇻🇳' },
];

const STANDARD_NOTES = {
  USD: [100, 50, 20, 10, 5, 2, 1],
  INR: [500, 200, 100, 50, 20, 10],
  VND: [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000],
};

const DEFAULT_RATES = {
  USD: 1.0,
  INR: 86.85,
  VND: 25420.0,
};

export default function App() {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState('notes'); // 'notes', 'bundle', 'quick'

  // Live Rates State
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [loadingRates, setLoadingRates] = useState(false);
  const [ratesLastUpdated, setRatesLastUpdated] = useState(null);
  const [invertTicker, setInvertTicker] = useState(false);

  // Tab 1: Single/Notes Calculator State
  const [tradeAction, setTradeAction] = useState('buy'); // 'buy' or 'sell'
  const [sourceCurrency, setSourceCurrency] = useState('INR');
  const [targetCurrency, setTargetCurrency] = useState('USD');
  const [rateMode, setRateMode] = useState('tiered'); // 'single' or 'tiered'
  const [singleRate, setSingleRate] = useState('87.50');
  const [singleAmount, setSingleAmount] = useState('50000');

  // Dynamic Note Batches
  const [noteBatches, setNoteBatches] = useState([
    { id: 1, denom: 100, count: 5, rate: 25650 },
    { id: 2, denom: 100, count: 2, rate: 25100 },
    { id: 3, denom: 50, count: 2, rate: 25550 },
  ]);

  // Fee state
  const [serviceFee, setServiceFee] = useState('150');
  const [gstAmount, setGstAmount] = useState('90');
  const [otherCharges, setOtherCharges] = useState('0');

  // Tab 2: Multi-Currency Bundle Planner State
  const [bundleItems, setBundleItems] = useState([
    { id: 1, currency: 'USD', targetAmount: 400, rate: 87.50 },
    { id: 2, currency: 'VND', targetAmount: 2000000, rate: 0.00365 },
  ]);
  const [bundleServiceFee, setBundleServiceFee] = useState('200');
  const [bundleGst, setBundleGst] = useState('76');
  const [bundleOtherCharges, setBundleOtherCharges] = useState('0');

  // Tab 3: Quick Converter State
  const [quickAmount, setQuickAmount] = useState('100');
  const [quickFrom, setQuickFrom] = useState('USD');
  const [quickTo, setQuickTo] = useState('VND');

  // Fetch Live Rates
  const fetchLiveRates = async () => {
    setLoadingRates(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) throw new Error('Network response not ok');
      const data = await res.json();
      if (data && data.rates) {
        setRates({
          USD: 1.0,
          INR: parseFloat(data.rates.INR.toFixed(2)),
          VND: parseFloat(data.rates.VND.toFixed(1)),
        });
        setRatesLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } catch (err) {
      console.warn('Using default fallback rates due to API fetch failure:', err);
      setRates(DEFAULT_RATES);
      setRatesLastUpdated('Fallback');
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
  }, []);

  // Compute fair interbank rate for the selected pair
  const getInterbankFairRate = (from, to) => {
    if (from === to) return 1.0;
    const fromToUsd = rates[from] || 1.0;
    const toToUsd = rates[to] || 1.0;
    // 1 From in To
    return toToUsd / fromToUsd;
  };

  const interbankRate = useMemo(() => {
    return getInterbankFairRate(sourceCurrency, targetCurrency);
  }, [sourceCurrency, targetCurrency, rates]);

  // Determine note currency based on mode
  const noteCurrency = tradeAction === 'buy' ? targetCurrency : sourceCurrency;

  // Rate Unit Label Helper
  const rateUnitLabel = `Price of 1 ${noteCurrency} in ${tradeAction === 'buy' ? sourceCurrency : targetCurrency}`;

  // Multi-Currency Bundle Calculation
  const bundleCalculation = useMemo(() => {
    let totalBaseInr = 0;
    let totalFairInr = 0;

    const itemsWithCost = bundleItems.map((item) => {
      const amt = Number(item.targetAmount) || 0;
      const rate = Number(item.rate) || 0;
      const inrCost = amt * rate;
      totalBaseInr += inrCost;

      // Compute Fair Interbank INR cost
      let fairRateInr = rates.INR;
      if (item.currency === 'USD') {
        fairRateInr = rates.INR;
      } else if (item.currency === 'VND') {
        fairRateInr = rates.VND > 0 ? rates.INR / rates.VND : 0;
      } else if (item.currency === 'INR') {
        fairRateInr = 1.0;
      }

      const fairCost = amt * fairRateInr;
      totalFairInr += fairCost;

      const itemLoss = inrCost - fairCost;
      const itemLossPct = fairCost > 0 ? (itemLoss / fairCost) * 100 : 0;

      return {
        ...item,
        inrCost,
        fairCost,
        fairRateInr,
        itemLoss,
        itemLossPct,
      };
    });

    const autoGst = parseFloat(((totalBaseInr * 0.18) / 100).toFixed(2));
    const fees = (Number(bundleServiceFee) || 0) + (Number(bundleGst) || 0) + (Number(bundleOtherCharges) || 0);
    const grandTotalInr = totalBaseInr + fees;

    // Pure Conversion Spread Loss (Excluding GST & fees)
    const diff = totalBaseInr - totalFairInr;
    const isFavorable = diff <= 0;
    const pureSpreadLoss = Math.abs(diff);
    const pureSpreadPercent = totalFairInr > 0 ? (pureSpreadLoss / totalFairInr) * 100 : 0;

    return {
      itemsWithCost,
      totalBaseInr,
      totalFairInr,
      autoGst,
      grandTotalInr,
      pureSpreadLoss,
      pureSpreadPercent,
      isFavorable,
    };
  }, [bundleItems, bundleServiceFee, bundleGst, bundleOtherCharges, rates]);

  // Tiered Notes Calculations
  const tieredCalculation = useMemo(() => {
    let totalNotesCount = 0;
    let totalFaceValue = 0;
    let totalConvertedYield = 0;

    const rows = noteBatches.map((b) => {
      const denom = Number(b.denom) || 0;
      const count = Number(b.count) || 0;
      const rate = Number(b.rate) || 0;
      const faceVal = denom * count;
      const converted = faceVal * rate;

      totalNotesCount += count;
      totalFaceValue += faceVal;
      totalConvertedYield += converted;

      return {
        ...b,
        faceVal,
        converted,
      };
    });

    const weightedAvgRate = totalFaceValue > 0 ? totalConvertedYield / totalFaceValue : 0;

    return {
      rows,
      totalNotesCount,
      totalFaceValue,
      totalConvertedYield,
      weightedAvgRate,
    };
  }, [noteBatches]);

  // Single/Uniform Rate Calculations
  const singleCalculation = useMemo(() => {
    const amt = Number(singleAmount) || 0;
    const r = Number(singleRate) || 0;
    let convertedYield = 0;

    if (r > 0) {
      if (tradeAction === 'buy') {
        // Source is INR, buying USD or VND
        convertedYield = amt / r;
      } else {
        // Selling Source to get Target
        convertedYield = amt * r;
      }
    }

    return {
      amt,
      r,
      convertedYield,
    };
  }, [singleAmount, singleRate, tradeAction]);

  // Unified Active Trade Calculation
  const activeTrade = useMemo(() => {
    let basePaid = 0;
    let baseReceived = 0;
    let effectiveRate = 0;

    if (rateMode === 'single') {
      if (tradeAction === 'buy') {
        basePaid = singleCalculation.amt;
        baseReceived = singleCalculation.convertedYield;
        effectiveRate = singleCalculation.r;
      } else {
        basePaid = singleCalculation.amt;
        baseReceived = singleCalculation.convertedYield;
        effectiveRate = singleCalculation.r;
      }
    } else {
      // Tiered mode
      if (tradeAction === 'buy') {
        basePaid = tieredCalculation.totalConvertedYield;
        baseReceived = tieredCalculation.totalFaceValue;
        effectiveRate = tieredCalculation.weightedAvgRate;
      } else {
        basePaid = tieredCalculation.totalFaceValue;
        baseReceived = tieredCalculation.totalConvertedYield;
        effectiveRate = tieredCalculation.weightedAvgRate;
      }
    }

    const fee = Number(serviceFee) || 0;
    const gst = Number(gstAmount) || 0;
    const other = Number(otherCharges) || 0;
    const totalExtraCharges = fee + gst + other;

    let finalNetOutPocket = 0;
    let finalNetInHand = 0;

    if (tradeAction === 'buy') {
      finalNetOutPocket = basePaid + totalExtraCharges;
      finalNetInHand = baseReceived;
    } else {
      finalNetOutPocket = basePaid;
      finalNetInHand = Math.max(0, baseReceived - totalExtraCharges);
    }

    // Pure Conversion Spread Analysis
    let fairExpectedValue = 0;
    let spreadDeficit = 0;
    let spreadPercent = 0;
    let isFavorable = false;

    if (tradeAction === 'buy') {
      // Benchmark fair cost to obtain baseReceived target units
      const fairRateToPay = interbankRate > 0 ? 1 / interbankRate : 0;
      fairExpectedValue = baseReceived * fairRateToPay;
      spreadDeficit = basePaid - fairExpectedValue;
      spreadPercent = fairExpectedValue > 0 ? (spreadDeficit / fairExpectedValue) * 100 : 0;
      isFavorable = spreadDeficit <= 0;
    } else {
      // Benchmark fair payout when selling basePaid units
      fairExpectedValue = basePaid * interbankRate;
      spreadDeficit = fairExpectedValue - baseReceived;
      spreadPercent = fairExpectedValue > 0 ? (spreadDeficit / fairExpectedValue) * 100 : 0;
      isFavorable = spreadDeficit <= 0;
    }

    return {
      basePaid,
      baseReceived,
      effectiveRate,
      fee,
      gst,
      other,
      totalExtraCharges,
      finalNetOutPocket,
      finalNetInHand,
      fairExpectedValue,
      spreadDeficit: Math.abs(spreadDeficit),
      spreadPercent: Math.abs(spreadPercent),
      isFavorable,
    };
  }, [
    rateMode,
    tradeAction,
    singleCalculation,
    tieredCalculation,
    serviceFee,
    gstAmount,
    otherCharges,
    interbankRate,
  ]);

  // Handlers for dynamic note rows
  const addNoteBatch = () => {
    const defaultDenom = STANDARD_NOTES[noteCurrency]?.[0] || 100;
    const newId = Date.now();
    setNoteBatches([
      ...noteBatches,
      { id: newId, denom: defaultDenom, count: 1, rate: Number(singleRate) || 25000 },
    ]);
  };

  const removeNoteBatch = (id) => {
    if (noteBatches.length <= 1) return;
    setNoteBatches(noteBatches.filter((b) => b.id !== id));
  };

  const updateNoteBatch = (id, field, value) => {
    setNoteBatches(
      noteBatches.map((b) => (b.id === id ? { ...b, [field]: value } : b))
    );
  };

  // Bundle handlers
  const addBundleItem = () => {
    const newId = Date.now();
    setBundleItems([
      ...bundleItems,
      { id: newId, currency: 'USD', targetAmount: 100, rate: rates.INR || 87.0 },
    ]);
  };

  const removeBundleItem = (id) => {
    if (bundleItems.length <= 1) return;
    setBundleItems(bundleItems.filter((i) => i.id !== id));
  };

  const updateBundleItem = (id, field, val) => {
    setBundleItems(
      bundleItems.map((i) => (i.id === id ? { ...i, [field]: val } : i))
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased pb-16 selection:bg-emerald-100 selection:text-emerald-900">
      {/* Top Branding Section (Scrolls naturally) */}
      <header className="bg-white border-b border-slate-200/80 pt-5 pb-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-sm font-bold text-xl">
              ₫
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                My Travel Forex Calculator
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Accurate INR, USD & VND Multi-Tier Travel Currency Planner
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={fetchLiveRates}
              disabled={loadingRates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition shadow-2xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRates ? 'animate-spin text-emerald-600' : ''}`} />
              Refresh Rates
            </button>
          </div>
        </div>
      </header>

      {/* Sticky Compact Market Reference Bar */}
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs py-2 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
              Market Reference
            </span>
            {ratesLastUpdated && (
              <span className="text-[10px] text-slate-600">({ratesLastUpdated})</span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto py-0.5 font-mono text-xs">
            {!invertTicker ? (
              <>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  1 USD = <strong className="text-emerald-700">₹{rates.INR.toFixed(2)}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  1 USD = <strong className="text-emerald-700">{rates.VND.toLocaleString()} ₫</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  1 INR = <strong className="text-emerald-700">{(rates.VND / rates.INR).toFixed(1)} ₫</strong>
                </span>
              </>
            ) : (
              <>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  100 INR = <strong className="text-emerald-700">${(100 / rates.INR).toFixed(2)}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  100k VND = <strong className="text-emerald-700">${(100000 / rates.VND).toFixed(2)}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  100k VND = <strong className="text-emerald-700">₹{(100000 / (rates.VND / rates.INR)).toFixed(1)}</strong>
                </span>
              </>
            )}

            <button
              onClick={() => setInvertTicker(!invertTicker)}
              className="text-[11px] font-sans font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
            >
              <ArrowRightLeft className="w-3 h-3" />
              Invert
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Body */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        {/* Navigation Tabs - Mobile Optimized Segmented Grid */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/80 rounded-xl mb-6 shadow-inner text-center font-semibold text-xs sm:text-sm">
          <button
            onClick={() => setActiveTab('notes')}
            className={`py-2 sm:py-2.5 rounded-lg transition-all cursor-pointer ${
              activeTab === 'notes'
                ? 'bg-white text-emerald-800 shadow-sm font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Note Rates</span>
            <span className="hidden sm:inline">Single / Note Breakdown</span>
          </button>

          <button
            onClick={() => setActiveTab('bundle')}
            className={`py-2 sm:py-2.5 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'bundle'
                ? 'bg-white text-emerald-800 shadow-sm font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span className="sm:hidden">Bundle</span>
            <span className="hidden sm:inline">Multi-Currency Bundle</span>
          </button>

          <button
            onClick={() => setActiveTab('quick')}
            className={`py-2 sm:py-2.5 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'quick'
                ? 'bg-white text-emerald-800 shadow-sm font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 text-emerald-600" />
            <span className="sm:hidden">Converter</span>
            <span className="hidden sm:inline">Pocket Converter</span>
          </button>
        </div>

        {/* TAB 1: SINGLE / NOTE BREAKDOWN CALCULATOR */}
        {activeTab === 'notes' && (
          <div className="space-y-6">
            {/* Setup Controls Card */}
            <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Trade Direction:
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
                    <button
                      onClick={() => setTradeAction('buy')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        tradeAction === 'buy'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Buy Currency
                    </button>
                    <button
                      onClick={() => setTradeAction('sell')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        tradeAction === 'sell'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Sell / Buyback
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Rate Scheme:
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
                    <button
                      onClick={() => setRateMode('single')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        rateMode === 'single'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Single Rate
                    </button>
                    <button
                      onClick={() => setRateMode('tiered')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        rateMode === 'tiered'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Different Rates per Note
                    </button>
                  </div>
                </div>
              </div>

              {/* Currency Pair Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {tradeAction === 'buy' ? 'Pay With (Source Currency)' : 'Sell Currency (Source)'}
                  </label>
                  <select
                    value={sourceCurrency}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === targetCurrency) {
                        setTargetCurrency(sourceCurrency);
                      }
                      setSourceCurrency(val);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code} - {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {tradeAction === 'buy' ? 'Receive (Target Currency)' : 'Get In Return (Target)'}
                  </label>
                  <select
                    value={targetCurrency}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === sourceCurrency) {
                        setSourceCurrency(targetCurrency);
                      }
                      setTargetCurrency(val);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code} - {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Rate Mode: Single Rate Inputs */}
              {rateMode === 'single' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Exchange Rate (1 {sourceCurrency} in {targetCurrency} or quoted price)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={singleRate}
                      onChange={(e) => setSingleRate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-base font-mono font-bold text-slate-800 focus:bg-white focus:outline-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Base Amount ({sourceCurrency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={singleAmount}
                      onChange={(e) => setSingleAmount(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-base font-mono font-bold text-slate-800 focus:bg-white focus:outline-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                /* Rate Mode: Tiered Notes Table */
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Denomination Note Breakdown ({noteCurrency} Notes)
                      </h3>
                      <p className="text-xs text-slate-600">
                        Add rows for different note conditions, series, or face values.
                      </p>
                    </div>
                    <button
                      onClick={addNoteBatch}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Note Batch
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse min-w-[620px]">
                      <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Denomination</th>
                          <th className="py-2.5 px-3">No. of Notes</th>
                          <th className="py-2.5 px-3">Total Value</th>
                          <th className="py-2.5 px-3">{rateUnitLabel}</th>
                          <th className="py-2.5 px-3">Total Amount</th>
                          <th className="py-2.5 px-2 text-center w-10">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {noteBatches.map((batch) => {
                          const denom = Number(batch.denom) || 0;
                          const count = Number(batch.count) || 0;
                          const r = Number(batch.rate) || 0;
                          const lineVal = denom * count;
                          const lineAmount = lineVal * r;
                          const standardOptions = STANDARD_NOTES[noteCurrency] || [100, 50, 20, 10];

                          return (
                            <tr key={batch.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3">
                                <select
                                  value={batch.denom}
                                  onChange={(e) =>
                                    updateNoteBatch(batch.id, 'denom', Number(e.target.value))
                                  }
                                  className="w-28 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-semibold font-sans text-slate-800 focus:outline-emerald-500"
                                >
                                  {standardOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt.toLocaleString()} {noteCurrency}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() =>
                                      updateNoteBatch(batch.id, 'count', Math.max(0, count - 1))
                                    }
                                    className="w-6 h-6 rounded bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-slate-700 select-none"
                                  >
                                    -
                                  </button>
                                  <input
                                    type="number"
                                    min="0"
                                    value={batch.count}
                                    onChange={(e) =>
                                      updateNoteBatch(batch.id, 'count', Math.max(0, Number(e.target.value) || 0))
                                    }
                                    className="w-14 text-center bg-white border border-slate-300 rounded-md py-1 text-xs font-bold text-slate-800 focus:outline-emerald-500"
                                  />
                                  <button
                                    onClick={() => updateNoteBatch(batch.id, 'count', count + 1)}
                                    className="w-6 h-6 rounded bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-slate-700 select-none"
                                  >
                                    +
                                  </button>
                                </div>
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                {lineVal.toLocaleString()} {noteCurrency}
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  step="any"
                                  value={batch.rate}
                                  onChange={(e) =>
                                    updateNoteBatch(batch.id, 'rate', Number(e.target.value) || 0)
                                  }
                                  className="w-28 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-emerald-500"
                                />
                              </td>
                              <td className="py-2 px-3 font-bold text-emerald-800">
                                {lineAmount.toLocaleString(undefined, {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}{' '}
                                {tradeAction === 'buy' ? sourceCurrency : targetCurrency}
                              </td>
                              <td className="py-2 px-2 text-center">
                                <button
                                  onClick={() => removeNoteBatch(batch.id)}
                                  disabled={noteBatches.length <= 1}
                                  className="text-slate-400 hover:text-rose-600 disabled:opacity-30 disabled:hover:text-slate-400 p-1 rounded transition cursor-pointer"
                                  title="Delete batch"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                        <tr>
                          <td className="py-2.5 px-3">Total Notes:</td>
                          <td className="py-2.5 px-3">{tieredCalculation.totalNotesCount} notes</td>
                          <td className="py-2.5 px-3">
                            {tieredCalculation.totalFaceValue.toLocaleString()} {noteCurrency}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 font-mono">
                            Avg: {tieredCalculation.weightedAvgRate.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-800 font-mono text-sm">
                            {tieredCalculation.totalConvertedYield.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            {tradeAction === 'buy' ? sourceCurrency : targetCurrency}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Fees and Editable GST Section */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Service & Handling Fee ({sourceCurrency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={serviceFee}
                    onChange={(e) => setServiceFee(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600">
                      GST (Editable) ({sourceCurrency})
                    </label>
                    <button
                      onClick={() => {
                        const calculated = (activeTrade.basePaid * 0.18) / 100;
                        setGstAmount(calculated.toFixed(2));
                      }}
                      className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Auto (0.18%)
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={gstAmount}
                    onChange={(e) => setGstAmount(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Other Charges ({sourceCurrency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={otherCharges}
                    onChange={(e) => setOtherCharges(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* STACKED SECTION 1: EXCHANGE SUMMARY (FULL WIDTH) */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    $
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">Exchange Summary</h2>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 uppercase">
                  {tradeAction === 'buy' ? 'Purchase Order' : 'Sell Order'}
                </span>
              </div>

              {/* Itemized Line Items */}
              <div className="space-y-2.5 text-sm font-medium">
                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Base Exchange Conversion:</span>
                  <div className="text-right font-mono font-semibold text-slate-900">
                    {activeTrade.basePaid.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {sourceCurrency}
                  </div>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Service & Handling Fee:</span>
                  <span className="font-mono text-slate-800">
                    + {activeTrade.fee.toFixed(2)} {sourceCurrency}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">GST (Editable):</span>
                  <span className="font-mono text-slate-800">
                    + {activeTrade.gst.toFixed(2)} {sourceCurrency}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Other Charges:</span>
                  <span className="font-mono text-slate-800">
                    + {activeTrade.other.toFixed(2)} {sourceCurrency}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2 border-b-2 border-slate-200 text-base font-bold">
                  <span className="text-slate-900">
                    {tradeAction === 'buy' ? 'Final Net Out-of-Pocket:' : 'Final Base Handed Over:'}
                  </span>
                  <span className="font-mono text-slate-900">
                    {activeTrade.finalNetOutPocket.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {sourceCurrency}
                  </span>
                </div>
              </div>

              {/* Prominent Metric Cards (Positioned directly below Final Net Out-of-Pocket) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-slate-900 text-white shadow-xs">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1">
                    {tradeAction === 'buy' ? 'Total Money To Pay' : 'Total Money Handed Over'}
                  </span>
                  <div className="text-2xl sm:text-3xl font-black font-mono">
                    {activeTrade.finalNetOutPocket.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    <span className="text-sm font-sans font-bold text-slate-400">
                      {sourceCurrency}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {tradeAction === 'buy'
                      ? 'Includes base conversion + GST + service & handling charges.'
                      : 'Total face value notes handed to the cashier.'}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 shadow-xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block mb-1">
                    {tradeAction === 'buy' ? 'Total Money In Your Hand' : 'Net Cash You Receive in Hand'}
                  </span>
                  <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-900">
                    {activeTrade.finalNetInHand.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    <span className="text-sm font-sans font-bold text-emerald-700">
                      {targetCurrency}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    {tradeAction === 'buy'
                      ? 'Actual physical cash received after all calculations.'
                      : 'Net payout received after deducting any fee or tax.'}
                  </p>
                </div>
              </div>
            </div>

            {/* STACKED SECTION 2: DEALER MARKUP & LOSS ANALYSIS (FULL WIDTH UNDER SUMMARY) */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 text-amber-700" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Dealer Markup & Loss Analysis
                  </h2>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200">
                  Pure Spread Only (No GST or Fees)
                </span>
              </div>

              {/* Loss Metric Highlight */}
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-amber-900 uppercase tracking-wider block">
                    {activeTrade.isFavorable
                      ? 'Favorable Exchange Rate'
                      : tradeAction === 'buy'
                      ? 'Amount Lost to Dealer Spread'
                      : 'Payout Shortfall / Loss'}
                  </span>
                  <div className="text-2xl sm:text-3xl font-black font-mono text-amber-950 mt-0.5">
                    {activeTrade.isFavorable ? (
                      <span className="text-emerald-700">0.00 (Favorable Quote)</span>
                    ) : (
                      <span>
                        -{' '}
                        {activeTrade.spreadDeficit.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        <span className="text-lg">
                          {tradeAction === 'buy' ? sourceCurrency : targetCurrency}
                        </span>
                        <span className="text-base font-bold ml-2 text-amber-800">
                          (-{activeTrade.spreadPercent.toFixed(2)}%)
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-xs font-mono text-slate-600 sm:text-right space-y-1">
                  <div>
                    Interbank Fair Benchmark:{' '}
                    <strong className="text-slate-800">
                      {activeTrade.fairExpectedValue.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      {tradeAction === 'buy' ? sourceCurrency : targetCurrency}
                    </strong>
                  </div>
                  <div>
                    Actual Dealer Yield:{' '}
                    <strong className="text-slate-800">
                      {(tradeAction === 'buy' ? activeTrade.basePaid : activeTrade.baseReceived).toLocaleString(
                        undefined,
                        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                      )}{' '}
                      {tradeAction === 'buy' ? sourceCurrency : targetCurrency}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Travel Note Advice & Cost Breakdown Comparison Table */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Travel Note Advice & Exchange Venue Comparison
                  </h3>
                </div>

                {/* Comparison Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse min-w-[620px]">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Exchange Venue</th>
                        <th className="py-2.5 px-3">Direct Fees / Commission</th>
                        <th className="py-2.5 px-3">Exchange Rate Spread (Loss vs Market)</th>
                        <th className="py-2.5 px-3">Best Use Case</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      <tr className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-emerald-600" />
                          Licensed Gold / Jewelry Shops (e.g. Ha Trung Hanoi, Ha Tam HCMC)
                        </td>
                        <td className="py-2.5 px-3 font-mono text-emerald-700 font-bold">0% (No fees)</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                          0.2% – 1% (Closest to market)
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">Best overall value for exchanging USD cash.</td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-slate-500" />
                          Local Banks (Vietcombank, BIDV, Techcombank)
                        </td>
                        <td className="py-2.5 px-3 font-mono">0% – 1% (built into rate)</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-amber-700">1% – 2.5%</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          Safe, official receipt provided; requires passport.
                        </td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 flex items-center gap-1.5">
                          <Plane className="w-4 h-4 text-rose-500" />
                          Airport Exchange Booths
                        </td>
                        <td className="py-2.5 px-3 font-mono">Usually 0% declared fee</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-rose-700">3% – 6% (Poor rates)</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          Only exchange $20–$50 for immediate transport/SIM.
                        </td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 flex items-center gap-1.5">
                          <Hotel className="w-4 h-4 text-rose-500" />
                          Hotels & Tour Desks
                        </td>
                        <td className="py-2.5 px-3 font-mono">Usually 0% declared fee</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-rose-700">4% – 7% (Worst rates)</td>
                        <td className="py-2.5 px-3 text-slate-600">Emergency convenience only.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Hidden Penalties & ATM Guidance */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center gap-1.5 text-amber-800 font-bold">
                      <AlertTriangle className="w-4 h-4" />
                      Hidden "Penalties" to Watch Out For
                    </div>
                    <ul className="space-y-1.5 text-slate-600 list-disc list-inside">
                      <li>
                        <strong>Denomination Penalty:</strong> $100 and $50 notes fetch top rates. $1, $5, $10,
                        $20 notes often receive 1%–3% lower rates.
                      </li>
                      <li>
                        <strong>Condition / Tear Penalty:</strong> Bills must be crisp and clean. Ink marks,
                        stamps, tears, or pre-2013 series can receive a 2%–5% penalty or outright rejection.
                      </li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                      <Smartphone className="w-4 h-4" />
                      Alternative: Using ATMs in Vietnam
                    </div>
                    <ul className="space-y-1.5 text-slate-600 list-disc list-inside">
                      <li>
                        <strong>Operator Fee:</strong> 20k to 55k VND (~$0.80–$2.20 USD). Some banks like VPBank
                        or TPBank charge zero local fee.
                      </li>
                      <li>
                        <strong>Dynamic Currency Conversion (DCC):</strong> Always tap "Decline Conversion" /
                        "Charge in VND" so your home bank's interbank rate applies.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MULTI-CURRENCY BUNDLE PLANNER */}
        {activeTab === 'bundle' && (
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-emerald-600" />
                  Multi-Currency Travel Bundle Planner
                </h2>
                <p className="text-xs text-slate-600">
                  Plan multiple target currencies simultaneously (e.g. $400 USD + 20 Lakh VND) and compute total INR to pay.
                </p>
              </div>

              <button
                onClick={addBundleItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Currency
              </button>
            </div>

            {/* Bundle Items Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
              <table className="w-full text-left text-xs border-collapse min-w-[580px]">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Currency</th>
                    <th className="py-2.5 px-3">Target Cash Desired</th>
                    <th className="py-2.5 px-3">Agency Quoted Rate (INR per unit)</th>
                    <th className="py-2.5 px-3">Subtotal (INR)</th>
                    <th className="py-2.5 px-2 text-center w-10">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-xs">
                  {bundleItems.map((item) => {
                    const amt = Number(item.targetAmount) || 0;
                    const r = Number(item.rate) || 0;
                    const lineInr = amt * r;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <select
                            value={item.currency}
                            onChange={(e) => updateBundleItem(item.id, 'currency', e.target.value)}
                            className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold font-sans text-slate-800 focus:outline-emerald-500"
                          >
                            {CURRENCIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.flag} {c.code}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="any"
                            value={item.targetAmount}
                            onChange={(e) => updateBundleItem(item.id, 'targetAmount', e.target.value)}
                            className="w-32 bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-800 focus:outline-emerald-500"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="any"
                            value={item.rate}
                            onChange={(e) => updateBundleItem(item.id, 'rate', e.target.value)}
                            className="w-28 bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-800 focus:outline-emerald-500"
                          />
                        </td>
                        <td className="py-2 px-3 font-bold text-emerald-800">
                          ₹
                          {lineInr.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() => removeBundleItem(item.id)}
                            disabled={bundleItems.length <= 1}
                            className="text-slate-400 hover:text-rose-600 disabled:opacity-30 p-1 rounded transition cursor-pointer"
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

            {/* Bundle Extra Fees & Editable GST */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Service / Agency Handling Fee (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={bundleServiceFee}
                  onChange={(e) => setBundleServiceFee(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-600">GST (Editable ₹)</label>
                  <button
                    onClick={() => setBundleGst(bundleCalculation.autoGst.toString())}
                    className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Auto (0.18%)
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={bundleGst}
                  onChange={(e) => setBundleGst(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Delivery / Other Charges (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={bundleOtherCharges}
                  onChange={(e) => setBundleOtherCharges(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-800 focus:bg-white focus:outline-emerald-500"
                />
              </div>
            </div>

            {/* Grand Total Card for Bundle */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Total Amount To Pay to Agency (Package)
                </span>
                <div className="text-3xl sm:text-4xl font-black font-mono text-white">
                  ₹
                  {bundleCalculation.grandTotalInr.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>

              <div className="text-xs font-mono text-slate-300 space-y-1 sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                <div>
                  Base Currency Cost: ₹
                  {bundleCalculation.totalBaseInr.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
                <div>
                  Handling + GST + Other: ₹
                  {(
                    (Number(bundleServiceFee) || 0) +
                    (Number(bundleGst) || 0) +
                    (Number(bundleOtherCharges) || 0)
                  ).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Bundle Dealer Markup & Spread Loss Analysis Card */}
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-amber-200/60">
                <div className="flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700" />
                  <h3 className="text-sm font-bold text-amber-950">
                    Bundle Dealer Markup & Spread Loss Analysis
                  </h3>
                </div>
                <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                  Pure Spread Only (No GST/Fees)
                </span>
              </div>

              {/* Per-Currency Breakdown Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950 mb-2">
                  Spread Breakdown by Selected Currency
                </h4>
                <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white/90 shadow-2xs">
                  <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                    <thead className="bg-amber-100/70 text-amber-900 text-[11px] font-semibold border-b border-amber-200">
                      <tr>
                        <th className="py-2 px-3">Currency Item</th>
                        <th className="py-2 px-3">Target Desired</th>
                        <th className="py-2 px-3">Quoted Base (₹)</th>
                        <th className="py-2 px-3">Fair Benchmark (₹)</th>
                        <th className="py-2 px-3 text-right">Spread / Loss Amount & %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 text-slate-700 font-mono text-xs">
                      {bundleCalculation.itemsWithCost.map((item, idx) => {
                        const curr = CURRENCIES.find((c) => c.code === item.currency);
                        const isFav = item.itemLoss <= 0;
                        return (
                          <tr key={item.id || idx} className="hover:bg-amber-50/50">
                            <td className="py-2 px-3 font-sans font-bold text-slate-800">
                              {curr?.flag} {item.currency}
                            </td>
                            <td className="py-2 px-3 text-slate-800">
                              {curr?.symbol}
                              {item.targetAmount.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              ₹
                              {item.inrCost.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              ₹
                              {item.fairCost.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-2 px-3 text-right font-bold">
                              {isFav ? (
                                <span className="text-emerald-700">Fair / Favorable</span>
                              ) : (
                                <span className="text-amber-800">
                                  - ₹
                                  {item.itemLoss.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                  <span className="text-[11px] text-amber-700 ml-1">
                                    (-{item.itemLossPct.toFixed(2)}%)
                                  </span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Combined Total Spread with Amount & Percentage */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-white/95 border border-amber-300/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-amber-950 uppercase tracking-wider block">
                    Total Pure Conversion Spread Loss
                  </span>
                  <div className="text-2xl sm:text-3xl font-black font-mono text-amber-950 mt-0.5">
                    {bundleCalculation.isFavorable ? (
                      <span className="text-emerald-700">+ Favorable Exchange Package</span>
                    ) : (
                      <span>
                        - ₹
                        {bundleCalculation.pureSpreadLoss.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        <span className="text-sm sm:text-base font-bold ml-2 text-amber-800">
                          (-{bundleCalculation.pureSpreadPercent.toFixed(2)}%)
                        </span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-amber-800/90 max-w-xs sm:text-right font-sans">
                  Combined conversion friction across all currencies in the bundle without taxes or handling fees.
                </div>
              </div>

              {/* Fair Benchmark and Quoted Base Total Displayed at Bottom */}
              <div className="p-3 rounded-lg bg-amber-100/60 border border-amber-200 text-xs font-mono text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <span className="text-slate-600">Interbank Fair Benchmark:</span>
                  <strong className="text-slate-900 text-sm">
                    ₹
                    {bundleCalculation.totalFairInr.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 pt-1.5 sm:pt-0 border-amber-200">
                  <span className="text-slate-600">Quoted Base Total:</span>
                  <strong className="text-slate-900 text-sm">
                    ₹
                    {bundleCalculation.totalBaseInr.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </div>
              </div>

              <p className="text-[11px] text-amber-800/80 leading-relaxed pt-0.5">
                This breakdown measures each currency's pure dealer margin versus live interbank exchange rates, isolating currency conversion loss from dealer handling and GST.
              </p>
            </div>
          </section>
        )}

        {/* TAB 3: QUICK POCKET CONVERTER */}
        {activeTab === 'quick' && (
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs max-w-xl mx-auto space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-600" />
                Quick Street Pocket Converter
              </h2>
              <p className="text-xs text-slate-600">
                Instant calculations for day-to-day shopping and street food in Vietnam.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Amount
                </label>
                <input
                  type="number"
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-base font-mono font-bold text-slate-800 focus:bg-white focus:outline-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    From
                  </label>
                  <select
                    value={quickFrom}
                    onChange={(e) => setQuickFrom(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-sm font-bold text-slate-800 focus:bg-white"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    To
                  </label>
                  <select
                    value={quickTo}
                    onChange={(e) => setQuickTo(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-sm font-bold text-slate-800 focus:bg-white"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Quick Result Box */}
            <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-400 block">Converted Interbank Yield</span>
                <div className="text-2xl font-black font-mono mt-0.5">
                  {(
                    (Number(quickAmount) || 0) * getInterbankFairRate(quickFrom, quickTo)
                  ).toLocaleString(undefined, {
                    minimumFractionDigits: quickTo === 'VND' ? 0 : 2,
                    maximumFractionDigits: quickTo === 'VND' ? 0 : 2,
                  })}{' '}
                  <span className="text-emerald-400 font-sans text-sm">{quickTo}</span>
                </div>
              </div>

              <button
                onClick={() => {
                  const temp = quickFrom;
                  setQuickFrom(quickTo);
                  setQuickTo(temp);
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                title="Swap currencies"
              >
                <ArrowRightLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Handy Street Shortcuts */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Quick Travel Presets (VND)
              </span>
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { label: '50k (Pho/Meal)', val: 50000 },
                  { label: '100k (Grab Taxi)', val: 100000 },
                  { label: '250k (Tourist SIM)', val: 250000 },
                  { label: '500k (Daily Budget)', val: 500000 },
                  { label: '1M VND', val: 1000000 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => {
                      setQuickFrom('VND');
                      setQuickTo('INR');
                      setQuickAmount(preset.val.toString());
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Clean Light-Themed Footer */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 text-center text-xs text-slate-600">
        <p>© 2026 My Travel Forex Calculator • Built for Vietnam & Global Travel Budgeting</p>
      </footer>
    </div>
  );
}