import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { formatSen } from '@/lib/money';
import { todayInAppTz, toDateKey, formatDate, formatWeekRange, formatDateTime, cyclePhase } from '@/lib/cycle';
import { PageHeader, Section, Stat, EmptyState, StatusBadge } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requireCapability('order:place');
  const params = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations('dashboard');

  const now = todayInAppTz();
  const currentDatetime = new Date(); // actual current time for orderOpenAt comparisons
  const todayUtc = new Date(toDateKey(now) + 'T00:00:00.000Z');
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const selectedMonth = params.month ?? currentMonth;

  const [year, month] = selectedMonth.split('-').map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 1));

  const monthLabel = monthStart.toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Prefer the most recent cycle where ordering has already opened.
  // Falls back to the latest published cycle if none has opened yet (e.g. a future cycle was published early).
  const activeCycle =
    (await prisma.menuCycle.findFirst({
      where: { status: 'PUBLISHED', orderOpenAt: { lte: currentDatetime } },
      orderBy: { serviceWeekStart: 'desc' },
      select: { id: true, serviceWeekStart: true, orderOpenAt: true, orderCutoffAt: true, status: true },
    })) ??
    (await prisma.menuCycle.findFirst({
      where: { status: 'PUBLISHED' },
      orderBy: { serviceWeekStart: 'desc' },
      select: { id: true, serviceWeekStart: true, orderOpenAt: true, orderCutoffAt: true, status: true },
    }));

  const [userCycleOrder, upcomingItems, recentOrders, monthOrders] = await Promise.all([
    activeCycle
      ? prisma.order.findFirst({
          where: { userId: user.id, cycleId: activeCycle.id, status: { not: 'CART' as const } },
          select: { netSen: true, reference: true },
        })
      : Promise.resolve(null),

    prisma.orderItem.findMany({
      where: {
        serviceDate: { gte: todayUtc },
        order: { userId: user.id, status: 'PAID' },
      },
      orderBy: { serviceDate: 'asc' },
      take: 5,
      select: { id: true, dishName: true, restaurantName: true, serviceDate: true },
    }),

    prisma.order.findMany({
      where: { userId: user.id, status: { not: 'CART' as const } },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: {
        reference: true,
        status: true,
        netSen: true,
        cycle: { select: { serviceWeekStart: true } },
      },
    }),

    prisma.order.findMany({
      where: {
        userId: user.id,
        status: 'PAID',
        paidAt: { gte: monthStart, lt: monthEnd },
      },
      select: {
        netSen: true,
        items: { select: { dishName: true, restaurantName: true, quantity: true } },
      },
    }),
  ]);

  const phase = activeCycle ? cyclePhase(activeCycle) : null;

  const totalOrders = monthOrders.length;
  const totalAmount = monthOrders.reduce((s, o) => s + o.netSen, 0);
  const totalMeals = monthOrders.reduce(
    (s, o) => s + o.items.reduce((si, i) => si + i.quantity, 0),
    0,
  );

  const restaurantMap = new Map<string, number>();
  const dishMap = new Map<string, number>();
  for (const order of monthOrders) {
    for (const item of order.items) {
      restaurantMap.set(item.restaurantName, (restaurantMap.get(item.restaurantName) ?? 0) + item.quantity);
      dishMap.set(item.dishName, (dishMap.get(item.dishName) ?? 0) + item.quantity);
    }
  }

  const topRestaurants = [...restaurantMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topDishes = [...dishMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const isOrderingOpen = phase === 'OPEN';
  const hasOrdered = !!userCycleOrder;

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={user.name}
        action={
          <form method="get" className="flex items-center gap-2">
            <input
              type="month"
              name="month"
              defaultValue={selectedMonth}
              max={currentMonth}
              className="input !w-36 !py-1 text-xs"
            />
            <button type="submit" className="btn-secondary btn-sm">
              {t('view')}
            </button>
          </form>
        }
      />

      {/* ── Current cycle order status ─────────────────────────────────────── */}
      {activeCycle && phase ? (
        <div
          className={`mb-6 rounded-xl border px-5 py-4 ${
            hasOrdered
              ? 'border-emerald-200 bg-emerald-50'
              : isOrderingOpen
              ? 'border-amber-200 bg-amber-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p
                className={`text-sm font-semibold ${
                  hasOrdered
                    ? 'text-emerald-900'
                    : isOrderingOpen
                    ? 'text-amber-900'
                    : 'text-slate-700'
                }`}
              >
                {hasOrdered
                  ? `✓ Order placed — ${formatWeekRange(activeCycle.serviceWeekStart, locale)}`
                  : isOrderingOpen
                  ? `Ordering is open — ${formatWeekRange(activeCycle.serviceWeekStart, locale)}`
                  : `No order placed — ${formatWeekRange(activeCycle.serviceWeekStart, locale)}`}
              </p>
              {hasOrdered && userCycleOrder ? (
                <p className="mt-0.5 text-xs text-emerald-700">
                  {formatSen(userCycleOrder.netSen)}
                </p>
              ) : isOrderingOpen && activeCycle.orderCutoffAt ? (
                <p className="mt-0.5 text-xs text-amber-700">
                  Ordering closes {formatDateTime(activeCycle.orderCutoffAt, locale)}
                </p>
              ) : null}
            </div>
            {isOrderingOpen ? (
              <Link href="/menu" className="btn-primary btn-sm shrink-0">
                {hasOrdered ? 'Order More' : 'Order Now'}
              </Link>
            ) : hasOrdered && userCycleOrder ? (
              <Link href={`/orders/${userCycleOrder.reference}`} className="btn-secondary btn-sm shrink-0">
                View Order
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ── Monthly summary stats ──────────────────────────────────────────── */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t('orders')} value={totalOrders} hint={monthLabel} />
        <Stat label={t('amountPaid')} value={formatSen(totalAmount)} hint={monthLabel} />
        <Stat label={t('meals')} value={totalMeals} hint={monthLabel} />
      </div>

      {/* ── Upcoming meals + Recent orders ────────────────────────────────── */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Section title="Upcoming Meals" action={<Link href="/my-meals" className="text-xs text-brand-600 hover:underline">View All</Link>}>
          {upcomingItems.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">No upcoming meals scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingItems.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{item.dishName}</p>
                    <p className="truncate text-xs text-slate-500">{item.restaurantName}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">
                    {formatDate(item.serviceDate, 'full', locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section title="Recent Orders" action={<Link href="/orders" className="text-xs text-brand-600 hover:underline">View All</Link>}>
          {recentOrders.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">No orders yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentOrders.map((o) => (
                <Link
                  key={o.reference}
                  href={`/orders/${o.reference}`}
                  className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-medium text-slate-900">
                      {o.reference}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {formatWeekRange(o.cycle.serviceWeekStart, locale)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular-nums text-sm text-slate-900">{formatSen(o.netSen)}</p>
                    <StatusBadge status={o.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>

      {/* ── Top restaurants + dishes (monthly) ────────────────────────────── */}
      {totalOrders === 0 ? (
        <EmptyState
          title={t('noOrders')}
          hint={t('noOrdersHint')}
          action={
            selectedMonth === currentMonth ? (
              <Link href="/menu" className="btn-primary">
                {t('browseMenu')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={t('topRestaurants')}>
            <div className="divide-y divide-slate-100">
              {topRestaurants.map(([name, count], i) => (
                <div key={name} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-4 text-xs font-semibold text-slate-400">{i + 1}</span>
                    <span className="text-slate-900">{name}</span>
                  </div>
                  <span className="text-xs text-slate-500">{t('mealCount', { count })}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section title={t('topDishes')}>
            <div className="divide-y divide-slate-100">
              {topDishes.map(([name, count], i) => (
                <div key={name} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-4 text-xs font-semibold text-slate-400">{i + 1}</span>
                    <span className="text-slate-900">{name}</span>
                  </div>
                  <span className="text-xs text-slate-500">{t('mealCount', { count })}</span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
