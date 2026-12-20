import React, { useState } from 'react';
import { useStock } from '../context/StockContext';
import {
  Boxes,
  TrendingUp,
  Clock,
  CheckCircle2,
  Calendar,
  AlertCircle,
  PackageX,
  ArrowRight,
  Layers,
  ArrowRightLeft,
  Receipt,
  Truck,
  Printer,
  IndianRupee
} from 'lucide-react';
import { AdminProductInsightsCard } from '../components/AdminProductInsightsCard';
import { OwnerTrendsCard } from '../components/OwnerTrendsCard';

export const DashboardView: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const {
    currentUser,
    businessDate,
    stockItems,
    dailySales,
    purchases,
    requests,
    transfers,
    operations
  } = useStock();

  const isAdmin = currentUser?.role === 'ADMIN';

  // Total stock units & exact MRP valuation
  const totalGodown = stockItems.reduce((acc, i) => acc + i.godown, 0);
  const totalNormal = stockItems.reduce((acc, i) => acc + i.normal, 0);
  const totalAC = stockItems.reduce((acc, i) => acc + i.ac, 0);
  const totalStockUnits = totalGodown + totalNormal + totalAC;
  const zeroStockProducts = stockItems.filter(i => (i.godown + i.normal + i.ac) === 0).length;

  const godownStockValue = stockItems.reduce((acc, i) => acc + i.godown * i.price, 0);
  const normalStockValue = stockItems.reduce((acc, i) => acc + i.normal * i.price, 0);
  const acStockValue = stockItems.reduce((acc, i) => acc + i.ac * i.price, 0);
  const totalStockValue = godownStockValue + normalStockValue + acStockValue;

  // Sales Today (for selected businessDate)
  const approvedToday = dailySales.filter(r => r.date === businessDate && r.status === 'Approved');
  const soldUnitsToday = approvedToday.reduce((acc, r) => acc + r.totalSoldQty, 0);
  const salesValueToday = approvedToday.reduce((acc, r) => acc + r.totalSalesValue, 0);

  // Counter reports status today
  const normalReport = dailySales.find(r => r.counter === 'NORMAL' && r.date === businessDate && r.status !== 'Rejected');
  const acReport = dailySales.find(r => r.counter === 'AC' && r.date === businessDate && r.status !== 'Rejected');

  // 30-day approved reports
  const allApproved = dailySales.filter(r => r.status === 'Approved');
  const totalPeriodBottles = allApproved.reduce((acc, r) => acc + r.totalSoldQty, 0);
  const totalPeriodValue = allApproved.reduce((acc, r) => acc + r.totalSalesValue, 0);

  // Fast-moving stock calculation across approved reports
  const itemSoldMap = new Map<string, { name: string; category: string; sold: number; value: number }>();
  allApproved.forEach(r => {
    r.lines.forEach(l => {
      if (l.sold > 0) {
        const cur = itemSoldMap.get(l.productId) || { name: l.name || 'Product', category: l.category || 'Other', sold: 0, value: 0 };
        cur.sold += l.sold;
        cur.value += l.value;
        itemSoldMap.set(l.productId, cur);
      }
    });
  });

  const fastMoving = Array.from(itemSoldMap.values())
    .sort((a, b) => b.sold - a.sold)
    .slice(0, 6);

  const maxSold = Math.max(1, ...(fastMoving.map(m => m.sold)));

  const slowMoving = stockItems
    .map(item => {
      const onHand = item.godown + item.normal + item.ac;
      const soldEntry = itemSoldMap.get(item.productId);
      const sold = soldEntry?.sold || 0;
      const stockValue = onHand * item.price;
      return {
        productId: item.productId,
        name: item.name,
        sizeML: item.sizeML,
        category: item.category,
        sold,
        onHand,
        stockValue,
      };
    })
    .filter(item => item.onHand > 0)
    .sort((a, b) => a.sold - b.sold || b.stockValue - a.stockValue)
    .slice(0, 6);

  const maxStockValue = Math.max(1, ...(slowMoving.map(m => m.stockValue)));

  const [productPerfTab, setProductPerfTab] = useState<'best' | 'slow'>('best');

  // Counter sales split in all approved reports
  const normalSalesTotal = allApproved.filter(r => r.counter === 'NORMAL').reduce((acc, r) => acc + r.totalSalesValue, 0);
  const acSalesTotal = allApproved.filter(r => r.counter === 'AC').reduce((acc, r) => acc + r.totalSalesValue, 0);
  const combinedCounterSales = Math.max(1, normalSalesTotal + acSalesTotal);

  // Pending items
  const pendingSalesCount = dailySales.filter(r => r.status === 'Pending').length;
  const pendingPurchasesCount = purchases.filter(p => p.status === 'Pending').length;
  const pendingRequestsCount = requests.filter(r => r.status === 'Pending').length;
  const pendingTransfersCount = transfers.filter(t => t.status === 'Pending').length;
  const pendingOpsCount = operations.filter(o => o.status === 'Pending').length;
  const totalPending = pendingSalesCount + pendingPurchasesCount + pendingRequestsCount + pendingTransfersCount + pendingOpsCount;

  // Calendar Trend Widget State
  const [calMode, setCalMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [selectedCalDate, setSelectedCalDate] = useState<string>(businessDate);

  const formatCurrency = (val: number) => '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="print-surface space-y-6">
      {/* Formal Print Masthead */}
      <div className="print-header text-center">
        <h1 className="text-xl font-black tracking-tight">MM RESIDENCY – INVENTORY & BAR MANAGEMENT</h1>
        <h2 className="text-sm font-bold uppercase tracking-wider mt-1">
          {isAdmin ? 'EXECUTIVE STOCK & OPERATIONS SUMMARY' : `${currentUser?.counter || 'COUNTER'} DASHBOARD SUMMARY`}
        </h2>
        <div className="text-xs text-slate-600 mt-1">
          Business Date: {businessDate} · Printed: {new Date().toLocaleString('en-IN')}
        </div>
      </div>

      {/* Top Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest text-amber-600 dark:text-amber-400 uppercase">
            MM Residency · Bar & Stock Intelligence
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isAdmin ? 'Executive Stock Dashboard' : `${currentUser?.counter || 'Counter'} Dashboard`}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Business Date: {businessDate} · Real-time ledger movements & verified counter reports
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Summary</span>
          </button>
          <button
            onClick={() => onNavigate('stock')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            View Stock
          </button>
          {!isAdmin && (
            <button
              onClick={() => onNavigate('sales')}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Daily Sales
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="print-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Stock Units */}
        <div className="print-card flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Stock Units</span>
            <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
              {totalStockUnits.toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Godown ({totalGodown}) · Counters ({totalNormal + totalAC})
            </span>
          </div>
        </div>

        {/* Approved Sales Today */}
        <div className="print-card flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Approved Sales Today</span>
            <div className="mt-1 font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {formatCurrency(salesValueToday)}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {soldUnitsToday} bottles recorded on {businessDate}
            </span>
          </div>
        </div>

        {/* 30-Day Volume */}
        <div className="print-card flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Period Reports</span>
            <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
              {allApproved.length}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {totalPeriodBottles} btls · {formatCurrency(totalPeriodValue)}
            </span>
          </div>
        </div>

        {/* Pending Approvals */}
        <div
          onClick={() => onNavigate('approvals')}
          className="print-card flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-amber-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-500/50 transition-all"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pending Approvals</span>
            <div className="mt-1 font-mono text-2xl font-black text-amber-600 dark:text-amber-400">
              {totalPending}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click to review queue items
            </span>
          </div>
        </div>
      </div>

      {/* Admin Exact Stock Valuation Strip */}
      {isAdmin && (
        <div className="print-card rounded-xl border border-amber-200/80 bg-white p-5 shadow-xs dark:border-amber-900/40 dark:bg-slate-900 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
                <IndianRupee className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Current Stock Valuation by Location (Exact MRP Worth)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Exact live stock value held in Godown Central, Normal Counter, and AC Counter
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('stock')}
              className="no-print text-xs font-bold text-amber-700 hover:text-amber-800 dark:text-amber-400 cursor-pointer self-start sm:self-auto"
            >
              Inspect Counter Stock →
            </button>
          </div>

          <div className="print-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 dark:border-blue-900/50 dark:bg-blue-950/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Godown Central Worth
              </span>
              <div className="mt-1 font-mono text-xl font-black text-blue-950 dark:text-blue-100">
                {formatCurrency(godownStockValue)}
              </div>
              <span className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                {totalGodown.toLocaleString('en-IN')} bottles in Godown
              </span>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Normal Counter Worth
              </span>
              <div className="mt-1 font-mono text-xl font-black text-emerald-950 dark:text-emerald-100">
                {formatCurrency(normalStockValue)}
              </div>
              <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                {totalNormal.toLocaleString('en-IN')} bottles at Normal Counter
              </span>
            </div>

            <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 dark:border-purple-900/50 dark:bg-purple-950/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 dark:text-purple-300">
                AC Counter Worth
              </span>
              <div className="mt-1 font-mono text-xl font-black text-purple-950 dark:text-purple-100">
                {formatCurrency(acStockValue)}
              </div>
              <span className="text-[11px] font-mono text-purple-700 dark:text-purple-400">
                {totalAC.toLocaleString('en-IN')} bottles at AC Counter
              </span>
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/30">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Total Combined Worth
              </span>
              <div className="mt-1 font-mono text-xl font-black text-amber-950 dark:text-amber-100">
                {formatCurrency(totalStockValue)}
              </div>
              <span className="text-[11px] font-mono text-amber-800 dark:text-amber-400">
                {totalStockUnits.toLocaleString('en-IN')} total bottles across bar
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Owner Daily Revenue, Expenses & Net Surplus Trends */}
      {isAdmin && (
        <OwnerTrendsCard
          businessDate={businessDate}
          dailySales={dailySales}
          operations={operations}
        />
      )}

      {/* Row 2: Stock Distribution Schematic & Counter Performance */}
      <div className="print-grid grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Stock Distribution */}
        <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Stock Distribution Schematic</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Physical units breakdown across storage nodes</p>
            </div>
            <button
              onClick={() => onNavigate('stock')}
              className="no-print text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400"
            >
              Open Inventory →
            </button>
          </div>

          {/* Progress Meters */}
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-medium mb-1 text-slate-600 dark:text-slate-300">
                <span>Godown Central Stock</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {totalGodown} btls ({Math.round((totalGodown / Math.max(1, totalStockUnits)) * 100)}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all"
                  style={{ width: `${Math.min(100, (totalGodown / Math.max(1, totalStockUnits)) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1 text-slate-600 dark:text-slate-300">
                <span>Normal Counter</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {totalNormal} btls ({Math.round((totalNormal / Math.max(1, totalStockUnits)) * 100)}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, (totalNormal / Math.max(1, totalStockUnits)) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1 text-slate-600 dark:text-slate-300">
                <span>AC Counter</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {totalAC} btls ({Math.round((totalAC / Math.max(1, totalStockUnits)) * 100)}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-purple-600 dark:bg-purple-500 transition-all"
                  style={{ width: `${Math.min(100, (totalAC / Math.max(1, totalStockUnits)) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Schematic visual nodes */}
          <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex-1 rounded-lg bg-white p-2.5 shadow-xs dark:bg-slate-900">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Godown</span>
              <div className="font-mono text-lg font-black text-blue-600 dark:text-blue-400">{totalGodown.toLocaleString('en-IN')}</div>
              <span className="text-[10px] text-slate-500">
                {isAdmin ? formatCurrency(godownStockValue) : 'Central Storage'}
              </span>
            </div>
            <span className="text-amber-500 font-bold">⇄</span>
            <div className="flex-1 rounded-lg bg-white p-2.5 shadow-xs dark:bg-slate-900">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Normal</span>
              <div className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-400">{totalNormal.toLocaleString('en-IN')}</div>
              <span className="text-[10px] text-slate-500">
                {isAdmin ? formatCurrency(normalStockValue) : 'Counter Stock'}
              </span>
            </div>
            <span className="text-amber-500 font-bold">⇄</span>
            <div className="flex-1 rounded-lg bg-white p-2.5 shadow-xs dark:bg-slate-900">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AC Bar</span>
              <div className="font-mono text-lg font-black text-purple-600 dark:text-purple-400">{totalAC.toLocaleString('en-IN')}</div>
              <span className="text-[10px] text-slate-500">
                {isAdmin ? formatCurrency(acStockValue) : 'Lounge Stock'}
              </span>
            </div>
          </div>
        </div>

        {/* Counter Performance & Report Status */}
        <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Counter Performance & Status</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily sales report submission on {businessDate}</p>
            </div>
            <button
              onClick={() => onNavigate(isAdmin ? 'closing' : 'sales')}
              className="no-print text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 cursor-pointer"
            >
              {isAdmin ? 'Consolidated Report →' : 'Sales Reports →'}
            </button>
          </div>

          {/* Counter Status Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <div className="flex items-center gap-2.5">
                <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Normal Counter</span>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                normalReport?.status === 'Approved'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : normalReport?.status === 'Pending'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                {normalReport ? normalReport.status : 'Not submitted'}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <div className="flex items-center gap-2.5">
                <div className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">AC Counter</span>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                acReport?.status === 'Approved'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : acReport?.status === 'Pending'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                {acReport ? acReport.status : 'Not submitted'}
              </span>
            </div>
          </div>

          {/* Revenue Split */}
          <div className="mt-5 grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Normal Revenue (All-time)</span>
              <div className="mt-0.5 font-mono text-base font-black text-slate-900 dark:text-white">
                {formatCurrency(normalSalesTotal)}
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${(normalSalesTotal / combinedCounterSales) * 100}%` }}
                />
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">AC Revenue (All-time)</span>
              <div className="mt-0.5 font-mono text-base font-black text-slate-900 dark:text-white">
                {formatCurrency(acSalesTotal)}
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-purple-500"
                  style={{ width: `${(acSalesTotal / combinedCounterSales) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Admin Product Search & Insights alongside Fast-Moving Stock (or Fast-Moving + Priorities for staff) */}
      <div className="print-grid grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        {isAdmin && (
          <AdminProductInsightsCard
            businessDate={businessDate}
            stockItems={stockItems}
            dailySales={dailySales}
            purchases={purchases}
            onNavigate={onNavigate}
          />
        )}

        {/* Product Performance: Best Sellers & Slow Moving */}
        <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {productPerfTab === 'best' ? 'Best-Selling Stock' : 'Slow-Moving Stock'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {productPerfTab === 'best'
                  ? 'Top volume units sold in approved daily reports'
                  : 'Stocked items with lowest sales & tied-up MRP worth'}
              </p>
            </div>
            <div className="no-print inline-flex self-start rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setProductPerfTab('best')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  productPerfTab === 'best'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Best Sellers
              </button>
              <button
                type="button"
                onClick={() => setProductPerfTab('slow')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  productPerfTab === 'slow'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Slow Moving
              </button>
            </div>
          </div>

          {productPerfTab === 'best' ? (
            fastMoving.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {fastMoving.map((item, index) => (
                  <div key={item.name} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate dark:text-white">{item.name}</div>
                        <div className="mt-1 h-1.5 w-32 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${(item.sold / maxSold) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">{item.sold} bottles</div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">{formatCurrency(item.value)}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Submit and approve daily sales reports to see best-selling product rankings.
              </div>
            )
          ) : slowMoving.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {slowMoving.map((item, index) => (
                <div key={item.productId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-rose-50 font-mono text-xs font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate dark:text-white">
                        {item.name} <span className="font-normal text-slate-400">· {item.sizeML}ml</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {item.sold} sold · {item.onHand} in stock
                      </div>
                      <div className="mt-1 h-1.5 w-32 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-500"
                          style={{ width: `${(item.stockValue / maxStockValue) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xs font-bold text-rose-700 dark:text-rose-400">
                      {formatCurrency(item.stockValue)}
                    </div>
                    <div className="text-[10px] text-slate-400">tied-up MRP</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No stocked items found to evaluate slow-moving inventory.
            </div>
          )}
        </div>

        {/* Operational Priorities & Shortcuts (shown in Row 3 for non-admin staff) */}
        {!isAdmin && (
          <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Operational Priorities & Quick Actions</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Audit checkpoints and high-frequency tasks</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs mb-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Sales</span>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white">{pendingSalesCount}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Purchases</span>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white">{pendingPurchasesCount}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Requests</span>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white">{pendingRequestsCount}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Zero Stock Products</span>
                <div className="font-mono text-base font-bold text-red-600 dark:text-red-400">{zeroStockProducts}</div>
              </div>
            </div>

            <div className="no-print grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigate('sales')}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-emerald-600" />
                  <span>Daily Sales</span>
                </div>
                <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>

              <button
                onClick={() => onNavigate('transfers')}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="h-4 w-4 text-purple-600" />
                  <span>Transfer Stock</span>
                </div>
                <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>

              <button
                onClick={() => onNavigate('closing')}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-amber-600" />
                  <span>Consolidated Day</span>
                </div>
                <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row 4 (Admin): Operational Priorities & Quick Actions */}
      {isAdmin && (
        <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Operational Priorities &amp; Quick Actions</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Audit checkpoints and high-frequency tasks</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Sales</span>
              <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">{pendingSalesCount}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Purchases</span>
              <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">{pendingPurchasesCount}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Pending Requests</span>
              <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">{pendingRequestsCount}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Zero Stock Products</span>
              <div className="font-mono tabular-nums text-base font-bold text-red-600 dark:text-red-400">{zeroStockProducts}</div>
            </div>
          </div>

          <div className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => onNavigate('approvals')}
              className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Approvals Queue</span>
              </div>
              <ArrowRight className="h-3 w-3 text-slate-400" />
            </button>

            <button
              onClick={() => onNavigate('transfers')}
              className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-purple-600" />
                <span>Transfer Stock</span>
              </div>
              <ArrowRight className="h-3 w-3 text-slate-400" />
            </button>

            <button
              onClick={() => onNavigate('purchases')}
              className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-blue-600" />
                <span>Record Purchase</span>
              </div>
              <ArrowRight className="h-3 w-3 text-slate-400" />
            </button>

            <button
              onClick={() => onNavigate('closing')}
              className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-amber-600" />
                <span>Consolidated Day</span>
              </div>
              <ArrowRight className="h-3 w-3 text-slate-400" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
