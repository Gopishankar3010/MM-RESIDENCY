import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  X,
} from 'lucide-react';
import {
  ShareableSalesReport,
  copySalesReportPngToClipboard,
  downloadSalesReportPdf,
  downloadSalesReportPng,
  formatRupee,
  formatWhatsAppTableText,
  getDifferenceSummary,
} from '../utils/salesReportShare';

interface ShareReportModalProps {
  report: ShareableSalesReport | null;
  onClose: () => void;
}

export const ShareReportModal: React.FC<ShareReportModalProps> = ({ report, onClose }) => {
  const [activeTab, setActiveTab] = useState<'preview' | 'text'>('preview');
  const [busyAction, setBusyAction] = useState<'png' | 'copy-img' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const whatsappText = useMemo(
    () => (report ? formatWhatsAppTableText(report) : ''),
    [report]
  );

  // Reset tab & feedback each time a new report opens
  useEffect(() => {
    if (report) {
      setActiveTab('preview');
      setFeedback(null);
      setCopiedText(false);
      setBusyAction(null);
    }
  }, [report]);

  // Close on Escape without bubbling to full-screen mode behind it
  useEffect(() => {
    if (!report) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [report, onClose]);

  if (!report) return null;

  const diffMeta = getDifferenceSummary(report.staffDifference);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedText(true);
      setFeedback({ type: 'ok', text: 'Formatted WhatsApp table copied to clipboard.' });
      window.setTimeout(() => setCopiedText(false), 2500);
    } catch {
      setFeedback({
        type: 'err',
        text: 'Clipboard access blocked. Switch to WhatsApp Text tab to copy manually.',
      });
    }
  };

  const handleCopyImage = async () => {
    try {
      setBusyAction('copy-img');
      setFeedback(null);
      const status = await copySalesReportPngToClipboard(report);
      if (status === 'copied') {
        setFeedback({
          type: 'ok',
          text: 'Table image copied. Paste directly into WhatsApp Web or mobile chat.',
        });
      } else {
        setFeedback({
          type: 'err',
          text: 'Direct image copy is not supported in this browser. Click Download PNG instead.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to generate image.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPng = async () => {
    try {
      setBusyAction('png');
      setFeedback(null);
      const fileName = await downloadSalesReportPng(report);
      setFeedback({ type: 'ok', text: `Downloaded PNG image: ${fileName}` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to download PNG image.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setBusyAction('pdf');
      setFeedback(null);
      const fileName = await downloadSalesReportPdf(report);
      setFeedback({ type: 'ok', text: `Downloaded A4 PDF: ${fileName}` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to generate PDF.' });
    } finally {
      setBusyAction(null);
    }
  };

  const formatCompactRate = (val: number) => {
    const num = Number(val || 0);
    const isWhole = Math.abs(num - Math.round(num)) < 0.005;
    return num.toLocaleString('en-IN', {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share Report Preview"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {report.isDraft ? 'Share Draft Report' : 'Share Daily Sales Report'}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{report.counterLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{report.date}</span>
              <span aria-hidden="true">·</span>
              <span>{report.isDraft ? 'Draft Preview' : `${report.reportId} · ${report.status}`}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Segmented View Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'preview'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Visual Sheet</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('text')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'text'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>WhatsApp Text</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close share modal"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Transient Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 border-b px-5 py-2 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Body Viewport */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 dark:bg-slate-950">
          {activeTab === 'preview' ? (
            /* Exact paper document preview matching PNG & PDF export */
            <div className="mx-auto w-full max-w-[794px] overflow-hidden rounded-sm border border-slate-300 bg-white text-slate-900 shadow-lg">
              {/* Brand Header Band */}
              <div className="border-b-4 border-[#F0C96A] bg-[#0E2540] px-6 py-4 text-white">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xl font-extrabold tracking-tight text-[#F0C96A]">
                      MM Residency
                    </div>
                    <div className="text-sm font-bold text-white">
                      {report.isDraft ? 'Draft Daily Sales Report' : 'Daily Sales Report'}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-semibold text-slate-200">
                      {report.counterLabel}
                    </div>
                    <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                      Date: {report.date}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {report.isDraft ? 'Draft' : `${report.reportId} · ${report.status}`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-5 sm:p-6">
                {/* 4-Column Summary KPI Strip */}
                <div className="grid grid-cols-2 divide-y divide-slate-200 border border-slate-300 bg-slate-50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold text-slate-600">Bottles Sold</div>
                    <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {report.totalSoldQty}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold text-slate-600">Sales Value</div>
                    <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">
                      {formatRupee(report.totalSalesValue)}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold text-slate-600">Expected Drawer</div>
                    <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">
                      {formatRupee(report.expectedDrawerTotal)}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold text-slate-600">Total Collected</div>
                    <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                      {formatRupee(report.collectedTotal)}
                    </div>
                  </div>
                </div>

                {/* Sold Items Table */}
                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <h4 className="text-xs font-bold text-[#0E2540]">Sold Items Breakdown</h4>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {report.soldLines.length} item{report.soldLines.length === 1 ? '' : 's'} sold
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-300">
                    <table className="w-full min-w-[520px] border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-400 bg-slate-200 text-slate-900">
                          <th className="w-10 px-2.5 py-2 text-center font-bold">#</th>
                          <th className="px-2.5 py-2 text-left font-bold">Product</th>
                          <th className="w-20 px-2.5 py-2 text-center font-bold">Size</th>
                          <th className="w-16 px-2.5 py-2 text-right font-bold">Qty</th>
                          <th className="w-24 px-2.5 py-2 text-right font-bold">Rate</th>
                          <th className="w-28 px-2.5 py-2 text-right font-bold">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.soldLines.length > 0 ? (
                          report.soldLines.map((line, idx) => (
                            <tr
                              key={line.productId}
                              className={`border-b border-slate-200 ${
                                idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                              }`}
                            >
                              <td className="px-2.5 py-1.5 text-center font-mono text-[11px] text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-2.5 py-1.5 font-semibold text-slate-900">
                                {line.name}
                              </td>
                              <td className="px-2.5 py-1.5 text-center font-mono text-[11px] text-slate-600 tabular-nums">
                                {line.sizeML ? `${line.sizeML}ml` : '—'}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {line.sold}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                                {formatCompactRate(line.rate)}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {formatRupee(line.value)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-500">
                              No items sold yet — showing live drawer summary below.
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {report.soldLines.length > 0 && (
                        <tfoot>
                          <tr className="border-t border-slate-400 bg-slate-100 font-bold text-[#0E2540]">
                            <td className="px-2.5 py-2" />
                            <td className="px-2.5 py-2" colSpan={2}>
                              Total Sold Items
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {report.totalSoldQty}
                            </td>
                            <td className="px-2.5 py-2" />
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {formatRupee(report.totalSalesValue)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>

                {/* Two-Column Reconciliation & Payments Summary */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {/* Drawer Reconciliation */}
                  <div className="border border-slate-300 bg-white">
                    <div className="border-b border-slate-300 bg-slate-50 px-3 py-2 text-[11px] font-bold text-[#0E2540]">
                      Drawer Reconciliation
                    </div>
                    <div className="space-y-1.5 px-3 py-2.5 text-[11.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Gross Sales Value</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatRupee(report.totalSalesValue)}
                        </span>
                      </div>

                      {report.counter === 'NORMAL' && report.roomRentTotal > 0 && (
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">Plus Synced Room Rent</span>
                            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                              +{formatRupee(report.roomRentTotal)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Cash {formatRupee(report.roomRentCash)} · UPI/Card {formatRupee(report.roomRentUpi)}
                          </div>
                        </div>
                      )}

                      {report.counter === 'AC' && report.acCharges > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">Plus AC Charges</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            +{formatRupee(report.acCharges)}
                          </span>
                        </div>
                      )}

                      {report.counter === 'NORMAL' && report.shopOutflowsCredited > 0 && (
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">Less Expenses &amp; Wages</span>
                            <span className="font-mono font-semibold text-red-700 tabular-nums">
                              -{formatRupee(report.shopOutflowsCredited)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Expenses {formatRupee(report.expensesTotal)} · Wages {formatRupee(report.wagesTotal)}
                          </div>
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                        <span className="font-bold text-slate-900">Expected Drawer Total</span>
                        <span className="font-mono font-bold text-[#0E2540] tabular-nums">
                          {formatRupee(report.expectedDrawerTotal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Collected Payments & Staff */}
                  <div className="border border-slate-300 bg-white">
                    <div className="border-b border-slate-300 bg-slate-50 px-3 py-2 text-[11px] font-bold text-[#0E2540]">
                      Collected Payments &amp; Staff
                    </div>
                    <div className="space-y-1.5 px-3 py-2.5 text-[11.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Cash Received</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatRupee(report.cashAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">UPI / Card Received</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatRupee(report.upiAmount + report.cardAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1.5">
                        <span className="font-bold text-slate-900">Total Collected</span>
                        <span className="font-mono font-bold text-[#0E2540] tabular-nums">
                          {formatRupee(report.collectedTotal)}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Difference ({diffMeta.label})
                          </span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              diffMeta.tone === 'negative' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {diffMeta.formatted}
                          </span>
                        </div>
                        {report.paymentExplanation && Math.abs(report.staffDifference) > 0.009 && (
                          <div className="text-[10px] text-slate-500">
                            {report.paymentExplanation}
                          </div>
                        )}
                      </div>
                      <div className="mt-1.5 space-y-1 border-t border-slate-200 pt-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">Cashier</span>
                          <span className="font-semibold text-slate-900">{report.cashierName}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">Helper</span>
                          <span className="font-semibold text-slate-900">{report.helperName}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sheet Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[10px] text-slate-500">
                  <span>Generated {report.generatedAt}</span>
                  <span>MM Residency · Counter Sales Report</span>
                </div>
              </div>
            </div>
          ) : (
            /* Monospace WhatsApp Text Preview */
            <div className="mx-auto w-full max-w-xl space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Columns use WhatsApp monospace formatting so numbers stay aligned on phones and desktop.
              </p>
              <textarea
                readOnly
                rows={22}
                value={whatsappText}
                aria-label="Formatted WhatsApp table text"
                className="w-full rounded-lg border border-slate-300 bg-white p-4 font-mono text-xs leading-relaxed text-slate-900 shadow-xs outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          )}
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCopyImage}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{busyAction === 'copy-img' ? 'Preparing...' : 'Copy Image'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadPng}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{busyAction === 'png' ? 'Preparing PNG...' : 'Download PNG'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{busyAction === 'pdf' ? 'Preparing PDF...' : 'Download PDF'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedText ? 'Copied!' : 'Copy Text'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Open WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
