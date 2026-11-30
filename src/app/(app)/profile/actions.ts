'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';
import { hashPassword, validatePasswordStrength } from '@/lib/auth';
import type { ActionState } from '@/components/action-form';

export async function changePassword(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();

  const current = String(formData.get('currentPassword') ?? '');
  const next = String(formData.get('newPassword') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');

  if (!current || !next || !confirm) return { error: 'All fields are required.' };
  if (next !== confirm) return { error: 'New passwords do not match.' };

  const strengthError = validatePasswordStrength(next);
  if (strengthError) return { error: strengthError };

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true, authProvider: true },
  });

  if (!dbUser) return { error: 'User not found.' };
  if (dbUser.authProvider !== 'LOCAL' || !dbUser.passwordHash) {
    return { error: "Password changes are managed by your organisation's directory." };
  }

  const match = await bcrypt.compare(current, dbUser.passwordHash);
  if (!match) return { error: 'Current password is incorrect.' };

  if (await bcrypt.compare(next, dbUser.passwordHash)) {
    return { error: 'New password must be different from your current password.' };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next) },
  });

  revalidatePath('/profile');
  return { success: 'Password updated successfully.' };
}
