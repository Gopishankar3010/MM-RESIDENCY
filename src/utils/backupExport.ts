import {
  AuditLogEntry,
  DailyOperation,
  DailySalesReport,
  DeletedDailySalesReport,
  DropdownOption,
  Product,
  PurchaseBatch,
  StockItem,
  StockLedgerEntry,
  StockRequestItem,
  StockTransfer,
  User,
} from '../types';
import { getLocalTimestampForFilename } from './dateUtils';

export interface WorkspaceBackupInput {
  businessDate: string;
  exportedBy?: Pick<User, 'username' | 'fullName' | 'role'> | null;
  products: Product[];
  stockItems: StockItem[];
  purchases: PurchaseBatch[];
  requests: StockRequestItem[];
  transfers: StockTransfer[];
  dailySales: DailySalesReport[];
  deletedDailySales: DeletedDailySalesReport[];
  operations: DailyOperation[];
  ledger: StockLedgerEntry[];
  auditLog: AuditLogEntry[];
  suppliers: string[];
  dropdownOptions: DropdownOption[];
  users: User[];
}

export function exportFullWorkspaceJson(input: WorkspaceBackupInput): string {
  const now = new Date();
  const safeUsers = (input.users || []).map(({ password: _omitted, ...safeUser }) => safeUser);

  const payload = {
    schemaVersion: '1.0',
    appName: 'MM Residency — Bar & Stock Management',
    exportedAt: now.toISOString(),
    exportedAtLocal: now.toLocaleString('en-IN'),
    businessDate: input.businessDate,
    exportedBy: input.exportedBy
      ? {
          username: input.exportedBy.username,
          fullName: input.exportedBy.fullName,
          role: input.exportedBy.role,
        }
      : { username: 'admin', fullName: 'Shop Admin', role: 'ADMIN' },
    summaryCounts: {
      products: input.products.length,
      stockItems: input.stockItems.length,
      purchases: input.purchases.length,
      requests: input.requests.length,
      transfers: input.transfers.length,
      dailySales: input.dailySales.length,
      deletedDailySales: input.deletedDailySales.length,
      operations: input.operations.length,
      ledger: input.ledger.length,
      auditLog: input.auditLog.length,
      suppliers: input.suppliers.length,
      dropdownOptions: input.dropdownOptions.length,
      users: safeUsers.length,
    },
    data: {
      products: input.products,
      stockItems: input.stockItems,
      purchases: input.purchases,
      requests: input.requests,
      transfers: input.transfers,
      dailySales: input.dailySales,
      deletedDailySales: input.deletedDailySales,
      operations: input.operations,
      ledger: input.ledger,
      auditLog: input.auditLog,
      suppliers: input.suppliers,
      dropdownOptions: input.dropdownOptions,
      users: safeUsers,
    },
  };

  const filename = `MM_Residency_Full_Backup_${getLocalTimestampForFilename(now)}.json`;
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}
