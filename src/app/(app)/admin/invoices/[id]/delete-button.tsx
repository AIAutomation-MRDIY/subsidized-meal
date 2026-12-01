'use client';

import { useFormStatus } from 'react-dom';

export function DeleteInvoiceButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-danger btn-sm"
      onClick={(e) => {
        if (!window.confirm('Delete this invoice? This cannot be undone.')) e.preventDefault();
      }}
    >
      {pending ? 'Deleting…' : 'Delete Invoice'}
    </button>
  );
}
