import { jsPDF } from 'jspdf';
import { CounterLocation, DailyOperation, DailySalesReport } from '../types';
import { sortProductsCategoryWise } from '../data/initialData';
import {
  computeShiftReconciliation,
  getNormalCashBreakdownForDate,
  getReportReconciliation,
} from './reconciliation';

export interface ShareableSalesLine {
  productId: string;
  name: string;
  category: string;
  sizeML?: number;
  sold: number;
  rate: number;
  value: number;
}

export interface ShareableSalesReport {
  isDraft: boolean;
  reportId: string;
  status: string;
  counter: CounterLocation;
  counterLabel: string;
  date: string;
  submittedAt?: string;
  generatedAt: string;
  soldLines: ShareableSalesLine[];
  totalSoldQty: number;
  totalSalesValue: number;
  roomRentTotal: number;
  roomRentCash: number;
  roomRentUpi: number;
  expensesTotal: number;
  wagesTotal: number;
  shopOutflowsTotal: number;
  shopOutflowsCredited: number;
  acCharges: number;
  expectedDrawerTotal: number;
  cashAmount: number;
  upiAmount: number;
  cardAmount: number;
  collectedTotal: number;
  staffDifference: number;
  paymentExplanation: string;
  cashierName: string;
  helperName: string;
}

export const formatRupee = (val: number): string =>
  '₹' +
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCompactRupee = (val: number): string => {
  const num = Number(val || 0);
  const isWhole = Math.abs(num - Math.round(num)) < 0.005;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
};

const formatGeneratedTimestamp = (): string => {
  try {
    return (
      new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return new Date().toLocaleString('en-IN');
  }
};

export const getDifferenceSummary = (diff: number): {
  label: string;
  tone: 'neutral' | 'positive' | 'negative';
  formatted: string;
} => {
  const rounded = Math.round((Number(diff) || 0) * 100) / 100;
  if (Math.abs(rounded) < 0.01) {
    return { label: 'Matched', tone: 'positive', formatted: formatRupee(0) };
  }
  if (rounded > 0) {
    return { label: 'Excess', tone: 'positive', formatted: '+' + formatRupee(rounded) };
  }
  return { label: 'Short', tone: 'negative', formatted: '-' + formatRupee(Math.abs(rounded)) };
};

export const getShareFileBaseName = (report: ShareableSalesReport): string => {
  const counterSlug = report.counter.toLowerCase();
  const draftPrefix = report.isDraft ? 'draft-' : '';
  return `mm-residency-${counterSlug}-${draftPrefix}${report.date}`;
};

export const buildShareableFromReport = (
  report: DailySalesReport,
  operations: DailyOperation[]
): ShareableSalesReport => {
  const rec = getReportReconciliation(report, operations);
  const expBreakdown =
    report.counter === 'NORMAL'
      ? getNormalCashBreakdownForDate(operations, report.date)
      : { expensesTotal: 0, wagesTotal: 0, combinedTotal: 0 };
  const soldLines = sortProductsCategoryWise(
    report.lines
      .filter((l) => l.sold > 0)
      .map((l) => ({
        productId: l.productId,
        name: l.name || l.productId,
        category: l.category || 'Others',
        sizeML: l.sizeML,
        sold: l.sold,
        rate: Number(l.price) || 0,
        value: Number(l.value) || 0,
      }))
  );

  return {
    isDraft: false,
    reportId: report.reportId,
    status: report.status,
    counter: report.counter,
    counterLabel: report.counter === 'NORMAL' ? 'Normal Counter' : 'AC Counter',
    date: report.date,
    submittedAt: report.submittedAt,
    generatedAt: formatGeneratedTimestamp(),
    soldLines,
    totalSoldQty: Number(report.totalSoldQty) || 0,
    totalSalesValue: Number(report.totalSalesValue) || 0,
    roomRentTotal: rec.roomRentTotal,
    roomRentCash: rec.roomRentCash,
    roomRentUpi: rec.roomRentUpi,
    expensesTotal: expBreakdown.expensesTotal,
    wagesTotal: expBreakdown.wagesTotal,
    shopOutflowsTotal: rec.shopOutflowsTotal,
    shopOutflowsCredited: rec.shopOutflowsCredited,
    acCharges: rec.acCharges,
    expectedDrawerTotal: rec.expectedDrawerTotal,
    cashAmount: Number(report.cashAmount) || 0,
    upiAmount: Number(report.upiAmount) || 0,
    cardAmount: Number(report.cardAmount) || 0,
    collectedTotal: rec.collectedTotal,
    staffDifference: rec.staffDifference,
    paymentExplanation: (report.paymentExplanation || '').trim(),
    cashierName: (report.cashierName || '').trim() || '—',
    helperName: (report.helperName || '').trim() || '—',
  };
};

export interface DraftShareInput {
  counter: CounterLocation;
  date: string;
  lines: {
    productId: string;
    name?: string;
    category?: string;
    sizeML?: number;
    sold: number;
    price: number;
    value: number;
    isInvalid?: boolean;
  }[];
  totalSoldQty: number;
  totalSalesValue: number;
  cashAmount: number;
  upiAmount: number;
  acCharges: number;
  cashierName: string;
  helperName: string;
  paymentExplanation: string;
  operations: DailyOperation[];
}

export const buildShareableFromDraft = (input: DraftShareInput): ShareableSalesReport => {
  const rec = computeShiftReconciliation({
    counter: input.counter,
    date: input.date,
    grossSalesValue: input.totalSalesValue,
    cashAmount: input.cashAmount,
    upiAmount: input.upiAmount,
    cardAmount: 0,
    acCharges: input.counter === 'AC' ? input.acCharges : 0,
    operations: input.operations,
  });
  const expBreakdown =
    input.counter === 'NORMAL'
      ? getNormalCashBreakdownForDate(input.operations, input.date)
      : { expensesTotal: 0, wagesTotal: 0, combinedTotal: 0 };

  const soldLines = sortProductsCategoryWise(
    input.lines
      .filter((l) => !l.isInvalid && l.sold > 0)
      .map((l) => ({
        productId: l.productId,
        name: l.name || l.productId,
        category: l.category || 'Others',
        sizeML: l.sizeML,
        sold: l.sold,
        rate: Number(l.price) || 0,
        value: Number(l.value) || 0,
      }))
  );

  return {
    isDraft: true,
    reportId: 'DRAFT',
    status: 'Draft',
    counter: input.counter,
    counterLabel: input.counter === 'NORMAL' ? 'Normal Counter' : 'AC Counter',
    date: input.date,
    generatedAt: formatGeneratedTimestamp(),
    soldLines,
    totalSoldQty: Number(input.totalSoldQty) || 0,
    totalSalesValue: Number(input.totalSalesValue) || 0,
    roomRentTotal: rec.roomRentTotal,
    roomRentCash: rec.roomRentCash,
    roomRentUpi: rec.roomRentUpi,
    expensesTotal: expBreakdown.expensesTotal,
    wagesTotal: expBreakdown.wagesTotal,
    shopOutflowsTotal: rec.shopOutflowsTotal,
    shopOutflowsCredited: rec.shopOutflowsCredited,
    acCharges: rec.acCharges,
    expectedDrawerTotal: rec.expectedDrawerTotal,
    cashAmount: Number(input.cashAmount) || 0,
    upiAmount: Number(input.upiAmount) || 0,
    cardAmount: 0,
    collectedTotal: rec.collectedTotal,
    staffDifference: rec.staffDifference,
    paymentExplanation: (input.paymentExplanation || '').trim(),
    cashierName: (input.cashierName || '').trim() || '—',
    helperName: (input.helperName || '').trim() || '—',
  };
};

const padRight = (text: string, width: number): string => {
  const clean = text.length > width ? text.slice(0, width - 1) + '…' : text;
  return clean + ' '.repeat(Math.max(0, width - clean.length));
};

const padLeft = (text: string, width: number): string => {
  const clean = text.length > width ? text.slice(text.length - width) : text;
  return ' '.repeat(Math.max(0, width - clean.length)) + clean;
};

/**
 * Formats an aligned monospace WhatsApp message using triple-backtick blocks
 * so columns stay straight on both mobile WhatsApp and desktop.
 */
export const formatWhatsAppTableText = (report: ShareableSalesReport): string => {
  const title = report.isDraft
    ? '*MM Residency – Draft Daily Sales*'
    : '*MM Residency – Daily Sales Report*';
  const idPart = report.isDraft ? 'Status: Draft' : `ID: ${report.reportId} | Status: ${report.status}`;

  const lines: string[] = [
    title,
    `${report.counterLabel} | Date: ${report.date}`,
    idPart,
    '',
  ];

  // Compact monospace table (32 chars wide for mobile WhatsApp fit)
  const itemW = 19;
  const qtyW = 4;
  const amtW = 9;
  const rule = '-'.repeat(itemW + qtyW + amtW);

  lines.push('*Sold Items* (Amounts in ₹)');
  if (report.soldLines.length > 0) {
    const tableRows: string[] = [
      padRight('Item', itemW) + padLeft('Qty', qtyW) + padLeft('Amt', amtW),
      rule,
    ];
    report.soldLines.forEach((l) => {
      const sizeTag = l.sizeML ? ` ${l.sizeML}` : '';
      const shortLabel = `${l.name}${sizeTag}`.trim();
      tableRows.push(
        padRight(shortLabel, itemW) +
          padLeft(String(l.sold), qtyW) +
          padLeft(formatCompactRupee(l.value), amtW)
      );
    });
    tableRows.push(rule);
    tableRows.push(
      padRight('TOTAL', itemW) +
        padLeft(String(report.totalSoldQty), qtyW) +
        padLeft(formatCompactRupee(report.totalSalesValue), amtW)
    );
    lines.push('```' + tableRows.join('\n') + '```');
  } else {
    lines.push('_No sold items recorded yet._');
  }

  lines.push('');
  lines.push('*Summary & Reconciliation*');
  const sumRows: string[] = [];
  sumRows.push(padRight('Sales Value', 20) + padLeft(formatCompactRupee(report.totalSalesValue), 12));
  if (report.counter === 'NORMAL' && report.roomRentTotal > 0) {
    sumRows.push(padRight('+ Room Rent', 20) + padLeft('+' + formatCompactRupee(report.roomRentTotal), 12));
  }
  if (report.counter === 'AC' && report.acCharges > 0) {
    sumRows.push(padRight('+ AC Charges', 20) + padLeft('+' + formatCompactRupee(report.acCharges), 12));
  }
  if (report.counter === 'NORMAL' && report.shopOutflowsCredited > 0) {
    sumRows.push(padRight('- Exp & Wages', 20) + padLeft('-' + formatCompactRupee(report.shopOutflowsCredited), 12));
  }
  sumRows.push('-'.repeat(32));
  sumRows.push(padRight('Expected Drawer', 20) + padLeft(formatCompactRupee(report.expectedDrawerTotal), 12));
  sumRows.push(padRight('Cash Received', 20) + padLeft(formatCompactRupee(report.cashAmount), 12));
  sumRows.push(padRight('UPI / Card', 20) + padLeft(formatCompactRupee(report.upiAmount + report.cardAmount), 12));
  sumRows.push(padRight('Total Received', 20) + padLeft(formatCompactRupee(report.collectedTotal), 12));

  const diffMeta = getDifferenceSummary(report.staffDifference);
  const diffDisplay =
    Math.abs(report.staffDifference) < 0.01
      ? '0 (OK)'
      : (report.staffDifference > 0 ? '+' : '-') + formatCompactRupee(Math.abs(report.staffDifference));
  sumRows.push(padRight(`Diff (${diffMeta.label})`, 20) + padLeft(diffDisplay, 12));
  lines.push('```' + sumRows.join('\n') + '```');

  if (report.counter === 'NORMAL' && report.roomRentTotal > 0) {
    lines.push(
      `Room Rent Split: Cash ${formatRupee(report.roomRentCash)} | UPI/Card ${formatRupee(report.roomRentUpi)}`
    );
  }
  if (report.counter === 'NORMAL' && (report.expensesTotal > 0 || report.wagesTotal > 0)) {
    lines.push(
      `Outflows Split: Expenses ${formatRupee(report.expensesTotal)} | Wages ${formatRupee(report.wagesTotal)}`
    );
  }
  if (report.paymentExplanation && Math.abs(report.staffDifference) > 0.009) {
    lines.push(`Note: ${report.paymentExplanation}`);
  }
  lines.push(`Cashier: ${report.cashierName} | Helper: ${report.helperName}`);

  return lines.join('\n');
};

// =====================================================================
// HIGH-DPI CANVAS RENDERER (PNG & PAGINATED A4 PDF)
// Renders directly via Canvas 2D so ₹ Unicode glyph renders sharply
// and avoids Tailwind v4 oklch() issues with DOM screenshot libraries.
// =====================================================================

const PAGE_W = 794; // A4 width in logical px (96 DPI)
const PAGE_H = 1123; // A4 height in logical px (96 DPI)
const MARGIN_X = 28;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 738px
const CANVAS_SCALE = 2.5; // High-DPI crispness (1985px wide)

const FONT_SANS = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const waitForFonts = async () => {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Fallback to loaded/system fonts
  }
};

const wrapTextLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const clean = (text || '').trim();
  if (!clean) return ['—'];
  const words = clean.split(/\s+/);
  const result: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) result.push(line);
      if (ctx.measureText(word).width <= maxWidth) {
        line = word;
      } else {
        // Hard-break overly long single token
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) result.push(chunk);
            chunk = ch;
          }
        }
        line = chunk;
      }
    }
  }
  if (line) result.push(line);
  return result;
};

interface TableCol {
  label: string;
  x: number;
  width: number;
  align: 'left' | 'right' | 'center';
}

const getTableCols = (): TableCol[] => {
  const wIdx = 42;
  const wSize = 76;
  const wQty = 62;
  const wRate = 90;
  const wAmt = 112;
  const wProd = CONTENT_W - (wIdx + wSize + wQty + wRate + wAmt); // 356
  let x = MARGIN_X;
  const cols: TableCol[] = [];
  const push = (label: string, width: number, align: 'left' | 'right' | 'center') => {
    cols.push({ label, x, width, align });
    x += width;
  };
  push('#', wIdx, 'center');
  push('Product', wProd, 'left');
  push('Size', wSize, 'center');
  push('Qty', wQty, 'right');
  push('Rate', wRate, 'right');
  push('Amount', wAmt, 'right');
  return cols;
};

const drawFullHeader = (ctx: CanvasRenderingContext2D, report: ShareableSalesReport): number => {
  const headerH = 92;
  ctx.fillStyle = '#0E2540';
  ctx.fillRect(0, 0, PAGE_W, headerH);

  // Gold bottom accent rule
  ctx.fillStyle = '#F0C96A';
  ctx.fillRect(0, headerH - 4, PAGE_W, 4);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_SANS}`;
  ctx.fillStyle = '#F0C96A';
  ctx.fillText('MM Residency', MARGIN_X, 18);

  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    report.isDraft ? 'Draft Daily Sales Report' : 'Daily Sales Report',
    MARGIN_X,
    47
  );

  ctx.textAlign = 'right';
  ctx.font = `600 11.5px ${FONT_SANS}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(report.counterLabel, PAGE_W - MARGIN_X, 24);

  ctx.font = `500 11.5px ${FONT_MONO}`;
  ctx.fillStyle = '#CBD5E1';
  const rightMeta = report.isDraft
    ? `Date: ${report.date}  ·  Draft`
    : `Date: ${report.date}  ·  ${report.reportId}  ·  ${report.status}`;
  ctx.fillText(rightMeta, PAGE_W - MARGIN_X, 49);

  return headerH;
};

const drawCompactHeader = (ctx: CanvasRenderingContext2D, report: ShareableSalesReport): number => {
  const headerH = 48;
  ctx.fillStyle = '#0E2540';
  ctx.fillRect(0, 0, PAGE_W, headerH);
  ctx.fillStyle = '#F0C96A';
  ctx.fillRect(0, headerH - 3, PAGE_W, 3);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 13px ${FONT_SANS}`;
  ctx.fillStyle = '#F0C96A';
  ctx.fillText('MM Residency', MARGIN_X, 23);

  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    `  ·  ${report.isDraft ? 'Draft Daily Sales' : 'Daily Sales Report'} (Continued)`,
    MARGIN_X + ctx.measureText('MM Residency').width,
    23
  );

  ctx.textAlign = 'right';
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(`${report.counterLabel}  ·  ${report.date}`, PAGE_W - MARGIN_X, 23);
  return headerH;
};

const drawSummaryStrip = (
  ctx: CanvasRenderingContext2D,
  report: ShareableSalesReport,
  y: number
): number => {
  const boxH = 58;
  const colW = CONTENT_W / 4;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, boxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, boxH - 1);

  const items = [
    { label: 'Bottles Sold', value: String(report.totalSoldQty), accent: '#0F172A' },
    { label: 'Sales Value', value: formatRupee(report.totalSalesValue), accent: '#0E2540' },
    { label: 'Expected Drawer', value: formatRupee(report.expectedDrawerTotal), accent: '#0E2540' },
    { label: 'Total Collected', value: formatRupee(report.collectedTotal), accent: '#15803D' },
  ];

  items.forEach((item, idx) => {
    const cx = MARGIN_X + idx * colW;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(cx + 0.5, y + 10);
      ctx.lineTo(cx + 0.5, y + boxH - 10);
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 10px ${FONT_SANS}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(item.label, cx + 14, y + 12);

    ctx.font = `700 14.5px ${FONT_MONO}`;
    ctx.fillStyle = item.accent;
    ctx.fillText(item.value, cx + 14, y + 30);
  });

  return y + boxH;
};

const drawSectionTitle = (
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string | undefined,
  y: number
): number => {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 12.5px ${FONT_SANS}`;
  ctx.fillStyle = '#0E2540';
  ctx.fillText(title, MARGIN_X, y);
  if (subtitle) {
    ctx.textAlign = 'right';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(subtitle, PAGE_W - MARGIN_X, y + 1);
  }
  return y + 22;
};

const drawTableHeader = (
  ctx: CanvasRenderingContext2D,
  cols: TableCol[],
  y: number
): number => {
  const h = 30;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, h);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, h - 1);

  ctx.textBaseline = 'middle';
  ctx.font = `700 10.5px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';

  cols.forEach((c) => {
    ctx.textAlign = c.align;
    const tx =
      c.align === 'left'
        ? c.x + 10
        : c.align === 'right'
        ? c.x + c.width - 10
        : c.x + c.width / 2;
    ctx.fillText(c.label, tx, y + h / 2 + 0.5);
  });
  return y + h;
};

const measureRowHeight = (
  ctx: CanvasRenderingContext2D,
  line: ShareableSalesLine,
  cols: TableCol[]
): { height: number; nameLines: string[] } => {
  ctx.font = `600 11.5px ${FONT_SANS}`;
  const nameLines = wrapTextLines(ctx, line.name, cols[1].width - 20);
  const textH = nameLines.length * 16;
  return { height: Math.max(28, textH + 12), nameLines };
};

const drawTableRow = (
  ctx: CanvasRenderingContext2D,
  cols: TableCol[],
  index: number,
  line: ShareableSalesLine,
  measured: { height: number; nameLines: string[] },
  y: number
): number => {
  const { height, nameLines } = measured;
  ctx.fillStyle = index % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, height);

  // Subtle horizontal + vertical hairlines
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X + 0.5, y);
  ctx.lineTo(MARGIN_X + 0.5, y + height);
  ctx.moveTo(MARGIN_X + CONTENT_W - 0.5, y);
  ctx.lineTo(MARGIN_X + CONTENT_W - 0.5, y + height);
  ctx.moveTo(MARGIN_X, y + height - 0.5);
  ctx.lineTo(MARGIN_X + CONTENT_W, y + height - 0.5);
  ctx.stroke();

  const midY = y + height / 2;
  ctx.textBaseline = 'middle';

  // #
  ctx.textAlign = 'center';
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(String(index + 1), cols[0].x + cols[0].width / 2, midY);

  // Product (wrapped)
  ctx.textAlign = 'left';
  ctx.font = `600 11.5px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  const startTextY = y + (height - nameLines.length * 16) / 2 + 8;
  nameLines.forEach((nl, li) => {
    ctx.fillText(nl, cols[1].x + 10, startTextY + li * 16);
  });

  // Size
  ctx.textAlign = 'center';
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(line.sizeML ? `${line.sizeML}ml` : '—', cols[2].x + cols[2].width / 2, midY);

  // Qty
  ctx.textAlign = 'right';
  ctx.font = `700 11.5px ${FONT_MONO}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText(String(line.sold), cols[3].x + cols[3].width - 10, midY);

  // Rate
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(formatCompactRupee(line.rate), cols[4].x + cols[4].width - 10, midY);

  // Amount
  ctx.font = `700 11.5px ${FONT_MONO}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText(formatRupee(line.value), cols[5].x + cols[5].width - 10, midY);

  return y + height;
};

const drawEmptyTableNotice = (ctx: CanvasRenderingContext2D, y: number): number => {
  const h = 44;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, h);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, h - 1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 11.5px ${FONT_SANS}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('No items sold yet — showing live drawer summary below.', MARGIN_X + CONTENT_W / 2, y + h / 2);
  return y + h;
};

const drawTotalsRow = (
  ctx: CanvasRenderingContext2D,
  cols: TableCol[],
  report: ShareableSalesReport,
  y: number
): number => {
  const h = 34;
  ctx.fillStyle = '#EEF2F6';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, h);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, h - 1);

  const midY = y + h / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 11.5px ${FONT_SANS}`;
  ctx.fillStyle = '#0E2540';
  ctx.fillText('Total Sold Items', cols[1].x + 10, midY);

  ctx.textAlign = 'right';
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = '#0E2540';
  ctx.fillText(String(report.totalSoldQty), cols[3].x + cols[3].width - 10, midY);
  ctx.fillText(formatRupee(report.totalSalesValue), cols[5].x + cols[5].width - 10, midY);

  return y + h;
};

interface KVRow {
  label: string;
  value: string;
  sub?: string;
  bold?: boolean;
  color?: string;
  dividerBefore?: boolean;
}

const buildReconColumns = (
  report: ShareableSalesReport
): { leftTitle: string; leftRows: KVRow[]; rightTitle: string; rightRows: KVRow[] } => {
  const leftRows: KVRow[] = [
    { label: 'Gross Sales Value', value: formatRupee(report.totalSalesValue) },
  ];
  if (report.counter === 'NORMAL' && report.roomRentTotal > 0) {
    leftRows.push({
      label: 'Plus Synced Room Rent',
      value: '+' + formatRupee(report.roomRentTotal),
      sub: `Cash ${formatRupee(report.roomRentCash)} · UPI/Card ${formatRupee(report.roomRentUpi)}`,
      color: '#15803D',
    });
  }
  if (report.counter === 'AC' && report.acCharges > 0) {
    leftRows.push({
      label: 'Plus AC Charges',
      value: '+' + formatRupee(report.acCharges),
      color: '#0F172A',
    });
  }
  if (report.counter === 'NORMAL' && report.shopOutflowsCredited > 0) {
    leftRows.push({
      label: 'Less Expenses & Wages',
      value: '-' + formatRupee(report.shopOutflowsCredited),
      sub: `Expenses ${formatRupee(report.expensesTotal)} · Wages ${formatRupee(report.wagesTotal)}`,
      color: '#B91C1C',
    });
  }
  leftRows.push({
    label: 'Expected Drawer Total',
    value: formatRupee(report.expectedDrawerTotal),
    bold: true,
    color: '#0E2540',
    dividerBefore: true,
  });

  const diffMeta = getDifferenceSummary(report.staffDifference);
  const rightRows: KVRow[] = [
    { label: 'Cash Received', value: formatRupee(report.cashAmount) },
    { label: 'UPI / Card Received', value: formatRupee(report.upiAmount + report.cardAmount) },
    {
      label: 'Total Collected',
      value: formatRupee(report.collectedTotal),
      bold: true,
      color: '#0E2540',
      dividerBefore: true,
    },
    {
      label: `Difference (${diffMeta.label})`,
      value: diffMeta.formatted,
      sub: report.paymentExplanation && Math.abs(report.staffDifference) > 0.009
        ? report.paymentExplanation
        : undefined,
      bold: true,
      color: diffMeta.tone === 'negative' ? '#B91C1C' : '#15803D',
    },
    {
      label: 'Cashier',
      value: report.cashierName,
      dividerBefore: true,
    },
    {
      label: 'Helper',
      value: report.helperName,
    },
  ];

  return {
    leftTitle: 'Drawer Reconciliation',
    leftRows,
    rightTitle: 'Collected Payments & Staff',
    rightRows,
  };
};

const measureKvBlockHeight = (ctx: CanvasRenderingContext2D, rows: KVRow[], colW: number): number => {
  let h = 32; // card header
  ctx.font = `500 10px ${FONT_SANS}`;
  rows.forEach((r) => {
    if (r.dividerBefore) h += 6;
    h += 22;
    if (r.sub) {
      const subLines = wrapTextLines(ctx, r.sub, colW - 24);
      h += subLines.length * 13 + 2;
    }
  });
  return h + 10;
};

const drawKvColumn = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  blockH: number,
  title: string,
  rows: KVRow[]
) => {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, w, blockH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, blockH - 1);

  // Header band
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x + 1, y + 1, w - 2, 28);
  ctx.beginPath();
  ctx.moveTo(x, y + 29.5);
  ctx.lineTo(x + w, y + 29.5);
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillStyle = '#0E2540';
  ctx.fillText(title, x + 12, y + 15);

  let cy = y + 36;
  rows.forEach((r) => {
    if (r.dividerBefore) {
      ctx.beginPath();
      ctx.moveTo(x + 12, cy);
      ctx.lineTo(x + w - 12, cy);
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();
      cy += 6;
    }
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `${r.bold ? '700' : '500'} 11px ${FONT_SANS}`;
    ctx.fillStyle = r.bold ? '#0F172A' : '#475569';
    ctx.fillText(r.label, x + 12, cy + 2);

    ctx.textAlign = 'right';
    ctx.font = `${r.bold ? '700' : '600'} 11.5px ${FONT_MONO}`;
    ctx.fillStyle = r.color || '#0F172A';
    const valStr = r.value.length > 26 ? r.value.slice(0, 25) + '…' : r.value;
    ctx.fillText(valStr, x + w - 12, cy + 1.5);
    cy += 22;

    if (r.sub) {
      ctx.textAlign = 'left';
      ctx.font = `500 9.8px ${FONT_SANS}`;
      ctx.fillStyle = '#64748B';
      const subLines = wrapTextLines(ctx, r.sub, w - 24);
      subLines.forEach((sl) => {
        ctx.fillText(sl, x + 12, cy);
        cy += 13;
      });
      cy += 2;
    }
  });
};

const drawReconSection = (
  ctx: CanvasRenderingContext2D,
  report: ShareableSalesReport,
  y: number
): number => {
  const { leftTitle, leftRows, rightTitle, rightRows } = buildReconColumns(report);
  const gap = 14;
  const colW = (CONTENT_W - gap) / 2;
  const leftH = measureKvBlockHeight(ctx, leftRows, colW);
  const rightH = measureKvBlockHeight(ctx, rightRows, colW);
  const blockH = Math.max(leftH, rightH);

  drawKvColumn(ctx, MARGIN_X, y, colW, blockH, leftTitle, leftRows);
  drawKvColumn(ctx, MARGIN_X + colW + gap, y, colW, blockH, rightTitle, rightRows);
  return y + blockH;
};

const drawFooter = (
  ctx: CanvasRenderingContext2D,
  report: ShareableSalesReport,
  y: number,
  pageInfo?: string
) => {
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `500 9.8px ${FONT_SANS}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(`Generated ${report.generatedAt}`, MARGIN_X, y + 8);

  ctx.textAlign = 'right';
  ctx.fillText(
    pageInfo || 'MM Residency · Counter Sales Report',
    PAGE_W - MARGIN_X,
    y + 8
  );
};

const createHiDpiCanvas = (logicalW: number, logicalH: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * CANVAS_SCALE);
  canvas.height = Math.round(logicalH * CANVAS_SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering is not available in this browser.');
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, logicalW, logicalH);
  return { canvas, ctx };
};

const measureReconHeight = (ctx: CanvasRenderingContext2D, report: ShareableSalesReport): number => {
  const { leftRows, rightRows } = buildReconColumns(report);
  const colW = (CONTENT_W - 14) / 2;
  return Math.max(measureKvBlockHeight(ctx, leftRows, colW), measureKvBlockHeight(ctx, rightRows, colW));
};

/**
 * Renders the full report as a single seamless high-DPI PNG blob (best for WhatsApp photo sharing).
 */
export const renderSalesReportPngBlob = async (report: ShareableSalesReport): Promise<Blob> => {
  await waitForFonts();
  const cols = getTableCols();

  // Measure pass
  const { ctx: mCtx } = createHiDpiCanvas(PAGE_W, 100);
  const measuredRows = report.soldLines.map((line) => measureRowHeight(mCtx, line, cols));
  const tableRowsH =
    report.soldLines.length > 0
      ? measuredRows.reduce((s, r) => s + r.height, 0) + 34 // + totals row
      : 44; // empty notice
  const reconH = measureReconHeight(mCtx, report);

  const totalH =
    92 + // header
    18 +
    58 + // summary strip
    22 +
    22 + // section title
    30 + // table header
    tableRowsH +
    22 +
    reconH +
    24 +
    36; // footer + bottom pad

  const { canvas, ctx } = createHiDpiCanvas(PAGE_W, totalH);
  let y = drawFullHeader(ctx, report);
  y += 18;
  y = drawSummaryStrip(ctx, report, y);
  y += 22;
  y = drawSectionTitle(
    ctx,
    'Sold Items Breakdown',
    `${report.soldLines.length} item${report.soldLines.length === 1 ? '' : 's'} sold`,
    y
  );
  y = drawTableHeader(ctx, cols, y);

  if (report.soldLines.length > 0) {
    report.soldLines.forEach((line, idx) => {
      y = drawTableRow(ctx, cols, idx, line, measuredRows[idx], y);
    });
    y = drawTotalsRow(ctx, cols, report, y);
  } else {
    y = drawEmptyTableNotice(ctx, y);
  }

  y += 22;
  y = drawReconSection(ctx, report, y);
  y += 20;
  drawFooter(ctx, report, y);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode report image.'));
    }, 'image/png');
  });
};

export const downloadSalesReportPng = async (report: ShareableSalesReport): Promise<string> => {
  const blob = await renderSalesReportPngBlob(report);
  const url = URL.createObjectURL(blob);
  const fileName = `${getShareFileBaseName(report)}.png`;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
};

export const copySalesReportPngToClipboard = async (
  report: ShareableSalesReport
): Promise<'copied' | 'unsupported'> => {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return 'unsupported';
  }
  const blob = await renderSalesReportPngBlob(report);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return 'copied';
  } catch {
    return 'unsupported';
  }
};

/**
 * Generates a paginated A4 portrait PDF with repeating headers and zero mid-row breaks.
 */
export const downloadSalesReportPdf = async (report: ShareableSalesReport): Promise<string> => {
  await waitForFonts();
  const cols = getTableCols();
  const { ctx: mCtx } = createHiDpiCanvas(PAGE_W, 100);
  const measuredRows = report.soldLines.map((line) => measureRowHeight(mCtx, line, cols));
  const reconH = measureReconHeight(mCtx, report);

  const footerTopY = PAGE_H - 42;
  const maxBodyY = footerTopY - 16;

  interface PdfPagePlan {
    isFirst: boolean;
    rowIndices: number[];
    includeTotals: boolean;
    includeRecon: boolean;
  }

  const pages: PdfPagePlan[] = [];
  if (report.soldLines.length === 0) {
    pages.push({ isFirst: true, rowIndices: [], includeTotals: false, includeRecon: true });
  } else {
    let idx = 0;
    let isFirst = true;
    while (idx < report.soldLines.length) {
      let cursor = isFirst ? 92 + 18 + 58 + 22 + 22 + 30 : 48 + 18 + 30;
      const rowIndices: number[] = [];
      while (idx < report.soldLines.length) {
        const rh = measuredRows[idx].height;
        if (rowIndices.length > 0 && cursor + rh > maxBodyY) break;
        cursor += rh;
        rowIndices.push(idx);
        idx++;
      }

      const isLastRows = idx >= report.soldLines.length;
      if (isLastRows) {
        if (cursor + 34 + 20 + reconH <= maxBodyY) {
          pages.push({ isFirst, rowIndices, includeTotals: true, includeRecon: true });
        } else if (cursor + 34 <= maxBodyY) {
          pages.push({ isFirst, rowIndices, includeTotals: true, includeRecon: false });
          pages.push({ isFirst: false, rowIndices: [], includeTotals: false, includeRecon: true });
        } else {
          pages.push({ isFirst, rowIndices, includeTotals: false, includeRecon: false });
          pages.push({ isFirst: false, rowIndices: [], includeTotals: true, includeRecon: true });
        }
      } else {
        pages.push({ isFirst, rowIndices, includeTotals: false, includeRecon: false });
      }
      isFirst = false;
    }
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const totalPages = pages.length;

  pages.forEach((plan, pIdx) => {
    if (pIdx > 0) pdf.addPage('a4', 'portrait');
    const { canvas, ctx } = createHiDpiCanvas(PAGE_W, PAGE_H);
    let y = plan.isFirst ? drawFullHeader(ctx, report) : drawCompactHeader(ctx, report);

    if (plan.isFirst) {
      y += 18;
      y = drawSummaryStrip(ctx, report, y);
      y += 22;
      y = drawSectionTitle(
        ctx,
        'Sold Items Breakdown',
        `${report.soldLines.length} item${report.soldLines.length === 1 ? '' : 's'} sold`,
        y
      );
    } else {
      y += 18;
    }

    if (plan.rowIndices.length > 0) {
      y = drawTableHeader(ctx, cols, y);
      plan.rowIndices.forEach((rIdx) => {
        y = drawTableRow(ctx, cols, rIdx, report.soldLines[rIdx], measuredRows[rIdx], y);
      });
      if (plan.includeTotals) {
        y = drawTotalsRow(ctx, cols, report, y);
      }
    } else if (report.soldLines.length === 0 && plan.isFirst) {
      y = drawTableHeader(ctx, cols, y);
      y = drawEmptyTableNotice(ctx, y);
    } else if (plan.includeTotals) {
      y = drawTableHeader(ctx, cols, y);
      y = drawTotalsRow(ctx, cols, report, y);
    }

    if (plan.includeRecon) {
      y += plan.rowIndices.length > 0 || plan.includeTotals || report.soldLines.length === 0 ? 20 : 4;
      drawReconSection(ctx, report, y);
    }

    drawFooter(ctx, report, footerTopY, `Page ${pIdx + 1} of ${totalPages}`);
    const dataUrl = canvas.toDataURL('image/png');
    pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const fileName = `${getShareFileBaseName(report)}.pdf`;
  pdf.save(fileName);
  return fileName;
};
