import { getTranslations } from 'next-intl/server';

import { requireCapability } from '@/lib/session';
import { getSiteSettings, formatCutoffHour } from '@/lib/settings';
import { PageHeader, Section } from '@/components/ui';

import { updateOperationalSettings } from './actions';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireCapability('settings:manage');
  const t = await getTranslations('settingsAdmin');
  const settings = await getSiteSettings();
  const params = await searchParams;
  const justSaved = params.saved === '1';

  const cutoffHour = settings.mealReceiptCutoffHour;
  const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);
  const maxMealsPerDay = settings.maxMealsPerDay;
  const { selfCancelEnabled } = settings;

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

      {justSaved ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('savedSuccessfully')}
        </div>
      ) : null}

      <div className="space-y-6">
        <Section title={t('orderingTitle')} description={t('orderingDesc')}>
          <form action={updateOperationalSettings} className="p-5">
            <input type="hidden" name="selfCancelEnabled" value={selfCancelEnabled ? 'true' : 'false'} />

            <div className="max-w-xs">
              <label className="label" htmlFor="mealReceiptCutoffHour">
                {t('autoConfirmLabel')}
              </label>
              <select
                id="mealReceiptCutoffHour"
                name="mealReceiptCutoffHour"
                defaultValue={String(cutoffHour)}
                className="input"
              >
                {ALL_HOURS.map((h) => (
                  <option key={h} value={String(h)}>{formatCutoffHour(h)}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                {t('autoConfirmHint', { time: formatCutoffHour(cutoffHour) })}
              </p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="maxMealsPerDay">{t('maxMealsLabel')}</label>
                <input
                  id="maxMealsPerDay"
                  name="maxMealsPerDay"
                  type="number"
                  min={1}
                  max={10}
                  defaultValue={maxMealsPerDay}
                  className="input"
                  required
                />
                <p className="mt-1 text-xs text-slate-500">
                  {t('maxMealsHint', { count: maxMealsPerDay })}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <button type="submit" className="btn-primary">{t('save')}</button>
            </div>
          </form>
        </Section>

        <Section title={t('cancellationRefunds')} description={t('cancellationRefundsHint')}>
          <form action={updateOperationalSettings} className="p-5 space-y-6">
            <input type="hidden" name="mealReceiptCutoffHour" value={String(cutoffHour)} />
            <input type="hidden" name="maxMealsPerDay" value={String(maxMealsPerDay)} />
            <input type="hidden" name="maintenanceMessage" value={settings.maintenanceMessage ?? ''} />

            <div>
              <div className="flex items-center gap-3">
                <input
                  id="selfCancelEnabled"
                  name="selfCancelEnabled"
                  type="checkbox"
                  defaultChecked={selfCancelEnabled}
                  value="true"
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <label htmlFor="selfCancelEnabled" className="label mb-0 cursor-pointer">
                  {t('selfCancelLabel')}
                </label>
              </div>
              <p className="mt-1 text-xs text-slate-500 ml-7">
                {t('selfCancelHint', { status: selfCancelEnabled ? t('enabled') : t('disabled') })}
              </p>
            </div>

            <div>
              <button type="submit" className="btn-primary">{t('save')}</button>
            </div>
          </form>
        </Section>

        <Section title={t('maintenanceMessage')} description={t('maintenanceMessageHint')}>
          <form action={updateOperationalSettings} className="p-5">
            <input type="hidden" name="mealReceiptCutoffHour" value={String(cutoffHour)} />
            <input type="hidden" name="maxMealsPerDay" value={String(maxMealsPerDay)} />
            <input type="hidden" name="selfCancelEnabled" value={selfCancelEnabled ? 'true' : 'false'} />

            <textarea
              name="maintenanceMessage"
              defaultValue={settings.maintenanceMessage ?? ''}
              rows={3}
              maxLength={500}
              placeholder={t('maintenanceMessagePlaceholder')}
              className="input w-full"
            />

            <div className="mt-4">
              <button type="submit" className="btn-primary">{t('save')}</button>
            </div>
          </form>
        </Section>
      </div>
    </>
  );
}
