import { Check, History, SkipForward } from 'lucide-react';
import { useState } from 'react';
import type { DoseLog } from '../types';
import { formatReadableDate, formatTime12h } from '../utils/format';

interface HistoryPageProps {
  history: DoseLog[];
}

export function HistoryPage({ history }: HistoryPageProps) {
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Taken' | 'Skipped'>('ALL');

  const filteredHistory = history.filter((rec) => {
    const matchesDate = !dateFilter || rec.date === dateFilter;
    const matchesStatus = statusFilter === 'ALL' || rec.status === statusFilter;
    return matchesDate && matchesStatus;
  });

  const takenCount = filteredHistory.filter((r) => r.status === 'Taken').length;
  const skippedCount = filteredHistory.filter((r) => r.status === 'Skipped').length;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">Dose History</h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            Review all previously recorded Taken and Skipped doses by date and status.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d1fae5] px-3 py-1 text-[13px] font-semibold text-[#047857]">
            <Check className="h-4 w-4" />
            Taken: {takenCount}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] px-3 py-1 text-[13px] font-semibold text-[#b45309]">
            <SkipForward className="h-4 w-4" />
            Skipped: {skippedCount}
          </span>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-4.5 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-[180px] flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="history-date-filter">
                Filter by Date
              </label>
              <input
                id="history-date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
              />
            </div>

            <div className="flex min-w-[180px] flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-[#334155]" htmlFor="history-status-filter">
                Filter by Status
              </label>
              <select
                id="history-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Taken' | 'Skipped')}
                className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="Taken">Taken Only</option>
                <option value="Skipped">Skipped Only</option>
              </select>
            </div>

            {(dateFilter || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('ALL');
                }}
                className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="px-5 py-10 text-center text-[#64748b]">
            <div className="mb-3 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#f1f5f9] text-[#0284c7]">
              <History className="h-6 w-6" />
            </div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-[#0f172a]">
              No dose history records found
            </h3>
            <p className="mx-auto mb-4 max-w-[380px] text-sm">
              {dateFilter || statusFilter !== 'ALL'
                ? 'No records match your selected date or status filter.'
                : 'Dose records will appear here as soon as you mark medicines as Taken or Skipped.'}
            </p>
            {(dateFilter || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('ALL');
                }}
                className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#e2e8f0]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3 font-semibold whitespace-nowrap text-[#334155]">
                    Medicine Name
                  </th>
                  <th className="border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3 font-semibold whitespace-nowrap text-[#334155]">
                    Scheduled Date
                  </th>
                  <th className="border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3 font-semibold whitespace-nowrap text-[#334155]">
                    Scheduled Time
                  </th>
                  <th className="border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3 font-semibold whitespace-nowrap text-[#334155]">
                    Recorded At
                  </th>
                  <th className="border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3 font-semibold whitespace-nowrap text-[#334155]">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((rec) => {
                  const isTaken = rec.status === 'Taken';
                  return (
                    <tr key={rec.id} className="border-b border-[#e2e8f0] last:border-b-0 hover:bg-[#f8fafc]">
                      <td className="px-4 py-3.5 font-semibold text-[#0f172a]">
                        {rec.medicineName}
                      </td>
                      <td className="px-4 py-3.5 text-[#0f172a]">
                        {formatReadableDate(rec.date)}
                      </td>
                      <td className="px-4 py-3.5 text-[#0f172a]">{formatTime12h(rec.time)}</td>
                      <td className="px-4 py-3.5 text-[#64748b]">{rec.recordedAt || '—'}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ${
                            isTaken
                              ? 'bg-[#d1fae5] text-[#047857]'
                              : 'bg-[#fef3c7] text-[#b45309]'
                          }`}
                        >
                          {isTaken ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <SkipForward className="h-4 w-4" />
                          )}
                          {rec.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
