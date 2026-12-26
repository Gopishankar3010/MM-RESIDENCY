import React, { useState } from 'react';
import { useStock } from '../context/StockContext';
import { StockItem } from '../types';
import { Search, Printer, X, Filter, Edit3, CheckCircle2, AlertCircle, RefreshCw, Calendar, Table2, Trash2, Save, RotateCcw } from 'lucide-react';
import { CATEGORY_ORDER, matchesSearchQuery, sortProductsCategoryWise } from '../data/initialData';
import { getLocalTodayISO, shiftIsoDate } from '../utils/dateUtils';
import { AdminPasswordDeleteModal } from '../components/AdminPasswordDeleteModal';

function addDaysISO(dateStr: string, days: number): string {
  return shiftIsoDate(dateStr, days);
}

export const StockView: React.FC = () => {
  const {
    stockItems,
    currentUser,
    dailySales,
    businessDate,
    adminAdjustStock,
    bulkAdjustStock,
    clearAllStockAndSales,
    syncCounterStockToDailySales,
    getCounterDatePreview,
    saveProduct
  } = useStock();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('');
  const [showAllStocks, setShowAllStocks] = useState(false);
  const [syncingCounters, setSyncingCounters] = useState(false);

  // Admin Edit Stock & Price Modal state
  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [editEffectiveDate, setEditEffectiveDate] = useState('');
  const [editGodown, setEditGodown] = useState('0');
  const [editNormal, setEditNormal] = useState('0');
  const [editAc, setEditAc] = useState('0');
  const [editPrice, setEditPrice] = useState('0');
  const [editReason, setEditReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin Bulk Manual Entry state
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, { godown: string; normal: string; ac: string }>>({});
  const [bulkEffectiveDate, setBulkEffectiveDate] = useState('');
  const [bulkReason, setBulkReason] = useState('');
  const [savingBulk, setSavingBulk] = useState(false);

  // Admin Clear All Stock & Sales Modal state
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const visibleBaseItems = showAllStocks
    ? stockItems
    : stockItems.filter(i => i.godown + i.normal + i.ac > 0);

  const categories = Array.from(new Set(visibleBaseItems.map(i => i.category || 'Others'))).sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a);
    const ib = CATEGORY_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.localeCompare(b);
  });

  const filtered = sortProductsCategoryWise(
    visibleBaseItems.filter(item => {
      const matchesCat = !selectedCat || item.category === selectedCat;
      const matchesSearch = matchesSearchQuery(search, item.name, item.category, item.sizeML, item.productId);
      return matchesCat && matchesSearch;
    })
  );

  const groupedStock = categories
    .map(cat => ({
      category: cat,
      items: filtered.filter(i => (i.category || 'Others') === cat)
    }))
    .filter(g => g.items.length > 0);

  const totals = filtered.reduce(
    (acc, i) => {
      acc.godown += i.godown;
      acc.normal += i.normal;
      acc.ac += i.ac;
      acc.godownValue += i.godown * i.price;
      acc.normalValue += i.normal * i.price;
      acc.acValue += i.ac * i.price;
      return acc;
    },
    { godown: 0, normal: 0, ac: 0, godownValue: 0, normalValue: 0, acValue: 0 }
  );

  const exactValuation = stockItems.reduce(
    (acc, i) => {
      acc.godownQty += i.godown;
      acc.normalQty += i.normal;
      acc.acQty += i.ac;
      acc.godownValue += i.godown * i.price;
      acc.normalValue += i.normal * i.price;
      acc.acValue += i.ac * i.price;
      return acc;
    },
    { godownQty: 0, normalQty: 0, acQty: 0, godownValue: 0, normalValue: 0, acValue: 0 }
  );
  const grandTotalQty = exactValuation.godownQty + exactValuation.normalQty + exactValuation.acQty;
  const grandTotalValue = exactValuation.godownValue + exactValuation.normalValue + exactValuation.acValue;

  const formatQty = (totalQty: number, casePack: number) => {
    const pack = Math.max(1, casePack || 1);
    const cases = Math.floor(totalQty / pack);
    const bottles = totalQty % pack;
    return (
      <div>
        <span className="font-mono font-bold text-slate-900 dark:text-white">
          {cases} {cases === 1 ? 'case' : 'cases'}
        </span>
        <small className="block text-[11px] text-slate-500 dark:text-slate-400">
          {bottles} btls · {totalQty} total
        </small>
      </div>
    );
  };

  const formatBreakdown = (valStr: string, casePack: number) => {
    const qty = Math.max(0, Math.floor(Number(valStr) || 0));
    const pack = Math.max(1, casePack || 1);
    const cases = Math.floor(qty / pack);
    const btls = qty % pack;
    return `${cases} ${cases === 1 ? 'case' : 'cases'} + ${btls} btls`;
  };

  const getDefaultEffectiveDate = () => {
    const latestApproved = dailySales
      .filter(r => r.status === 'Approved' && !r.remark?.includes('ADMIN HISTORICAL SALES-ONLY ENTRY'))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latestApproved?.date) {
      const nextDay = addDaysISO(latestApproved.date, 1);
      if (businessDate && nextDay <= businessDate) return nextDay;
      return nextDay;
    }
    return businessDate || getLocalTodayISO();
  };

  const openEditModal = (item: StockItem) => {
    setEditingItem(item);
    setEditEffectiveDate(getDefaultEffectiveDate());
    setEditGodown(String(item.godown));
    setEditNormal(String(item.normal));
    setEditAc(String(item.ac));
    setEditPrice(String(item.price));
    setEditReason('');
    setStatusMsg(null);
  };

  const handleSyncCounters = async () => {
    try {
      setSyncingCounters(true);
      const res = await syncCounterStockToDailySales();
      setStatusMsg({
        type: 'ok',
        text:
          res.updated > 0
            ? `Synced ${res.updated} counter stock balance${res.updated === 1 ? '' : 's'} (${res.counters.join(' & ')}) to match Daily Sales.`
            : 'Counter Stock (Normal & AC) already matches Daily Sales balances.'
      });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Failed to sync counter stock with Daily Sales.' });
    } finally {
      setSyncingCounters(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const g = Math.floor(Number(editGodown));
    const n = Math.floor(Number(editNormal));
    const a = Math.floor(Number(editAc));
    const p = editPrice.trim() === '' ? NaN : Math.round((Number(editPrice) + Number.EPSILON) * 100) / 100;
    const effDate = editEffectiveDate.trim() || getDefaultEffectiveDate();

    if (Number.isNaN(g) || Number.isNaN(n) || Number.isNaN(a) || g < 0 || n < 0 || a < 0) {
      setStatusMsg({ type: 'err', text: 'Stock quantities must be 0 or positive whole bottle counts.' });
      return;
    }
    if (Number.isNaN(p) || p < 0) {
      setStatusMsg({ type: 'err', text: 'Enter a valid selling price (0 or greater).' });
      return;
    }

    const stockChanged = g !== editingItem.godown || n !== editingItem.normal || a !== editingItem.ac;
    const priceChanged = Math.abs(p - editingItem.price) > 0.001;

    try {
      setSavingEdit(true);
      if (stockChanged) {
        await adminAdjustStock({
          productId: editingItem.productId,
          godown: g,
          normal: n,
          ac: a,
          effectiveDate: effDate,
          reason: editReason
        });
      }
      if (priceChanged) {
        await saveProduct({
          productId: editingItem.productId,
          name: editingItem.name,
          category: editingItem.category,
          sizeML: editingItem.sizeML,
          casePack: editingItem.casePack,
          sellingPrice: p,
          active: editingItem.active
        });
      }

      const changes: string[] = [];
      if (stockChanged) changes.push(`Stock (${effDate} Opening) → Godown: ${g}, Normal: ${n}, AC: ${a}`);
      if (priceChanged) changes.push(`Selling Price → ${formatCurrency(p)}`);

      setStatusMsg({
        type: 'ok',
        text: changes.length > 0
          ? `Updated ${editingItem.name} ${editingItem.sizeML}ml (${changes.join(' · ')}).`
          : `No changes made for ${editingItem.name} ${editingItem.sizeML}ml.`
      });
      setEditingItem(null);
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Failed to update stock or price.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const formatCurrency = (val: number) => '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const stockedProductCount = stockItems.reduce(
    (cnt, i) => cnt + (i.godown + i.normal + i.ac > 0 ? 1 : 0),
    0
  );

  const parseBulkInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    if (!/^\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  };

  const getDraftRow = (item: StockItem) =>
    bulkDrafts[item.productId] || {
      godown: String(item.godown),
      normal: String(item.normal),
      ac: String(item.ac)
    };

  const handleBulkFieldChange = (
    item: StockItem,
    field: 'godown' | 'normal' | 'ac',
    value: string
  ) => {
    setBulkDrafts(prev => {
      const current = prev[item.productId] || {
        godown: String(item.godown),
        normal: String(item.normal),
        ac: String(item.ac)
      };
      const next = { ...current, [field]: value };
      if (
        next.godown.trim() === String(item.godown) &&
        next.normal.trim() === String(item.normal) &&
        next.ac.trim() === String(item.ac)
      ) {
        const clone = { ...prev };
        delete clone[item.productId];
        return clone;
      }
      return { ...prev, [item.productId]: next };
    });
  };

  const bulkSummary = (() => {
    let modifiedCount = 0;
    let invalidCount = 0;
    let godownDelta = 0;
    let normalDelta = 0;
    let acDelta = 0;
    const updates: { productId: string; godown: number; normal: number; ac: number }[] = [];
    const itemById = new Map(stockItems.map(i => [i.productId, i]));

    Object.entries(bulkDrafts).forEach(([productId, draft]) => {
      const item = itemById.get(productId);
      if (!item) return;
      const g = parseBulkInt(draft.godown);
      const n = parseBulkInt(draft.normal);
      const a = parseBulkInt(draft.ac);
      if (g === null || n === null || a === null) {
        invalidCount += 1;
        modifiedCount += 1;
        return;
      }
      const dg = g - item.godown;
      const dn = n - item.normal;
      const da = a - item.ac;
      if (dg === 0 && dn === 0 && da === 0) return;
      modifiedCount += 1;
      godownDelta += dg;
      normalDelta += dn;
      acDelta += da;
      updates.push({ productId, godown: g, normal: n, ac: a });
    });

    return {
      modifiedCount,
      invalidCount,
      godownDelta,
      normalDelta,
      acDelta,
      netDelta: godownDelta + normalDelta + acDelta,
      updates
    };
  })();

  const toggleBulkMode = () => {
    if (bulkMode) {
      setBulkMode(false);
      setBulkDrafts({});
      setBulkReason('');
    } else {
      setBulkMode(true);
      setShowAllStocks(true);
      setBulkEffectiveDate(getDefaultEffectiveDate());
      setBulkReason('');
      setStatusMsg(null);
    }
  };

  const handleSaveBulk = async () => {
    if (bulkSummary.invalidCount > 0) {
      setStatusMsg({
        type: 'err',
        text: `Fix ${bulkSummary.invalidCount} row${bulkSummary.invalidCount === 1 ? '' : 's'} with empty, negative, or decimal counts before saving.`
      });
      return;
    }
    if (bulkSummary.updates.length === 0) {
      setStatusMsg({ type: 'ok', text: 'No stock changes to save.' });
      return;
    }
    try {
      setSavingBulk(true);
      setStatusMsg(null);
      const effDate = bulkEffectiveDate.trim() || getDefaultEffectiveDate();
      const res = await bulkAdjustStock(bulkSummary.updates, {
        effectiveDate: effDate,
        reason: bulkReason
      });
      setBulkDrafts({});
      setBulkReason('');
      const fmtD = (v: number) => `${v >= 0 ? '+' : ''}${v}`;
      setStatusMsg({
        type: 'ok',
        text: `Saved ${res.updatedCount} product${res.updatedCount === 1 ? '' : 's'} (${effDate} Opening) · Godown ${fmtD(res.godownDelta)}, Normal ${fmtD(res.normalDelta)}, AC ${fmtD(res.acDelta)} bottles.`
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || 'Failed to save bulk stock counts.'
      });
    } finally {
      setSavingBulk(false);
    }
  };

  const handleConfirmClearAll = async (reason: string) => {
    const res = await clearAllStockAndSales(reason);
    setClearModalOpen(false);
    setBulkDrafts({});
    setBulkReason('');
    setShowAllStocks(true);
    setStatusMsg({
      type: 'ok',
      text: `Cleared ${res.zeroedProducts} stocked product${res.zeroedProducts === 1 ? '' : 's'} (Godown ${res.clearedGodown}, Normal ${res.clearedNormal}, AC ${res.clearedAc} btls) and removed ${res.removedReports} Daily Sales report${res.removedReports === 1 ? '' : 's'}. You can now enter new counts manually.`
    });
  };

  const fmtSigned = (v: number) => `${v > 0 ? '+' : ''}${v}`;

  const tableColSpan = isAdmin ? 9 : 8;

  return (
    <div className="print-surface space-y-5">
      {/* Printable Area Header (shown only in print mode) */}
      <div className="print-header text-center">
        <h1 className="text-xl font-black tracking-tight">MM RESIDENCY – INVENTORY & BAR MANAGEMENT</h1>
        <h2 className="text-sm font-bold uppercase tracking-wider mt-1">CURRENT PHYSICAL STOCK REPORT</h2>
        <div className="text-xs text-slate-600 mt-1">
          Printed: {new Date().toLocaleString('en-IN')} · Filter: {selectedCat || 'All Categories'} · View: {showAllStocks ? 'All Stocks' : 'Available Stock Only'} {search ? `· Query: "${search}"` : ''}
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest text-amber-600 dark:text-amber-400 uppercase">
            Inventory Central
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Current Stock Position
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time balance breakdown across Central Godown, Normal Counter, and AC Counter
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={toggleBulkMode}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  bulkMode
                    ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/50'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>{bulkMode ? 'Exit Bulk Entry' : 'Bulk Manual Entry'}</span>
              </button>
              {!bulkMode && (
                <button
                  type="button"
                  onClick={handleSyncCounters}
                  disabled={syncingCounters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingCounters ? 'animate-spin' : ''}`} />
                  <span>{syncingCounters ? 'Syncing...' : 'Match Counter Stock to Daily Sales'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setClearModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All Stock &amp; Sales</span>
              </button>
            </>
          )}
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>Print Stock Report</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMsg && !editingItem && (
        <div
          className={`no-print flex items-center justify-between gap-3 rounded-xl border p-3 text-xs font-medium ${
            statusMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span>{statusMsg.text}</span>
          </div>
          <button onClick={() => setStatusMsg(null)} className="text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Admin Exact Stock Valuation Cards */}
      {isAdmin && (
        <div className="print-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="print-card rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 shadow-xs dark:border-blue-900/60 dark:bg-blue-950/25">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-800 dark:text-blue-300">
              Godown Central Stock Worth
            </span>
            <div className="mt-1 font-mono text-xl font-black text-blue-950 dark:text-blue-100">
              {formatCurrency(exactValuation.godownValue)}
            </div>
            <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
              {exactValuation.godownQty.toLocaleString('en-IN')} bottles
            </div>
          </div>

          <div className="print-card rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Normal Counter Stock Worth
            </span>
            <div className="mt-1 font-mono text-xl font-black text-emerald-950 dark:text-emerald-100">
              {formatCurrency(exactValuation.normalValue)}
            </div>
            <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
              {exactValuation.normalQty.toLocaleString('en-IN')} bottles
            </div>
          </div>

          <div className="print-card rounded-xl border border-purple-200 bg-purple-50/60 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-purple-950/25">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-800 dark:text-purple-300">
              AC Counter Stock Worth
            </span>
            <div className="mt-1 font-mono text-xl font-black text-purple-950 dark:text-purple-100">
              {formatCurrency(exactValuation.acValue)}
            </div>
            <div className="text-[11px] font-mono text-purple-700 dark:text-purple-400">
              {exactValuation.acQty.toLocaleString('en-IN')} bottles
            </div>
          </div>

          <div className="print-card rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 shadow-xs dark:border-amber-700/60 dark:bg-amber-950/30">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              Total Combined Stock Worth
            </span>
            <div className="mt-1 font-mono text-xl font-black text-amber-950 dark:text-amber-100">
              {formatCurrency(grandTotalValue)}
            </div>
            <div className="text-[11px] font-mono text-amber-800 dark:text-amber-400">
              {grandTotalQty.toLocaleString('en-IN')} total bottles
            </div>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by brand name, category, or bottle size (ml)..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={selectedCat}
                onChange={e => setSelectedCat(e.target.value)}
                className="bg-transparent font-medium text-xs outline-none cursor-pointer"
              >
                <option value="">All Categories</option>
                {categories.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer select-none hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors">
              <input
                type="checkbox"
                checked={showAllStocks}
                onChange={e => setShowAllStocks(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
              />
              <span>Show All Stocks</span>
            </label>

            {(search || selectedCat || showAllStocks) && (
              <button
                onClick={() => {
                  setSearch('');
                  setSelectedCat('');
                  setShowAllStocks(false);
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            Showing {filtered.length} of {visibleBaseItems.length} {showAllStocks ? 'total' : 'available'} products{!showAllStocks ? ` (${stockItems.length} total in catalogue)` : ''}
          </span>
          {bulkMode && (
            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              Bulk Manual Entry active · {bulkSummary.modifiedCount} unsaved edit{bulkSummary.modifiedCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>

      {/* Bulk Manual Entry Controls */}
      {isAdmin && bulkMode && (
        <div className="no-print rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 dark:border-amber-800/70 dark:bg-amber-950/25">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1">
              <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                Bulk Manual Stock Entry
              </div>
              <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                Type exact whole bottle counts across Godown, Normal, and AC. Use Search or Category filters anytime — your staged edits stay safe until you press Save All Changes.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  <Calendar className="h-3 w-3" />
                  <span>Opening Date</span>
                </label>
                <input
                  type="date"
                  value={bulkEffectiveDate || getDefaultEffectiveDate()}
                  onChange={e => setBulkEffectiveDate(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-amber-800 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="min-w-[200px] flex-1 sm:flex-none">
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  Note / Reason (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Opening physical count"
                  value={bulkReason}
                  onChange={e => setBulkReason(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-amber-800 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stock Table */}
      <div className="print-card rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="print-table-wrap overflow-x-auto">
          <table className="print-table w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Product Name & Size</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Pack Ratio</th>
                <th className="py-3 px-4 bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                  Godown Central
                </th>
                <th className="py-3 px-4 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-300">
                  Normal Counter
                </th>
                <th className="py-3 px-4 bg-purple-50/50 dark:bg-purple-950/20 text-purple-900 dark:text-purple-300">
                  AC Counter
                </th>
                <th className="py-3 px-4 text-right">Selling Price</th>
                {isAdmin && <th className="no-print py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {groupedStock.length === 0 ? (
                <tr>
                  <td colSpan={tableColSpan} className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {showAllStocks
                      ? 'No products match your current filter.'
                      : (
                        <div className="space-y-3">
                          <p>No products currently in stock match your filter. Tick "Show All Stocks" to view 0-stock items.</p>
                          {isAdmin && grandTotalQty === 0 && (
                            <button
                              type="button"
                              onClick={toggleBulkMode}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Table2 className="h-3.5 w-3.5" />
                              <span>Start Bulk Manual Entry</span>
                            </button>
                          )}
                        </div>
                      )}
                  </td>
                </tr>
              ) : (() => {
                let runningIdx = 0;
                return groupedStock.map(group => (
                  <React.Fragment key={group.category}>
                    <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-y border-slate-200 dark:border-slate-700">
                      <td colSpan={tableColSpan} className="py-2 px-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-amber-400">
                            {group.category}
                          </span>
                          <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                            {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {group.items.map(item => {
                      runningIdx += 1;
                      const isOutOfStock = item.godown + item.normal + item.ac === 0;
                      const draft = bulkMode ? getDraftRow(item) : null;
                      const parsedG = draft ? parseBulkInt(draft.godown) : item.godown;
                      const parsedN = draft ? parseBulkInt(draft.normal) : item.normal;
                      const parsedA = draft ? parseBulkInt(draft.ac) : item.ac;
                      const gInvalid = draft !== null && parsedG === null;
                      const nInvalid = draft !== null && parsedN === null;
                      const aInvalid = draft !== null && parsedA === null;
                      const gDelta = draft && parsedG !== null ? parsedG - item.godown : 0;
                      const nDelta = draft && parsedN !== null ? parsedN - item.normal : 0;
                      const aDelta = draft && parsedA !== null ? parsedA - item.ac : 0;
                      const rowModified = Boolean(draft && (gInvalid || nInvalid || aInvalid || gDelta !== 0 || nDelta !== 0 || aDelta !== 0));

                      const renderBulkCell = (
                        field: 'godown' | 'normal' | 'ac',
                        rawVal: string,
                        parsed: number | null,
                        delta: number,
                        invalid: boolean,
                        accentRing: string
                      ) => (
                        <div className="space-y-1 min-w-[96px]">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            aria-label={`${item.name} ${item.sizeML}ml ${field}`}
                            value={rawVal}
                            onChange={e => handleBulkFieldChange(item, field, e.target.value)}
                            className={`min-h-[40px] w-full max-w-[110px] rounded-lg border px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums outline-none transition-colors ${
                              invalid
                                ? 'border-red-500 bg-red-50 text-red-900 focus:ring-2 focus:ring-red-500/20 dark:bg-red-950/40 dark:text-red-200'
                                : delta !== 0
                                  ? 'border-amber-400 bg-white text-slate-900 focus:ring-2 focus:ring-amber-500/20 dark:border-amber-600 dark:bg-slate-900 dark:text-white'
                                  : `border-slate-300 bg-white text-slate-900 focus:ring-2 ${accentRing} dark:border-slate-700 dark:bg-slate-900 dark:text-white`
                            }`}
                          />
                          <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                            {invalid ? (
                              <span className="font-semibold text-red-600 dark:text-red-400">Whole # ≥ 0</span>
                            ) : (
                              <>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {Math.floor((parsed ?? 0) / Math.max(1, item.casePack || 1))}c+{(parsed ?? 0) % Math.max(1, item.casePack || 1)}b
                                </span>
                                {delta !== 0 && (
                                  <span
                                    className={`font-bold ${
                                      delta > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                                    }`}
                                  >
                                    {fmtSigned(delta)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );

                      return (
                        <tr
                          key={item.productId}
                          className={`transition-colors ${
                            rowModified
                              ? 'bg-amber-50/70 dark:bg-amber-950/20'
                              : isOutOfStock && !bulkMode
                                ? 'opacity-60 bg-red-50/30 dark:bg-red-950/10 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-slate-400 text-[11px] tabular-nums">{runningIdx}</td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                              <span>{item.sizeML} ml</span>
                              <span>·</span>
                              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                MRP: {formatCurrency(item.price)}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              {item.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {item.casePack}/case
                          </td>
                          <td className="py-2.5 px-4 bg-blue-50/30 dark:bg-blue-950/10">
                            {bulkMode && draft
                              ? renderBulkCell('godown', draft.godown, parsedG, gDelta, gInvalid, 'focus:border-blue-500 focus:ring-blue-500/20')
                              : formatQty(item.godown, item.casePack)}
                          </td>
                          <td className="py-2.5 px-4 bg-emerald-50/30 dark:bg-emerald-950/10">
                            {bulkMode && draft
                              ? renderBulkCell('normal', draft.normal, parsedN, nDelta, nInvalid, 'focus:border-emerald-500 focus:ring-emerald-500/20')
                              : formatQty(item.normal, item.casePack)}
                          </td>
                          <td className="py-2.5 px-4 bg-purple-50/30 dark:bg-purple-950/10">
                            {bulkMode && draft
                              ? renderBulkCell('ac', draft.ac, parsedA, aDelta, aInvalid, 'focus:border-purple-500 focus:ring-purple-500/20')
                              : formatQty(item.ac, item.casePack)}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold tabular-nums text-right text-emerald-700 dark:text-emerald-400">
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                title="Click to change selling price or stock"
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-amber-50 hover:text-amber-800 dark:hover:bg-amber-950/40 dark:hover:text-amber-300 transition-colors cursor-pointer"
                              >
                                <span>{formatCurrency(item.price)}</span>
                                <Edit3 className="no-print h-3 w-3 opacity-60" />
                              </button>
                            ) : (
                              formatCurrency(item.price)
                            )}
                          </td>
                          {isAdmin && (
                            <td className="no-print py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>Edit Stock &amp; Price</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ));
              })()}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 font-bold text-slate-900 dark:text-white">
                <td colSpan={4} className="py-3 px-4 text-right uppercase text-[11px] tracking-wider">
                  Total Across {filtered.length} Products:
                </td>
                <td className="py-3 px-4 font-mono text-blue-700 dark:text-blue-400">
                  <div>{totals.godown.toLocaleString('en-IN')} bottles</div>
                  {isAdmin && <div className="text-[11px] font-extrabold">{formatCurrency(totals.godownValue)}</div>}
                </td>
                <td className="py-3 px-4 font-mono text-emerald-700 dark:text-emerald-400">
                  <div>{totals.normal.toLocaleString('en-IN')} bottles</div>
                  {isAdmin && <div className="text-[11px] font-extrabold">{formatCurrency(totals.normalValue)}</div>}
                </td>
                <td className="py-3 px-4 font-mono text-purple-700 dark:text-purple-400">
                  <div>{totals.ac.toLocaleString('en-IN')} bottles</div>
                  {isAdmin && <div className="text-[11px] font-extrabold">{formatCurrency(totals.acValue)}</div>}
                </td>
                <td className="py-3 px-4 text-right font-mono text-amber-700 dark:text-amber-400">
                  <div>{(totals.godown + totals.normal + totals.ac).toLocaleString('en-IN')} btls</div>
                  {isAdmin && (
                    <div className="text-[11px] font-extrabold">
                      {formatCurrency(totals.godownValue + totals.normalValue + totals.acValue)}
                    </div>
                  )}
                </td>
                {isAdmin && <td className="no-print py-3 px-4" />}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Sticky Bulk Save Bar */}
      {isAdmin && bulkMode && bulkSummary.modifiedCount > 0 && (
        <div className="no-print sticky bottom-4 z-30 flex flex-col gap-3 rounded-xl border border-amber-300 bg-white/95 p-3.5 shadow-lg backdrop-blur-xs dark:border-amber-700/80 dark:bg-slate-900/95 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold text-slate-900 dark:text-white">
              <span className="tabular-nums">{bulkSummary.modifiedCount} product{bulkSummary.modifiedCount === 1 ? '' : 's'} modified</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Godown {fmtSigned(bulkSummary.godownDelta)} · Normal {fmtSigned(bulkSummary.normalDelta)} · AC {fmtSigned(bulkSummary.acDelta)}
              </span>
            </div>
            {bulkSummary.invalidCount > 0 && (
              <div className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                {bulkSummary.invalidCount} row{bulkSummary.invalidCount === 1 ? '' : 's'} need a valid whole number (0 or higher).
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setBulkDrafts({})}
              disabled={savingBulk}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Discard</span>
            </button>
            <button
              type="button"
              onClick={handleSaveBulk}
              disabled={savingBulk || bulkSummary.invalidCount > 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingBulk ? 'Saving...' : 'Save All Changes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin Password-Protected Clear All Stock & Sales Modal */}
      {isAdmin && (
        <AdminPasswordDeleteModal
          isOpen={clearModalOpen}
          title="Clear All Stock & Daily Sales Reports?"
          subtitle="Resets Godown, Normal, and AC stock counts to 0 everywhere"
          tone="red"
          showReasonField={true}
          reasonLabel="Reason for Stock Reset (Optional)"
          reasonPlaceholder="e.g. Clearing old stock before manual count"
          confirmLabel="Clear Stock & Sales"
          onClose={() => setClearModalOpen(false)}
          onConfirm={handleConfirmClearAll}
          description={
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] tabular-nums dark:border-slate-800 dark:bg-slate-800/60 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Stocked products to zero</span>
                <span className="font-bold text-slate-900 dark:text-white">{stockedProductCount} of {stockItems.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Godown Central</span>
                <span className="font-bold text-slate-900 dark:text-white">{exactValuation.godownQty.toLocaleString('en-IN')} btls → 0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Normal Counter</span>
                <span className="font-bold text-slate-900 dark:text-white">{exactValuation.normalQty.toLocaleString('en-IN')} btls → 0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">AC Counter</span>
                <span className="font-bold text-slate-900 dark:text-white">{exactValuation.acQty.toLocaleString('en-IN')} btls → 0</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Submitted Daily Sales reports</span>
                <span className="font-bold text-red-600 dark:text-red-400">{dailySales.length} will be deleted</span>
              </div>
            </div>
          }
          warningNote={
            <span>
              Your <strong>{stockItems.length} products</strong>, selling prices/MRPs, case packs, suppliers, dropdown options, user accounts &amp; passwords, purchases, requests, transfers, room rent, expenses, wages, damage logs, and all calculation formulas will remain <strong>completely unchanged</strong>.
            </span>
          }
        />
      )}

      {/* Admin Edit Stock & Price Modal */}
      {isAdmin && editingItem && (() => {
        const effDate = editEffectiveDate.trim() || getDefaultEffectiveDate();
        const normalPreview = getCounterDatePreview('NORMAL', effDate, editingItem.productId);
        const acPreview = getCounterDatePreview('AC', effDate, editingItem.productId);
        const parsedNormal = Math.floor(Number(editNormal));
        const parsedAc = Math.floor(Number(editAc));
        const normalDelta = Number.isNaN(parsedNormal) ? 0 : parsedNormal - editingItem.normal;
        const acDelta = Number.isNaN(parsedAc) ? 0 : parsedAc - editingItem.ac;
        const projectedNormalOpen = normalPreview.currentOpening + normalDelta;
        const projectedAcOpen = acPreview.currentOpening + acDelta;

        return (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    Admin Stock &amp; Price Override
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingItem.name} ({editingItem.sizeML} ml)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {editingItem.category} · {editingItem.casePack} btls/case · Current MRP: {formatCurrency(editingItem.price)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {statusMsg && (
                <div
                  className={`mt-3 flex items-center gap-2 rounded-lg border p-2.5 text-xs ${
                    statusMsg.type === 'err'
                      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{statusMsg.text}</span>
                </div>
              )}

              <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-amber-500" />
                      <span>Effective Date (Daily Sales Opening)</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Updates Open directly
                    </span>
                  </label>
                  <input
                    type="date"
                    value={effDate}
                    onChange={e => setEditEffectiveDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    required
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>Normal: {normalPreview.reportStatus === 'Open' ? 'Open Shift' : `${normalPreview.reportStatus} Report`}</span>
                    <span>AC: {acPreview.reportStatus === 'Open' ? 'Open Shift' : `${acPreview.reportStatus} Report`}</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-300">
                    <span>Selling Price / MRP (₹ per bottle)</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      Current: {formatCurrency(editingItem.price)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editPrice}
                    onChange={e => setEditPrice(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-amber-900/60 dark:bg-amber-950/20 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-300">
                    <span>Godown Central (Total Bottles)</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {formatBreakdown(editGodown, editingItem.casePack)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editGodown}
                    onChange={e => setEditGodown(e.target.value)}
                    className="w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-blue-900/60 dark:bg-blue-950/20 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    <span>Normal Counter (Total Bottles)</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {formatBreakdown(editNormal, editingItem.casePack)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editNormal}
                    onChange={e => setEditNormal(e.target.value)}
                    className="w-full rounded-lg border border-emerald-200 bg-emerald-50/30 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-white"
                    required
                  />
                  <div
                    className={`mt-1 text-[11px] font-mono ${
                      projectedNormalOpen < 0
                        ? 'text-red-600 dark:text-red-400 font-bold'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    Opening ({effDate}): {normalPreview.currentOpening}
                    {normalDelta !== 0 ? ` → ${projectedNormalOpen}` : ''} btls
                    {projectedNormalOpen < 0 ? ' (below 0 — invalid)' : ''}
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-purple-900 dark:text-purple-300">
                    <span>AC Counter (Total Bottles)</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {formatBreakdown(editAc, editingItem.casePack)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editAc}
                    onChange={e => setEditAc(e.target.value)}
                    className="w-full rounded-lg border border-purple-200 bg-purple-50/30 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-purple-500 focus:outline-none dark:border-purple-900/60 dark:bg-purple-950/20 dark:text-white"
                    required
                  />
                  <div
                    className={`mt-1 text-[11px] font-mono ${
                      projectedAcOpen < 0
                        ? 'text-red-600 dark:text-red-400 font-bold'
                        : 'text-purple-700 dark:text-purple-400'
                    }`}
                  >
                    Opening ({effDate}): {acPreview.currentOpening}
                    {acDelta !== 0 ? ` → ${projectedAcOpen}` : ''} btls
                    {projectedAcOpen < 0 ? ' (below 0 — invalid)' : ''}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Adjustment Reason (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Opening physical count or MRP revision"
                    value={editReason}
                    onChange={e => setEditReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit || projectedNormalOpen < 0 || projectedAcOpen < 0}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-xs hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
