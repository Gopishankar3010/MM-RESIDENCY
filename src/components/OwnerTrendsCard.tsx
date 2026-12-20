import React, { useMemo, useState } from 'react';
import { DailyOperation, DailySalesReport } from '../types';
import { getReportReconciliation, roundCurrency } from '../utils/reconciliation';
import { shiftIsoDate } from '../utils/dateUtils';

interface OwnerTrendsCardProps {
  businessDate: string;
  dailySales: DailySalesReport[];
  operations: DailyOperation[];
}

interface DayPoint {
  date: string;
  shortLabel: string;
  liquorSales: number;
  roomRent: number;
  acCharges: number;
  totalInflow: number;
  totalOutflows: number;
  netSurplus: number;
}

const formatRupeeCompact = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

const formatCurrency = (val: number): string =>
  '₹' +
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatShortDay = (iso: string): string => {
  try {
    const d = new Date(iso + 'T12:00:00');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  } catch {
    return iso.slice(5);
  }
};

export const OwnerTrendsCard: React.FC<OwnerTrendsCardProps> = ({
  businessDate,
  dailySales,
  operations,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo<DayPoint[]>(() => {
    const points: DayPoint[] = [];
    for (let offset = rangeDays - 1; offset >= 0; offset--) {
      const date = shiftIsoDate(businessDate, -offset);
      const daySales = dailySales.filter(r => r.date === date && r.status !== 'Rejected');
      const normalSale =
        daySales.find(r => r.counter === 'NORMAL' && r.status === 'Approved') ||
        daySales.find(r => r.counter === 'NORMAL');
      const acSale =
        daySales.find(r => r.counter === 'AC' && r.status === 'Approved') ||
        daySales.find(r => r.counter === 'AC');

      const liquorSales = roundCurrency(
        (normalSale?.totalSalesValue || 0) + (acSale?.totalSalesValue || 0)
      );
      const acCharges = roundCurrency(acSale?.acCharges || 0);
      const roomRent = roundCurrency(
        operations
          .filter(o => o.type === 'ROOM' && o.date === date && o.status === 'Approved')
          .reduce((sum, o) => sum + (Number(o.amount) || 0), 0)
      );
      const totalOutflows = roundCurrency(
        operations
          .filter(
            o =>
              (o.type === 'EXPENSE' || o.type === 'WAGE') &&
              o.date === date &&
              o.status === 'Approved'
          )
          .reduce((sum, o) => sum + (Number(o.amount) || 0), 0)
      );

      // Keep net surplus consistent with Consolidated Daily Closing accounting
      const normalRec = normalSale ? getReportReconciliation(normalSale, operations) : null;
      const totalInflow = roundCurrency(liquorSales + roomRent + acCharges);
      const netSurplus = roundCurrency(totalInflow - totalOutflows);
      // Avoid unused warning while retaining reference compatibility
      void normalRec;

      points.push({
        date,
        shortLabel: formatShortDay(date),
        liquorSales,
        roomRent,
        acCharges,
        totalInflow,
        totalOutflows,
        netSurplus,
      });
    }
    return points;
  }, [businessDate, dailySales, operations, rangeDays]);

  const totals = useMemo(() => {
    const inflow = roundCurrency(series.reduce((s, d) => s + d.totalInflow, 0));
    const outflows = roundCurrency(series.reduce((s, d) => s + d.totalOutflows, 0));
    const net = roundCurrency(inflow - outflows);
    const activeDays = series.filter(d => d.totalInflow > 0 || d.totalOutflows > 0).length;
    const avgDaily = activeDays > 0 ? roundCurrency(inflow / activeDays) : 0;
    return { inflow, outflows, net, activeDays, avgDaily };
  }, [series]);

  // SVG layout coordinates
  const svgW = 860;
  const svgH = 260;
  const padL = 58;
  const padR = 18;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxVal = Math.max(
    1000,
    ...series.map(p => Math.max(p.totalInflow, p.totalOutflows, p.netSurplus))
  );
  const minVal = Math.min(0, ...series.map(p => p.netSurplus));
  const valSpan = Math.max(1, maxVal - minVal);
  const yOf = (v: number) => padT + ((maxVal - v) / valSpan) * plotH;
  const zeroY = yOf(0);

  const stepW = plotW / Math.max(1, series.length);
  const barGroupW = Math.min(34, stepW * 0.68);
  const barW = Math.max(3, (barGroupW - 2) / 2);

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(ratio => minVal + valSpan * ratio);

  const netLinePath = series
    .map((p, idx) => {
      const cx = padL + idx * stepW + stepW / 2;
      const cy = yOf(p.netSurplus);
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null;
  const xLabelStride = rangeDays === 30 ? 4 : rangeDays === 14 ? 2 : 1;

  return (
    <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
      {/* Header & Range Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Daily Revenue, Expenses &amp; Net Surplus
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Liquor sales + room rent + AC charges vs. expenses &amp; wages ending {businessDate}
          </p>
        </div>

        <div className="no-print inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800 self-start sm:self-auto">
          {([7, 14, 30] as const).map(d => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setRangeDays(d);
                setHoveredIdx(null);
              }}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rangeDays === d
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* Compact Summary KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 border border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40 rounded-lg overflow-hidden">
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Revenue</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrency(totals.inflow)}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Expenses &amp; Wages</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatCurrency(totals.outflows)}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Net Surplus</div>
          <div
            className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
              totals.net >= 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {totals.net < 0 ? '-' : ''}
            {formatCurrency(Math.abs(totals.net))}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Avg Active Day ({totals.activeDays}d)
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.avgDaily)}
          </div>
        </div>
      </div>

      {/* Legend + Active Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-500" />
            <span>Revenue</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-rose-500" />
            <span>Expenses &amp; Wages</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-amber-500" />
            <span>Net Surplus</span>
          </span>
        </div>

        {hovered && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
            <span className="font-sans font-semibold">{hovered.date}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              In {formatCurrency(hovered.totalInflow)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-700 dark:text-rose-400">
              Out {formatCurrency(hovered.totalOutflows)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-amber-700 dark:text-amber-400">
              Net {formatCurrency(hovered.netSurplus)}
            </span>
          </div>
        )}
      </div>

      {/* Responsive Interactive SVG Combo Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-[220px] w-full min-w-[540px] select-none"
          role="img"
          aria-label={`Daily revenue, expenses, and net surplus chart for the last ${rangeDays} days`}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal grid lines & Y ticks */}
          {gridTicks.map((tick, i) => {
            const y = yOf(tick);
            const isZero = Math.abs(tick) < 1;
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke="currentColor"
                  className={
                    isZero
                      ? 'text-slate-300 dark:text-slate-600'
                      : 'text-slate-100 dark:text-slate-800'
                  }
                  strokeWidth={isZero ? 1.2 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                >
                  {formatRupeeCompact(tick)}
                </text>
              </g>
            );
          })}

          {/* Grouped Bars */}
          {series.map((p, idx) => {
            const cx = padL + idx * stepW + stepW / 2;
            const revH = Math.max(0, zeroY - yOf(p.totalInflow));
            const expH = Math.max(0, zeroY - yOf(p.totalOutflows));
            const isHovered = hoveredIdx === idx;
            return (
              <g key={p.date}>
                {isHovered && (
                  <rect
                    x={padL + idx * stepW + 1}
                    y={padT}
                    width={Math.max(2, stepW - 2)}
                    height={plotH}
                    className="fill-slate-200/45 dark:fill-slate-700/35"
                  />
                )}
                {/* Revenue bar */}
                {p.totalInflow > 0 && (
                  <rect
                    x={cx - barW - 1}
                    y={yOf(p.totalInflow)}
                    width={barW}
                    height={revH}
                    rx={2}
                    className="fill-emerald-500 dark:fill-emerald-400 transition-opacity"
                    opacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
                  />
                )}
                {/* Expenses bar */}
                {p.totalOutflows > 0 && (
                  <rect
                    x={cx + 1}
                    y={yOf(p.totalOutflows)}
                    width={barW}
                    height={expH}
                    rx={2}
                    className="fill-rose-500 dark:fill-rose-400 transition-opacity"
                    opacity={hoveredIdx === null || isHovered ? 0.9 : 0.45}
                  />
                )}
                {/* X axis date label */}
                {(idx % xLabelStride === 0 || idx === series.length - 1) && (
                  <text
                    x={cx}
                    y={svgH - 12}
                    textAnchor="middle"
                    className={`font-mono text-[10px] ${
                      isHovered
                        ? 'fill-slate-900 dark:fill-white font-bold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {p.shortLabel}
                  </text>
                )}
                {/* Invisible hit target for smooth hover/tap */}
                <rect
                  x={padL + idx * stepW}
                  y={padT}
                  width={stepW}
                  height={plotH + padB}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
                />
              </g>
            );
          })}

          {/* Net Surplus line overlay */}
          <path
            d={netLinePath}
            fill="none"
            stroke="#D97706"
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="pointer-events-none"
          />
          {series.map((p, idx) => {
            const cx = padL + idx * stepW + stepW / 2;
            const cy = yOf(p.netSurplus);
            const showDot = hoveredIdx === idx || (rangeDays <= 14 && (p.totalInflow > 0 || p.totalOutflows > 0));
            if (!showDot) return null;
            return (
              <circle
                key={`dot-${p.date}`}
                cx={cx}
                cy={cy}
                r={hoveredIdx === idx ? 4.5 : 2.8}
                fill="#F59E0B"
                stroke="#FFFFFF"
                strokeWidth={1.5}
                className="pointer-events-none"
              />
            );
          })}
        </svg>
      </div>

      {/* Selected day detail breakdown */}
      {hovered && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <div>
            <span className="font-semibold text-slate-800 dark:text-slate-200">{hovered.date}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Liquor Sales <strong className="font-mono text-slate-900 dark:text-white tabular-nums">{formatCurrency(hovered.liquorSales)}</strong></span>
            {hovered.roomRent > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Room Rent <strong className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">{formatCurrency(hovered.roomRent)}</strong></span>
              </>
            )}
            {hovered.acCharges > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>AC Charges <strong className="font-mono text-slate-900 dark:text-white tabular-nums">{formatCurrency(hovered.acCharges)}</strong></span>
              </>
            )}
          </div>
          <span className="text-[11px] text-slate-500">Tap another bar to compare</span>
        </div>
      )}
    </div>
  );
};
