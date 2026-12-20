import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Lock,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { useStock } from '../context/StockContext';
import {
  BackupSummaryCounts,
  ParsedWorkspaceBackup,
  parseAndValidateWorkspaceBackup,
} from '../utils/backupExport';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRestored: (summaryText: string) => void;
}

const COUNT_ROWS: { key: keyof BackupSummaryCounts; label: string }[] = [
  { key: 'products', label: 'Products Catalog' },
  { key: 'stockItems', label: 'Stock Balances' },
  { key: 'purchases', label: 'Purchases' },
  { key: 'requests', label: 'Stock Requests' },
  { key: 'transfers', label: 'Stock Transfers' },
  { key: 'dailySales', label: 'Daily Sales Reports' },
  { key: 'deletedDailySales', label: 'Deleted Sales Archive' },
  { key: 'operations', label: 'Expenses, Wages, Room Rent & Damage' },
  { key: 'ledger', label: 'Stock Movement Ledger' },
  { key: 'auditLog', label: 'Audit Log Entries' },
  { key: 'suppliers', label: 'Suppliers' },
  { key: 'dropdownOptions', label: 'Expense/Wage Categories' },
  { key: 'users', label: 'User Accounts' },
];

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  onClose,
  onRestored,
}) => {
  const {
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
    verifyCurrentAdminPassword,
    restoreWorkspaceFromBackup,
  } = useStock();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedWorkspaceBackup | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFileName('');
      setParsed(null);
      setParseError(null);
      setPassword('');
      setSubmitError(null);
      setRestoring(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !restoring) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, restoring, onClose]);

  if (!isOpen) return null;

  const currentCounts: BackupSummaryCounts = {
    products: products.length,
    stockItems: stockItems.length,
    purchases: purchases.length,
    requests: requests.length,
    transfers: transfers.length,
    dailySales: dailySales.length,
    deletedDailySales: deletedDailySales.length,
    operations: operations.length,
    ledger: ledger.length,
    auditLog: auditLog.length,
    suppliers: suppliers.length,
    dropdownOptions: dropdownOptions.length,
    users: users.length,
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setSubmitError(null);
    setParseError(null);
    setParsed(null);
    if (!file) {
      setFileName('');
      return;
    }
    setFileName(file.name);
    try {
      const text = await file.text();
      const validated = parseAndValidateWorkspaceBackup(text);
      setParsed(validated);
    } catch (err: any) {
      setParseError(err?.message || 'Unable to read or validate the selected JSON backup file.');
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    setSubmitError(null);

    try {
      verifyCurrentAdminPassword(password);
    } catch (err: any) {
      setSubmitError(err?.message || 'Incorrect Admin password.');
      return;
    }

    setRestoring(true);
    try {
      await restoreWorkspaceFromBackup(parsed.data, {
        exportedAt: parsed.exportedAtLocal || parsed.exportedAt,
        businessDate: parsed.businessDate || undefined,
        fileName,
      });
      onRestored(
        `Restored workspace from ${fileName || 'backup JSON'} (${parsed.counts.products} products, ${parsed.counts.dailySales} sales reports, ${parsed.counts.operations} operations).`
      );
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || 'Restore failed. Please check your connection and try again.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-restore-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4 dark:border-stone-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="backup-restore-title"
                className="text-base font-black text-stone-900 dark:text-stone-100"
              >
                Restore Workspace from JSON Backup
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Inspect record counts and verify Admin password before replacing live data
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={restoring}
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200 cursor-pointer disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirmRestore} className="flex flex-1 flex-col overflow-y-auto">
          <div className="space-y-4 p-5">
            {/* File picker */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={restoring}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50/70 px-4 py-6 text-center transition-colors hover:border-amber-500 hover:bg-amber-50/40 dark:border-stone-700 dark:bg-stone-800/40 dark:hover:border-amber-500/70 cursor-pointer disabled:opacity-60"
              >
                {fileName ? (
                  <FileJson className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Upload className="h-7 w-7 text-stone-400" />
                )}
                <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                  {fileName || 'Choose MM Residency JSON backup file'}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400">
                  {fileName ? 'Click to select a different file' : 'Accepts .json archives exported from Backup JSON'}
                </div>
              </button>
            </div>

            {parseError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}

            {/* Safety Preview */}
            {parsed && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Valid backup archive (v{parsed.schemaVersion})</span>
                  </div>
                  <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                    Exported: {parsed.exportedAtLocal} · By: {parsed.exportedBy.fullName}
                  </div>
                </div>

                {/* Comparison Table */}
                <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-stone-50 text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:border-stone-800 dark:bg-stone-950/60 dark:text-stone-400">
                      <tr>
                        <th className="py-2 px-3">Collection</th>
                        <th className="py-2 px-3 text-right">Current</th>
                        <th className="py-2 px-3 text-right">Backup</th>
                        <th className="py-2 px-3 text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                      {COUNT_ROWS.map(row => {
                        const cur = currentCounts[row.key];
                        const next = parsed.counts[row.key];
                        const diff = next - cur;
                        return (
                          <tr key={row.key} className="hover:bg-stone-50/60 dark:hover:bg-stone-800/30">
                            <td className="py-1.5 px-3 font-medium text-stone-700 dark:text-stone-300">
                              {row.label}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums text-stone-500 dark:text-stone-400">
                              {cur}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100">
                              {next}
                            </td>
                            <td
                              className={`py-1.5 px-3 text-right font-mono tabular-nums font-bold ${
                                diff === 0
                                  ? 'text-stone-400'
                                  : diff > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {diff === 0 ? '—' : diff > 0 ? `+${diff}` : diff}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Warning callout */}
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <p>
                    Restoring will replace all current workspace records across local storage and cloud sync.
                    Existing login passwords are automatically preserved for matching accounts.
                    Download a fresh <strong>Backup JSON</strong> first if you need a rollback copy.
                  </p>
                </div>

                {/* Admin Password Verification */}
                <div>
                  <label
                    htmlFor="restore-admin-password"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-stone-800 dark:text-stone-200"
                  >
                    <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Confirm Admin Password</span>
                  </label>
                  <input
                    id="restore-admin-password"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter current Admin password to authorize restore"
                    required
                    disabled={restoring}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-amber-500 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
                  />
                </div>
              </div>
            )}

            {submitError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-stone-200 bg-stone-50/70 px-5 py-3.5 dark:border-stone-800 dark:bg-stone-950/40">
            <button
              type="button"
              disabled={restoring}
              onClick={onClose}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!parsed || !password || restoring}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-xs hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${restoring ? 'animate-spin' : ''}`} />
              <span>{restoring ? 'Restoring Workspace...' : 'Restore Workspace'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
