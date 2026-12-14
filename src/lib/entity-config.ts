/**
 * Entity credentials — tries admin-managed DB credentials first (AES-256-GCM
 * encrypted), falls back to env vars for backward compatibility.
 *
 * DB credentials are set via Admin → Companies → Entities.
 * Env vars still work as a fallback:
 *   HITPAY_API_KEY_RETAIL, HITPAY_SALT_RETAIL, ...
 *   BETTERPAY_API_KEY_RETAIL, BETTERPAY_MERCHANT_ID_RETAIL, ...
 */

import { prisma } from './prisma';
import { decrypt } from './encrypt';

/** Returns HitPay credentials for the given entity code. Async — tries DB first. */
export async function getEntityCredentials(entityCode: string): Promise<{
  apiKey: string;
  salt: string;
  currency: string;
  paymentMethods: string[];
  mode: string;
}> {
  const suffix = entityCode.toUpperCase();

  let apiKey: string;
  let salt: string;

  const entity = await prisma.entity.findUnique({
    where: { code: entityCode },
    select: { hitpayKeyEncrypted: true, hitpaySaltEncrypted: true },
  });

  if (entity?.hitpayKeyEncrypted && entity?.hitpaySaltEncrypted) {
    apiKey = decrypt(entity.hitpayKeyEncrypted);
    salt   = decrypt(entity.hitpaySaltEncrypted);
  } else {
    apiKey = process.env[`HITPAY_API_KEY_${suffix}`] ?? '';
    salt   = process.env[`HITPAY_SALT_${suffix}`]   ?? '';
    if (!apiKey || !salt) {
      throw new Error(
        `HitPay credentials not configured for entity "${entityCode}". ` +
        `Enter them in Admin → Companies → Entities, ` +
        `or set HITPAY_API_KEY_${suffix} and HITPAY_SALT_${suffix} as env vars.`,
      );
    }
  }

  const currency       = process.env[`HITPAY_CURRENCY_${suffix}`]        ?? process.env.HITPAY_CURRENCY        ?? 'MYR';
  const rawMethods     = process.env[`HITPAY_PAYMENT_METHODS_${suffix}`] ?? process.env.HITPAY_PAYMENT_METHODS ?? '';
  const paymentMethods = rawMethods.trim()
    ? rawMethods.split(',').map((m) => m.trim()).filter(Boolean)
    : ['touch_n_go', 'duitnow'];
  const mode = process.env[`HITPAY_MODE_${suffix}`] ?? process.env.HITPAY_MODE ?? 'sandbox';

  return { apiKey, salt, currency, paymentMethods, mode };
}

/** Returns BetterPay credentials for the given entity code. Async — tries DB first. */
export async function getBetterpayCredentials(entityCode: string): Promise<{
  apiKey: string;
  merchantId: string;
  currency: string;
  paymentMethods: string[];
  mode: string;
}> {
  const suffix = entityCode.toUpperCase();

  let apiKey: string;
  let merchantId: string;

  const entity = await prisma.entity.findUnique({
    where: { code: entityCode },
    select: { betterpayKeyEncrypted: true, betterpayMerchantIdEncrypted: true },
  });

  if (entity?.betterpayKeyEncrypted && entity?.betterpayMerchantIdEncrypted) {
    apiKey     = decrypt(entity.betterpayKeyEncrypted);
    merchantId = decrypt(entity.betterpayMerchantIdEncrypted);
  } else {
    apiKey     = process.env[`BETTERPAY_API_KEY_${suffix}`]     ?? '';
    merchantId = process.env[`BETTERPAY_MERCHANT_ID_${suffix}`] ?? '';
    if (!apiKey || !merchantId) {
      throw new Error(
        `BetterPay credentials not configured for entity "${entityCode}". ` +
        `Enter them in Admin → Companies → Entities, ` +
        `or set BETTERPAY_API_KEY_${suffix} and BETTERPAY_MERCHANT_ID_${suffix} as env vars.`,
      );
    }
  }

  const currency       = process.env[`BETTERPAY_CURRENCY_${suffix}`]        ?? process.env.BETTERPAY_CURRENCY        ?? 'MYR';
  const rawMethods     = process.env[`BETTERPAY_PAYMENT_METHODS_${suffix}`] ?? process.env.BETTERPAY_PAYMENT_METHODS ?? '';
  const paymentMethods = rawMethods.trim()
    ? rawMethods.split(',').map((m) => m.trim()).filter(Boolean)
    : [];
  const mode = process.env[`BETTERPAY_MODE_${suffix}`] ?? process.env.BETTERPAY_MODE ?? 'sandbox';

  return { apiKey, merchantId, currency, paymentMethods, mode };
}

/** True when this entity has HitPay credentials — either in DB or as env vars. */
export function isHitpayConfigured(entityCode: string, hasDbCreds: boolean): boolean {
  if (hasDbCreds) return true;
  const suffix = entityCode.toUpperCase();
  return !!(process.env[`HITPAY_API_KEY_${suffix}`] && process.env[`HITPAY_SALT_${suffix}`]);
}

/** True when this entity has BetterPay credentials — either in DB or as env vars. */
export function isBetterpayConfigured(entityCode: string, hasDbCreds: boolean): boolean {
  if (hasDbCreds) return true;
  const suffix = entityCode.toUpperCase();
  return !!(process.env[`BETTERPAY_API_KEY_${suffix}`] && process.env[`BETTERPAY_MERCHANT_ID_${suffix}`]);
}

/** True when this entity has credentials for the active gateway. */
export function isEntityConfigured(entityCode: string, hasDbCreds: boolean): boolean {
  return isHitpayConfigured(entityCode, hasDbCreds);
}
