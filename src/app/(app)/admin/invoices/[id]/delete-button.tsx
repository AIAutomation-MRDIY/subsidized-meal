'use client';

import { useFormStatus } from 'react-dom';
import { useTranslations } from 'next-intl';

export function DeleteInvoiceButton() {
  const { pending } = useFormStatus();
  const t = useTranslations('invoicesAdmin');
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-danger btn-sm"
      onClick={(e) => {
        if (!window.confirm(t('deleteInvoiceConfirm'))) e.preventDefault();
      }}
    >
      {pending ? t('deleteInvoiceDeleting') : t('deleteInvoiceButton')}
    </button>
  );
}
