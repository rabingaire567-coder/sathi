import type { Prisma } from '@prisma/client';

/**
 * Every admin action that moves money, changes a payout or alters access must
 * leave a row here. The helper accepts either the Prisma client or an
 * interactive transaction client so the audit row commits with the action.
 */
export async function logAdminAction(
  db: Prisma.TransactionClient | any,
  params: {
    actorId: string;
    action: string;
    targetUserId?: string | null;
    entity?: string;
    entityId?: string | null;
    amountCoins?: number;
    amountNpr?: number;
    note?: string;
    meta?: Record<string, unknown>;
  },
) {
  return db.adminAudit.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      targetUserId: params.targetUserId || null,
      entity: params.entity || '',
      entityId: params.entityId || null,
      amountCoins: params.amountCoins ?? null,
      amountNpr: params.amountNpr ?? null,
      note: params.note || '',
      meta: JSON.stringify(params.meta || {}),
    },
  });
}

export function auditView(entry: any) {
  return {
    id: entry.id,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    amountCoins: entry.amountCoins,
    amountNpr: entry.amountNpr,
    note: entry.note,
    meta: entry.meta,
    createdAt: entry.createdAt,
    actor: entry.actor
      ? { id: entry.actor.id, name: entry.actor.name, handle: entry.actor.handle }
      : null,
    target: entry.target
      ? {
          id: entry.target.id,
          name: entry.target.name,
          handle: entry.target.handle,
          avatar: entry.target.avatar,
        }
      : null,
  };
}
