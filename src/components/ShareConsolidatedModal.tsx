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
  ShareableConsolidatedReport,
  copyConsolidatedPngToClipboard,
  downloadConsolidatedPdf,
  downloadConsolidatedPng,
  formatConsolRupee,
  formatConsolidatedWhatsAppText,
} from '../utils/consolidatedReportShare';

interface ShareConsolidatedModalProps {
  report: ShareableConsolidatedReport | null;
  onClose: () => void;
}

export const ShareConsolidatedModal: React.FC<ShareConsolidatedModalProps> = ({
  report,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'preview' | 'text'>('preview');
  const [busyAction, setBusyAction] = useState<'png' | 'copy-img' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const whatsappText = useMemo(
    () => (report ? formatConsolidatedWhatsAppText(report) : ''),
    [report]
  );

  useEffect(() => {
    if (report) {
      setActiveTab('preview');
      setFeedback(null);
      setCopiedText(false);
      setBusyAction(null);
    }
  }, [report]);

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

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedText(true);
      setFeedback({ type: 'ok', text: 'Formatted WhatsApp closing table copied to clipboard.' });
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
      const status = await copyConsolidatedPngToClipboard(report);
      if (status === 'copied') {
        setFeedback({ type: 'ok', text: 'Table image copied. Paste directly into WhatsApp.' });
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
      const fileName = await downloadConsolidatedPng(report);
      setFeedback({ type: 'ok', text: `Downloaded PNG image: ${fileName}` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to download PNG.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setBusyAction('pdf');
      setFeedback(null);
      const fileName = await downloadConsolidatedPdf(report);
      setFeedback({ type: 'ok', text: `Downloaded A4 PDF: ${fileName}` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to generate PDF.' });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share Consolidated Report Preview"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Share {report.title}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">Shift Date: {report.date}</span>
              <span aria-hidden="true">·</span>
              <span>Table, PNG, PDF &amp; WhatsApp</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Feedback */}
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 dark:bg-slate-950">
          {activeTab === 'preview' ? (
            <div className="mx-auto w-full max-w-[794px] overflow-hidden rounded-sm border border-slate-300 bg-white text-slate-900 shadow-lg">
              <div className="border-b-4 border-[#F0C96A] bg-[#0E2540] px-6 py-4 text-white">
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xl font-extrabold tracking-tight text-[#F0C96A]">
                      MM Residency
                    </div>
                    <div className="text-sm font-bold text-white">{report.title}</div>
                  </div>
                  <div className="font-mono text-xs text-slate-200 tabular-nums">
                    Shift Date: {report.date}
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-5 sm:p-6">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 divide-y divide-slate-200 border border-slate-300 bg-slate-50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  {report.scope === 'ALL' ? (
                    <>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Liquor Sales</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.totalSalesValue)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Room Rent</div>
                        <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">{formatConsolRupee(report.totalRoomRent)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Exp &amp; Wages</div>
                        <div className="font-mono text-sm font-bold text-red-700 tabular-nums">{formatConsolRupee(report.totalOutflows)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Net Surplus</div>
                        <div className={`font-mono text-sm font-bold tabular-nums ${report.netSurplus >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                          {formatConsolRupee(report.netSurplus)}
                        </div>
                      </div>
                    </>
                  ) : report.scope === 'NORMAL' ? (
                    <>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Sales Value</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.normalSalesValue)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Room Sync</div>
                        <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">{formatConsolRupee(report.normalRoomSynced)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Exp &amp; Wages</div>
                        <div className="font-mono text-sm font-bold text-red-700 tabular-nums">{formatConsolRupee(report.normalExpCredited)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Received</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.normalTotalReceived)}</div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Sales Value</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.acSalesValue)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">AC Charges</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.acCharges)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">Cash + UPI</div>
                        <div className="font-mono text-sm font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.acCash + report.acUpi)}</div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[10px] font-semibold text-slate-600">AC Received</div>
                        <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">{formatConsolRupee(report.acTotalReceived)}</div>
                      </div>
                    </>
                  )}
                </div>

                {/* Normal Counter Table */}
                {report.scope !== 'AC' && (
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-xs font-bold text-[#0E2540]">Normal Counter Summary</h4>
                      <span className="text-[11px] text-slate-500">
                        {report.normalStatus} · Cashier: {report.normalCashier} · Helper: {report.normalHelper}
                      </span>
                    </div>
                    <table className="w-full border-collapse border border-slate-300 text-xs">
                      <thead>
                        <tr className="border-b border-slate-400 bg-slate-200 text-slate-900">
                          <th className="px-3 py-1.5 text-left font-bold">Particulars</th>
                          <th className="px-3 py-1.5 text-right font-bold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr><td className="px-3 py-1.5">Liquor Sales Value</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.normalSalesValue)}</td></tr>
                        <tr className="bg-slate-50"><td className="px-3 py-1.5">Cash Received</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.normalCash)}</td></tr>
                        <tr><td className="px-3 py-1.5">UPI / Card Received</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.normalUpi)}</td></tr>
                        {report.normalRoomSynced > 0 && (
                          <tr className="bg-slate-50"><td className="px-3 py-1.5">Synced Room Rent (Normal Drawer)</td><td className="px-3 py-1.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">+{formatConsolRupee(report.normalRoomSynced)}</td></tr>
                        )}
                        {report.normalExpCredited > 0 && (
                          <tr><td className="px-3 py-1.5">Expenses &amp; Wages Paid from Normal Cash</td><td className="px-3 py-1.5 text-right font-mono font-semibold text-red-700 tabular-nums">-{formatConsolRupee(report.normalExpCredited)}</td></tr>
                        )}
                        <tr className="border-t border-slate-400 bg-slate-100 font-bold text-[#0E2540]">
                          <td className="px-3 py-1.5">Normal Total Received</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.normalTotalReceived)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* AC Counter Table */}
                {report.scope !== 'NORMAL' && (
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-xs font-bold text-[#0E2540]">AC Counter Summary</h4>
                      <span className="text-[11px] text-slate-500">
                        {report.acStatus} · Cashier: {report.acCashier} · Helper: {report.acHelper}
                      </span>
                    </div>
                    <table className="w-full border-collapse border border-slate-300 text-xs">
                      <thead>
                        <tr className="border-b border-slate-400 bg-slate-200 text-slate-900">
                          <th className="px-3 py-1.5 text-left font-bold">Particulars</th>
                          <th className="px-3 py-1.5 text-right font-bold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr><td className="px-3 py-1.5">Liquor Sales Value</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.acSalesValue)}</td></tr>
                        {report.acCharges > 0 && (
                          <tr className="bg-slate-50"><td className="px-3 py-1.5">AC Charges Collected</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">+{formatConsolRupee(report.acCharges)}</td></tr>
                        )}
                        <tr><td className="px-3 py-1.5">Cash Received</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.acCash)}</td></tr>
                        <tr className="bg-slate-50"><td className="px-3 py-1.5">UPI / Card Received</td><td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.acUpi)}</td></tr>
                        <tr className="border-t border-slate-400 bg-slate-100 font-bold text-[#0E2540]">
                          <td className="px-3 py-1.5">AC Total Received</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatConsolRupee(report.acTotalReceived)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Consolidated Final Position */}
                {report.scope === 'ALL' && (
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-xs font-bold text-[#0E2540]">Rooms, Outflows &amp; Net Surplus</h4>
                      <span className="text-[11px] text-slate-500">
                        {report.roomCount} room(s) · {report.expenses.length + report.wages.length} outflow(s)
                      </span>
                    </div>
                    <table className="w-full border-collapse border border-slate-300 text-xs">
                      <tbody className="divide-y divide-slate-200">
                        <tr>
                          <td className="px-3 py-1.5">
                            Total Room Rent Collected
                            <div className="text-[10px] text-slate-500">
                              Cash {formatConsolRupee(report.roomCash)} · UPI/Card {formatConsolRupee(report.roomUpi)}
                            </div>
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">+{formatConsolRupee(report.totalRoomRent)}</td>
                        </tr>
                        <tr className="bg-slate-50">
                          <td className="px-3 py-1.5">
                            Total Shop Expenses &amp; Wages
                            <div className="text-[10px] text-slate-500">
                              Expenses {formatConsolRupee(report.totalExpenses)} · Wages {formatConsolRupee(report.totalWages)}
                            </div>
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-semibold text-red-700 tabular-nums">-{formatConsolRupee(report.totalOutflows)}</td>
                        </tr>
                        <tr>
                          <td className="px-3 py-1.5 font-semibold">Total Consolidated Inflows</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-[#0E2540] tabular-nums">{formatConsolRupee(report.totalInflows)}</td>
                        </tr>
                        <tr className="border-t border-slate-400 bg-slate-100 font-bold">
                          <td className="px-3 py-2 text-[#0E2540]">Net Daily Surplus</td>
                          <td className={`px-3 py-2 text-right font-mono tabular-nums ${report.netSurplus >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                            {formatConsolRupee(report.netSurplus)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[10px] text-slate-500">
                  <span>Generated {report.generatedAt}</span>
                  <span>MM Residency · Financial Closing Statement</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-xl space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Columns use WhatsApp monospace formatting so numbers stay aligned on phones and desktop.
              </p>
              <textarea
                readOnly
                rows={22}
                value={whatsappText}
                aria-label="Formatted WhatsApp consolidated text"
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
