import { getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { containsInsensitive } from '@/lib/db-compat';
import { PageHeader, Section, EmptyState } from '@/components/ui';
import { InlineSubmit } from '@/components/action-form';
import { Pagination, parsePage, parsePageSize } from '@/components/pagination';

import { deleteRestaurant, toggleRestaurantActive } from './actions';
import { AddRestaurantButton, EditRestaurantDialog } from './forms';

export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 25;

export default async function RestaurantsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; sort?: string; dir?: string; status?: string; q?: string }>;
}) {
  await requireCapability('catalogue:manage');
  const params = await searchParams;
  const t = await getTranslations('restaurantsAdmin');
  const c = await getTranslations('adminCommon');
  const page = parsePage(params.page);
  const pageSize = parsePageSize(params.pageSize, DEFAULT_PAGE_SIZE);

  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';
  const selectedStatus = params.status ?? '';
  const q = params.q ?? '';

  const where = {
    active: selectedStatus === 'active' ? true : selectedStatus === 'inactive' ? false : undefined,
    ...(q ? {
      OR: [
        { name: containsInsensitive(q) },
        { code: containsInsensitive(q) },
        { cuisine: containsInsensitive(q) },
        { contactName: containsInsensitive(q) },
      ],
    } : {}),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const restaurantsOrderBy: any =
    sort === 'code'    ? { code: dir }
  : sort === 'name'    ? { name: dir }
  : sort === 'cuisine' ? { cuisine: dir }
  : sort === 'dishes'  ? { dishes: { _count: dir } }
  : sort === 'status'  ? { active: dir === 'asc' ? 'desc' : 'asc' }
  : [{ active: 'desc' }, { name: 'asc' }];

  const [total, restaurants] = await Promise.all([
    prisma.restaurant.count({ where }),
    prisma.restaurant.findMany({
      where,
      orderBy: restaurantsOrderBy,
      include: { _count: { select: { dishes: true } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  function colHref(col: string) {
    const p = new URLSearchParams();
    if (selectedStatus) p.set('status', selectedStatus);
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
        subtitle={t('subtitle')}
        action={
          <>
            <a href="/api/exports/restaurants" className="btn-secondary">
              {c('exportCsv')}
            </a>
            <AddRestaurantButton />
          </>
        }
      />

      <Section
        title={t('allRestaurants')}
        description={t('totalCount', { count: total })}
        action={
          <form method="get" className="flex gap-2">
            <input
              name="q"
              defaultValue={q}
              placeholder={t('searchPlaceholder')}
              className="input !w-36 !py-1 text-xs"
            />
            <select name="status" defaultValue={selectedStatus} className="input !w-32 !py-1 text-xs">
              <option value="">{c('allStatuses')}</option>
              <option value="active">{c('active')}</option>
              <option value="inactive">{c('inactive')}</option>
            </select>
            <button type="submit" className="btn-secondary btn-sm">{c('filter')}</button>
          </form>
        }
      >
        {restaurants.length === 0 ? (
          <EmptyState
            title={t('noRestaurantsYet')}
            hint={t('noRestaurantsHint')}
            action={<AddRestaurantButton />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <SortTh col="code" label={t('code')} />
                  <SortTh col="name" label={c('name')} />
                  <SortTh col="cuisine" label={t('cuisine')} />
                  <th>{t('halal')}</th>
                  <th>{t('contact')}</th>
                  <SortTh col="dishes" label={t('dishes')} className="num" />
                  <SortTh col="status" label={c('status')} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {restaurants.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs text-slate-500">{r.code ?? '—'}</td>
                    <td>
                      <div className="font-medium text-slate-900">{r.name}</div>
                      {r.description ? (
                        <div className="text-xs text-slate-500">{r.description}</div>
                      ) : null}
                    </td>
                    <td className="text-slate-600">{r.cuisine ?? '—'}</td>
                    <td>
                      {r.isHalal ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          HALAL
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="text-slate-600">
                      {r.contactName ?? '—'}
                      {r.contactPhone ? (
                        <div className="text-xs text-slate-400">{r.contactPhone}</div>
                      ) : null}
                    </td>
                    <td className="num text-slate-600 text-left">{r._count.dishes}</td>
                    <td>
                      <span
                        className={`badge ${
                          r.active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {r.active ? c('active') : c('inactive')}
                      </span>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <EditRestaurantDialog restaurant={r} />
                        <form action={toggleRestaurantActive}>
                          <input type="hidden" name="id" value={r.id} />
                          <InlineSubmit label={r.active ? c('disable') : c('enable')} />
                        </form>
                        <form action={deleteRestaurant}>
                          <input type="hidden" name="id" value={r.id} />
                          <InlineSubmit
                            label={c('delete')}
                            variant="danger"
                            confirm={t('deleteConfirm', { name: r.name })}
                          />
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Pagination basePath="/admin/restaurants" page={page} pageSize={pageSize} total={total} searchParams={{ sort: params.sort, dir: params.dir, status: params.status, q: params.q }} />
          </div>
        )}
      </Section>
    </>
  );
}
