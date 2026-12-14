import { getLocale, getTranslations } from 'next-intl/server';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { formatDateTime } from '@/lib/cycle';
import { PageHeader, Section, EmptyState } from '@/components/ui';
import { Pagination, parsePage } from '@/components/pagination';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

// ── Action categories ────────────────────────────────────────────────────────
// Groups the 45+ raw action strings into human-readable categories for the
// filter dropdown. Each entry maps a display label to a list of action prefixes.

const CATEGORIES: { label: string; key: string; prefixes: string[] }[] = [
  { label: 'Orders',   key: 'catOrders',   prefixes: ['order.', 'meal.'] },
  { label: 'Payments', key: 'catPayments', prefixes: ['payment.'] },
  { label: 'Exports',  key: 'catExports',  prefixes: ['export.'] },
  { label: 'Cycles',   key: 'catCycles',   prefixes: ['cycle.', 'menuitem.'] },
  { label: 'Delivery', key: 'catDelivery', prefixes: ['delivery.'] },
  { label: 'Users',    key: 'catUsers',    prefixes: ['user.', 'auth.'] },
  { label: 'Settings', key: 'catSettings', prefixes: ['settings.', 'subsidy.', 'dish.', 'restaurant.', 'delivery_site.'] },
];

function categoryToActions(category: string): string[] {
  const found = CATEGORIES.find((c) => c.label === category);
  if (!found) return [];
  return found.prefixes;
}

// ── Human-readable summary per action ───────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function summarise(action: string, meta: Record<string, unknown> | null, t: (key: string, values?: any) => string): string {
  const m = meta ?? {};
  const fmt = (sen: unknown) => ((Number(sen) || 0) / 100).toFixed(2);
  switch (action) {
    case 'order.checkout':        return t('ev_order_checkout', { reference: m.reference ?? '', amount: fmt(m.netSen) });
    case 'order.paid_fully_subsidised': return t('ev_order_paid_fully_subsidised', { reference: m.reference ?? '' });
    case 'meal.received':         return t('ev_meal_received', { serviceDate: m.serviceDate ?? '' });
    case 'meal.received.undo':    return t('ev_meal_received_undo', { serviceDate: m.serviceDate ?? '' });
    case 'payment.webhook_unmatched': return t('ev_payment_webhook_unmatched', { paymentId: m.paymentId ?? '—' });
    case 'payment.amount_mismatch':   return t('ev_payment_amount_mismatch', { reference: m.reference ?? '', expected: fmt(m.expectedSen), paid: fmt(m.paidSen) });
    case 'export.reconciliation': return m.cycleId
      ? t('ev_export_reconciliation_cycle', { serviceWeek: m.serviceWeek ?? '', rows: m.rows ?? 0 })
      : t('ev_export_reconciliation_weeks', { weeks: m.weeks ?? 0, rows: m.rows ?? 0 });
    case 'export.kitchen':        return t('ev_export_kitchen');
    case 'export.kitchen_employees': return t('ev_export_kitchen_employees');
    case 'export.orders':         return t('ev_export_orders');
    case 'export.payments':       return t('ev_export_payments');
    case 'export.subsidy':        return t('ev_export_subsidy');
    case 'export.my-orders':      return t('ev_export_my_orders');
    case 'export.dishes':         return t('ev_export_dishes');
    case 'export.restaurants':    return t('ev_export_restaurants');
    case 'export.weekly_menu_template': return t('ev_export_weekly_menu_template');
    case 'cycle.create':          return t('ev_cycle_create', { serviceWeekStart: m.serviceWeekStart ?? '' });
    case 'cycle.publish':         return t('ev_cycle_publish');
    case 'cycle.unpublish':       return t('ev_cycle_unpublish');
    case 'cycle.close':           return t('ev_cycle_close');
    case 'cycle.cancel':          return t('ev_cycle_cancel');
    case 'cycle.update_window':   return t('ev_cycle_update_window');
    case 'cycle.copy_previous':   return t('ev_cycle_copy_previous');
    case 'cycle.import_menu':     return t('ev_cycle_import_menu', { imported: m.imported ?? 0 });
    case 'cycle.import_menu_failed': return t('ev_cycle_import_menu_failed');
    case 'cycle.import_menu_rejected': return t('ev_cycle_import_menu_rejected', { reason: m.reason ?? '' });
    case 'menuitem.add':          return t('ev_menuitem_add');
    case 'menuitem.remove':       return t('ev_menuitem_remove');
    case 'menuitem.update':       return t('ev_menuitem_update');
    case 'delivery.confirm':      return t('ev_delivery_confirm', { deliverySiteName: m.deliverySiteName ?? '', serviceDate: m.serviceDate ?? '' });
    case 'delivery.unconfirm':    return t('ev_delivery_unconfirm', { deliverySiteName: m.deliverySiteName ?? '' });
    case 'auth.login':            return t('ev_auth_login', { provider: m.provider ?? 'LOCAL' });
    case 'user.create':           return t('ev_user_create', { name: m.name ?? '', staffId: m.staffId ?? '' });
    case 'user.update':           return t('ev_user_update', { name: m.name ?? '' });
    case 'user.reset_password':   return t('ev_user_reset_password');
    case 'settings.update':       return t('ev_settings_update');
    case 'settings.upload_branding_image': return t('ev_settings_upload_branding_image', { kind: m.kind ?? '' });
    case 'settings.reset_branding_image':  return t('ev_settings_reset_branding_image', { kind: m.kind ?? '' });
    case 'subsidy.create':        return t('ev_subsidy_create', { name: m.name ?? '' });
    case 'subsidy.update':        return t('ev_subsidy_update', { name: m.name ?? '' });
    case 'subsidy.delete':        return t('ev_subsidy_delete');
    case 'dish.create':           return t('ev_dish_create', { name: m.name ?? '' });
    case 'dish.update':           return t('ev_dish_update', { name: m.name ?? '' });
    case 'dish.delete':           return t('ev_dish_delete');
    case 'dish.deactivate_instead_of_delete': return t('ev_dish_deactivate');
    case 'restaurant.create':     return t('ev_restaurant_create', { name: m.name ?? '' });
    case 'restaurant.update':     return t('ev_restaurant_update', { name: m.name ?? '' });
    case 'restaurant.delete':     return t('ev_restaurant_delete');
    case 'restaurant.deactivate_instead_of_delete': return t('ev_restaurant_deactivate');
    case 'delivery_site.create':  return t('ev_delivery_site_create', { name: m.name ?? '' });
    case 'delivery_site.update':  return t('ev_delivery_site_update', { name: m.name ?? '' });
    case 'delivery_site.delete':  return t('ev_delivery_site_delete');
    case 'delivery_site.deactivate_instead_of_delete': return t('ev_delivery_site_deactivate');
    default:                      return action;
  }
}

// ── Action → severity badge ──────────────────────────────────────────────────

function severity(action: string): 'normal' | 'warning' | 'critical' {
  if (action.includes('mismatch') || action.includes('unmatched') || action.includes('failed') || action.includes('rejected'))
    return 'critical';
  if (action.includes('cancel') || action.includes('delete') || action.includes('deactivate') || action.includes('undo'))
    return 'warning';
  return 'normal';
}

const SEVERITY_BADGE: Record<string, string> = {
  normal:   'bg-slate-100 text-slate-600',
  warning:  'bg-amber-100 text-amber-800',
  critical: 'bg-red-100 text-red-700',
};

// ── Page ─────────────────────────────────────────────────────────────────────

type SearchParams = {
  page?: string;
  category?: string;
  from?: string;
  to?: string;
  q?: string;
  sort?: string;
  dir?: string;
};

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireCapability('audit:view');

  const params = await searchParams;
  const t = await getTranslations('auditAdmin');
  const locale = await getLocale();
  const page = parsePage(params.page);

  // Date range — default to last 90 days
  const toDate   = params.to   ? new Date(params.to + 'T23:59:59Z')   : new Date();
  const fromDate = params.from ? new Date(params.from + 'T00:00:00Z') : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  const category = params.category ?? '';
  const q = params.q?.trim() ?? '';
  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';

  // Build where clause
  const actionPrefixes = category ? categoryToActions(category) : [];

  const where: Prisma.AuditLogWhereInput = {
    createdAt: { gte: fromDate, lte: toDate },
    ...(actionPrefixes.length > 0
      ? { OR: actionPrefixes.map((p) => ({ action: { startsWith: p } })) }
      : {}),
  };

  // Free-text search — match against actor name/staffId or entityId
  if (q) {
    const matchingUsers = await prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { staffId: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    const userIds = matchingUsers.map((u) => u.id);

    where.OR = [
      ...(userIds.length > 0 ? [{ actorId: { in: userIds } }] : []),
      { entityId: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      orderBy: (sort === 'when'  ? { createdAt: dir }
              : sort === 'actor' ? { actor: { name: dir } }
              : { createdAt: 'desc' }) as any,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        actor: { select: { name: true, staffId: true, role: true } },
      },
    }),
  ]);

  // Current filter params for pagination + export links
  const filterParams = {
    ...(category ? { category } : {}),
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
    ...(q ? { q } : {}),
    ...(params.sort ? { sort: params.sort } : {}),
    ...(params.dir ? { dir: params.dir } : {}),
  };

  const exportHref = `/api/exports/audit?${new URLSearchParams({
    ...filterParams,
    from: fromDate.toISOString().slice(0, 10),
    to: toDate.toISOString().slice(0, 10),
  }).toString()}`;

  function colHref(col: string) {
    const p = new URLSearchParams();
    if (category) p.set('category', category);
    if (params.from) p.set('from', params.from);
    if (params.to) p.set('to', params.to);
    if (q) p.set('q', q);
    p.set('sort', col);
    p.set('dir', sort === col && dir === 'asc' ? 'desc' : 'asc');
    return `?${p.toString()}`;
  }
  function SortTh({ col, label, className }: { col: string; label: string; className?: string }) {
    const active = sort === col;
    return (
      <th className={className}>
        <a href={colHref(col)} className={`inline-flex items-center gap-0.5 hover:text-brand-600 transition-colors whitespace-nowrap ${active ? 'text-brand-600 font-semibold' : 'text-slate-500'}`}>
          {label}
          <span className={`text-xs ${active ? 'text-brand-500' : 'text-slate-300'}`}>
            {active ? (dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
          </span>
        </a>
      </th>
    );
  }

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle', { count: total })}
        action={
          <a href={exportHref} className="btn-secondary btn-sm">
            {t('exportCsv')}
          </a>
        }
      />

      {/* ── Log table ───────────────────────────────────────────────────── */}
      <Section
        title={t('eventsCount', { count: total })}
        description={
          category
            ? t('filteredDescription', {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                category: t((CATEGORIES.find(c => c.label === category)?.key ?? 'catOther') as any),
                from: fromDate.toLocaleDateString(locale),
                to: toDate.toLocaleDateString(locale),
              })
            : t('allEventsDescription', {
                from: fromDate.toLocaleDateString(locale),
                to: toDate.toLocaleDateString(locale),
              })
        }
        action={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <select name="category" defaultValue={category} className="input !w-36 !py-1 text-xs">
              <option value="">{t('allCategories')}</option>
              {CATEGORIES.map((c) => (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                <option key={c.label} value={c.label}>{t(c.key as any)}</option>
              ))}
            </select>
            <input type="date" name="from" defaultValue={params.from ?? fromDate.toISOString().slice(0, 10)} className="input !w-36 !py-1 text-xs" />
            <input type="date" name="to" defaultValue={params.to ?? toDate.toISOString().slice(0, 10)} className="input !w-36 !py-1 text-xs" />
            <input type="text" name="q" defaultValue={q} placeholder={t('searchPlaceholder')} className="input !w-36 !py-1 text-xs" />
            <button type="submit" className="btn-secondary btn-sm">{t('filter')}</button>
            {Object.keys(filterParams).length > 0 && (
              <a href="/admin/audit" className="text-xs text-slate-400 hover:text-slate-600 underline">{t('clear')}</a>
            )}
          </form>
        }
      >
        {logs.length === 0 ? (
          <EmptyState title={t('noEventsMatch')} hint={t('noEventsMatchHint')} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh col="when" label={t('whenColumn')} />
                    <SortTh col="actor" label={t('actorColumn')} />
                    <th>{t('categoryColumn')}</th>
                    <th>{t('eventColumn')}</th>
                    <th>{t('referenceColumn')}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const meta = (log.metadata ?? null) as Record<string, unknown> | null;
                    const sev = severity(log.action);
                    const catKey = CATEGORIES.find((c) =>
                      c.prefixes.some((p) => log.action.startsWith(p)),
                    )?.key ?? 'catOther';

                    return (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap text-xs text-slate-500">
                          {formatDateTime(log.createdAt, locale)}
                        </td>
                        <td>
                          {log.actor ? (
                            <>
                              <div className="text-sm font-medium text-slate-900">{log.actor.name}</div>
                              {log.actor.staffId && (
                                <div className="font-mono text-xs text-slate-400">{log.actor.staffId}</div>
                              )}
                              <div className="text-xs text-slate-400 capitalize">{log.actor.role.toLowerCase()}</div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">{t('systemActor')}</span>
                          )}
                        </td>
                        <td>
                          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                          <span className="text-xs text-slate-500">{t(catKey as any)}</span>
                        </td>
                        <td>
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium mb-1 ${SEVERITY_BADGE[sev]}`}>
                            {log.action}
                          </span>
                          <div className="text-xs text-slate-600">{summarise(log.action, meta, t)}</div>
                        </td>
                        <td className="font-mono text-xs text-slate-500">
                          {log.entityId ?? '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              basePath="/admin/audit"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              searchParams={{ ...filterParams }}
            />
          </>
        )}
      </Section>
    </>
  );
}
