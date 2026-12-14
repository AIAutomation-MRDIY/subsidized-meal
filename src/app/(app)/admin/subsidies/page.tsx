import { getLocale, getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { describeRule } from '@/lib/subsidy';
import { formatDate, toDateKey } from '@/lib/cycle';
import { PageHeader, Section, EmptyState, Alert } from '@/components/ui';
import { InlineSubmit } from '@/components/action-form';
import { Pagination, parsePage, parsePageSize } from '@/components/pagination';
import { getDepartments } from '@/lib/cache';

import { deleteSubsidyRule, toggleSubsidyRule } from './actions';
import { AddRuleButton, EditRuleDialog } from './rule-form';

export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 25;

export default async function SubsidiesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; sort?: string; dir?: string; status?: string }>;
}) {
  await requireCapability('subsidy:manage');
  const params = await searchParams;
  const t = await getTranslations('subsidiesAdmin');
  const c = await getTranslations('adminCommon');
  const locale = await getLocale();
  const page = parsePage(params.page);
  const pageSize = parsePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const selectedStatus = params.status ?? '';

  const TYPE_LABEL = {
    PERCENTAGE: t('typePercentage'),
    FIXED_PER_ITEM: t('typePerItem'),
    FIXED_PER_DAY: t('typeDailyCap'),
  } as const;

  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rulesOrderBy: any =
    sort === 'name'     ? { name: dir }
  : sort === 'type'     ? { type: dir }
  : sort === 'priority' ? { priority: dir }
  : sort === 'status'   ? { active: dir === 'asc' ? 'desc' : 'asc' }
  : [{ active: 'desc' }, { priority: 'desc' }, { name: 'asc' }];

  const statusWhere = selectedStatus === 'active' ? { active: true } : selectedStatus === 'inactive' ? { active: false } : {};

  const [total, activeCount, rules] = await Promise.all([
    prisma.subsidyRule.count({ where: statusWhere }),
    prisma.subsidyRule.count({ where: { active: true } }),
    prisma.subsidyRule.findMany({
      where: statusWhere,
      orderBy: rulesOrderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const departments = await getDepartments();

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
      <PageHeader title={t('title')} subtitle={t('subtitle')} action={<AddRuleButton departments={departments} />} />

      {activeCount === 0 ? (
        <div className="mb-6">
          <Alert tone="warning">{t('noActiveRules')}</Alert>
        </div>
      ) : null}

      <Section
        title={t('rules')}
        description={t('activeOfTotal', { active: activeCount, total })}
        action={
          <form method="get" className="flex gap-2">
            <select name="status" defaultValue={selectedStatus} className="input !w-32 !py-1 text-xs">
              <option value="">{c('allStatuses')}</option>
              <option value="active">{c('active')}</option>
              <option value="inactive">{c('inactive')}</option>
            </select>
            <button type="submit" className="btn-secondary btn-sm">{c('filter')}</button>
          </form>
        }
      >
          {rules.length === 0 ? (
          <EmptyState
            title={t('noRules')}
            hint={t('noRulesHint')}
            action={<AddRuleButton departments={departments} />}
          />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh col="name" label={t('rule')} />
                    <SortTh col="type" label={t('type')} />
                    <th>{t('benefit')}</th>
                    <th>{t('appliesTo')}</th>
                    <SortTh col="priority" label={t('priority')} className="num" />
                    <th>{t('window')}</th>
                    <SortTh col="status" label={c('status')} />
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id}>
                      <td className="font-medium text-slate-900">{r.name}</td>
                      <td className="text-slate-600">{TYPE_LABEL[r.type]}</td>
                      <td className="text-slate-900">{describeRule(r)}</td>
                      <td className="text-slate-600">
                        {r.scope === 'ALL' ? t('everyone') : (r.department ?? '—')}
                      </td>
                      <td className="num text-slate-600 text-left">{r.priority}</td>
                      <td className="text-xs text-slate-500">
                        {r.effectiveFrom || r.effectiveTo
                          ? `${r.effectiveFrom ? formatDate(r.effectiveFrom, 'long', locale) : t('windowAny')} → ${
                              r.effectiveTo ? formatDate(r.effectiveTo, 'long', locale) : t('windowOpen')
                            }`
                          : t('windowAlways')}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            r.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {r.active ? c('active') : c('inactive')}
                        </span>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <EditRuleDialog
                            rule={{
                              id: r.id,
                              name: r.name,
                              type: r.type,
                              value: r.value,
                              capSen: r.capSen,
                              scope: r.scope,
                              department: r.department,
                              priority: r.priority,
                              effectiveFrom: r.effectiveFrom ? toDateKey(r.effectiveFrom) : null,
                              effectiveTo: r.effectiveTo ? toDateKey(r.effectiveTo) : null,
                            }}
                            departments={departments}
                          />
                          <form action={toggleSubsidyRule}>
                            <input type="hidden" name="id" value={r.id} />
                            <InlineSubmit label={r.active ? c('disable') : c('enable')} />
                          </form>
                          <form action={deleteSubsidyRule}>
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

              <Pagination basePath="/admin/subsidies" page={page} pageSize={pageSize} total={total} searchParams={{ sort: params.sort, dir: params.dir, status: params.status }} />
            </div>
          )}
        </Section>

    </>
  );
}
