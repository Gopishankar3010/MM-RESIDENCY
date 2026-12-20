import React, { useState } from 'react';
import { useStock } from '../context/StockContext';
import { Home, Check, CreditCard, Banknote, Smartphone, Printer, Pencil, X } from 'lucide-react';
import { DailyOperation } from '../types';
import { getLocalTodayISO } from '../utils/dateUtils';

export const RoomsView: React.FC = () => {
  const { currentUser, businessDate, operations, saveDailyOperation, updateDailyOperation } = useStock();
  const isAdmin = currentUser?.role === 'ADMIN';
  const todayIso = getLocalTodayISO();
  const canEditOp = (op: DailyOperation) => isAdmin || op.date === todayIso;

  const [roomNo, setRoomNo] = useState('1');
  const [amount, setAmount] = useState('');
  const [payment, setPayment] = useState<'Cash' | 'UPI' | 'Card'>('Cash');
  const [guestName, setGuestName] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editRoomTarget, setEditRoomTarget] = useState<DailyOperation | null>(null);
  const [editRoomNo, setEditRoomNo] = useState('1');
  const [editAmount, setEditAmount] = useState('');
  const [editPayment, setEditPayment] = useState<'Cash' | 'UPI' | 'Card'>('Cash');
  const [editGuestName, setEditGuestName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const openEditRoomModal = (op: DailyOperation) => {
    const strippedGuest = op.name.replace(/^Room\s+\d+\s*(?:-\s*)?/i, '').trim();
    setEditRoomTarget(op);
    setEditRoomNo(String(op.roomNo || 1));
    setEditAmount(String(op.amount));
    setEditPayment((op.payment as 'Cash' | 'UPI' | 'Card') || 'Cash');
    setEditGuestName(strippedGuest);
    setEditError(null);
  };

  const handleSaveRoomEdit = async () => {
    if (!editRoomTarget) return;
    try {
      setEditError(null);
      const parsedRoom = Number(editRoomNo);
      const parsedAmt = Number(editAmount);
      if (!Number.isInteger(parsedRoom) || parsedRoom < 1 || parsedRoom > 9) {
        throw new Error('Room number must be between 1 and 9.');
      }
      if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
        throw new Error('Enter a valid positive rent amount.');
      }
      setIsSavingEdit(true);
      await updateDailyOperation(editRoomTarget.operationId, {
        roomNo: parsedRoom,
        amount: parsedAmt,
        payment: editPayment,
        note: editGuestName.trim()
      });
      setEditRoomTarget(null);
      setStatusMsg({
        type: 'ok',
        text: `Updated Room ${parsedRoom} rent to ${formatCurrency(parsedAmt)} (${editPayment}).`
      });
    } catch (err: any) {
      setEditError(err?.message || 'Failed to update room rent.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const formatCurrency = (val: number) => '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Room entries on this date
  const roomEntries = operations.filter(o => o.type === 'ROOM' && o.date === businessDate);
  const totalRoomRevenue = roomEntries.reduce((s, r) => s + r.amount, 0);

  // Taken rooms today
  const occupiedRoomNumbers = new Set(roomEntries.map(r => r.roomNo));

  const handleRecordRent = async () => {
    try {
      setStatusMsg(null);
      const parsedRoom = Number(roomNo);
      const parsedAmt = Number(amount);

      if (!parsedRoom || parsedRoom < 1 || parsedRoom > 9) {
        throw new Error('Room number must be between 1 and 9.');
      }
      if (!parsedAmt || parsedAmt <= 0) {
        throw new Error('Enter a valid rent amount.');
      }
      if (occupiedRoomNumbers.has(parsedRoom)) {
        throw new Error(`Room ${parsedRoom} already has a rent entry for ${businessDate}.`);
      }

      await saveDailyOperation({
        type: 'ROOM',
        date: businessDate,
        name: guestName.trim() ? `Room ${parsedRoom} - ${guestName.trim()}` : `Room ${parsedRoom}`,
        amount: parsedAmt,
        payment,
        roomNo: parsedRoom
      });

      setStatusMsg({
        type: 'ok',
        text: `Room ${parsedRoom} rent of ${formatCurrency(parsedAmt)} recorded successfully via ${payment}!`
      });

      setAmount('');
      setGuestName('');
    } catch (e: any) {
      setStatusMsg({ type: 'err', text: e.message });
    }
  };

  return (
    <div className="print-surface space-y-6">
      <div className="print-header text-center">
        <h1 className="text-xl font-black tracking-tight">MM RESIDENCY – INVENTORY & BAR MANAGEMENT</h1>
        <h2 className="text-sm font-bold uppercase tracking-wider mt-1">DAILY ROOM RENTALS & OCCUPANCY REPORT</h2>
        <div className="text-xs text-slate-600 mt-1">
          Business Date: {businessDate} · Occupancy: {occupiedRoomNumbers.size}/9 · Total Revenue: {formatCurrency(totalRoomRevenue)} · Printed: {new Date().toLocaleString('en-IN')}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest text-amber-600 dark:text-amber-400 uppercase">
            Lodging & Hospitality
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Rooms Rented
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Record guest lodging collections for Rooms 1 through 9 on {businessDate}
          </p>
        </div>

        <button
          onClick={() => window.print()}
          className="no-print flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Printer className="h-4 w-4" />
          <span>Print Room Report</span>
        </button>
      </div>

      {statusMsg && (
        <div
          className={`no-print rounded-xl border p-4 text-xs font-semibold ${
            statusMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* 9 Rooms Grid Status */}
      <div className="print-card rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Room Occupancy Overview ({occupiedRoomNumbers.size} of 9 Booked)
          </h2>
          <span className="font-mono text-xs font-bold text-emerald-600">
            Total Rent Today: {formatCurrency(totalRoomRevenue)}
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
          {Array.from({ length: 9 }, (_, i) => i + 1).map(r => {
            const isOccupied = occupiedRoomNumbers.has(r);
            const entry = roomEntries.find(e => e.roomNo === r);

            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  if (!isOccupied) setRoomNo(String(r));
                }}
                disabled={isOccupied}
                className={`rounded-xl p-3 text-center border transition-all ${
                  isOccupied
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : roomNo === String(r)
                    ? 'border-amber-500 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-950/40 dark:text-amber-200 ring-2 ring-amber-400'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <div className="text-[10px] font-bold uppercase text-slate-500">Room</div>
                <div className="font-mono text-lg font-black">{r}</div>
                <span className="text-[10px] block mt-0.5 font-semibold">
                  {isOccupied ? formatCurrency(entry?.amount || 0) : 'Available'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Entry Form */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Record Room Rent Receipt
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Room Number
            </label>
            <select
              value={roomNo}
              onChange={e => setRoomNo(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {Array.from({ length: 9 }, (_, i) => i + 1).map(r => (
                <option key={r} value={r} disabled={occupiedRoomNumbers.has(r)}>
                  Room {r} {occupiedRoomNumbers.has(r) ? '(Already Recorded)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Rent Amount (₹) *
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="e.g. 1500.00"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-xs font-bold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Payment Method *
            </label>
            <select
              value={payment}
              onChange={e => setPayment(e.target.value as 'Cash' | 'UPI' | 'Card')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="Cash">Cash Collection</option>
              <option value="UPI">UPI / GPay / PhonePe</option>
              <option value="Card">Debit / Credit Card</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Guest Name / Memo (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Mr. Vignesh"
              value={guestName}
              onChange={e => setGuestName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <button
          disabled={!amount || Number(amount) <= 0 || occupiedRoomNumbers.has(Number(roomNo))}
          onClick={handleRecordRent}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-40 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors"
        >
          Record Room Rent Receipt
        </button>
      </div>

      {/* Room Entries History on Current Date */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Room Collections Log ({businessDate})
        </h2>

        <div className="print-card rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="print-table-wrap overflow-x-auto">
            <table className="print-table w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60 font-bold uppercase text-[10px] text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Room #</th>
                  <th className="py-3 px-4">Rent Amount</th>
                  <th className="py-3 px-4">Payment Channel</th>
                  <th className="py-3 px-4">Guest Reference</th>
                  <th className="py-3 px-4">Recorded By</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="no-print py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {roomEntries.length > 0 ? (
                  roomEntries.map(r => (
                    <tr key={r.operationId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-amber-600">Room {r.roomNo}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-600">
                        {formatCurrency(r.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          {r.payment === 'Cash' && <Banknote className="h-3.5 w-3.5 text-emerald-600" />}
                          {r.payment === 'UPI' && <Smartphone className="h-3.5 w-3.5 text-blue-600" />}
                          {r.payment === 'Card' && <CreditCard className="h-3.5 w-3.5 text-purple-600" />}
                          <span>{r.payment}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{r.name}</td>
                      <td className="py-3 px-4 text-slate-500">{r.createdBy}</td>
                      <td className="py-3 px-4">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {r.status}
                        </span>
                      </td>
                      <td className="no-print py-3 px-4 text-right">
                        {canEditOp(r) ? (
                          <button
                            type="button"
                            title={`Edit Room ${r.roomNo} collection`}
                            aria-label={`Edit Room ${r.roomNo} collection`}
                            onClick={() => openEditRoomModal(r)}
                            className="inline-flex items-center justify-center rounded-md p-1.5 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      No rooms rented yet for {businessDate}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* POPUP MODAL: Edit Room Rent Entry */}
      {editRoomTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Room Rent Receipt
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Date: {editRoomTarget.date} · Normal Counter Daily Sales difference updates automatically
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditRoomTarget(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
                {editError}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Room Number *
                  </label>
                  <select
                    value={editRoomNo}
                    onChange={e => setEditRoomNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {Array.from({ length: 9 }, (_, i) => i + 1).map(r => {
                      const takenByOther = roomEntries.some(
                        e => e.operationId !== editRoomTarget.operationId && e.roomNo === r
                      );
                      return (
                        <option key={r} value={r} disabled={takenByOther}>
                          Room {r} {takenByOther ? '(Booked)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Payment Method *
                  </label>
                  <select
                    value={editPayment}
                    onChange={e => setEditPayment(e.target.value as 'Cash' | 'UPI' | 'Card')}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Cash">Cash Collection</option>
                    <option value="UPI">UPI / GPay / PhonePe</option>
                    <option value="Card">Debit / Credit Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Rent Amount (₹) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={editAmount}
                  onChange={e => setEditAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-xs font-bold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Guest Name / Memo (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Vignesh"
                  value={editGuestName}
                  onChange={e => setEditGuestName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditRoomTarget(null)}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingEdit || !editAmount || Number(editAmount) <= 0}
                onClick={handleSaveRoomEdit}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
