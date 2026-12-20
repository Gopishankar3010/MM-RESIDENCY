import { jsPDF } from 'jspdf';

export type ConsolidatedShareScope = 'ALL' | 'NORMAL' | 'AC';

export interface ShareableConsolidatedReport {
  scope: ConsolidatedShareScope;
  title: string;
  date: string;
  generatedAt: string;

  // Normal counter
  normalStatus: string;
  normalCashier: string;
  normalHelper: string;
  normalSalesValue: number;
  normalCash: number;
  normalUpi: number;
  normalTotalReceived: number;
  normalRoomSynced: number;
  normalExpCredited: number;
  normalDiff: number;

  // AC counter
  acStatus: string;
  acCashier: string;
  acHelper: string;
  acSalesValue: number;
  acCharges: number;
  acCash: number;
  acUpi: number;
  acTotalReceived: number;
  acDiff: number;

  // Room rent & Outflows (Admin & Normal)
  roomCount: number;
  roomCash: number;
  roomUpi: number;
  totalRoomRent: number;
  roomRentSeparateInflow: number;
  expenses: { name: string; amount: number }[];
  wages: { name: string; amount: number }[];
  totalExpenses: number;
  totalWages: number;
  totalOutflows: number;
  unabsorbedOutflows: number;

  // Combined totals
  totalSalesValue: number;
  totalSalesCash: number;
  totalSalesUpi: number;
  totalInflows: number;
  netSurplus: number;
}

export const formatConsolRupee = (val: number): string =>
  '₹' +
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCompact = (val: number): string => {
  const num = Number(val || 0);
  const isWhole = Math.abs(num - Math.round(num)) < 0.005;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
};

const padRight = (text: string, width: number): string => {
  const clean = text.length > width ? text.slice(0, width - 1) + '…' : text;
  return clean + ' '.repeat(Math.max(0, width - clean.length));
};

const padLeft = (text: string, width: number): string => {
  const clean = text.length > width ? text.slice(text.length - width) : text;
  return ' '.repeat(Math.max(0, width - clean.length)) + clean;
};

export const getConsolidatedFileBaseName = (data: ShareableConsolidatedReport): string => {
  const slug = data.scope === 'ALL' ? 'consolidated' : data.scope.toLowerCase();
  return `mm-residency-${slug}-closing-${data.date}`;
};

export const formatConsolidatedWhatsAppText = (d: ShareableConsolidatedReport): string => {
  const lines: string[] = [
    `*MM Residency – ${d.title}*`,
    `Shift Date: ${d.date}`,
    '',
  ];

  const rows: string[] = [];
  rows.push(padRight('Particulars', 20) + padLeft('Amt (₹)', 12));
  rows.push('-'.repeat(32));

  if (d.scope !== 'AC') {
    rows.push(padRight('Normal Sales Value', 20) + padLeft(formatCompact(d.normalSalesValue), 12));
    rows.push(padRight('Normal Cash', 20) + padLeft(formatCompact(d.normalCash), 12));
    rows.push(padRight('Normal UPI/Card', 20) + padLeft(formatCompact(d.normalUpi), 12));
    if (d.normalRoomSynced > 0) {
      rows.push(padRight('Room Sync (Normal)', 20) + padLeft('+' + formatCompact(d.normalRoomSynced), 12));
    }
    if (d.normalExpCredited > 0) {
      rows.push(padRight('Exp/Wages (Normal)', 20) + padLeft('-' + formatCompact(d.normalExpCredited), 12));
    }
    rows.push(padRight('Normal Received', 20) + padLeft(formatCompact(d.normalTotalReceived), 12));
    if (Math.abs(d.normalDiff) > 0.009) {
      const sign = d.normalDiff > 0 ? '+' : '-';
      rows.push(padRight('Normal Diff', 20) + padLeft(sign + formatCompact(Math.abs(d.normalDiff)), 12));
    }
    rows.push('-'.repeat(32));
  }

  if (d.scope !== 'NORMAL') {
    rows.push(padRight('AC Sales Value', 20) + padLeft(formatCompact(d.acSalesValue), 12));
    if (d.acCharges > 0) {
      rows.push(padRight('AC Charges', 20) + padLeft('+' + formatCompact(d.acCharges), 12));
    }
    rows.push(padRight('AC Cash', 20) + padLeft(formatCompact(d.acCash), 12));
    rows.push(padRight('AC UPI/Card', 20) + padLeft(formatCompact(d.acUpi), 12));
    rows.push(padRight('AC Received', 20) + padLeft(formatCompact(d.acTotalReceived), 12));
    if (Math.abs(d.acDiff) > 0.009) {
      const sign = d.acDiff > 0 ? '+' : '-';
      rows.push(padRight('AC Diff', 20) + padLeft(sign + formatCompact(Math.abs(d.acDiff)), 12));
    }
    rows.push('-'.repeat(32));
  }

  if (d.scope === 'ALL') {
    rows.push(padRight(`Room Rent (${d.roomCount})`, 20) + padLeft(formatCompact(d.totalRoomRent), 12));
    rows.push(padRight('Expenses Total', 20) + padLeft('-' + formatCompact(d.totalExpenses), 12));
    rows.push(padRight('Wages Total', 20) + padLeft('-' + formatCompact(d.totalWages), 12));
    rows.push('-'.repeat(32));
    rows.push(padRight('Total Inflows', 20) + padLeft(formatCompact(d.totalInflows), 12));
    rows.push(padRight('NET SURPLUS', 20) + padLeft(formatCompact(d.netSurplus), 12));
  }

  lines.push('```' + rows.join('\n') + '```');

  if (d.scope === 'ALL' && d.totalRoomRent > 0) {
    lines.push(
      `Room Rent Split: Cash ${formatConsolRupee(d.roomCash)} | UPI/Card ${formatConsolRupee(d.roomUpi)}`
    );
  }
  if (d.scope !== 'AC') {
    lines.push(`Normal Staff: ${d.normalCashier} / ${d.normalHelper} (${d.normalStatus})`);
  }
  if (d.scope !== 'NORMAL') {
    lines.push(`AC Staff: ${d.acCashier} / ${d.acHelper} (${d.acStatus})`);
  }
  return lines.join('\n');
};

const PAGE_W = 794;
const PAGE_H = 1123;
const MARGIN_X = 28;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const CANVAS_SCALE = 2.5;
const FONT_SANS = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const waitForFonts = async () => {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>(resolve => window.setTimeout(resolve, 1200)),
    ]);
  } catch {
    // ignore
  }
};

const createHiDpiCanvas = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * CANVAS_SCALE);
  canvas.height = Math.round(h * CANVAS_SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering is not available in this browser.');
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  return { canvas, ctx };
};

interface SectionTableRow {
  label: string;
  value: string;
  note?: string;
  bold?: boolean;
  color?: string;
}

const drawTableSection = (
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string | undefined,
  rows: SectionTableRow[],
  y: number
): number => {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.fillStyle = '#0E2540';
  ctx.fillText(title, MARGIN_X, y);
  if (subtitle) {
    ctx.textAlign = 'right';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(subtitle, PAGE_W - MARGIN_X, y + 1);
  }
  y += 20;

  const headerH = 26;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, headerH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, headerH - 1);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 10.5px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('Particulars', MARGIN_X + 12, y + headerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText('Amount', PAGE_W - MARGIN_X - 12, y + headerH / 2);
  y += headerH;

  rows.forEach((r, idx) => {
    const rowH = r.note ? 36 : 26;
    ctx.fillStyle = r.bold ? '#EEF2F6' : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(MARGIN_X, y, CONTENT_W, rowH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(MARGIN_X + 0.5, y);
    ctx.lineTo(MARGIN_X + 0.5, y + rowH);
    ctx.moveTo(MARGIN_X + CONTENT_W - 0.5, y);
    ctx.lineTo(MARGIN_X + CONTENT_W - 0.5, y + rowH);
    ctx.moveTo(MARGIN_X, y + rowH - 0.5);
    ctx.lineTo(MARGIN_X + CONTENT_W, y + rowH - 0.5);
    ctx.stroke();

    ctx.textBaseline = r.note ? 'top' : 'middle';
    const textY = r.note ? y + 6 : y + rowH / 2;
    ctx.textAlign = 'left';
    ctx.font = `${r.bold ? '700' : '500'} 11.2px ${FONT_SANS}`;
    ctx.fillStyle = r.bold ? '#0E2540' : '#0F172A';
    ctx.fillText(r.label, MARGIN_X + 12, textY);

    if (r.note) {
      ctx.font = `500 9.6px ${FONT_SANS}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(r.note, MARGIN_X + 12, y + 20);
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.font = `${r.bold ? '700' : '600'} 11.5px ${FONT_MONO}`;
    ctx.fillStyle = r.color || (r.bold ? '#0E2540' : '#0F172A');
    ctx.fillText(r.value, PAGE_W - MARGIN_X - 12, y + rowH / 2);
    y += rowH;
  });

  return y;
};

const renderConsolidatedCanvas = async (d: ShareableConsolidatedReport) => {
  await waitForFonts();

  const sections: { title: string; subtitle?: string; rows: SectionTableRow[] }[] = [];

  if (d.scope !== 'AC') {
    const nRows: SectionTableRow[] = [
      { label: 'Liquor Sales Value', value: formatConsolRupee(d.normalSalesValue) },
      { label: 'Cash Received', value: formatConsolRupee(d.normalCash) },
      { label: 'UPI / Card Received', value: formatConsolRupee(d.normalUpi) },
    ];
    if (d.normalRoomSynced > 0) {
      nRows.push({
        label: 'Synced Room Rent (Normal Drawer)',
        value: '+' + formatConsolRupee(d.normalRoomSynced),
        color: '#15803D',
      });
    }
    if (d.normalExpCredited > 0) {
      nRows.push({
        label: 'Expenses & Wages Paid from Normal Cash',
        value: '-' + formatConsolRupee(d.normalExpCredited),
        color: '#B91C1C',
      });
    }
    nRows.push({
      label: 'Normal Total Received',
      value: formatConsolRupee(d.normalTotalReceived),
      bold: true,
    });
    if (Math.abs(d.normalDiff) > 0.009) {
      nRows.push({
        label: d.normalDiff > 0 ? 'Staff Difference (Excess)' : 'Staff Difference (Short)',
        value: (d.normalDiff > 0 ? '+' : '-') + formatConsolRupee(Math.abs(d.normalDiff)),
        color: d.normalDiff > 0 ? '#15803D' : '#B91C1C',
      });
    }
    sections.push({
      title: 'Normal Counter Summary',
      subtitle: `${d.normalStatus} · Cashier: ${d.normalCashier} · Helper: ${d.normalHelper}`,
      rows: nRows,
    });
  }

  if (d.scope !== 'NORMAL') {
    const aRows: SectionTableRow[] = [
      { label: 'Liquor Sales Value', value: formatConsolRupee(d.acSalesValue) },
    ];
    if (d.acCharges > 0) {
      aRows.push({
        label: 'AC Charges Collected',
        value: '+' + formatConsolRupee(d.acCharges),
      });
    }
    aRows.push({ label: 'Cash Received', value: formatConsolRupee(d.acCash) });
    aRows.push({ label: 'UPI / Card Received', value: formatConsolRupee(d.acUpi) });
    aRows.push({
      label: 'AC Total Received',
      value: formatConsolRupee(d.acTotalReceived),
      bold: true,
    });
    if (Math.abs(d.acDiff) > 0.009) {
      aRows.push({
        label: d.acDiff > 0 ? 'Staff Difference (Excess)' : 'Staff Difference (Short)',
        value: (d.acDiff > 0 ? '+' : '-') + formatConsolRupee(Math.abs(d.acDiff)),
        color: d.acDiff > 0 ? '#15803D' : '#B91C1C',
      });
    }
    sections.push({
      title: 'AC Counter Summary',
      subtitle: `${d.acStatus} · Cashier: ${d.acCashier} · Helper: ${d.acHelper}`,
      rows: aRows,
    });
  }

  if (d.scope === 'ALL') {
    const expRows: SectionTableRow[] = [];
    d.expenses.forEach(e => {
      expRows.push({ label: `Expense · ${e.name}`, value: '-' + formatConsolRupee(e.amount), color: '#B91C1C' });
    });
    d.wages.forEach(w => {
      expRows.push({ label: `Wage · ${w.name}`, value: '-' + formatConsolRupee(w.amount), color: '#B91C1C' });
    });
    if (expRows.length === 0) {
      expRows.push({ label: 'No approved expenses or wages recorded', value: formatConsolRupee(0) });
    }
    expRows.push({
      label: 'Total Room Rent Collected',
      value: '+' + formatConsolRupee(d.totalRoomRent),
      note: `${d.roomCount} room${d.roomCount === 1 ? '' : 's'} · Cash ${formatConsolRupee(d.roomCash)} · UPI/Card ${formatConsolRupee(d.roomUpi)}`,
      color: '#15803D',
    });
    expRows.push({
      label: 'Total Shop Expenses & Wages',
      value: '-' + formatConsolRupee(d.totalOutflows),
      note: `Expenses ${formatConsolRupee(d.totalExpenses)} · Wages ${formatConsolRupee(d.totalWages)}`,
      color: '#B91C1C',
    });
    sections.push({
      title: 'Rooms, Expenses & Wages',
      subtitle: `${d.roomCount} room(s) · ${d.expenses.length + d.wages.length} outflow(s)`,
      rows: expRows,
    });

    sections.push({
      title: 'Final Consolidated Position',
      subtitle: `Shift Date: ${d.date}`,
      rows: [
        { label: 'Combined Liquor Sales Value', value: formatConsolRupee(d.totalSalesValue) },
        { label: 'Total Bar Cash Received', value: formatConsolRupee(d.totalSalesCash) },
        { label: 'Total Bar UPI / Card Received', value: formatConsolRupee(d.totalSalesUpi) },
        ...(d.roomRentSeparateInflow > 0
          ? [{ label: 'Separate Room Rent Inflow', value: '+' + formatConsolRupee(d.roomRentSeparateInflow), color: '#15803D' }]
          : []),
        { label: 'Total Consolidated Inflows', value: formatConsolRupee(d.totalInflows), bold: true },
        ...(d.unabsorbedOutflows > 0
          ? [{ label: 'Less Unabsorbed Outflows', value: '-' + formatConsolRupee(d.unabsorbedOutflows), color: '#B91C1C' }]
          : []),
        {
          label: 'Net Daily Surplus',
          value: formatConsolRupee(d.netSurplus),
          bold: true,
          color: d.netSurplus >= 0 ? '#15803D' : '#B91C1C',
        },
      ],
    });
  }

  // Measure height
  let totalH = 92 + 18 + 58 + 20;
  sections.forEach(sec => {
    totalH += 20 + 26 + sec.rows.reduce((s, r) => s + (r.note ? 36 : 26), 0) + 18;
  });
  totalH += 36;

  const { canvas, ctx } = createHiDpiCanvas(PAGE_W, Math.max(totalH, 420));

  // Header
  ctx.fillStyle = '#0E2540';
  ctx.fillRect(0, 0, PAGE_W, 92);
  ctx.fillStyle = '#F0C96A';
  ctx.fillRect(0, 88, PAGE_W, 4);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_SANS}`;
  ctx.fillStyle = '#F0C96A';
  ctx.fillText('MM Residency', MARGIN_X, 18);
  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(d.title, MARGIN_X, 47);

  ctx.textAlign = 'right';
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(`Shift Date: ${d.date}`, PAGE_W - MARGIN_X, 34);

  // KPI strip
  let y = 110;
  const kpis =
    d.scope === 'ALL'
      ? [
          { label: 'Liquor Sales', value: formatConsolRupee(d.totalSalesValue), color: '#0E2540' },
          { label: 'Room Rent', value: formatConsolRupee(d.totalRoomRent), color: '#15803D' },
          { label: 'Exp & Wages', value: formatConsolRupee(d.totalOutflows), color: '#B91C1C' },
          { label: 'Net Surplus', value: formatConsolRupee(d.netSurplus), color: d.netSurplus >= 0 ? '#15803D' : '#B91C1C' },
        ]
      : d.scope === 'NORMAL'
      ? [
          { label: 'Sales Value', value: formatConsolRupee(d.normalSalesValue), color: '#0E2540' },
          { label: 'Room Sync', value: formatConsolRupee(d.normalRoomSynced), color: '#15803D' },
          { label: 'Exp & Wages', value: formatConsolRupee(d.normalExpCredited), color: '#B91C1C' },
          { label: 'Received', value: formatConsolRupee(d.normalTotalReceived), color: '#0E2540' },
        ]
      : [
          { label: 'Sales Value', value: formatConsolRupee(d.acSalesValue), color: '#0E2540' },
          { label: 'AC Charges', value: formatConsolRupee(d.acCharges), color: '#0E2540' },
          { label: 'Cash + UPI', value: formatConsolRupee(d.acCash + d.acUpi), color: '#0E2540' },
          { label: 'AC Received', value: formatConsolRupee(d.acTotalReceived), color: '#15803D' },
        ];

  const boxH = 58;
  const colW = CONTENT_W / 4;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, boxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(MARGIN_X + 0.5, y + 0.5, CONTENT_W - 1, boxH - 1);
  kpis.forEach((k, idx) => {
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
    ctx.fillText(k.label, cx + 14, y + 12);
    ctx.font = `700 13.5px ${FONT_MONO}`;
    ctx.fillStyle = k.color;
    ctx.fillText(k.value, cx + 14, y + 30);
  });
  y += boxH + 20;

  sections.forEach(sec => {
    y = drawTableSection(ctx, sec.title, sec.subtitle, sec.rows, y);
    y += 18;
  });

  // Footer
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `500 9.8px ${FONT_SANS}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(`Generated ${d.generatedAt}`, MARGIN_X, y + 8);
  ctx.textAlign = 'right';
  ctx.fillText('MM Residency · Financial Closing Statement', PAGE_W - MARGIN_X, y + 8);

  return { canvas, logicalH: Math.max(totalH, 420) };
};

export const renderConsolidatedPngBlob = async (
  d: ShareableConsolidatedReport
): Promise<Blob> => {
  const { canvas } = await renderConsolidatedCanvas(d);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode consolidated report image.'));
    }, 'image/png');
  });
};

export const downloadConsolidatedPng = async (d: ShareableConsolidatedReport): Promise<string> => {
  const blob = await renderConsolidatedPngBlob(d);
  const url = URL.createObjectURL(blob);
  const fileName = `${getConsolidatedFileBaseName(d)}.png`;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
};

export const copyConsolidatedPngToClipboard = async (
  d: ShareableConsolidatedReport
): Promise<'copied' | 'unsupported'> => {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return 'unsupported';
  const blob = await renderConsolidatedPngBlob(d);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return 'copied';
  } catch {
    return 'unsupported';
  }
};

export const downloadConsolidatedPdf = async (d: ShareableConsolidatedReport): Promise<string> => {
  const { canvas, logicalH } = await renderConsolidatedCanvas(d);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const imgData = canvas.toDataURL('image/png');

  // Scale cleanly to A4 width (210mm) and split vertically if taller than one A4 page
  const pageImgHeightMm = (logicalH / PAGE_W) * 210;
  const pageHeightMm = 297;
  let heightLeft = pageImgHeightMm;
  let position = 0;

  pdf.addImage(imgData, 'PNG', 0, position, 210, pageImgHeightMm, undefined, 'FAST');
  heightLeft -= pageHeightMm;

  while (heightLeft > 2) {
    position -= pageHeightMm;
    pdf.addPage('a4', 'portrait');
    pdf.addImage(imgData, 'PNG', 0, position, 210, pageImgHeightMm, undefined, 'FAST');
    heightLeft -= pageHeightMm;
  }

  // Ensure PAGE_H reference used if lint complains
  void PAGE_H;
  const fileName = `${getConsolidatedFileBaseName(d)}.pdf`;
  pdf.save(fileName);
  return fileName;
};
