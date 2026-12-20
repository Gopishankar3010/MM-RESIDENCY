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

export interface BackupSummaryCounts {
  products: number;
  stockItems: number;
  purchases: number;
  requests: number;
  transfers: number;
  dailySales: number;
  deletedDailySales: number;
  operations: number;
  ledger: number;
  auditLog: number;
  suppliers: number;
  dropdownOptions: number;
  users: number;
}

export interface ParsedWorkspaceBackup {
  schemaVersion: string;
  appName: string;
  exportedAt: string;
  exportedAtLocal: string;
  businessDate: string;
  exportedBy: {
    username: string;
    fullName: string;
    role: string;
  };
  counts: BackupSummaryCounts;
  data: {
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
    users: (Omit<User, 'password'> & { password?: string })[];
  };
}

const ARRAY_COLLECTIONS = [
  'products',
  'stockItems',
  'purchases',
  'requests',
  'transfers',
  'dailySales',
  'deletedDailySales',
  'operations',
  'ledger',
  'auditLog',
  'suppliers',
  'dropdownOptions',
  'users',
] as const;

export function parseAndValidateWorkspaceBackup(rawJson: string): ParsedWorkspaceBackup {
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('This file is not valid JSON. Please choose an unmodified backup file downloaded from MM Residency.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup format: expected a JSON workspace archive object.');
  }

  if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
    throw new Error('Invalid backup format: missing the "data" collection section.');
  }

  const rawData = parsed.data;
  for (const key of ARRAY_COLLECTIONS) {
    if (key in rawData && !Array.isArray(rawData[key])) {
      throw new Error(`Invalid backup format: "${key}" must be a list of records.`);
    }
  }

  const products: Product[] = Array.isArray(rawData.products) ? rawData.products : [];
  const stockItems: StockItem[] = Array.isArray(rawData.stockItems) ? rawData.stockItems : [];
  const purchases: PurchaseBatch[] = Array.isArray(rawData.purchases) ? rawData.purchases : [];
  const requests: StockRequestItem[] = Array.isArray(rawData.requests) ? rawData.requests : [];
  const transfers: StockTransfer[] = Array.isArray(rawData.transfers) ? rawData.transfers : [];
  const dailySales: DailySalesReport[] = Array.isArray(rawData.dailySales) ? rawData.dailySales : [];
  const deletedDailySales: DeletedDailySalesReport[] = Array.isArray(rawData.deletedDailySales) ? rawData.deletedDailySales : [];
  const operations: DailyOperation[] = Array.isArray(rawData.operations) ? rawData.operations : [];
  const ledger: StockLedgerEntry[] = Array.isArray(rawData.ledger) ? rawData.ledger : [];
  const auditLog: AuditLogEntry[] = Array.isArray(rawData.auditLog) ? rawData.auditLog : [];
  const suppliers: string[] = Array.isArray(rawData.suppliers) ? rawData.suppliers : [];
  const dropdownOptions: DropdownOption[] = Array.isArray(rawData.dropdownOptions) ? rawData.dropdownOptions : [];
  const users: (Omit<User, 'password'> & { password?: string })[] = Array.isArray(rawData.users) ? rawData.users : [];

  if (products.length === 0) {
    throw new Error('Backup contains 0 products. Refusing to restore an empty catalog.');
  }
  if (!products.every(p => p && typeof p === 'object' && typeof p.productId === 'string' && typeof p.name === 'string')) {
    throw new Error('Backup product entries are malformed (missing productId or name).');
  }
  if (!stockItems.every(s => s && typeof s === 'object' && typeof s.productId === 'string')) {
    throw new Error('Backup stock entries are malformed (missing productId).');
  }

  return {
    schemaVersion: String(parsed.schemaVersion || '1.0'),
    appName: String(parsed.appName || 'MM Residency — Bar & Stock Management'),
    exportedAt: String(parsed.exportedAt || ''),
    exportedAtLocal: String(parsed.exportedAtLocal || parsed.exportedAt || 'Unknown date'),
    businessDate: typeof parsed.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.businessDate)
      ? parsed.businessDate
      : '',
    exportedBy: {
      username: String(parsed.exportedBy?.username || 'unknown'),
      fullName: String(parsed.exportedBy?.fullName || parsed.exportedBy?.username || 'Unknown'),
      role: String(parsed.exportedBy?.role || 'ADMIN'),
    },
    counts: {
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
    },
    data: {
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
    },
  };
}
