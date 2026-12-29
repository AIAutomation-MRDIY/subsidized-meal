import { getLocale, getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';
import { PageHeader, Section } from '@/components/ui';
import { ActionForm } from '@/components/action-form';
import { changePassword } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations('profile');
  return { title: t('title') };
}

export default async function ProfilePage() {
  const user = await requireUser();

  const dbUser = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: {
      name: true,
      email: true,
      staffId: true,
      department: true,
      role: true,
      superAdmin: true,
      authProvider: true,
      lastLoginAt: true,
    },
  });

  const canChangePassword = dbUser.authProvider === 'LOCAL';
  const t = await getTranslations('profile');
  const locale = await getLocale();
  const tRoles = await getTranslations('roles');
  const roleLabel = dbUser.superAdmin ? tRoles('SYSTEM_ADMIN') : tRoles(dbUser.role as any);

  return (
    <>
      <PageHeader title={t('title')} />

      <div className="max-w-xl space-y-6">
        <Section title={t('accountDetails')}>
          <dl className="divide-y divide-slate-100">
            {[
              { label: t('name'), value: dbUser.name },
              { label: t('email'), value: dbUser.email ?? '—' },
              { label: t('staffId'), value: dbUser.staffId ?? '—' },
              { label: t('department'), value: dbUser.department ?? '—' },
              { label: t('role'), value: roleLabel },
              {
                label: t('lastLogin'),
                value: dbUser.lastLoginAt
                  ? new Intl.DateTimeFormat(locale, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(dbUser.lastLoginAt)
                  : '—',
              },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-baseline gap-4 px-5 py-3">
                <dt className="w-28 shrink-0 text-xs font-medium text-slate-500">{label}</dt>
                <dd className="text-sm text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>

        {canChangePassword ? (
          <Section title={t('changePasswordSection')}>
            <div className="px-5 py-4">
              <ActionForm action={changePassword} submitLabel={t('updatePassword')}>
                <div className="space-y-4">
                  <div>
                    <label className="label" htmlFor="currentPassword">
                      {t('currentPassword')}
                    </label>
                    <input
                      id="currentPassword"
                      name="currentPassword"
                      type="password"
                      autoComplete="current-password"
                      required
                      className="input mt-1"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="newPassword">
                      {t('newPassword')}
                    </label>
                    <input
                      id="newPassword"
                      name="newPassword"
                      type="password"
                      autoComplete="new-password"
                      required
                      className="input mt-1"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      {t('passwordHint')}
                    </p>
                  </div>
                  <div>
                    <label className="label" htmlFor="confirmPassword">
                      {t('confirmPassword')}
                    </label>
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      required
                      className="input mt-1"
                    />
                  </div>
                </div>
              </ActionForm>
            </div>
          </Section>
        ) : (
          <Section title={t('passwordSection')}>
            <p className="px-5 py-4 text-sm text-slate-500">
              {t('managedPassword')}
            </p>
          </Section>
        )}
      </div>
    </>
  );
}
