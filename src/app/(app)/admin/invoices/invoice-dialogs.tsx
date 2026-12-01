'use client';

import { Dialog } from '@/components/dialog';
import { ActionForm } from '@/components/action-form';
import { uploadInvoice } from './actions';

// ── Types ────────────────────────────────────────────────────────────────────

type Cycle      = { id: string; serviceWeekStart: Date };
type Restaurant = { id: string; name: string };
type Company    = { id: string; name: string; code: string };

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatWeek(date: Date, locale: string): string {
  const start = new Date(date);
  const end   = new Date(date);
  end.setUTCDate(end.getUTCDate() + 4); // Mon–Fri
  const fmt = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const year = end.getUTCFullYear();
  return `${fmt(start)} - ${fmt(end)} ${year}`;
}

// ── File input helper ─────────────────────────────────────────────────────────

function FileField({ label = 'Invoice File', hint }: { label?: string; hint?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input
        type="file"
        name="invoiceFile"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        className="block w-full text-sm text-slate-600
          file:mr-3 file:rounded-md file:border-0
          file:bg-slate-100 file:px-3 file:py-1.5
          file:text-sm file:font-medium file:text-slate-700
          hover:file:bg-slate-200 cursor-pointer"
      />
      <p className="mt-1 text-xs text-slate-400">
        {hint ?? 'PDF, PNG, JPEG or WEBP — max 10 MB. Stored on the server.'}
      </p>
    </div>
  );
}

// ── Upload dialog ─────────────────────────────────────────────────────────────

export function InvoiceUploadDialog({
  cycles,
  restaurants,
  companies,
  locale,
}: {
  cycles:      Cycle[];
  restaurants: Restaurant[];
  companies:   Company[];
  locale:      string;
}) {
  return (
    <Dialog
      trigger={(open) => (
        <button type="button" onClick={open} className="btn-primary btn-sm">
          + Upload Invoice
        </button>
      )}
      title="Upload Vendor Invoice"
      width="max-w-xl"
    >
      {(close) => (
        <ActionForm
          action={uploadInvoice}
          submitLabel="Upload Invoice"
          onSuccess={close}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Restaurant *</label>
              <select name="restaurantId" required className="input">
                <option value="">Select restaurant…</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Service Week *</label>
              <select name="cycleId" required className="input">
                <option value="">Select week…</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatWeek(c.serviceWeekStart, locale)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Entity *</label>
            <select name="companyId" required className="input">
              <option value="">Select entity…</option>
              {companies.map((co) => (
                <option key={co.id} value={co.id}>{co.name} ({co.code})</option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Invoice Number *</label>
              <input
                name="invoiceNumber"
                required
                className="input"
                placeholder="e.g. INV-2024-001"
              />
            </div>
            <div>
              <label className="label">Invoice Date *</label>
              <input type="date" name="invoiceDate" required className="input" />
            </div>
          </div>

          <div>
            <label className="label">Amount (RM) *</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">
                RM
              </span>
              <input
                name="amountSen"
                type="number"
                step="0.01"
                min="0.01"
                required
                className="input pl-9"
                placeholder="0.00"
              />
            </div>
          </div>

          <FileField label="Invoice File *" />

          <div>
            <label className="label">Internal Notes</label>
            <textarea
              name="notes"
              rows={2}
              className="input"
              placeholder="Any notes for finance review…"
            />
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

