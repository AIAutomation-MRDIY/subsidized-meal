import { prisma } from '@/lib/prisma';
import { formatWeekRange } from '@/lib/cycle';
import { formatSen } from '@/lib/money';

export async function createNotification(
  userId: string,
  title: string,
  body?: string,
  link?: string,
): Promise<void> {
  await prisma.notification.create({ data: { userId, title, body, link } });
}

export async function createNotificationForUsers(
  userIds: string[],
  title: string,
  body?: string,
  link?: string,
): Promise<void> {
  if (userIds.length === 0) return;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, title, body, link })),
  });
}

export async function createOrderPaidNotification(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      reference: true,
      netSen: true,
      userId: true,
      cycle: { select: { serviceWeekStart: true } },
    },
  });
  if (!order) return;

  const weekRange = formatWeekRange(order.cycle.serviceWeekStart);
  const amountClause = order.netSen === 0
    ? 'fully covered by your subsidy'
    : `You paid ${formatSen(order.netSen)}`;
  await createNotification(
    order.userId,
    'Order confirmed',
    `Your order ${order.reference} for ${weekRange} has been confirmed. ${amountClause}.`,
    `/orders/${order.reference}`,
  );
}

export async function createAdminNotification(
  title: string,
  body?: string,
  link?: string,
): Promise<void> {
  const admins = await prisma.user.findMany({
    where: { OR: [{ superAdmin: true }, { role: 'ADMIN' }], active: true },
    select: { id: true },
  });
  await createNotificationForUsers(admins.map((a) => a.id), title, body, link);
}

export async function createCyclePublishedNotifications(cycleId: string): Promise<void> {
  const cycle = await prisma.menuCycle.findUnique({
    where: { id: cycleId },
    select: { serviceWeekStart: true },
  });
  if (!cycle) return;

  const users = await prisma.user.findMany({
    where: { active: true, profileCompleted: true },
    select: { id: true },
  });

  const weekRange = formatWeekRange(cycle.serviceWeekStart);
  await createNotificationForUsers(
    users.map((u) => u.id),
    'Menu available',
    `Ordering is now open for ${weekRange}. Order your meals before the cutoff!`,
    '/menu',
  );
}
