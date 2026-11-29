import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Boxes,
  Calendar,
  Download,
  FileBarChart2,
  Home,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Truck,
  Wallet,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { useStock } from '../context/StockContext';
import { CounterLocation, StockLocation } from '../types';
import {
  CATEGORY_ORDER,
  bottlesPerCase_,
  matchesSearchQuery,
  sortProductsCategoryWise,
} from '../data/initialData';
import { getReportReconciliation, roundCurrency } from '../utils/reconciliation';
import { getLocalMonthStartISO, shiftIsoDate } from '../utils/dateUtils';
import { exportFullWorkspaceJson } from '../utils/backupExport';

type ReportTab =
  | 'daily_sales'
  | 'previous_closing'
  | 'purchases'
  | 'godown_transfer'
  | 'expenses_wages'
  | 'room_rent';
type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all';

const formatCurrency = (val: number): string =>
  '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatCasesBottles = (bottles: number, pack: number): string => {
  const safePack = Math.max(1, pack || 12);
  const abs = Math.abs(bottles);
  const cases = Math.floor(abs / safePack);
  const rem = abs % safePack;
  if (cases === 0) return `${bottles}b`;
  if (rem === 0) return `${cases}c`;
  return `${cases}c ${rem}b`;
};

const exportCsv = (filename: string, rows: (string | number)[][]) => {
  const escapeCell = (val: string | number) => {
    const text = String(val ?? '');
    if (text.search(/("|,|\n|\r)/g) >= 0) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  // UTF-8 BOM makes Excel open ₹ and special characters cleanly
  const csvContent = '\uFEFF' + rows.map(row => row.map(escapeCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const isDateScopedLedgerEntry = (refType: string, refId: string): boolean =>
  refType !== 'OPENING' || refId.startsWith('OPEN-ADJ-');

const statusTextColor = (status: string): string => {
  switch (status) {
    case 'Approved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Pending':
      return 'text-amber-700 dark:text-amber-400';
    case 'Rejected':
      return 'text-red-700 dark:text-red-400';
    case 'Reversed':
      return 'text-slate-600 dark:text-slate-400';
    default:
      return 'text-slate-700 dark:text-slate-300';
  }
};

export const ReportsView: React.FC = () => {
  const {
    currentUser,
    businessDate,
    products,
    stockItems,
    dailySales,
    deletedDailySales,
    operations,
    purchases,
    requests,
    transfers,
    ledger,
    auditLog,
    suppliers,
    dropdownOptions,
    users,
  } = useStock();

  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const yesterdayISO = useMemo(() => shiftIsoDate(businessDate, -1), [businessDate]);

  const [activeReport, setActiveReport] = useState<ReportTab>('daily_sales');

  // Shared Date-Range State for Daily Sales, Purchase, Godown Transfer
  const [fromDate, setFromDate] = useState<string>(() => shiftIsoDate(businessDate, -6));
  const [toDate, setToDate] = useState<string>(businessDate);
  const [activePreset, setActivePreset] = useState<DatePreset | null>('week');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Tab 1: Daily Sales Filters
  const [salesCounterFilter, setSalesCounterFilter] = useState<'ALL' | CounterLocation>('ALL');
  const [salesStatusFilter, setSalesStatusFilter] = useState<'ALL' | 'Approved' | 'Pending' | 'Rejected'>('ALL');
  const [salesViewMode, setSalesViewMode] = useState<'summary' | 'itemized'>('summary');

  // Tab 2: Previous Day Closing Filters
  const [closingDate, setClosingDate] = useState<string>(() => shiftIsoDate(businessDate, -1));
  const [closingLocation, setClosingLocation] = useState<'ALL' | StockLocation>('ALL');
  const [closingCategory, setClosingCategory] = useState<string>('');
  const [closingStockedOnly, setClosingStockedOnly] = useState<boolean>(true);

  // Tab 3: Purchase Filters
  const [purchaseSupplier, setPurchaseSupplier] = useState<string>('ALL');
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState<'ALL' | 'Approved' | 'Pending' | 'Rejected'>('ALL');
  const [purchaseViewMode, setPurchaseViewMode] = useState<'summary' | 'itemized'>('summary');

  // Tab 4: Godown Transfer Filters
  const [transferSourceFilter, setTransferSourceFilter] = useState<'ALL' | 'REQUEST' | 'TRANSFER'>('ALL');
  const [transferRouteFilter, setTransferRouteFilter] = useState<
    'ALL' | 'GODOWN_TO_NORMAL' | 'GODOWN_TO_AC' | 'COUNTER_TO_COUNTER' | 'COUNTER_TO_GODOWN'
  >('ALL');
  const [transferStatusFilter, setTransferStatusFilter] = useState<
    'ALL' | 'Approved' | 'Pending' | 'Rejected' | 'Reversed'
  >('ALL');

  // Tab 5: Expenses & Wages Filters
  const [expWageTypeFilter, setExpWageTypeFilter] = useState<'ALL' | 'EXPENSE' | 'WAGE'>('ALL');
  const [expWageCategoryFilter, setExpWageCategoryFilter] = useState<string>('ALL');
  const [expWageStatusFilter, setExpWageStatusFilter] = useState<
    'ALL' | 'Approved' | 'Pending' | 'Rejected'
  >('ALL');

  // Tab 6: Room Rent Filters
  const [roomNumberFilter, setRoomNumberFilter] = useState<string>('ALL');
  const [roomPaymentFilter, setRoomPaymentFilter] = useState<'ALL' | 'Cash' | 'UPI' | 'Card'>('ALL');
  const [roomStatusFilter, setRoomStatusFilter] = useState<
    'ALL' | 'Approved' | 'Pending' | 'Rejected'
  >('ALL');

  const applyRangePreset = (preset: DatePreset) => {
    setActivePreset(preset);
    if (preset === 'today') {
      setFromDate(businessDate);
      setToDate(businessDate);
    } else if (preset === 'yesterday') {
      setFromDate(yesterdayISO);
      setToDate(yesterdayISO);
    } else if (preset === 'week') {
      setFromDate(shiftIsoDate(businessDate, -6));
      setToDate(businessDate);
    } else if (preset === 'month') {
      setFromDate(getLocalMonthStartISO(businessDate));
      setToDate(businessDate);
    } else if (preset === 'all') {
      setFromDate('2020-01-01');
      setToDate(businessDate);
    }
  };

  const rangeMatches = (dateStr: string): boolean => {
    const clean = (dateStr || '').slice(0, 10);
    if (!clean) return false;
    if (fromDate && clean < fromDate) return false;
    if (toDate && clean > toDate) return false;
    return true;
  };

  // ==========================================
  // 1. DAILY SALES REPORT COMPUTATIONS
  // ==========================================
  const filteredSalesReports = useMemo(() => {
    return dailySales
      .filter(r => {
        if (!rangeMatches(r.date)) return false;
        if (salesCounterFilter !== 'ALL' && r.counter !== salesCounterFilter) return false;
        if (salesStatusFilter !== 'ALL' && r.status !== salesStatusFilter) return false;
        if (salesViewMode === 'summary' && searchQuery.trim()) {
          return matchesSearchQuery(
            searchQuery,
            r.reportId,
            r.date,
            r.cashierName,
            r.helperName,
            r.submittedBy
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  }, [dailySales, fromDate, toDate, salesCounterFilter, salesStatusFilter, salesViewMode, searchQuery]);

  const dailySalesSummaryRows = useMemo(() => {
    return filteredSalesReports.map(report => {
      const rec = getReportReconciliation(report, operations);
      const upiCard = roundCurrency((report.upiAmount || 0) + (report.cardAmount || 0));
      return {
        report,
        rec,
        upiCard,
      };
    });
  }, [filteredSalesReports, operations]);

  const dailySalesItemizedRows = useMemo(() => {
    const rows: {
      date: string;
      counter: CounterLocation;
      reportId: string;
      status: string;
      cashierName: string;
      productId: string;
      productName: string;
      category: string;
      opening: number;
      inQty: number;
      outQty: number;
      closing: number;
      sold: number;
      price: number;
      value: number;
    }[] = [];

    filteredSalesReports.forEach(r => {
      r.lines.forEach(l => {
        if (l.sold <= 0) return;
        const name = l.name || l.productId;
        const category = l.category || 'Liquor';
        if (
          searchQuery.trim() &&
          !matchesSearchQuery(searchQuery, name, category, r.reportId, r.cashierName, r.date)
        ) {
          return;
        }
        rows.push({
          date: r.date,
          counter: r.counter,
          reportId: r.reportId,
          status: r.status,
          cashierName: r.cashierName || '—',
          productId: l.productId,
          productName: name,
          category,
          opening: l.opening,
          inQty: l.inQty,
          outQty: l.outQty,
          closing: l.closing,
          sold: l.sold,
          price: l.price,
          value: l.value,
        });
      });
    });

    return rows.sort((a, b) => b.date.localeCompare(a.date) || b.value - a.value);
  }, [filteredSalesReports, searchQuery]);

  const dailySalesKpis = useMemo(() => {
    const totalBottles = dailySalesSummaryRows.reduce((s, r) => s + r.report.totalSoldQty, 0);
    const grossSales = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.report.totalSalesValue, 0));
    const roomSynced = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.rec.roomRentTotal, 0));
    const expCredited = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.rec.shopOutflowsCredited, 0));
    const totalCash = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + (r.report.cashAmount || 0), 0));
    const totalUpi = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.upiCard, 0));
    const totalAcCharges = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.rec.acCharges, 0));
    const totalCollected = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.rec.collectedTotal, 0));
    const totalDiff = roundCurrency(dailySalesSummaryRows.reduce((s, r) => s + r.rec.staffDifference, 0));
    return {
      shiftCount: dailySalesSummaryRows.length,
      totalBottles,
      grossSales,
      roomSynced,
      expCredited,
      totalCash,
      totalUpi,
      totalAcCharges,
      totalCollected,
      totalDiff,
      itemSoldBottles: dailySalesItemizedRows.reduce((s, r) => s + r.sold, 0),
      itemSoldValue: roundCurrency(dailySalesItemizedRows.reduce((s, r) => s + r.value, 0)),
    };
  }, [dailySalesSummaryRows, dailySalesItemizedRows]);

  // ==========================================
  // 2. PREVIOUS DAY CLOSING COMPUTATIONS
  // ==========================================
  const closingCategories = useMemo(() => {
    return Array.from(new Set(products.map(p => p.category || 'Others'))).sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      return a.localeCompare(b);
    });
  }, [products]);

  const previousClosingComputed = useMemo(() => {
    const findApprovedShiftReport = (counter: CounterLocation) =>
      dailySales
        .filter(
          r =>
            r.counter === counter &&
            r.date === closingDate &&
            r.status === 'Approved' &&
            !r.remark?.includes('ADMIN HISTORICAL SALES-ONLY ENTRY')
        )
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''))[0] || null;

    const normalShift = findApprovedShiftReport('NORMAL');
    const acShift = findApprovedShiftReport('AC');

    const normalReportCloseMap = new Map<string, number>();
    if (normalShift) {
      normalShift.lines.forEach(l => normalReportCloseMap.set(l.productId, l.closing));
    }
    const acReportCloseMap = new Map<string, number>();
    if (acShift) {
      acShift.lines.forEach(l => acReportCloseMap.set(l.productId, l.closing));
    }

    const postDateGodownDelta = new Map<string, number>();
    const postDateNormalDelta = new Map<string, number>();
    const postDateAcDelta = new Map<string, number>();
    const sameDayPostCutoffNormal = new Map<string, number>();
    const sameDayPostCutoffAc = new Map<string, number>();

    ledger.forEach(l => {
      if (!isDateScopedLedgerEntry(l.refType, l.refId)) return;

      if (l.location === 'GODOWN') {
        if (l.businessDate > closingDate) {
          postDateGodownDelta.set(l.productId, (postDateGodownDelta.get(l.productId) || 0) + l.delta);
        }
      } else if (l.location === 'NORMAL') {
        if (l.businessDate > closingDate) {
          postDateNormalDelta.set(l.productId, (postDateNormalDelta.get(l.productId) || 0) + l.delta);
        } else if (
          normalShift &&
          l.businessDate === closingDate &&
          (normalShift.cutoffSeq || 0) > 0 &&
          (l.seq || 0) > normalShift.cutoffSeq &&
          l.refType !== 'SALE' &&
          l.refType !== 'SALES_CORRECTION'
        ) {
          sameDayPostCutoffNormal.set(
            l.productId,
            (sameDayPostCutoffNormal.get(l.productId) || 0) + l.delta
          );
        }
      } else if (l.location === 'AC') {
        if (l.businessDate > closingDate) {
          postDateAcDelta.set(l.productId, (postDateAcDelta.get(l.productId) || 0) + l.delta);
        } else if (
          acShift &&
          l.businessDate === closingDate &&
          (acShift.cutoffSeq || 0) > 0 &&
          (l.seq || 0) > acShift.cutoffSeq &&
          l.refType !== 'SALE' &&
          l.refType !== 'SALES_CORRECTION'
        ) {
          sameDayPostCutoffAc.set(
            l.productId,
            (sameDayPostCutoffAc.get(l.productId) || 0) + l.delta
          );
        }
      }
    });

    const stockItemMap = new Map(stockItems.map(s => [s.productId, s]));

    const allRows = sortProductsCategoryWise(products).map(p => {
      const s = stockItemMap.get(p.productId);
      const liveGodown = s?.godown || 0;
      const liveNormal = s?.normal || 0;
      const liveAc = s?.ac || 0;

      const godownClosing = Math.max(0, liveGodown - (postDateGodownDelta.get(p.productId) || 0));

      const normalClosing = normalShift
        ? Math.max(
            0,
            (normalReportCloseMap.get(p.productId) ?? Math.max(0, liveNormal - (postDateNormalDelta.get(p.productId) || 0))) +
              (sameDayPostCutoffNormal.get(p.productId) || 0)
          )
        : Math.max(0, liveNormal - (postDateNormalDelta.get(p.productId) || 0));

      const acClosing = acShift
        ? Math.max(
            0,
            (acReportCloseMap.get(p.productId) ?? Math.max(0, liveAc - (postDateAcDelta.get(p.productId) || 0))) +
              (sameDayPostCutoffAc.get(p.productId) || 0)
          )
        : Math.max(0, liveAc - (postDateAcDelta.get(p.productId) || 0));

      const scopedClosing =
        closingLocation === 'GODOWN'
          ? godownClosing
          : closingLocation === 'NORMAL'
          ? normalClosing
          : closingLocation === 'AC'
          ? acClosing
          : godownClosing + normalClosing + acClosing;

      const pack = bottlesPerCase_(p);
      const price = Number(p.sellingPrice) || 0;
      const stockValue = roundCurrency(scopedClosing * price);

      return {
        productId: p.productId,
        name: p.name,
        category: p.category || 'Others',
        sizeML: p.sizeML,
        casePack: pack,
        price,
        active: p.active,
        godownClosing,
        normalClosing,
        acClosing,
        totalClosing: godownClosing + normalClosing + acClosing,
        scopedClosing,
        stockValue,
      };
    });

    const filteredRows = allRows.filter(row => {
      if (closingCategory && row.category !== closingCategory) return false;
      if (closingStockedOnly && row.scopedClosing <= 0) return false;
      if (!row.active && row.scopedClosing <= 0) return false;
      if (searchQuery.trim() && !matchesSearchQuery(searchQuery, row.name, row.category, row.sizeML, row.productId)) {
        return false;
      }
      return true;
    });

    const totals = filteredRows.reduce(
      (acc, r) => {
        acc.godown += r.godownClosing;
        acc.normal += r.normalClosing;
        acc.ac += r.acClosing;
        acc.scoped += r.scopedClosing;
        acc.value = roundCurrency(acc.value + r.stockValue);
        return acc;
      },
      { godown: 0, normal: 0, ac: 0, scoped: 0, value: 0 }
    );

    return {
      rows: filteredRows,
      totals,
      normalShift,
      acShift,
    };
  }, [
    products,
    stockItems,
    dailySales,
    ledger,
    closingDate,
    closingLocation,
    closingCategory,
    closingStockedOnly,
    searchQuery,
  ]);

  // ==========================================
  // 3. PURCHASE REPORT COMPUTATIONS
  // ==========================================
  const allSuppliers = useMemo(() => {
    const set = new Set<string>(suppliers);
    purchases.forEach(p => p.supplier && set.add(p.supplier));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [suppliers, purchases]);

  const filteredPurchases = useMemo(() => {
    return purchases
      .filter(p => {
        const effDate = p.billDate || p.date;
        if (!rangeMatches(effDate)) return false;
        if (purchaseSupplier !== 'ALL' && p.supplier !== purchaseSupplier) return false;
        if (purchaseStatusFilter !== 'ALL' && p.status !== purchaseStatusFilter) return false;
        if (purchaseViewMode === 'summary' && searchQuery.trim()) {
          return matchesSearchQuery(
            searchQuery,
            p.batchId,
            p.supplier,
            p.invoiceNo,
            p.permitNumber,
            p.documentNumber,
            p.billDate,
            p.createdBy
          );
        }
        return true;
      })
      .sort((a, b) => (b.billDate || b.date).localeCompare(a.billDate || a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [purchases, fromDate, toDate, purchaseSupplier, purchaseStatusFilter, purchaseViewMode, searchQuery]);

  const productLookup = useMemo(() => new Map(products.map(p => [p.productId, p])), [products]);

  const purchaseItemizedRows = useMemo(() => {
    const rows: {
      batchId: string;
      billDate: string;
      receivedDate: string;
      supplier: string;
      invoiceNo: string;
      permitNumber: string;
      status: string;
      productName: string;
      unitLabel: string;
      qtyBottles: number;
      rate: number;
      grossAmount: number;
      sedAmt: number;
      discountAmt: number;
      netAmount: number;
    }[] = [];

    filteredPurchases.forEach(p => {
      p.lines.forEach(l => {
        const prod = productLookup.get(l.productId);
        const prodLabel = l.productName || (prod ? `${prod.name} ${prod.sizeML}ml` : l.productId);
        if (
          searchQuery.trim() &&
          !matchesSearchQuery(
            searchQuery,
            prodLabel,
            p.supplier,
            p.invoiceNo,
            p.permitNumber,
            p.batchId
          )
        ) {
          return;
        }
        const unitLabel =
          l.enteredQty && l.unit
            ? `${l.enteredQty} ${l.unit === 'CASE' ? 'Cases' : 'Btls'}`
            : `${l.qty} Btls`;
        rows.push({
          batchId: p.batchId,
          billDate: p.billDate || p.date,
          receivedDate: p.date,
          supplier: p.supplier,
          invoiceNo: p.invoiceNo || '—',
          permitNumber: p.permitNumber || '—',
          status: p.status,
          productName: prodLabel,
          unitLabel,
          qtyBottles: l.qty,
          rate: l.rate,
          grossAmount: l.grossAmount,
          sedAmt: l.sedAmt,
          discountAmt: l.discountAmt,
          netAmount: l.netAmount,
        });
      });
    });

    return rows;
  }, [filteredPurchases, productLookup, searchQuery]);

  const purchaseKpis = useMemo(() => {
    const totalBills = filteredPurchases.length;
    const totalBottles = filteredPurchases.reduce((s, p) => s + (p.totalQty || 0), 0);
    const grossTotal = roundCurrency(filteredPurchases.reduce((s, p) => s + (p.grossTotal || 0), 0));
    const sedTotal = roundCurrency(filteredPurchases.reduce((s, p) => s + (p.sedTotal || 0), 0));
    const discountTotal = roundCurrency(filteredPurchases.reduce((s, p) => s + (p.discountTotal || 0), 0));
    const tcsTotal = roundCurrency(filteredPurchases.reduce((s, p) => s + (p.tcsTotal || 0), 0));
    const netTotal = roundCurrency(filteredPurchases.reduce((s, p) => s + (p.netTotal || 0), 0));
    const itemBottles = purchaseItemizedRows.reduce((s, r) => s + r.qtyBottles, 0);
    const itemNet = roundCurrency(purchaseItemizedRows.reduce((s, r) => s + r.netAmount, 0));
    return {
      totalBills,
      totalBottles,
      grossTotal,
      sedTotal,
      discountTotal,
      tcsTotal,
      netTotal,
      itemBottles,
      itemNet,
    };
  }, [filteredPurchases, purchaseItemizedRows]);

  // ==========================================
  // 4. GODOWN TRANSFER (REQUESTS + TRANSFERS)
  // ==========================================
  const unifiedGodownMovements = useMemo(() => {
    type MovementRow = {
      id: string;
      sourceType: 'REQUEST' | 'TRANSFER';
      sourceLabel: string;
      date: string;
      timestamp: string;
      fromLoc: StockLocation;
      toLoc: StockLocation;
      routeKey: 'GODOWN_TO_NORMAL' | 'GODOWN_TO_AC' | 'COUNTER_TO_COUNTER' | 'COUNTER_TO_GODOWN';
      routeLabel: string;
      productName: string;
      casePack: number;
      qtyBottles: number;
      unitSummary: string;
      note: string;
      status: string;
      createdBy: string;
      reviewedBy: string;
    };

    const items: MovementRow[] = [];

    requests.forEach(r => {
      const routeKey = r.counter === 'AC' ? 'GODOWN_TO_AC' : 'GODOWN_TO_NORMAL';
      items.push({
        id: r.requestId,
        sourceType: 'REQUEST',
        sourceLabel: 'Request from Godown',
        date: r.date,
        timestamp: r.createdAt || r.date,
        fromLoc: 'GODOWN',
        toLoc: r.counter,
        routeKey,
        routeLabel: `GODOWN → ${r.counter}`,
        productName: r.productName,
        casePack: r.casePack || 12,
        qtyBottles: r.qty,
        unitSummary: formatCasesBottles(r.qty, r.casePack || 12),
        note: r.reason || r.remark || '—',
        status: r.status,
        createdBy: r.createdBy || '—',
        reviewedBy: r.reviewedBy || (r.reversedBy ? `Rev: ${r.reversedBy}` : '—'),
      });
    });

    transfers.forEach(t => {
      const dateStr = (t.createdAt || '').slice(0, 10);
      let routeKey: MovementRow['routeKey'] = 'COUNTER_TO_COUNTER';
      if (t.fromLoc === 'GODOWN' && t.toLoc === 'NORMAL') routeKey = 'GODOWN_TO_NORMAL';
      else if (t.fromLoc === 'GODOWN' && t.toLoc === 'AC') routeKey = 'GODOWN_TO_AC';
      else if (t.toLoc === 'GODOWN') routeKey = 'COUNTER_TO_GODOWN';
      else routeKey = 'COUNTER_TO_COUNTER';

      items.push({
        id: t.transferId,
        sourceType: 'TRANSFER',
        sourceLabel: 'Direct Transfer',
        date: dateStr,
        timestamp: t.createdAt || dateStr,
        fromLoc: t.fromLoc,
        toLoc: t.toLoc,
        routeKey,
        routeLabel: `${t.fromLoc} → ${t.toLoc}`,
        productName: t.productName,
        casePack: t.casePack || 12,
        qtyBottles: t.qty,
        unitSummary: formatCasesBottles(t.qty, t.casePack || 12),
        note: t.note || t.remark || '—',
        status: t.status,
        createdBy: t.createdBy || '—',
        reviewedBy: t.reviewedBy || '—',
      });
    });

    return items
      .filter(it => {
        if (!rangeMatches(it.date)) return false;
        if (transferSourceFilter !== 'ALL' && it.sourceType !== transferSourceFilter) return false;
        if (transferRouteFilter !== 'ALL' && it.routeKey !== transferRouteFilter) return false;
        if (transferStatusFilter !== 'ALL' && it.status !== transferStatusFilter) return false;
        if (
          searchQuery.trim() &&
          !matchesSearchQuery(
            searchQuery,
            it.id,
            it.productName,
            it.routeLabel,
            it.note,
            it.createdBy,
            it.reviewedBy
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [
    requests,
    transfers,
    fromDate,
    toDate,
    transferSourceFilter,
    transferRouteFilter,
    transferStatusFilter,
    searchQuery,
  ]);

  const transferKpis = useMemo(() => {
    const requestRows = unifiedGodownMovements.filter(m => m.sourceType === 'REQUEST');
    const directRows = unifiedGodownMovements.filter(m => m.sourceType === 'TRANSFER');
    const approvedBottles = unifiedGodownMovements
      .filter(m => m.status === 'Approved')
      .reduce((s, m) => s + m.qtyBottles, 0);
    const totalBottles = unifiedGodownMovements.reduce((s, m) => s + m.qtyBottles, 0);
    return {
      totalCount: unifiedGodownMovements.length,
      requestCount: requestRows.length,
      directCount: directRows.length,
      approvedBottles,
      totalBottles,
    };
  }, [unifiedGodownMovements]);

  // ==========================================
  // 5. EXPENSES & WAGES REPORT COMPUTATIONS
  // ==========================================
  const expWageCategoryOptions = useMemo(() => {
    const names = new Set<string>();
    dropdownOptions.forEach(opt => {
      if (opt.type !== 'EXPENSE' && opt.type !== 'WAGE') return;
      if (expWageTypeFilter !== 'ALL' && opt.type !== expWageTypeFilter) return;
      if (opt.value.trim()) names.add(opt.value.trim());
    });
    operations.forEach(op => {
      if (op.type !== 'EXPENSE' && op.type !== 'WAGE') return;
      if (expWageTypeFilter !== 'ALL' && op.type !== expWageTypeFilter) return;
      if (op.name.trim()) names.add(op.name.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [dropdownOptions, operations, expWageTypeFilter]);

  const filteredExpensesWages = useMemo(() => {
    return operations
      .filter(op => {
        if (op.type !== 'EXPENSE' && op.type !== 'WAGE') return false;
        if (!rangeMatches(op.date)) return false;
        if (expWageTypeFilter !== 'ALL' && op.type !== expWageTypeFilter) return false;
        if (expWageCategoryFilter !== 'ALL' && op.name.trim() !== expWageCategoryFilter) return false;
        if (expWageStatusFilter !== 'ALL' && op.status !== expWageStatusFilter) return false;
        if (
          searchQuery.trim() &&
          !matchesSearchQuery(
            searchQuery,
            op.operationId,
            op.date,
            op.type,
            op.name,
            op.reason || '',
            op.createdBy,
            op.reviewedBy || '',
            op.reviewRemark || ''
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [
    operations,
    fromDate,
    toDate,
    expWageTypeFilter,
    expWageCategoryFilter,
    expWageStatusFilter,
    searchQuery,
  ]);

  const expWageKpis = useMemo(() => {
    let expenseCount = 0;
    let wageCount = 0;
    let expensesTotal = 0;
    let wagesTotal = 0;
    let approvedTotal = 0;
    let pendingCount = 0;

    filteredExpensesWages.forEach(op => {
      const amt = Number(op.amount) || 0;
      if (op.type === 'EXPENSE') {
        expenseCount += 1;
        expensesTotal = roundCurrency(expensesTotal + amt);
      } else {
        wageCount += 1;
        wagesTotal = roundCurrency(wagesTotal + amt);
      }
      if (op.status === 'Approved') {
        approvedTotal = roundCurrency(approvedTotal + amt);
      } else if (op.status === 'Pending') {
        pendingCount += 1;
      }
    });

    return {
      totalEntries: filteredExpensesWages.length,
      expenseCount,
      wageCount,
      expensesTotal,
      wagesTotal,
      combinedTotal: roundCurrency(expensesTotal + wagesTotal),
      approvedTotal,
      pendingCount,
    };
  }, [filteredExpensesWages]);

  // ==========================================
  // 6. ROOM RENT REPORT COMPUTATIONS
  // ==========================================
  const filteredRoomRent = useMemo(() => {
    return operations
      .filter(op => {
        if (op.type !== 'ROOM') return false;
        if (!rangeMatches(op.date)) return false;
        if (roomNumberFilter !== 'ALL' && String(op.roomNo || '') !== roomNumberFilter) return false;
        const payMode = op.payment || 'Cash';
        if (roomPaymentFilter !== 'ALL' && payMode !== roomPaymentFilter) return false;
        if (roomStatusFilter !== 'ALL' && op.status !== roomStatusFilter) return false;
        if (
          searchQuery.trim() &&
          !matchesSearchQuery(
            searchQuery,
            op.operationId,
            op.date,
            op.roomNo ? `Room ${op.roomNo}` : '',
            op.name,
            payMode,
            op.reason || '',
            op.createdBy,
            op.reviewedBy || '',
            op.reviewRemark || ''
          )
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (a.roomNo || 99) - (b.roomNo || 99) ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
  }, [
    operations,
    fromDate,
    toDate,
    roomNumberFilter,
    roomPaymentFilter,
    roomStatusFilter,
    searchQuery,
  ]);

  const roomRentKpis = useMemo(() => {
    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let approvedTotal = 0;
    let pendingCount = 0;
    const roomsSet = new Set<number>();

    filteredRoomRent.forEach(op => {
      const amt = Number(op.amount) || 0;
      if (op.roomNo) roomsSet.add(op.roomNo);
      if (op.payment === 'UPI') {
        upiTotal = roundCurrency(upiTotal + amt);
      } else if (op.payment === 'Card') {
        cardTotal = roundCurrency(cardTotal + amt);
      } else {
        cashTotal = roundCurrency(cashTotal + amt);
      }
      if (op.status === 'Approved') {
        approvedTotal = roundCurrency(approvedTotal + amt);
      } else if (op.status === 'Pending') {
        pendingCount += 1;
      }
    });

    const upiCardTotal = roundCurrency(upiTotal + cardTotal);
    return {
      totalEntries: filteredRoomRent.length,
      distinctRoomsCount: roomsSet.size,
      cashTotal,
      upiTotal,
      cardTotal,
      upiCardTotal,
      totalAmount: roundCurrency(cashTotal + upiCardTotal),
      approvedTotal,
      pendingCount,
    };
  }, [filteredRoomRent]);

  // ==========================================
  // DOWNLOAD CSV / EXCEL HANDLER
  // ==========================================
  const handleDownloadCsv = () => {
    if (activeReport === 'daily_sales') {
      if (salesViewMode === 'summary') {
        const headers = [
          'Date',
          'Counter',
          'Report ID',
          'Cashier',
          'Helper',
          'Bottles Sold',
          'Liquor Sales (Rs)',
          'Room Rent Synced (Rs)',
          'Expenses & Wages Credited (Rs)',
          'AC Charges (Rs)',
          'Expected Drawer (Rs)',
          'Cash Received (Rs)',
          'UPI/Card Received (Rs)',
          'Total Collected (Rs)',
          'Staff Difference (Rs)',
          'Status',
          'Submitted By',
        ];
        const rows = dailySalesSummaryRows.map(({ report, rec, upiCard }) => [
          report.date,
          report.counter === 'NORMAL' ? 'Normal Counter' : 'AC Counter',
          report.reportId,
          report.cashierName || '',
          report.helperName || '',
          report.totalSoldQty,
          report.totalSalesValue,
          rec.roomRentTotal,
          rec.shopOutflowsCredited,
          rec.acCharges,
          rec.expectedDrawerTotal,
          report.cashAmount || 0,
          upiCard,
          rec.collectedTotal,
          rec.staffDifference,
          report.status,
          report.submittedBy,
        ]);
        exportCsv(`MM_Residency_Daily_Sales_Summary_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      } else {
        const headers = [
          'Date',
          'Counter',
          'Report ID',
          'Cashier',
          'Product',
          'Category',
          'Opening',
          'In',
          'Out',
          'Closing',
          'Sold Qty',
          'MRP (Rs)',
          'Sales Value (Rs)',
          'Status',
        ];
        const rows = dailySalesItemizedRows.map(r => [
          r.date,
          r.counter === 'NORMAL' ? 'Normal Counter' : 'AC Counter',
          r.reportId,
          r.cashierName,
          r.productName,
          r.category,
          r.opening,
          r.inQty,
          r.outQty,
          r.closing,
          r.sold,
          r.price,
          r.value,
          r.status,
        ]);
        exportCsv(`MM_Residency_Daily_Sales_Items_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      }
      return;
    }

    if (activeReport === 'previous_closing') {
      const headers = [
        'Closing Date',
        'Product ID',
        'Product Name',
        'Category',
        'Size (ml)',
        'Case Pack',
        ...(closingLocation === 'ALL' || closingLocation === 'GODOWN' ? ['Godown Closing (Btls)'] : []),
        ...(closingLocation === 'ALL' || closingLocation === 'NORMAL' ? ['Normal Closing (Btls)'] : []),
        ...(closingLocation === 'ALL' || closingLocation === 'AC' ? ['AC Closing (Btls)'] : []),
        'Total Selected Closing (Btls)',
        'Cases + Loose',
        'Selling Price (Rs)',
        'Closing Stock Value (Rs)',
      ];
      const rows = previousClosingComputed.rows.map(r => [
        closingDate,
        r.productId,
        `${r.name} ${r.sizeML}ml`,
        r.category,
        r.sizeML,
        r.casePack,
        ...(closingLocation === 'ALL' || closingLocation === 'GODOWN' ? [r.godownClosing] : []),
        ...(closingLocation === 'ALL' || closingLocation === 'NORMAL' ? [r.normalClosing] : []),
        ...(closingLocation === 'ALL' || closingLocation === 'AC' ? [r.acClosing] : []),
        r.scopedClosing,
        formatCasesBottles(r.scopedClosing, r.casePack),
        r.price,
        r.stockValue,
      ]);
      exportCsv(`MM_Residency_Closing_Stock_${closingDate}_${closingLocation}.csv`, [headers, ...rows]);
      return;
    }

    if (activeReport === 'purchases') {
      if (purchaseViewMode === 'summary') {
        const headers = [
          'Bill Date',
          'Received Date',
          'Batch ID',
          'Supplier',
          'Invoice No',
          'Permit No',
          'Document No',
          'Bottles',
          'Gross Amount (Rs)',
          'SED (Rs)',
          'Discount (Rs)',
          'TCS (Rs)',
          'Net Payable (Rs)',
          'Status',
          'Created By',
          'Reviewed By',
        ];
        const rows = filteredPurchases.map(p => [
          p.billDate || p.date,
          p.date,
          p.batchId,
          p.supplier,
          p.invoiceNo,
          p.permitNumber || '',
          p.documentNumber || '',
          p.totalQty,
          p.grossTotal,
          p.sedTotal,
          p.discountTotal,
          p.tcsTotal,
          p.netTotal,
          p.status,
          p.createdBy,
          p.reviewedBy || '',
        ]);
        exportCsv(`MM_Residency_Purchases_Summary_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      } else {
        const headers = [
          'Bill Date',
          'Received Date',
          'Batch ID',
          'Supplier',
          'Invoice No',
          'Permit No',
          'Product',
          'Entered Unit',
          'Bottles',
          'Rate per Bottle (Rs)',
          'Gross (Rs)',
          'SED (Rs)',
          'Discount (Rs)',
          'Net (Rs)',
          'Status',
        ];
        const rows = purchaseItemizedRows.map(r => [
          r.billDate,
          r.receivedDate,
          r.batchId,
          r.supplier,
          r.invoiceNo,
          r.permitNumber,
          r.productName,
          r.unitLabel,
          r.qtyBottles,
          r.rate,
          r.grossAmount,
          r.sedAmt,
          r.discountAmt,
          r.netAmount,
          r.status,
        ]);
        exportCsv(`MM_Residency_Purchases_Items_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      }
      return;
    }

    if (activeReport === 'godown_transfer') {
      const headers = [
        'Date',
        'Movement Type',
        'Reference ID',
        'From Location',
        'To Location',
        'Product',
        'Bottles',
        'Cases + Loose',
        'Reason / Note',
        'Status',
        'Created By',
        'Reviewed By',
      ];
      const rows = unifiedGodownMovements.map(m => [
        m.date,
        m.sourceLabel,
        m.id,
        m.fromLoc,
        m.toLoc,
        m.productName,
        m.qtyBottles,
        m.unitSummary,
        m.note,
        m.status,
        m.createdBy,
        m.reviewedBy,
      ]);
      exportCsv(`MM_Residency_Godown_Transfers_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      return;
    }

    if (activeReport === 'expenses_wages') {
      const headers = [
        'Date',
        'Operation ID',
        'Type',
        'Category / Employee',
        'Note / Reason',
        'Amount (Rs)',
        'Status',
        'Created By',
        'Reviewed By',
        'Review Remark',
      ];
      const rows = filteredExpensesWages.map(op => [
        op.date,
        op.operationId,
        op.type === 'EXPENSE' ? 'Expense' : 'Wage',
        op.name,
        op.reason || '',
        op.amount,
        op.status,
        op.createdBy || '',
        op.reviewedBy || '',
        op.reviewRemark || '',
      ]);
      exportCsv(`MM_Residency_Expenses_Wages_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
      return;
    }

    if (activeReport === 'room_rent') {
      const headers = [
        'Date',
        'Operation ID',
        'Room No',
        'Guest / Description',
        'Payment Mode',
        'Rent Amount (Rs)',
        'Status',
        'Created By',
        'Reviewed By',
        'Review Remark',
      ];
      const rows = filteredRoomRent.map(op => [
        op.date,
        op.operationId,
        op.roomNo ? `Room ${op.roomNo}` : '',
        op.name,
        op.payment || 'Cash',
        op.amount,
        op.status,
        op.createdBy || '',
        op.reviewedBy || '',
        op.reviewRemark || '',
      ]);
      exportCsv(`MM_Residency_Room_Rent_${fromDate}_to_${toDate}.csv`, [headers, ...rows]);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    if (activeReport === 'daily_sales') {
      applyRangePreset('week');
      setSalesCounterFilter('ALL');
      setSalesStatusFilter('ALL');
    } else if (activeReport === 'previous_closing') {
      setClosingDate(yesterdayISO);
      setClosingLocation('ALL');
      setClosingCategory('');
      setClosingStockedOnly(true);
    } else if (activeReport === 'purchases') {
      applyRangePreset('week');
      setPurchaseSupplier('ALL');
      setPurchaseStatusFilter('ALL');
    } else if (activeReport === 'godown_transfer') {
      applyRangePreset('week');
      setTransferSourceFilter('ALL');
      setTransferRouteFilter('ALL');
      setTransferStatusFilter('ALL');
    } else if (activeReport === 'expenses_wages') {
      applyRangePreset('week');
      setExpWageTypeFilter('ALL');
      setExpWageCategoryFilter('ALL');
      setExpWageStatusFilter('ALL');
    } else {
      applyRangePreset('week');
      setRoomNumberFilter('ALL');
      setRoomPaymentFilter('ALL');
      setRoomStatusFilter('ALL');
    }
  };

  const reportTabs: { id: ReportTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'daily_sales', label: '1. Daily Sales', icon: Receipt },
    { id: 'previous_closing', label: '2. Previous Day Closing', icon: Boxes },
    { id: 'purchases', label: '3. Purchase', icon: Truck },
    { id: 'godown_transfer', label: '4. Godown Transfer', icon: ArrowRightLeft },
    { id: 'expenses_wages', label: '5. Expenses & Wages', icon: Wallet },
    { id: 'room_rent', label: '6. Room Rent', icon: Home },
  ];

  const printSubtitle =
    activeReport === 'previous_closing'
      ? `Closing Date: ${closingDate} · Scope: ${closingLocation === 'ALL' ? 'Godown, Normal & AC Counters' : closingLocation}`
      : `Period: ${fromDate} to ${toDate}`;

  return (
    <div className="print-surface space-y-5">
      {/* A4 Print Header */}
      <div className="print-header text-center">
        <h1 className="text-xl font-black tracking-tight">MM RESIDENCY — ADMIN REPORTS</h1>
        <h2 className="text-xs font-bold uppercase tracking-wider mt-1">
          {activeReport === 'daily_sales'
            ? `DAILY SALES REPORT (${salesViewMode === 'summary' ? 'SHIFT SUMMARY' : 'ITEM-WISE'})`
            : activeReport === 'previous_closing'
            ? 'END-OF-DAY CLOSING STOCK REPORT'
            : activeReport === 'purchases'
            ? `PURCHASE REPORT (${purchaseViewMode === 'summary' ? 'INVOICE SUMMARY' : 'ITEM-WISE'})`
            : activeReport === 'godown_transfer'
            ? 'GODOWN REQUESTS & STOCK TRANSFERS REPORT'
            : activeReport === 'expenses_wages'
            ? 'DAILY EXPENSES & STAFF WAGES REPORT'
            : 'ROOM RENT COLLECTIONS REPORT'}
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          {printSubtitle} · Printed: {new Date().toLocaleString('en-IN')}
        </p>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest text-amber-600 dark:text-amber-400 uppercase flex items-center gap-1.5">
            <FileBarChart2 className="h-3.5 w-3.5" />
            <span>Administrative Exports &amp; Audits</span>
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reports Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View, filter, download CSV/Excel, or print PDF reports for Daily Sales, Closing Stock, Purchases, Godown Transfers, Expenses &amp; Wages, and Room Rent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const filename = exportFullWorkspaceJson({
                businessDate,
                exportedBy: currentUser,
                products,
                stockItems,
                purchases,
                requests,
                transfers,
                dailySales,
                deletedDailySales,
                operations,
                ledger,
                auditLog,
                suppliers,
                dropdownOptions,
                users,
              });
              setBackupNotice(filename);
              setTimeout(() => setBackupNotice(null), 5000);
            }}
            title="Download complete JSON backup of all workspace data"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Database className="h-4 w-4 text-amber-500" />
            <span>Backup JSON</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Download CSV / Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {backupNotice && (
        <div className="no-print flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Full JSON backup downloaded: <strong className="font-mono">{backupNotice}</strong></span>
        </div>
      )}

      {/* 4 Report Tabs Switcher */}
      <div className="no-print flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {reportTabs.map(tab => {
          const Icon = tab.icon;
          const active = activeReport === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveReport(tab.id);
                setSearchQuery('');
              }}
              className={`flex-1 min-w-[145px] inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3">
        {activeReport === 'previous_closing' ? (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Closing Date
                </label>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-amber-500 shrink-0" />
                  <input
                    type="date"
                    max={businessDate}
                    value={closingDate}
                    onChange={e => e.target.value && setClosingDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 pb-0.5">
                {[
                  { label: 'Yesterday', date: yesterdayISO },
                  { label: `Today (${businessDate})`, date: businessDate },
                  { label: '2 Days Ago', date: shiftIsoDate(businessDate, -2) },
                ].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setClosingDate(p.date)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      closingDate === p.date
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => {
                    if (e.target.value) {
                      setFromDate(e.target.value);
                      setActivePreset(null);
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => {
                    if (e.target.value) {
                      setToDate(e.target.value);
                      setActivePreset(null);
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'yesterday', label: 'Yesterday' },
                    { id: 'week', label: '7 Days' },
                    { id: 'month', label: 'This Month' },
                    { id: 'all', label: 'All Dates' },
                  ] as const
                ).map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyRangePreset(p.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activePreset === p.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>
        )}

        {/* Secondary Report-Specific Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder={
                activeReport === 'daily_sales'
                  ? 'Search report ID, cashier, product...'
                  : activeReport === 'previous_closing'
                  ? 'Search product, category, size...'
                  : activeReport === 'purchases'
                  ? 'Search supplier, invoice, permit...'
                  : activeReport === 'godown_transfer'
                  ? 'Search ID, product, note, user...'
                  : activeReport === 'expenses_wages'
                  ? 'Search category, staff, note, user...'
                  : 'Search room, guest, payment, user...'
              }
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {activeReport === 'daily_sales' && (
            <>
              <select
                value={salesCounterFilter}
                onChange={e => setSalesCounterFilter(e.target.value as 'ALL' | CounterLocation)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Counters</option>
                <option value="NORMAL">Normal Counter</option>
                <option value="AC">AC Counter</option>
              </select>

              <select
                value={salesStatusFilter}
                onChange={e => setSalesStatusFilter(e.target.value as 'ALL' | 'Approved' | 'Pending' | 'Rejected')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
              </select>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSalesViewMode('summary')}
                  className={`flex-1 rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    salesViewMode === 'summary'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Shift Summary
                </button>
                <button
                  type="button"
                  onClick={() => setSalesViewMode('itemized')}
                  className={`flex-1 rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    salesViewMode === 'itemized'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Item-Wise Sold
                </button>
              </div>
            </>
          )}

          {activeReport === 'previous_closing' && (
            <>
              <select
                value={closingLocation}
                onChange={e => setClosingLocation(e.target.value as 'ALL' | StockLocation)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Locations (Godown + Counters)</option>
                <option value="GODOWN">Godown Only</option>
                <option value="NORMAL">Normal Counter Only</option>
                <option value="AC">AC Counter Only</option>
              </select>

              <select
                value={closingCategory}
                onChange={e => setClosingCategory(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Categories</option>
                {closingCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 px-1 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={closingStockedOnly}
                  onChange={e => setClosingStockedOnly(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Stocked Items Only (&gt; 0)</span>
              </label>
            </>
          )}

          {activeReport === 'purchases' && (
            <>
              <select
                value={purchaseSupplier}
                onChange={e => setPurchaseSupplier(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Suppliers</option>
                {allSuppliers.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={purchaseStatusFilter}
                onChange={e => setPurchaseStatusFilter(e.target.value as 'ALL' | 'Approved' | 'Pending' | 'Rejected')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
              </select>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPurchaseViewMode('summary')}
                  className={`flex-1 rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    purchaseViewMode === 'summary'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bill Summary
                </button>
                <button
                  type="button"
                  onClick={() => setPurchaseViewMode('itemized')}
                  className={`flex-1 rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    purchaseViewMode === 'itemized'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Item Lines
                </button>
              </div>
            </>
          )}

          {activeReport === 'godown_transfer' && (
            <>
              <select
                value={transferSourceFilter}
                onChange={e => setTransferSourceFilter(e.target.value as 'ALL' | 'REQUEST' | 'TRANSFER')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">Requests &amp; Direct Transfers</option>
                <option value="REQUEST">Requests from Godown Only</option>
                <option value="TRANSFER">Direct Transfers Only</option>
              </select>

              <select
                value={transferRouteFilter}
                onChange={e =>
                  setTransferRouteFilter(
                    e.target.value as
                      | 'ALL'
                      | 'GODOWN_TO_NORMAL'
                      | 'GODOWN_TO_AC'
                      | 'COUNTER_TO_COUNTER'
                      | 'COUNTER_TO_GODOWN'
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Routes</option>
                <option value="GODOWN_TO_NORMAL">GODOWN → NORMAL</option>
                <option value="GODOWN_TO_AC">GODOWN → AC</option>
                <option value="COUNTER_TO_COUNTER">COUNTER ↔ COUNTER</option>
                <option value="COUNTER_TO_GODOWN">COUNTER → GODOWN</option>
              </select>

              <select
                value={transferStatusFilter}
                onChange={e =>
                  setTransferStatusFilter(
                    e.target.value as 'ALL' | 'Approved' | 'Pending' | 'Rejected' | 'Reversed'
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
                <option value="Reversed">Reversed</option>
              </select>
            </>
          )}

          {activeReport === 'expenses_wages' && (
            <>
              <select
                value={expWageTypeFilter}
                onChange={e => {
                  const next = e.target.value as 'ALL' | 'EXPENSE' | 'WAGE';
                  setExpWageTypeFilter(next);
                  setExpWageCategoryFilter('ALL');
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">Expenses &amp; Wages</option>
                <option value="EXPENSE">Shop Expenses Only</option>
                <option value="WAGE">Staff Wages Only</option>
              </select>

              <select
                value={expWageCategoryFilter}
                onChange={e => setExpWageCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Categories / Staff</option>
                {expWageCategoryOptions.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={expWageStatusFilter}
                onChange={e =>
                  setExpWageStatusFilter(e.target.value as 'ALL' | 'Approved' | 'Pending' | 'Rejected')
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
              </select>
            </>
          )}

          {activeReport === 'room_rent' && (
            <>
              <select
                value={roomNumberFilter}
                onChange={e => setRoomNumberFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Rooms (1–9)</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                  <option key={num} value={String(num)}>
                    Room {num}
                  </option>
                ))}
              </select>

              <select
                value={roomPaymentFilter}
                onChange={e => setRoomPaymentFilter(e.target.value as 'ALL' | 'Cash' | 'UPI' | 'Card')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Payment Modes</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
              </select>

              <select
                value={roomStatusFilter}
                onChange={e =>
                  setRoomStatusFilter(e.target.value as 'ALL' | 'Approved' | 'Pending' | 'Rejected')
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* =================================================== */}
      {/* TAB 1: DAILY SALES REPORT                           */}
      {/* =================================================== */}
      {activeReport === 'daily_sales' && (
        <div className="space-y-4">
          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {salesViewMode === 'summary' ? 'Shift Reports' : 'Sold Item Rows'}
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {salesViewMode === 'summary' ? dailySalesKpis.shiftCount : dailySalesItemizedRows.length}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {fromDate} · {toDate}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Bottles Sold
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {salesViewMode === 'summary' ? dailySalesKpis.totalBottles : dailySalesKpis.itemSoldBottles} btls
              </div>
              <span className="text-[10px] text-slate-400">Across filtered shifts</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Gross Liquor Sales
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatCurrency(
                  salesViewMode === 'summary' ? dailySalesKpis.grossSales : dailySalesKpis.itemSoldValue
                )}
              </div>
              {salesViewMode === 'summary' && dailySalesKpis.roomSynced > 0 && (
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                  +Room synced: {formatCurrency(dailySalesKpis.roomSynced)}
                </span>
              )}
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Total Collected
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(dailySalesKpis.totalCollected)}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                Cash {formatCurrency(dailySalesKpis.totalCash)} · UPI {formatCurrency(dailySalesKpis.totalUpi)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              {salesViewMode === 'summary' ? (
                <table className="print-table w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Counter</th>
                      <th className="py-2.5 px-3">Cashier / Helper</th>
                      <th className="py-2.5 px-3 text-right">Sold</th>
                      <th className="py-2.5 px-3 text-right">Liquor Sales</th>
                      <th className="py-2.5 px-3 text-right">Room Sync</th>
                      <th className="py-2.5 px-3 text-right">Exp/Wages</th>
                      <th className="py-2.5 px-3 text-right">AC Chg</th>
                      <th className="py-2.5 px-3 text-right">Cash</th>
                      <th className="py-2.5 px-3 text-right">UPI/Card</th>
                      <th className="py-2.5 px-3 text-right">Collected</th>
                      <th className="py-2.5 px-3 text-right">Diff</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dailySalesSummaryRows.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-10 text-center text-slate-400">
                          No daily sales reports match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      dailySalesSummaryRows.map(({ report, rec, upiCard }) => (
                        <tr key={report.reportId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {report.date}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {report.counter === 'NORMAL' ? 'Normal' : 'AC'}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">{report.reportId}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            {report.cashierName || '—'} · {report.helperName || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">
                            {report.totalSoldQty}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(report.totalSalesValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                            {rec.roomRentTotal > 0 ? `+${formatCurrency(rec.roomRentTotal)}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                            {rec.shopOutflowsCredited > 0 ? `-${formatCurrency(rec.shopOutflowsCredited)}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-purple-700 dark:text-purple-300">
                            {rec.acCharges > 0 ? formatCurrency(rec.acCharges) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatCurrency(report.cashAmount || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatCurrency(upiCard)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(rec.collectedTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold">
                            {Math.abs(rec.staffDifference) <= 0.009 ? (
                              <span className="text-emerald-600">0.00</span>
                            ) : (
                              <span className={rec.staffDifference < 0 ? 'text-red-600' : 'text-blue-600'}>
                                {rec.staffDifference > 0 ? '+' : ''}
                                {formatCurrency(rec.staffDifference)}
                              </span>
                            )}
                          </td>
                          <td className={`py-2.5 px-3 font-bold ${statusTextColor(report.status)}`}>
                            {report.status}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {dailySalesSummaryRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <td colSpan={3} className="py-2.5 px-3 uppercase text-[10px]">
                          Total ({dailySalesKpis.shiftCount} shifts)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{dailySalesKpis.totalBottles}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.grossSales)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.roomSynced)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.expCredited)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.totalAcCharges)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.totalCash)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.totalUpi)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.totalCollected)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {dailySalesKpis.totalDiff > 0 ? '+' : ''}
                          {formatCurrency(dailySalesKpis.totalDiff)}
                        </td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              ) : (
                <table className="print-table w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Counter</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Open</th>
                      <th className="py-2.5 px-3 text-right">In</th>
                      <th className="py-2.5 px-3 text-right">Out</th>
                      <th className="py-2.5 px-3 text-right">Close</th>
                      <th className="py-2.5 px-3 text-right">Sold</th>
                      <th className="py-2.5 px-3 text-right">MRP</th>
                      <th className="py-2.5 px-3 text-right">Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dailySalesItemizedRows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-slate-400">
                          No sold item lines match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      dailySalesItemizedRows.map((row, idx) => (
                        <tr key={`${row.reportId}-${row.productId}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3 font-mono font-semibold whitespace-nowrap">{row.date}</td>
                          <td className="py-2 px-3 font-semibold">{row.counter}</td>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">{row.productName}</td>
                          <td className="py-2 px-3 text-slate-500">{row.category}</td>
                          <td className="py-2 px-3 text-right font-mono">{row.opening}</td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-600">{row.inQty}</td>
                          <td className="py-2 px-3 text-right font-mono text-red-600">{row.outQty}</td>
                          <td className="py-2 px-3 text-right font-mono">{row.closing}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                            {row.sold}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{formatCurrency(row.price)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(row.value)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {dailySalesItemizedRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <td colSpan={8} className="py-2.5 px-3 text-right uppercase text-[10px]">
                          Total Sold:
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{dailySalesKpis.itemSoldBottles}</td>
                        <td className="py-2.5 px-3" />
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(dailySalesKpis.itemSoldValue)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 2: PREVIOUS DAY CLOSING REPORT                  */}
      {/* =================================================== */}
      {activeReport === 'previous_closing' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div>
              Closing snapshot as of <strong className="font-mono text-slate-900 dark:text-white">{closingDate}</strong>
              {' · '}
              <span>
                Normal Counter:{' '}
                {previousClosingComputed.normalShift
                  ? `Shift ${previousClosingComputed.normalShift.reportId} (${previousClosingComputed.normalShift.cashierName || 'Staff'})`
                  : 'Reconstructed from live stock & ledger'}
              </span>
              {' · '}
              <span>
                AC Counter:{' '}
                {previousClosingComputed.acShift
                  ? `Shift ${previousClosingComputed.acShift.reportId} (${previousClosingComputed.acShift.cashierName || 'Staff'})`
                  : 'Reconstructed from live stock & ledger'}
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500">
              {previousClosingComputed.rows.length} products
            </span>
          </div>

          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Godown Closing ({closingDate})
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {previousClosingComputed.totals.godown} btls
              </div>
              <span className="text-[10px] text-slate-400">Warehouse EOD balance</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Normal Closing ({closingDate})
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-amber-700 dark:text-amber-400 mt-0.5">
                {previousClosingComputed.totals.normal} btls
              </div>
              <span className="text-[10px] text-slate-400">
                {previousClosingComputed.normalShift ? 'From approved shift report' : 'Ledger EOD balance'}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                AC Closing ({closingDate})
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-purple-700 dark:text-purple-400 mt-0.5">
                {previousClosingComputed.totals.ac} btls
              </div>
              <span className="text-[10px] text-slate-400">
                {previousClosingComputed.acShift ? 'From approved shift report' : 'Ledger EOD balance'}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Selected Closing Valuation
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatCurrency(previousClosingComputed.totals.value)}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {previousClosingComputed.totals.scoped} btls at selling MRP
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              <table className="print-table w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Category</th>
                    {(closingLocation === 'ALL' || closingLocation === 'GODOWN') && (
                      <th className="py-2.5 px-3 text-right">Godown</th>
                    )}
                    {(closingLocation === 'ALL' || closingLocation === 'NORMAL') && (
                      <th className="py-2.5 px-3 text-right">Normal</th>
                    )}
                    {(closingLocation === 'ALL' || closingLocation === 'AC') && (
                      <th className="py-2.5 px-3 text-right">AC</th>
                    )}
                    <th className="py-2.5 px-3 text-right">Total Closing</th>
                    <th className="py-2.5 px-3 text-right">Cases</th>
                    <th className="py-2.5 px-3 text-right">MRP (₹)</th>
                    <th className="py-2.5 px-3 text-right">Stock Value (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {previousClosingComputed.rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        No products match your closing stock filters for {closingDate}.
                      </td>
                    </tr>
                  ) : (
                    previousClosingComputed.rows.map((row, idx) => (
                      <tr key={row.productId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{row.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {row.sizeML}ml · {row.casePack}/case
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-500">{row.category}</td>
                        {(closingLocation === 'ALL' || closingLocation === 'GODOWN') && (
                          <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {row.godownClosing}
                          </td>
                        )}
                        {(closingLocation === 'ALL' || closingLocation === 'NORMAL') && (
                          <td className="py-2 px-3 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {row.normalClosing}
                          </td>
                        )}
                        {(closingLocation === 'ALL' || closingLocation === 'AC') && (
                          <td className="py-2 px-3 text-right font-mono font-semibold text-purple-700 dark:text-purple-400">
                            {row.acClosing}
                          </td>
                        )}
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {row.scopedClosing}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-500">
                          {formatCasesBottles(row.scopedClosing, row.casePack)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{formatCurrency(row.price)}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.stockValue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {previousClosingComputed.rows.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                      <td colSpan={3} className="py-2.5 px-3 uppercase text-[10px]">
                        Closing Totals ({previousClosingComputed.rows.length} items)
                      </td>
                      {(closingLocation === 'ALL' || closingLocation === 'GODOWN') && (
                        <td className="py-2.5 px-3 text-right font-mono">
                          {previousClosingComputed.totals.godown}
                        </td>
                      )}
                      {(closingLocation === 'ALL' || closingLocation === 'NORMAL') && (
                        <td className="py-2.5 px-3 text-right font-mono">
                          {previousClosingComputed.totals.normal}
                        </td>
                      )}
                      {(closingLocation === 'ALL' || closingLocation === 'AC') && (
                        <td className="py-2.5 px-3 text-right font-mono">
                          {previousClosingComputed.totals.ac}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-right font-mono">
                        {previousClosingComputed.totals.scoped}
                      </td>
                      <td className="py-2.5 px-3" />
                      <td className="py-2.5 px-3" />
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatCurrency(previousClosingComputed.totals.value)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 3: PURCHASE REPORT                              */}
      {/* =================================================== */}
      {activeReport === 'purchases' && (
        <div className="space-y-4">
          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Purchase Bills
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {purchaseKpis.totalBills} bills
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {fromDate} · {toDate}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Bottles Purchased
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-blue-600 dark:text-blue-400 mt-0.5">
                {purchaseViewMode === 'summary' ? purchaseKpis.totalBottles : purchaseKpis.itemBottles} btls
              </div>
              <span className="text-[10px] text-slate-400">Godown inward stock</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Gross Amount
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(purchaseKpis.grossTotal)}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                SED {formatCurrency(purchaseKpis.sedTotal)} · TCS {formatCurrency(purchaseKpis.tcsTotal)}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Net Payable Spend
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatCurrency(
                  purchaseViewMode === 'summary' ? purchaseKpis.netTotal : purchaseKpis.itemNet
                )}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                Disc: {formatCurrency(purchaseKpis.discountTotal)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              {purchaseViewMode === 'summary' ? (
                <table className="print-table w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Bill Date</th>
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3">Invoice / Permit</th>
                      <th className="py-2.5 px-3 text-right">Bottles</th>
                      <th className="py-2.5 px-3 text-right">Gross (₹)</th>
                      <th className="py-2.5 px-3 text-right">SED (₹)</th>
                      <th className="py-2.5 px-3 text-right">Disc (₹)</th>
                      <th className="py-2.5 px-3 text-right">TCS (₹)</th>
                      <th className="py-2.5 px-3 text-right">Net Total (₹)</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPurchases.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-slate-400">
                          No purchase bills match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredPurchases.map(p => (
                        <tr key={p.batchId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                            <div>{p.billDate || p.date}</div>
                            {p.date !== p.billDate && (
                              <div className="text-[10px] text-slate-400">Rec: {p.date}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                            {p.supplier}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{p.invoiceNo}</div>
                            <div className="text-[10px] text-slate-400">
                              Permit: {p.permitNumber || '—'} · {p.batchId}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                            {p.totalQty}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(p.grossTotal)}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                            {formatCurrency(p.sedTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                            {formatCurrency(p.discountTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                            {formatCurrency(p.tcsTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(p.netTotal)}
                          </td>
                          <td className={`py-2.5 px-3 font-bold ${statusTextColor(p.status)}`}>
                            {p.status}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">
                            {p.createdBy}
                            {p.reviewedBy ? ` · ${p.reviewedBy}` : ''}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredPurchases.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <td colSpan={3} className="py-2.5 px-3 uppercase text-[10px]">
                          Total ({purchaseKpis.totalBills} bills)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{purchaseKpis.totalBottles}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.grossTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.sedTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.discountTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.tcsTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.netTotal)}</td>
                        <td colSpan={2} className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              ) : (
                <table className="print-table w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Bill Date</th>
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3">Invoice #</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Unit Qty</th>
                      <th className="py-2.5 px-3 text-right">Bottles</th>
                      <th className="py-2.5 px-3 text-right">Rate/Btl</th>
                      <th className="py-2.5 px-3 text-right">Gross (₹)</th>
                      <th className="py-2.5 px-3 text-right">Net (₹)</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {purchaseItemizedRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-slate-400">
                          No purchase item lines match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      purchaseItemizedRows.map((row, idx) => (
                        <tr key={`${row.batchId}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3 font-mono font-semibold whitespace-nowrap">{row.billDate}</td>
                          <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">{row.supplier}</td>
                          <td className="py-2 px-3 font-mono">{row.invoiceNo}</td>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">{row.productName}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{row.unitLabel}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                            {row.qtyBottles}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{formatCurrency(row.rate)}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatCurrency(row.grossAmount)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(row.netAmount)}
                          </td>
                          <td className={`py-2 px-3 font-bold ${statusTextColor(row.status)}`}>
                            {row.status}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {purchaseItemizedRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <td colSpan={5} className="py-2.5 px-3 text-right uppercase text-[10px]">
                          Total Items ({purchaseItemizedRows.length} lines):
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{purchaseKpis.itemBottles}</td>
                        <td colSpan={2} className="py-2.5 px-3" />
                        <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(purchaseKpis.itemNet)}</td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 4: GODOWN TRANSFER REPORT                       */}
      {/* =================================================== */}
      {activeReport === 'godown_transfer' && (
        <div className="space-y-4">
          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Total Movements
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {transferKpis.totalCount}
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {fromDate} · {toDate}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Requests from Godown
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-amber-700 dark:text-amber-400 mt-0.5">
                {transferKpis.requestCount}
              </div>
              <span className="text-[10px] text-slate-400">Counter request lines</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Direct Transfers
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-blue-600 dark:text-blue-400 mt-0.5">
                {transferKpis.directCount}
              </div>
              <span className="text-[10px] text-slate-400">Godown &amp; Counter transfers</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Approved Bottles Moved
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {transferKpis.approvedBottles} btls
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                Total requested: {transferKpis.totalBottles} btls
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              <table className="print-table w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type / ID</th>
                    <th className="py-2.5 px-3">Route</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right">Bottles</th>
                    <th className="py-2.5 px-3 text-right">Cases</th>
                    <th className="py-2.5 px-3">Reason / Note</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">By / Reviewed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unifiedGodownMovements.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        No Godown requests or stock transfers match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    unifiedGodownMovements.map(m => (
                      <tr key={`${m.sourceType}-${m.id}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">{m.date}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-white">{m.sourceLabel}</div>
                          <div className="font-mono text-[10px] text-slate-400">{m.id}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {m.routeLabel}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{m.productName}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {m.qtyBottles}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">{m.unitSummary}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-[220px] truncate">
                          {m.note}
                        </td>
                        <td className={`py-2.5 px-3 font-bold ${statusTextColor(m.status)}`}>{m.status}</td>
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                          {m.createdBy} · {m.reviewedBy}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {unifiedGodownMovements.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <td colSpan={4} className="py-2.5 px-3 uppercase text-[10px]">
                          Total ({transferKpis.totalCount} movements · Approved: {transferKpis.approvedBottles} btls)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{transferKpis.totalBottles}</td>
                        <td colSpan={4} className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}

      {/* =================================================== */}
      {/* TAB 5: EXPENSES & WAGES REPORT                      */}
      {/* =================================================== */}
      {activeReport === 'expenses_wages' && (
        <div className="space-y-4">
          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Total Entries
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {expWageKpis.totalEntries}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {expWageKpis.expenseCount} exp · {expWageKpis.wageCount} wages
                {expWageKpis.pendingCount > 0 ? ` · ${expWageKpis.pendingCount} pending` : ''}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Shop Expenses
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-amber-700 dark:text-amber-400 mt-0.5">
                {formatCurrency(expWageKpis.expensesTotal)}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {expWageKpis.expenseCount} expense {expWageKpis.expenseCount === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Staff Wages
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-blue-600 dark:text-blue-400 mt-0.5">
                {formatCurrency(expWageKpis.wagesTotal)}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {expWageKpis.wageCount} wage {expWageKpis.wageCount === 1 ? 'payout' : 'payouts'}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Combined Outflows
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-red-600 dark:text-red-400 mt-0.5">
                {formatCurrency(expWageKpis.combinedTotal)}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                Approved: {formatCurrency(expWageKpis.approvedTotal)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              <table className="print-table w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Category / Employee</th>
                    <th className="py-2.5 px-3">Note / Reason</th>
                    <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">By / Reviewed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredExpensesWages.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No expense or wage entries match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredExpensesWages.map(op => (
                      <tr key={op.operationId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold whitespace-nowrap">
                          <div>{op.date}</div>
                          <div className="text-[10px] font-normal text-slate-400">{op.operationId}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-bold">
                          <span
                            className={
                              op.type === 'EXPENSE'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }
                          >
                            {op.type === 'EXPENSE' ? 'Expense' : 'Wage'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          {op.name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-[260px]">
                          <div className="truncate">{op.reason || '—'}</div>
                          {op.reviewRemark && (
                            <div className="text-[10px] text-slate-400 truncate">
                              Remark: {op.reviewRemark}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatCurrency(op.amount)}
                        </td>
                        <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${statusTextColor(op.status)}`}>
                          {op.status}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                          {op.createdBy || '—'}
                          {op.reviewedBy ? ` · ${op.reviewedBy}` : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {filteredExpensesWages.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                      <td colSpan={4} className="py-2.5 px-3 uppercase text-[10px]">
                        Total ({expWageKpis.totalEntries} entries · Exp: {formatCurrency(expWageKpis.expensesTotal)} · Wages: {formatCurrency(expWageKpis.wagesTotal)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatCurrency(expWageKpis.combinedTotal)}
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-[10px] font-mono tabular-nums text-slate-500">
                        Approved: {formatCurrency(expWageKpis.approvedTotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 6: ROOM RENT REPORT                             */}
      {/* =================================================== */}
      {activeReport === 'room_rent' && (
        <div className="space-y-4">
          <div className="print-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Room Entries
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {roomRentKpis.totalEntries}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {roomRentKpis.distinctRoomsCount} distinct {roomRentKpis.distinctRoomsCount === 1 ? 'room' : 'rooms'}
                {roomRentKpis.pendingCount > 0 ? ` · ${roomRentKpis.pendingCount} pending` : ''}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Cash Collected
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
                {formatCurrency(roomRentKpis.cashTotal)}
              </div>
              <span className="text-[10px] text-slate-400">Counter cash drawer</span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                UPI / Card Collected
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-blue-600 dark:text-blue-400 mt-0.5">
                {formatCurrency(roomRentKpis.upiCardTotal)}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                UPI: {formatCurrency(roomRentKpis.upiTotal)} · Card: {formatCurrency(roomRentKpis.cardTotal)}
              </span>
            </div>

            <div className="print-card rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Total Room Rent
              </span>
              <div className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatCurrency(roomRentKpis.totalAmount)}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                Approved: {formatCurrency(roomRentKpis.approvedTotal)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="print-table-wrap overflow-x-auto max-h-[540px]">
              <table className="print-table w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Room #</th>
                    <th className="py-2.5 px-3">Guest / Description</th>
                    <th className="py-2.5 px-3">Payment Mode</th>
                    <th className="py-2.5 px-3 text-right">Rent Amount (₹)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">By / Reviewed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRoomRent.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No room rent entries match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRoomRent.map(op => (
                      <tr key={op.operationId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold whitespace-nowrap">
                          <div>{op.date}</div>
                          <div className="text-[10px] font-normal text-slate-400">{op.operationId}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {op.roomNo ? `Room ${op.roomNo}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          {op.name}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {op.payment || 'Cash'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(op.amount)}
                        </td>
                        <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${statusTextColor(op.status)}`}>
                          {op.status}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                          {op.createdBy || '—'}
                          {op.reviewedBy ? ` · ${op.reviewedBy}` : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {filteredRoomRent.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                      <td colSpan={4} className="py-2.5 px-3 uppercase text-[10px]">
                        Total ({roomRentKpis.totalEntries} entries · Cash: {formatCurrency(roomRentKpis.cashTotal)} · UPI/Card: {formatCurrency(roomRentKpis.upiCardTotal)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatCurrency(roomRentKpis.totalAmount)}
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-[10px] font-mono tabular-nums text-slate-500">
                        Approved: {formatCurrency(roomRentKpis.approvedTotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
