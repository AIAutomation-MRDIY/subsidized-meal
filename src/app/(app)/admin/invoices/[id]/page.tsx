import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getLocale } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';
import { can } from '@/lib/rbac';
import { formatSen } from '@/lib/money';
import { formatWeekRange } from '@/lib/cycle';
import { ActionForm } from '@/components/action-form';
import { Section } from '@/components/ui';
import {
  editInvoiceDetails,
  approveInvoice,
  markInvoicePaid,
  deleteInvoice,
} from '../actions';
import { DeleteInvoiceButton } from './delete-button';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, string> = {
  PENDING:  'Pending review',
  APPROVED: 'Approved',
  PAID:     'Paid',
  DISPUTED: 'Disputed',
};

const STATUS_BADGE: Record<string, string> = {
  PENDING:  'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  PAID:     'bg-blue-100 text-blue-800',
  DISPUTED: 'bg-red-100 text-red-800',
};

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

  const canManage = user.superAdmin || can(user.role, 'invoice:manage');
  const canPay    = user.superAdmin || can(user.role, 'invoice:pay');
  if (!canManage && !canPay) redirect('/forbidden');

  const locale = await getLocale();

  const [inv, companies] = await Promise.all([
    prisma.vendorInvoice.findUnique({
      where: { id },
      include: {
        restaurant: { select: { name: true } },
        cycle:      { select: { serviceWeekStart: true } },
        company:    { select: { id: true, name: true, code: true } },
        uploadedBy: { select: { name: true } },
        reviewedBy: { select: { name: true } },
      },
    }),
    prisma.companyInfo.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    }),
  ]);
  if (!inv) notFound();

  const senToRm = (s: number) => (s / 100).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link href="/admin/invoices" className="hover:text-slate-700">Vendor Invoices</Link>
        <span>/</span>
        <span className="text-slate-900">{inv.restaurant.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{inv.restaurant.name}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {formatWeekRange(inv.cycle.serviceWeekStart, locale)}
            {inv.invoiceNumber ? ` · ${inv.invoiceNumber}` : ''}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_BADGE[inv.status] ?? 'bg-slate-100 text-slate-600'}`}>
          {STATUS_LABEL[inv.status] ?? inv.status}
        </span>
      </div>

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-3">

        {/* Left — invoice info + edit (takes 2 of 3 columns) */}
        <div className="space-y-6 lg:col-span-2">
          <Section title="Invoice Details">
            <dl className="divide-y divide-slate-100">
              {[
                { label: 'Restaurant',    value: inv.restaurant.name },
                { label: 'Service Week',  value: formatWeekRange(inv.cycle.serviceWeekStart, locale) },
                { label: 'Entity',        value: inv.company ? `${inv.company.name} (${inv.company.code})` : '—' },
                { label: 'Invoice No.',   value: inv.invoiceNumber ?? '—' },
                {
                  label: 'Invoice Date',
                  value: inv.invoiceDate
                    ? new Date(inv.invoiceDate).toLocaleDateString(locale)
                    : '—',
                },
                { label: 'Amount',        value: formatSen(inv.amountSen) },
                { label: 'Uploaded By',   value: inv.uploadedBy?.name ?? '—' },
                {
                  label: 'Uploaded At',
                  value: inv.uploadedAt.toLocaleDateString(locale, {
                    day: 'numeric', month: 'short', year: 'numeric',
                  }),
                },
                ...(inv.reviewedBy   ? [{ label: 'Approved By',    value: inv.reviewedBy.name }] : []),
                ...(inv.reviewNote   ? [{ label: 'Payment Ref',     value: inv.reviewNote }] : []),
                ...(inv.notes        ? [{ label: 'Internal Notes',  value: inv.notes }] : []),
              ].map(({ label, value }) => (
                <div key={label} className="flex items-baseline gap-4 px-5 py-3">
                  <dt className="w-36 shrink-0 text-xs font-medium text-slate-500">{label}</dt>
                  <dd className="text-sm text-slate-900">{value}</dd>
                </div>
              ))}
              <div className="flex items-baseline gap-4 px-5 py-3">
                <dt className="w-36 shrink-0 text-xs font-medium text-slate-500">File</dt>
                <dd className="text-sm">
                  {inv.fileUrl ? (
                    <a
                      href={`/api/invoices/${inv.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-700 hover:underline"
                    >
                      {inv.fileName ?? 'View file'}
                    </a>
                  ) : (
                    <span className="text-slate-400">No file attached</span>
                  )}
                </dd>
              </div>
            </dl>
          </Section>

          {/* Admin: edit invoice details */}
          {canManage && (
            <Section title="Edit Details">
              <div className="px-5 py-4">
                <ActionForm action={editInvoiceDetails} submitLabel="Save Changes">
                  <input type="hidden" name="id" value={inv.id} />
                  <div className="space-y-4">
                    <div>
                      <label className="label" htmlFor="companyId">Entity *</label>
                      <select
                        id="companyId"
                        name="companyId"
                        required
                        defaultValue={inv.company?.id ?? ''}
                        className="input mt-1"
                      >
                        <option value="">Select entity…</option>
                        {companies.map((co) => (
                          <option key={co.id} value={co.id}>{co.name} ({co.code})</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="invoiceNumber">Invoice Number *</label>
                        <input
                          id="invoiceNumber"
                          name="invoiceNumber"
                          required
                          defaultValue={inv.invoiceNumber ?? ''}
                          className="input mt-1"
                          placeholder="INV-2024-001"
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="invoiceDate">Invoice Date *</label>
                        <input
                          id="invoiceDate"
                          type="date"
                          name="invoiceDate"
                          required
                          defaultValue={inv.invoiceDate ? new Date(inv.invoiceDate).toISOString().slice(0, 10) : ''}
                          className="input mt-1"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="label" htmlFor="amountSen">Amount (RM) *</label>
                      <div className="relative mt-1">
                        <span className="absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">RM</span>
                        <input
                          id="amountSen"
                          name="amountSen"
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          defaultValue={senToRm(inv.amountSen)}
                          className="input pl-9"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="label" htmlFor="notes">Internal Notes</label>
                      <textarea
                        id="notes"
                        name="notes"
                        rows={2}
                        defaultValue={inv.notes ?? ''}
                        className="input mt-1"
                      />
                    </div>

                    <div>
                      <label className="label">
                        {inv.fileUrl ? 'Replace File (optional)' : 'Attach File (optional)'}
                      </label>
                      <input
                        type="file"
                        name="invoiceFile"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="mt-1 block w-full text-sm text-slate-600
                          file:mr-3 file:rounded-md file:border-0
                          file:bg-slate-100 file:px-3 file:py-1.5
                          file:text-sm file:font-medium file:text-slate-700
                          hover:file:bg-slate-200 cursor-pointer"
                      />
                      <p className="mt-1 text-xs text-slate-400">
                        {inv.fileUrl
                          ? `Current: ${inv.fileName ?? 'uploaded file'}. Upload to replace.`
                          : 'PDF, PNG, JPEG or WEBP — max 10 MB.'}
                      </p>
                    </div>
                  </div>
                </ActionForm>
              </div>
            </Section>
          )}
        </div>

        {/* Right — status actions (1 of 3 columns) */}
        <div className="space-y-6">

          {/* Admin: approve */}
          {canManage && inv.status === 'PENDING' && (
            <Section title="Admin Approval">
              <div className="px-5 py-4">
                <p className="mb-4 text-sm text-slate-600">
                  Once HOD approval is obtained, mark this invoice as approved so Finance can process payment.
                </p>
                <ActionForm action={approveInvoice} submitLabel="Approve Invoice" submitClassName="btn-primary w-full">
                  <input type="hidden" name="id" value={inv.id} />
                </ActionForm>
              </div>
            </Section>
          )}

          {/* Finance: mark as paid */}
          {canPay && inv.status === 'APPROVED' && (
            <Section title="Payment">
              <div className="px-5 py-4">
                <p className="mb-4 text-sm text-slate-600">
                  Confirm that payment has been processed for this invoice.
                </p>
                <ActionForm action={markInvoicePaid} submitLabel="Mark as Paid" submitClassName="btn-primary w-full">
                  <input type="hidden" name="id" value={inv.id} />
                  <div className="mb-3">
                    <label className="label" htmlFor="payReviewNote">Payment reference (optional)</label>
                    <input
                      id="payReviewNote"
                      name="reviewNote"
                      className="input mt-1"
                      placeholder="e.g. TT ref, cheque no…"
                    />
                  </div>
                </ActionForm>
              </div>
            </Section>
          )}

          {/* Status info when no action needed */}
          {inv.status === 'PAID' && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-4">
              <p className="text-sm font-medium text-blue-900">Invoice paid</p>
              {inv.reviewNote && (
                <p className="mt-1 text-xs text-blue-700">{inv.reviewNote}</p>
              )}
              {inv.reviewedBy && (
                <p className="mt-1 text-xs text-blue-600">By {inv.reviewedBy.name}</p>
              )}
            </div>
          )}

          {inv.status === 'APPROVED' && !canPay && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
              <p className="text-sm font-medium text-emerald-900">Approved — awaiting payment</p>
              <p className="mt-1 text-xs text-emerald-700">Finance will process payment for this invoice.</p>
            </div>
          )}

          {/* Admin: delete */}
          {canManage && inv.status !== 'PAID' && (
            <Section title="Danger Zone">
              <div className="px-5 py-4">
                <p className="mb-3 text-sm text-slate-600">Permanently delete this invoice.</p>
                <form action={deleteInvoice}>
                  <input type="hidden" name="id" value={inv.id} />
                  <DeleteInvoiceButton />
                </form>
              </div>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
