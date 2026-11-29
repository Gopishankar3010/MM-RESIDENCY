import { CounterLocation, DailyOperation, DailySalesReport } from '../types';

export const roundCurrency = (value: number): number =>
  Math.round((Number(value) || 0) * 100) / 100;

export interface NormalCashOutflowBreakdown {
  expensesTotal: number;
  wagesTotal: number;
  combinedTotal: number;
}

export interface NormalRoomRentBreakdown {
  roomCash: number;
  roomUpi: number;
  roomTotal: number;
  roomCount: number;
}

/**
 * Approved Shop Expenses and Staff Wages totals for `date`.
 * Paid directly out of the Normal Counter cash drawer.
 */
export const getNormalCashBreakdownForDate = (
  operations: DailyOperation[],
  date: string
): NormalCashOutflowBreakdown => {
  if (!date) return { expensesTotal: 0, wagesTotal: 0, combinedTotal: 0 };
  let expensesTotal = 0;
  let wagesTotal = 0;
  operations.forEach(o => {
    if (o.date !== date || o.status !== 'Approved') return;
    if (o.type === 'EXPENSE') expensesTotal += Number(o.amount) || 0;
    else if (o.type === 'WAGE') wagesTotal += Number(o.amount) || 0;
  });
  const cleanExp = roundCurrency(expensesTotal);
  const cleanWages = roundCurrency(wagesTotal);
  return {
    expensesTotal: cleanExp,
    wagesTotal: cleanWages,
    combinedTotal: roundCurrency(cleanExp + cleanWages),
  };
};

/**
 * Approved Room Rent collections for `date` from the Room Rent tab.
 * Collected through the Normal Counter staff drawer (Cash / UPI / Card).
 */
export const getNormalRoomRentBreakdownForDate = (
  operations: DailyOperation[],
  date: string
): NormalRoomRentBreakdown => {
  if (!date) return { roomCash: 0, roomUpi: 0, roomTotal: 0, roomCount: 0 };
  let roomCash = 0;
  let roomUpi = 0;
  let roomCount = 0;
  operations.forEach(o => {
    if (o.date !== date || o.status !== 'Approved' || o.type !== 'ROOM') return;
    const amt = Number(o.amount) || 0;
    roomCount += 1;
    if (o.payment === 'Cash') roomCash += amt;
    else roomUpi += amt;
  });
  const cleanCash = roundCurrency(roomCash);
  const cleanUpi = roundCurrency(roomUpi);
  return {
    roomCash: cleanCash,
    roomUpi: cleanUpi,
    roomTotal: roundCurrency(cleanCash + cleanUpi),
    roomCount,
  };
};

export const getNormalRoomRentForDate = (
  operations: DailyOperation[],
  date: string
): number => getNormalRoomRentBreakdownForDate(operations, date).roomTotal;

/**
 * Total approved Shop Expenses & Staff Wages on `date`.
 * Staff pay these directly out of the Normal Counter cash drawer.
 */
export const getNormalCashOutflowsForDate = (
  operations: DailyOperation[],
  date: string
): number => getNormalCashBreakdownForDate(operations, date).combinedTotal;

/**
 * Portion of Shop Expenses & Wages on `date` credited against Normal Counter
 * inflows (liquor sales + synced room rent). Any remainder stays unabsorbed
 * for Consolidated Net Surplus calculation.
 */
export const getNormalExpenseCredit = (
  counter: CounterLocation,
  grossSalesValue: number,
  operations: DailyOperation[],
  date: string,
  roomRentTotal = 0
): number => {
  if (counter !== 'NORMAL') return 0;
  const totalOutflows = getNormalCashOutflowsForDate(operations, date);
  const cleanDrawerInflow = roundCurrency(Math.max(0, grossSalesValue) + Math.max(0, roomRentTotal));
  if (totalOutflows <= 0 || cleanDrawerInflow <= 0) return 0;
  return roundCurrency(Math.min(totalOutflows, cleanDrawerInflow));
};

export interface ShiftReconciliationSummary {
  grossSalesValue: number;
  roomRentTotal: number;
  roomRentCash: number;
  roomRentUpi: number;
  acCharges: number;
  shopOutflowsTotal: number;
  shopOutflowsCredited: number;
  expectedDrawerTotal: number;
  collectedTotal: number;
  staffDifference: number;
}

export const computeShiftReconciliation = (params: {
  counter: CounterLocation;
  date: string;
  grossSalesValue: number;
  cashAmount: number;
  upiAmount: number;
  cardAmount?: number;
  acCharges?: number;
  recordedAmountFallback?: number;
  operations: DailyOperation[];
}): ShiftReconciliationSummary => {
  const grossSalesValue = roundCurrency(params.grossSalesValue);
  const roomRent =
    params.counter === 'NORMAL'
      ? getNormalRoomRentBreakdownForDate(params.operations, params.date)
      : { roomCash: 0, roomUpi: 0, roomTotal: 0, roomCount: 0 };
  const acCharges = params.counter === 'AC' ? roundCurrency(params.acCharges || 0) : 0;
  const shopOutflowsTotal =
    params.counter === 'NORMAL' ? getNormalCashOutflowsForDate(params.operations, params.date) : 0;
  const shopOutflowsCredited = getNormalExpenseCredit(
    params.counter,
    grossSalesValue,
    params.operations,
    params.date,
    roomRent.roomTotal
  );
  const expectedDrawerTotal = roundCurrency(
    grossSalesValue + roomRent.roomTotal + acCharges - shopOutflowsCredited
  );
  const componentSum = roundCurrency(
    (Number(params.cashAmount) || 0) +
      (Number(params.upiAmount) || 0) +
      (Number(params.cardAmount) || 0) +
      acCharges
  );
  const collectedTotal =
    componentSum === 0 && (Number(params.recordedAmountFallback) || 0) > 0
      ? roundCurrency(params.recordedAmountFallback || 0)
      : componentSum;
  const staffDifference = roundCurrency(collectedTotal - expectedDrawerTotal);

  return {
    grossSalesValue,
    roomRentTotal: roomRent.roomTotal,
    roomRentCash: roomRent.roomCash,
    roomRentUpi: roomRent.roomUpi,
    acCharges,
    shopOutflowsTotal,
    shopOutflowsCredited,
    expectedDrawerTotal,
    collectedTotal,
    staffDifference,
  };
};

export const getReportReconciliation = (
  report: DailySalesReport,
  operations: DailyOperation[]
): ShiftReconciliationSummary =>
  computeShiftReconciliation({
    counter: report.counter,
    date: report.date,
    grossSalesValue: report.totalSalesValue || 0,
    cashAmount: report.cashAmount || 0,
    upiAmount: report.upiAmount || 0,
    cardAmount: report.cardAmount || 0,
    acCharges: report.acCharges || 0,
    recordedAmountFallback: report.recordedAmount || 0,
    operations,
  });
