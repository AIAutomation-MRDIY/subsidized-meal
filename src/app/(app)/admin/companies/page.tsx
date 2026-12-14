import { getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { PageHeader } from '@/components/ui';
import { isHitpayConfigured, isBetterpayConfigured } from '@/lib/entity-config';
import { getSiteSettings } from '@/lib/settings';
import { CompaniesTable } from './companies-table';

export const dynamic = 'force-dynamic';

export default async function CompaniesPage() {
  await requireCapability('settings:manage');
  const t = await getTranslations('companiesAdmin');

  const [companies, entities, settings] = await Promise.all([
    prisma.companyInfo.findMany({
      include: { entitlement: true, entity: true },
      orderBy: { name: 'asc' },
    }),
    prisma.entity.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { companies: true } } },
    }),
    getSiteSettings(),
  ]);

  const companyRows = companies.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    entityId: c.entityId,
    entityName: c.entity.name,
    enabled: c.entitlement?.enabled ?? true,
    bankName: c.bankName,
    bankAccountName: c.bankAccountName,
    bankAccountNumber: c.bankAccountNumber,
  }));

  const entityRows = entities.map((e) => ({
    id: e.id,
    code: e.code,
    name: e.name,
    hitpayConfigured: isHitpayConfigured(e.code, !!(e.hitpayKeyEncrypted && e.hitpaySaltEncrypted)),
    betterpayConfigured: isBetterpayConfigured(e.code, !!(e.betterpayKeyEncrypted && e.betterpayMerchantIdEncrypted)),
    companyCount: e._count.companies,
  }));

  return (
    <>
      <PageHeader
        title={t('pageTitle')}
        subtitle={t('pageSubtitle', { companies: companies.length, entities: entities.length })}
      />
      <CompaniesTable companyRows={companyRows} entityRows={entityRows} activeGateway={settings.paymentGateway} />
    </>
  );
}
