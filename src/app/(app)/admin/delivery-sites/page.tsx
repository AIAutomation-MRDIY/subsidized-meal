import { getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { PageHeader, Section, EmptyState } from '@/components/ui';
import { InlineSubmit } from '@/components/action-form';
import { Pagination, parsePage, parsePageSize } from '@/components/pagination';

import { deleteDeliverySite, toggleDeliverySiteActive } from './actions';
import { AddDeliverySiteButton, EditDeliverySiteDialog } from './site-form';

export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 25;

export default async function DeliverySitesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; sort?: string; dir?: string }>;
}) {
  await requireCapability('catalogue:manage');
  const params = await searchParams;
  const t = await getTranslations('deliverySitesAdmin');
  const c = await getTranslations('adminCommon');
  const page = parsePage(params.page);
  const pageSize = parsePageSize(params.pageSize, DEFAULT_PAGE_SIZE);

  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sitesOrderBy: any =
    sort === 'name'   ? { name: dir }
  : sort === 'orders' ? { orders: { _count: dir } }
  : sort === 'status' ? { active: dir === 'asc' ? 'desc' : 'asc' }
  : [{ active: 'desc' }, { name: 'asc' }];

  const [total, sites] = await Promise.all([
    prisma.deliverySite.count(),
    prisma.deliverySite.findMany({
      orderBy: sitesOrderBy,
      include: { _count: { select: { orders: true } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  function colHref(col: string) {
    const p = new URLSearchParams();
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
      <PageHeader title={t('title')} subtitle={t('subtitle')} action={<AddDeliverySiteButton />} />

      <Section title={t('allSites')} description={t('totalCount', { count: total })}>
        {sites.length === 0 ? (
          <EmptyState
            title={t('noSitesYet')}
            hint={t('noSitesHint')}
            action={<AddDeliverySiteButton />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <SortTh col="name" label={c('name')} />
                  <SortTh col="orders" label={t('orders')} className="num" />
                  <SortTh col="status" label={c('status')} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {sites.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium text-slate-900">{s.name}</td>
                    <td className="num text-slate-600 text-left">{s._count.orders}</td>
                    <td>
                      <span
                        className={`badge ${
                          s.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {s.active ? c('active') : c('inactive')}
                      </span>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <EditDeliverySiteDialog site={s} />
                        <form action={toggleDeliverySiteActive}>
                          <input type="hidden" name="id" value={s.id} />
                          <InlineSubmit label={s.active ? c('disable') : c('enable')} />
                        </form>
                        <form action={deleteDeliverySite}>
                          <input type="hidden" name="id" value={s.id} />
                          <InlineSubmit
                            label={c('delete')}
                            variant="danger"
                            confirm={t('deleteConfirm', { name: s.name })}
                          />
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Pagination basePath="/admin/delivery-sites" page={page} pageSize={pageSize} total={total} searchParams={{ sort: params.sort, dir: params.dir }} />
          </div>
        )}
      </Section>
    </>
  );
}
