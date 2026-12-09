import React, { useState } from 'react';
import { Pencil, Pill, Plus, Search, Shield, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { Medicine, PatientContextInfo } from '../types';
import { formatTime12h } from '../utils/format';

interface MedicinesPageProps {
  medicines: Medicine[];
  patientContext: PatientContextInfo;
  lowStockAlert: boolean;
  initialOpenForm?: boolean;
  onResetQuickOpen?: () => void;
  onCreateMedicine: (payload: {
    name: string;
    instructions: string;
    times: string[];
    stock: number;
  }) => Promise<boolean>;
  onUpdateMedicine: (
    id: string,
    payload: {
      name: string;
      instructions: string;
      times: string[];
      stock: number;
    }
  ) => Promise<boolean>;
  onDeleteMedicine: (id: string) => Promise<void>;
  onValidationError: (msg: string) => void;
  onSuccessMessage: (msg: string) => void;
}

export function MedicinesPage({
  medicines,
  patientContext,
  lowStockAlert,
  initialOpenForm = false,
  onResetQuickOpen,
  onCreateMedicine,
  onUpdateMedicine,
  onDeleteMedicine,
  onValidationError,
  onSuccessMessage,
}: MedicinesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(initialOpenForm);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [times, setTimes] = useState<string[]>(['09:00']);
  const [stock, setStock] = useState('15');
  const [instructions, setInstructions] = useState('');

  // AI Prescription Label Extractor state
  const [labelText, setLabelText] = useState('');
  const [aiExtracting, setAiExtracting] = useState(false);

  const openAddForm = () => {
    setEditingMedId(null);
    setName('');
    setTimes(['09:00']);
    setStock('15');
    setInstructions('');
    setLabelText('');
    setShowForm(true);
    onResetQuickOpen?.();
  };

  const openEditForm = (med: Medicine) => {
    setEditingMedId(med.id);
    setName(med.name);
    const medTimes =
      med.schedules && med.schedules.length > 0
        ? med.schedules.map((s) => s.localTime)
        : [med.time || '09:00'];
    setTimes(medTimes);
    setStock(String(med.stock));
    setInstructions(med.labelInstructions || med.instructions);
    setLabelText('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingMedId(null);
    onResetQuickOpen?.();
  };

  const handleExtractWithAI = async () => {
    if (!labelText.trim()) {
      onValidationError('Paste your prescription label text before running the AI extractor.');
      return;
    }
    setAiExtracting(true);
    try {
      const res = await api.parsePrescriptionLabel(labelText.trim());
      if (res.extracted.name) setName(res.extracted.name);
      if (res.extracted.labelInstructions) setInstructions(res.extracted.labelInstructions);
      if (res.extracted.times && res.extracted.times.length > 0) {
        setTimes(res.extracted.times);
      }
      if (res.extracted.stock !== null) {
        setStock(String(res.extracted.stock));
      }
      onSuccessMessage(
        `[${res.providerLabel}] Extracted schedule fields from your label text. Please review and click Save Medicine.`
      );
    } catch (err) {
      onValidationError((err as Error).message);
    } finally {
      setAiExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedInst = instructions.trim();
    const trimmedStock = stock.trim();
    const cleanTimes = [...new Set(times.map((t) => t.trim()).filter(Boolean))];

    if (!trimmedName || cleanTimes.length === 0 || !trimmedInst || trimmedStock === '') {
      onValidationError('Please fill out all required medicine and schedule fields.');
      return;
    }

    const parsedStock = Number(trimmedStock);
    if (Number.isNaN(parsedStock) || parsedStock < 0) {
      onValidationError('Available stock must be a valid number (0 or higher).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        times: cleanTimes,
        stock: Math.floor(parsedStock),
        instructions: trimmedInst,
      };
      const ok = editingMedId
        ? await onUpdateMedicine(editingMedId, payload)
        : await onCreateMedicine(payload);
      if (ok) {
        closeForm();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredMeds = medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      (m.labelInstructions || m.instructions).toLowerCase().includes(q)
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[26px] font-bold tracking-tight text-[#0f172a]">
            Medicines Management
          </h1>
          <p className="mt-1 mb-0 text-sm text-[#64748b]">
            {patientContext.isCaregiverMode
              ? `Viewing ${patientContext.patientName}'s prescribed medicines and schedules.`
              : 'Manage your prescribed medicines, instructions, daily schedule times, and available stock.'}
          </p>
        </div>

        {patientContext.canEditMedicines ? (
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0284c7] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0369a1]"
          >
            <Plus className="h-4 w-4" />
            Add Medicine
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#64748b]">
            <Shield className="h-4 w-4" />
            Caregiver Mode (Prescriptions Read-Only)
          </span>
        )}
      </div>

      {showForm && patientContext.canEditMedicines && (
        <div className="mb-6 rounded-2xl border border-[#bae6fd] bg-[#f8fafc] p-6 shadow-xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
            <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[#0f172a]">
              <Pill className="h-5 w-5" />
              {editingMedId ? 'Edit Medicine & Schedules' : 'Add New Prescribed Medicine'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
          </div>

          {/* AI-Assisted Prescription Label Extractor */}
          {!editingMedId && (
            <div className="mb-5 rounded-xl border border-[#bae6fd] bg-[#f0f9ff] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#0369a1]">
                  <Sparkles className="h-4 w-4" />
                  AI-Assisted Label Extractor (Labelled Mock — Organizes existing label text only)
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <input
                  type="text"
                  value={labelText}
                  onChange={(e) => setLabelText(e.target.value)}
                  placeholder='Paste label e.g. "Metformin 500mg — Take 1 tablet twice daily at 8:00 AM and 8:00 PM with meals. Qty: 60"'
                  className="min-w-[240px] flex-1 rounded-lg border border-[#bae6fd] bg-white px-3 py-2 text-sm text-[#0f172a] focus:border-[#0284c7] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={aiExtracting}
                  onClick={handleExtractWithAI}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284c7] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
                >
                  <Sparkles className="h-4 w-4" />
                  {aiExtracting ? 'Extracting...' : 'Auto-Fill from Label'}
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#334155]" htmlFor="med-name-input">
                  Medicine Name *
                </label>
                <input
                  id="med-name-input"
                  type="text"
                  placeholder="e.g., Aethelgard 10mg"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#334155]" htmlFor="med-stock-input">
                  Available Stock (Units) *
                </label>
                <input
                  id="med-stock-input"
                  type="number"
                  min={0}
                  max={9999}
                  placeholder="e.g., 30"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#334155]">
                    Daily Schedule Times (Stored in `schedules` collection) *
                  </span>
                  <button
                    type="button"
                    onClick={() => setTimes((prev) => [...prev, '20:00'])}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#e2e8f0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0369a1] hover:bg-[#e0f2fe]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Time Slot
                  </button>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {times.map((t, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-1.5"
                    >
                      <input
                        type="time"
                        value={t}
                        aria-label={`Schedule time ${idx + 1}`}
                        onChange={(e) => {
                          const next = [...times];
                          next[idx] = e.target.value;
                          setTimes(next);
                        }}
                        className="border-none bg-transparent text-sm text-[#0f172a] focus:outline-none"
                        required
                      />
                      {times.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTimes((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove time slot"
                          className="cursor-pointer rounded p-0.5 text-[#64748b] hover:bg-[#fee2e2] hover:text-[#b91c1c]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label className="text-[13px] font-semibold text-[#334155]" htmlFor="med-inst-input">
                  Prescription Label / Instructions *
                </label>
                <input
                  id="med-inst-input"
                  type="text"
                  placeholder="Enter instructions exactly as written on your prescription label"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#64748b]">
                Note: Only enter medicines from your existing doctor&apos;s prescription.
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={closeForm}
                  className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex cursor-pointer items-center rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-55"
                >
                  {submitting ? 'Saving...' : editingMedId ? 'Save Changes' : 'Save Medicine'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="mb-4.5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] max-w-[400px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-[#64748b]" />
            <input
              type="search"
              placeholder="Search medicines by name or instruction..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-[#e2e8f0] bg-white py-2.5 pr-3 pl-9.5 text-sm text-[#0f172a] focus:border-[#0284c7] focus:ring-3 focus:ring-[#0284c7]/15 focus:outline-none"
            />
          </div>
          <div className="text-[13px] font-medium text-[#64748b]">
            Showing {filteredMeds.length} of {medicines.length} medicines
          </div>
        </div>

        {filteredMeds.length === 0 ? (
          <div className="px-5 py-10 text-center text-[#64748b]">
            <div className="mb-3 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#f1f5f9] text-[#0284c7]">
              <Pill className="h-6 w-6" />
            </div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-[#0f172a]">
              {searchQuery
                ? 'No medicines match your search'
                : 'No medicines in this list yet'}
            </h3>
            <p className="mx-auto mb-4 max-w-[380px] text-sm">
              {searchQuery
                ? 'Try searching for another medicine name or clear the search box.'
                : patientContext.canEditMedicines
                  ? 'Click "Add Medicine" above to add an existing prescription to your tracker.'
                  : 'This patient has no recorded medicines yet.'}
            </p>
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
              >
                Clear Search
              </button>
            ) : (
              patientContext.canEditMedicines && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0369a1]"
                >
                  <Plus className="h-4 w-4" />
                  Add Medicine
                </button>
              )
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4.5 md:grid-cols-2 lg:grid-cols-3">
            {filteredMeds.map((med) => {
              const isConfirming = confirmDeleteId === med.id;
              const isLow = lowStockAlert && med.stock <= 5;
              const medTimes =
                med.schedules && med.schedules.length > 0
                  ? med.schedules.map((s) => formatTime12h(s.localTime)).join(', ')
                  : formatTime12h(med.time);

              return (
                <div
                  key={med.id}
                  className="flex h-full flex-col justify-between gap-4 rounded-xl border border-[#e2e8f0] bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="m-0 text-[17px] font-bold text-[#0f172a]">{med.name}</h3>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ${
                          isLow
                            ? 'bg-[#fef3c7] text-[#b45309]'
                            : 'bg-[#d1fae5] text-[#047857]'
                        }`}
                      >
                        Stock: {med.stock}
                      </span>
                    </div>
                    <div className="mt-2 rounded-lg border-l-3 border-[#10b981] bg-[#f1f5f9] px-2.5 py-2 text-[13px] text-[#334155]">
                      {med.labelInstructions || med.instructions}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-3 text-[13px]">
                    <span className="font-semibold text-[#64748b]">
                      Scheduled: <strong className="text-[#0369a1]">{medTimes}</strong>
                    </span>
                    {patientContext.canEditMedicines && (
                      <div className="flex gap-2">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteMedicine(med.id);
                                setConfirmDeleteId(null);
                              }}
                              className="inline-flex cursor-pointer items-center rounded-lg border border-[#fecaca] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fee2e2]"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex cursor-pointer items-center rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(med)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#334155] transition hover:bg-[#f1f5f9]"
                            >
                              <Pencil className="h-[15px] w-[15px]" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(med.id)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#fecaca] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fee2e2]"
                            >
                              <Trash2 className="h-[15px] w-[15px]" />
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
