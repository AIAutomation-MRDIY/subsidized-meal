'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { put, del } from '@vercel/blob';

import { prisma } from '@/lib/prisma';
import { assertCapability } from '@/lib/session';
import { audit } from '@/lib/orders';
import { sendEmail } from '@/lib/email';
import { invoiceUploadedAdminEmail } from '@/lib/email-templates';
import { createAdminNotification } from '@/lib/notifications';
import { formatWeekRange } from '@/lib/cycle';
import type { ActionState } from '@/components/action-form';

function isBlobUrl(url: string | null | undefined): url is string {
  return !!url && url.startsWith('https://');
}

async function uploadToBlob(file: File, path: string): Promise<string | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN || process.env.NODE_ENV === 'development') return null;
  try {
    const result = await Promise.race([
      put(path, file, { access: 'private' }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Blob upload timeout after 10s')), 10000),
      ),
    ]);
    return result.url;
  } catch (err) {
    console.error('[Blob upload failed]', err);
    return null;
  }
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:${file.type};base64,${buffer.toString('base64')}`;
}

// ── File validation ──────────────────────────────────────────────────────────

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png':       '.png',
  'image/jpeg':      '.jpg',
  'image/webp':      '.webp',
};

// ── Upload invoice ───────────────────────────────────────────────────────────

const uploadSchema = z.object({
  restaurantId:  z.string().min(1, 'Restaurant is required.'),
  cycleId:       z.string().min(1, 'Service week is required.'),
  companyId:     z.string().min(1, 'Entity is required.'),
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required.').max(80),
  invoiceDate:   z.string().min(1, 'Invoice date is required.'),
  amountSen: z
    .string()
    .min(1, 'Amount is required.')
    .transform((v) => Math.round(parseFloat(v) * 100))
    .refine((v) => Number.isFinite(v) && v > 0, 'Amount must be a positive number.'),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export async function uploadInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await assertCapability('catalogue:manage');

  const parsed = uploadSchema.safeParse({
    restaurantId:  formData.get('restaurantId'),
    cycleId:       formData.get('cycleId'),
    companyId:     formData.get('companyId'),
    invoiceNumber: formData.get('invoiceNumber'),
    invoiceDate:   formData.get('invoiceDate'),
    amountSen:     formData.get('amountSen'),
    notes:         formData.get('notes'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const [restaurant, cycle] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: d.restaurantId }, select: { name: true } }),
    prisma.menuCycle.findUnique({ where: { id: d.cycleId }, select: { serviceWeekStart: true } }),
  ]);
  if (!restaurant) return { error: 'Restaurant not found.' };
  if (!cycle)      return { error: 'Service week not found.' };

  if (d.invoiceNumber) {
    const clash = await prisma.vendorInvoice.findFirst({
      where: { restaurantId: d.restaurantId, cycleId: d.cycleId, invoiceNumber: d.invoiceNumber },
    });
    if (clash)
      return { error: `Invoice "${d.invoiceNumber}" already exists for ${restaurant.name} this week.` };
  }

  // ── Upload file to Vercel Blob ───────────────────────────────────────────
  let fileUrl:  string | null = null;
  let fileName: string | null = null;

  const file = formData.get('invoiceFile');
  if (!(file instanceof File) || file.size === 0)
    return { error: 'Invoice file is required.' };

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES)
      return { error: 'File is too large — please keep it under 10 MB.' };
    if (!ALLOWED_TYPES[file.type])
      return { error: 'Unsupported file type. Use PDF, PNG, JPEG, or WEBP.' };

    const ext = ALLOWED_TYPES[file.type];
    const blobUrl = await uploadToBlob(file, `invoices/${Date.now()}-${d.restaurantId}${ext}`);
    fileUrl  = blobUrl ?? await fileToBase64(file);
    fileName = file.name;
  }

  const invoice = await prisma.vendorInvoice.create({
    data: {
      restaurantId:  d.restaurantId,
      cycleId:       d.cycleId,
      companyId:     d.companyId,
      invoiceNumber: d.invoiceNumber,
      invoiceDate:   new Date(d.invoiceDate),
      amountSen:     d.amountSen,
      notes:         d.notes || null,
      fileUrl,
      fileName,
      uploadedById:  actor.id,
      status:        'PENDING',
    },
  });

  await audit(actor.id, 'invoice.upload', 'VendorInvoice', invoice.id, {
    restaurantName: restaurant.name,
    invoiceNumber:  d.invoiceNumber,
    amountSen:      d.amountSen,
    hasFile:        !!fileUrl,
  });

  // Alert all admins
  try {
    const admins = await prisma.user.findMany({
      where: { OR: [{ superAdmin: true }, { role: 'ADMIN' }] },
      select: { email: true },
    });
    const { subject, html } = invoiceUploadedAdminEmail({
      restaurantName: restaurant.name,
      cycleWeek: formatWeekRange(cycle.serviceWeekStart),
      invoiceNumber: d.invoiceNumber || undefined,
      amountSen: d.amountSen,
      uploadedBy: actor.name ?? 'Admin',
      appUrl: process.env.APP_URL ?? '',
    });
    await Promise.all(
      admins.filter((a) => a.email).map((a) =>
        sendEmail({ to: a.email!, subject, html }).catch((err) =>
          console.error('[invoice] admin alert email failed', err),
        ),
      ),
    );
  } catch (err) {
    console.error('[invoice] admin alert query failed', err);
  }

  await createAdminNotification(
    'New invoice uploaded',
    `${actor.name ?? 'Admin'} uploaded an invoice for ${restaurant.name} (${formatWeekRange(cycle.serviceWeekStart)}).`,
    `/admin/invoices/${invoice.id}`,
  );

  revalidatePath('/admin/invoices');
  revalidatePath('/finance');
  return { success: `Invoice uploaded for ${restaurant.name}.` };
}

// ── Edit invoice details (Admin only — no status change) ─────────────────────

const editSchema = z.object({
  id:            z.string().min(1),
  companyId:     z.string().min(1, 'Entity is required.'),
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required.').max(80),
  invoiceDate:   z.string().min(1, 'Invoice date is required.'),
  amountSen: z
    .string()
    .min(1, 'Amount is required.')
    .transform((v) => Math.round(parseFloat(v) * 100))
    .refine((v) => Number.isFinite(v) && v > 0, 'Amount must be a positive number.'),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export async function editInvoiceDetails(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await assertCapability('invoice:manage');

  const parsed = editSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const existing = await prisma.vendorInvoice.findUnique({
    where: { id: d.id },
    select: { fileUrl: true, restaurant: { select: { name: true } } },
  });
  if (!existing) return { error: 'Invoice not found.' };

  let fileUrl  = existing.fileUrl;
  let fileName: string | undefined;

  const file = formData.get('invoiceFile');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES)
      return { error: 'File is too large — please keep it under 10 MB.' };
    if (!ALLOWED_TYPES[file.type])
      return { error: 'Unsupported file type. Use PDF, PNG, JPEG, or WEBP.' };

    const ext = ALLOWED_TYPES[file.type];
    const blobUrl = await uploadToBlob(file, `invoices/${Date.now()}-${d.id}${ext}`);
    if (blobUrl && isBlobUrl(existing.fileUrl)) await del(existing.fileUrl);
    fileUrl  = blobUrl ?? await fileToBase64(file);
    fileName = file.name;
  }

  await prisma.vendorInvoice.update({
    where: { id: d.id },
    data: {
      companyId:     d.companyId,
      invoiceNumber: d.invoiceNumber,
      invoiceDate:   new Date(d.invoiceDate),
      amountSen:     d.amountSen,
      notes:         d.notes || null,
      ...(fileUrl !== existing.fileUrl ? { fileUrl, fileName: fileName ?? null } : {}),
    },
  });

  await audit(actor.id, 'invoice.edit', 'VendorInvoice', d.id, {
    restaurantName: existing.restaurant.name,
  });

  revalidatePath('/admin/invoices');
  revalidatePath(`/admin/invoices/${d.id}`);
  revalidatePath('/finance');
  return { success: 'Invoice details saved.' };
}

// ── Approve invoice ──────────────────────────────────────────────────────────

export async function approveInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await assertCapability('invoice:manage');
  const id = String(formData.get('id') ?? '');

  const inv = await prisma.vendorInvoice.findUnique({
    where: { id },
    select: { status: true, restaurant: { select: { name: true } } },
  });
  if (!inv) return { error: 'Invoice not found.' };
  if (inv.status === 'PAID') return { error: 'Invoice is already marked as paid.' };

  await prisma.vendorInvoice.update({
    where: { id },
    data: { status: 'APPROVED', reviewedById: actor.id, reviewedAt: new Date() },
  });

  await audit(actor.id, 'invoice.approve', 'VendorInvoice', id, {
    restaurantName: inv.restaurant.name,
    fromStatus: inv.status,
  });

  revalidatePath('/admin/invoices');
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath('/finance');
  return { success: `Invoice approved for ${inv.restaurant.name}.` };
}

// ── Dispute invoice ──────────────────────────────────────────────────────────

export async function disputeInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await assertCapability('invoice:manage');
  const id = String(formData.get('id') ?? '');
  const reviewNote = String(formData.get('reviewNote') ?? '').trim();
  if (!reviewNote) return { error: 'Please provide a reason for the dispute.' };

  const inv = await prisma.vendorInvoice.findUnique({
    where: { id },
    select: { status: true, restaurant: { select: { name: true } } },
  });
  if (!inv) return { error: 'Invoice not found.' };
  if (inv.status === 'PAID') return { error: 'A paid invoice cannot be disputed.' };

  await prisma.vendorInvoice.update({
    where: { id },
    data: { status: 'DISPUTED', reviewNote, reviewedById: actor.id, reviewedAt: new Date() },
  });

  await audit(actor.id, 'invoice.dispute', 'VendorInvoice', id, {
    restaurantName: inv.restaurant.name,
    fromStatus: inv.status,
    reviewNote,
  });

  revalidatePath('/admin/invoices');
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath('/finance');
  return { success: `Invoice disputed for ${inv.restaurant.name}.` };
}

// ── Mark invoice as paid (Finance only) ──────────────────────────────────────

export async function markInvoicePaid(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await assertCapability('invoice:pay');
  const id = String(formData.get('id') ?? '');
  const reviewNote = String(formData.get('reviewNote') ?? '').trim();

  const inv = await prisma.vendorInvoice.findUnique({
    where: { id },
    select: { status: true, restaurant: { select: { name: true } } },
  });
  if (!inv) return { error: 'Invoice not found.' };
  if (inv.status !== 'APPROVED') return { error: 'Only approved invoices can be marked as paid.' };

  await prisma.vendorInvoice.update({
    where: { id },
    data: {
      status: 'PAID',
      reviewNote: reviewNote || null,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });

  await audit(actor.id, 'invoice.paid', 'VendorInvoice', id, {
    restaurantName: inv.restaurant.name,
    reviewNote,
  });

  revalidatePath('/admin/invoices');
  revalidatePath(`/admin/invoices/${id}`);
  revalidatePath('/finance');
  return { success: `Invoice marked as paid for ${inv.restaurant.name}.` };
}

// ── Delete invoice (Admin only) ──────────────────────────────────────────────

export async function deleteInvoice(formData: FormData): Promise<void> {
  const actor = await assertCapability('invoice:manage');
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const inv = await prisma.vendorInvoice.findUnique({
    where: { id },
    select: { restaurant: { select: { name: true } }, invoiceNumber: true, fileUrl: true },
  });
  if (!inv) return;

  await prisma.vendorInvoice.delete({ where: { id } });
  if (isBlobUrl(inv.fileUrl)) await del(inv.fileUrl);
  await audit(actor.id, 'invoice.delete', 'VendorInvoice', id, {
    restaurantName: inv.restaurant.name,
    invoiceNumber:  inv.invoiceNumber,
  });

  revalidatePath('/admin/invoices');
  revalidatePath('/finance');
  redirect('/admin/invoices');
}
