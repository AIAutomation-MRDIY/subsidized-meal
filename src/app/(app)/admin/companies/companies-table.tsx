'use client';

import { Fragment, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { toggleEntitlement, upsertCompany, addEntity, updateEntity } from './actions';

type CompanyRow = {
  id: string;
  code: string;
  name: string;
  entityId: string;
  entityName: string;
  enabled: boolean;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
};

type EntityRow = {
  id: string;
  code: string;
  name: string;
  hitpayConfigured: boolean;
  betterpayConfigured: boolean;
  companyCount: number;
};

export function CompaniesTable({
  companyRows,
  entityRows,
  activeGateway,
}: {
  companyRows: CompanyRow[];
  entityRows: EntityRow[];
  activeGateway: 'HITPAY' | 'BETTERPAY';
}) {
  const [, startTransition] = useTransition();
  const t = useTranslations('companiesAdmin');

  // Sort state for entities table
  const [entitySort, setEntitySort] = useState<'code' | 'name' | 'companies'>('name');
  const [entityDir, setEntityDir] = useState<'asc' | 'desc'>('asc');

  // Sort state for companies table
  const [companySort, setCompanySort] = useState<'code' | 'name' | 'entity' | 'status'>('name');
  const [companyDir, setCompanyDir] = useState<'asc' | 'desc'>('asc');

  function handleEntitySort(col: typeof entitySort) {
    if (entitySort === col) setEntityDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setEntitySort(col); setEntityDir('asc'); }
  }
  function handleCompanySort(col: typeof companySort) {
    if (companySort === col) setCompanyDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setCompanySort(col); setCompanyDir('asc'); }
  }

  const sortedEntities = [...entityRows].sort((a, b) => {
    const m = entityDir === 'asc' ? 1 : -1;
    if (entitySort === 'code')      return m * a.code.localeCompare(b.code);
    if (entitySort === 'companies') return m * (a.companyCount - b.companyCount);
    return m * a.name.localeCompare(b.name);
  });

  const sortedCompanies = [...companyRows].sort((a, b) => {
    const m = companyDir === 'asc' ? 1 : -1;
    if (companySort === 'code')   return m * a.code.localeCompare(b.code);
    if (companySort === 'entity') return m * a.entityName.localeCompare(b.entityName);
    if (companySort === 'status') return m * (Number(b.enabled) - Number(a.enabled));
    return m * a.name.localeCompare(b.name);
  });

  function EntityTh({ col, label }: { col: typeof entitySort; label: string }) {
    const active = entitySort === col;
    return (
      <th className="px-4 py-3">
        <button onClick={() => handleEntitySort(col)} className={`inline-flex items-center gap-0.5 hover:text-brand-600 transition-colors ${active ? 'text-brand-600 font-semibold' : ''}`}>
          {label}
          <span className={`text-xs ${active ? 'text-brand-500' : 'text-slate-300'}`}>
            {active ? (entityDir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
          </span>
        </button>
      </th>
    );
  }
  function CompanyTh({ col, label }: { col: typeof companySort; label: string }) {
    const active = companySort === col;
    return (
      <th className="px-4 py-3">
        <button onClick={() => handleCompanySort(col)} className={`inline-flex items-center gap-0.5 hover:text-brand-600 transition-colors ${active ? 'text-brand-600 font-semibold' : ''}`}>
          {label}
          <span className={`text-xs ${active ? 'text-brand-500' : 'text-slate-300'}`}>
            {active ? (companyDir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
          </span>
        </button>
      </th>
    );
  }

  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [showEntityForm, setShowEntityForm] = useState(false);
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [entityError, setEntityError] = useState<string | null>(null);
  const [editEntityError, setEditEntityError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function toggle(companyId: string, current: boolean) {
    startTransition(async () => {
      await toggleEntitlement(companyId, !current);
    });
  }

  async function handleAddCompany(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCompanyError(null);
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    const result = await upsertCompany({
      code: String(fd.get('code') ?? ''),
      name: String(fd.get('name') ?? ''),
      entityId: String(fd.get('entityId') ?? ''),
      bankName: String(fd.get('bankName') ?? '') || null,
      bankAccountName: String(fd.get('bankAccountName') ?? '') || null,
      bankAccountNumber: String(fd.get('bankAccountNumber') ?? '') || null,
    });
    setSaving(false);
    if (result.error) {
      setCompanyError(result.error);
    } else {
      setShowCompanyForm(false);
    }
  }

  async function handleUpdateEntity(e: React.FormEvent<HTMLFormElement>, entityId: string) {
    e.preventDefault();
    setEditEntityError(null);
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    const result = await updateEntity({
      id: entityId,
      name: String(fd.get('name') ?? ''),
      hitpayApiKey:        String(fd.get('hitpayApiKey')        ?? '') || undefined,
      hitpaySalt:          String(fd.get('hitpaySalt')          ?? '') || undefined,
      betterpayApiKey:     String(fd.get('betterpayApiKey')     ?? '') || undefined,
      betterpayMerchantId: String(fd.get('betterpayMerchantId') ?? '') || undefined,
    });
    setSaving(false);
    if (result.error) {
      setEditEntityError(result.error);
    } else {
      setEditingEntityId(null);
    }
  }

  async function handleAddEntity(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEntityError(null);
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    const result = await addEntity({
      code: String(fd.get('code') ?? ''),
      name: String(fd.get('name') ?? ''),
      hitpayApiKey:        String(fd.get('hitpayApiKey')        ?? '') || undefined,
      hitpaySalt:          String(fd.get('hitpaySalt')          ?? '') || undefined,
      betterpayApiKey:     String(fd.get('betterpayApiKey')     ?? '') || undefined,
      betterpayMerchantId: String(fd.get('betterpayMerchantId') ?? '') || undefined,
    });
    setSaving(false);
    if (result.error) {
      setEntityError(result.error);
    } else {
      setShowEntityForm(false);
    }
  }

  return (
    <div className="space-y-8">

      {/* ── Entities ──────────────────────────────────────────────────── */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t('entitiesTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('entitiesSubtitle', { gateway: activeGateway === 'HITPAY' ? 'HitPay' : 'BetterPay' })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setShowEntityForm((v) => !v); setEntityError(null); }}
            className="btn-secondary btn-sm"
          >
            {showEntityForm ? t('cancelLabel') : t('addEntity')}
          </button>
        </div>

        {showEntityForm ? (
          <form onSubmit={handleAddEntity} className="card p-4 space-y-3 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">{t('newEntity')}</h3>
            {entityError ? (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{entityError}</p>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600">
                {t('code')} <span className="text-red-500">*</span>
                <input name="code" className="input mt-1" placeholder="newentity" required
                  pattern="[a-z0-9]+" title={t('codeTitleHint')} />
                <span className="mt-0.5 block text-xs text-slate-400">{t('codeHint')}</span>
              </label>
              <label className="block text-xs font-medium text-slate-600">
                {t('displayName')} <span className="text-red-500">*</span>
                <input name="name" className="input mt-1" placeholder="MR DIY New Entity" required />
              </label>
            </div>
            <div className="mt-1 rounded-lg border border-slate-200 p-3 space-y-3">
              <p className="text-xs font-semibold text-slate-700">{t('hitpayCredentials')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-600">
                  {t('apiKey')}
                  <input name="hitpayApiKey" type="password" className="input mt-1" placeholder={t('leaveBlankLater')} autoComplete="off" />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  {t('webhookSalt')}
                  <input name="hitpaySalt" type="password" className="input mt-1" placeholder={t('leaveBlankLater')} autoComplete="off" />
                </label>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 space-y-3">
              <p className="text-xs font-semibold text-slate-700">{t('betterpayCredentials')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-600">
                  {t('apiKey')}
                  <input name="betterpayApiKey" type="password" className="input mt-1" placeholder={t('leaveBlankLater')} autoComplete="off" />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  {t('merchantId')}
                  <input name="betterpayMerchantId" type="password" className="input mt-1" placeholder={t('leaveBlankLater')} autoComplete="off" />
                </label>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              {t('credentialsEncryptedHint')}
            </p>
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? t('saving') : t('saveEntity')}
              </button>
            </div>
          </form>
        ) : null}

        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <EntityTh col="code" label={t('code')} />
                <EntityTh col="name" label={t('name')} />
                <th className="px-4 py-3">{t('paymentCredentials')}</th>
                <EntityTh col="companies" label={t('companies')} />
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedEntities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    {t('noEntitiesYet')}
                  </td>
                </tr>
              ) : sortedEntities.map((e) => (
                <Fragment key={e.id}>
                  <tr className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{e.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{e.name}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <div className={`flex items-center gap-1.5 text-xs ${e.hitpayConfigured ? 'text-emerald-700' : 'text-slate-400'}`}>
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${e.hitpayConfigured ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          HitPay
                          {!e.hitpayConfigured && <span className="text-slate-400">{t('notSet')}</span>}
                          {activeGateway === 'HITPAY' && <span className="rounded bg-amber-100 px-1 py-0.5 text-amber-700">{t('active')}</span>}
                        </div>
                        <div className={`flex items-center gap-1.5 text-xs ${e.betterpayConfigured ? 'text-emerald-700' : 'text-slate-400'}`}>
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${e.betterpayConfigured ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          BetterPay
                          {!e.betterpayConfigured && <span className="text-slate-400">{t('notSet')}</span>}
                          {activeGateway === 'BETTERPAY' && <span className="rounded bg-amber-100 px-1 py-0.5 text-amber-700">{t('active')}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{e.companyCount}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEntityId((prev) => (prev === e.id ? null : e.id));
                          setEditEntityError(null);
                        }}
                        className="text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-slate-800"
                      >
                        {editingEntityId === e.id ? t('cancelLabel') : t('editButton')}
                      </button>
                    </td>
                  </tr>
                  {editingEntityId === e.id && (
                    <tr key={`${e.id}-edit`}>
                      <td colSpan={5} className="bg-slate-50 px-4 py-4">
                        <form onSubmit={(ev) => handleUpdateEntity(ev, e.id)} className="space-y-3">
                          <h4 className="text-xs font-semibold text-slate-700">{t('editEntity', { code: e.code })}</h4>
                          {editEntityError && (
                            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{editEntityError}</p>
                          )}
                          <div className="max-w-xs">
                            <label className="block text-xs font-medium text-slate-600">
                              {t('displayName')} <span className="text-red-500">*</span>
                              <input name="name" defaultValue={e.name} className="input mt-1" required />
                            </label>
                          </div>
                          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                            <p className="text-xs font-semibold text-slate-700">
                              {t('hitpayCredentials')}
                              {e.hitpayConfigured && <span className="ml-2 font-normal text-emerald-600">● {t('configured')}</span>}
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <label className="block text-xs font-medium text-slate-600">
                                {t('newApiKey')}
                                <input name="hitpayApiKey" type="password" className="input mt-1" placeholder={t('leaveBlankKeep')} autoComplete="off" />
                              </label>
                              <label className="block text-xs font-medium text-slate-600">
                                {t('newWebhookSalt')}
                                <input name="hitpaySalt" type="password" className="input mt-1" placeholder={t('leaveBlankKeep')} autoComplete="off" />
                              </label>
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                            <p className="text-xs font-semibold text-slate-700">
                              {t('betterpayCredentials')}
                              {e.betterpayConfigured && <span className="ml-2 font-normal text-emerald-600">● {t('configured')}</span>}
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <label className="block text-xs font-medium text-slate-600">
                                {t('newApiKey')}
                                <input name="betterpayApiKey" type="password" className="input mt-1" placeholder={t('leaveBlankKeep')} autoComplete="off" />
                              </label>
                              <label className="block text-xs font-medium text-slate-600">
                                {t('newMerchantId')}
                                <input name="betterpayMerchantId" type="password" className="input mt-1" placeholder={t('leaveBlankKeep')} autoComplete="off" />
                              </label>
                            </div>
                          </div>
                          <p className="text-xs text-slate-500">
                            {t('keepCredentialsHint')}
                          </p>
                          <div className="flex justify-end">
                            <button type="submit" disabled={saving} className="btn-primary btn-sm">
                              {saving ? t('saving') : t('saveChanges')}
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Companies ─────────────────────────────────────────────────── */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t('companiesTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('companiesSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setShowCompanyForm((v) => !v); setCompanyError(null); }}
            className="btn-primary"
          >
            {showCompanyForm ? t('cancelLabel') : t('addCompany')}
          </button>
        </div>

        {showCompanyForm ? (
          <form onSubmit={handleAddCompany} className="card p-4 space-y-3 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">{t('newCompany')}</h3>
            {companyError ? (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{companyError}</p>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-600">
                {t('code')} <span className="text-red-500">*</span>
                <input name="code" className="input mt-1" placeholder="MRD-RET" required />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                {t('companyName')} <span className="text-red-500">*</span>
                <input name="name" className="input mt-1" placeholder="MR DIY Retail Sdn Bhd" required />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                {t('entity')} <span className="text-red-500">*</span>
                <select name="entityId" className="input mt-1" required>
                  <option value="">{t('selectEntity')}</option>
                  {entityRows.map((e) => {
                    const activeOk = activeGateway === 'HITPAY' ? e.hitpayConfigured : e.betterpayConfigured;
                    return (
                      <option key={e.id} value={e.code}>
                        {e.name}{!activeOk ? ` ⚠ ${t('noPaymentKey')}` : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-600">
                {t('bankName')}
                <input name="bankName" className="input mt-1" placeholder="Maybank" />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                {t('accountName')}
                <input name="bankAccountName" className="input mt-1" placeholder="MR DIY Retail Sdn Bhd" />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                {t('accountNumber')}
                <input name="bankAccountNumber" className="input mt-1" placeholder="1234567890" />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? t('saving') : t('saveCompany')}
              </button>
            </div>
          </form>
        ) : null}

        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <CompanyTh col="code" label={t('code')} />
                <CompanyTh col="name" label={t('companyName')} />
                <CompanyTh col="entity" label={t('entity')} />
                <th className="px-4 py-3">{t('bankAccount')}</th>
                <CompanyTh col="status" label={t('entitlement')} />
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedCompanies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    {t('noCompaniesYet')}
                  </td>
                </tr>
              ) : sortedCompanies.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{row.entityName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {row.bankAccountNumber ? (
                      <div>
                        <div className="font-medium text-slate-800">{row.bankAccountName ?? '—'}</div>
                        <div className="text-slate-500">{row.bankName} · {row.bankAccountNumber}</div>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${row.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                      {row.enabled ? t('enabled') : t('disabled')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggle(row.id, row.enabled)}
                      className={`text-xs font-medium underline underline-offset-2 ${row.enabled ? 'text-red-600 hover:text-red-800' : 'text-emerald-600 hover:text-emerald-800'}`}
                    >
                      {row.enabled ? t('disable') : t('enable')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
