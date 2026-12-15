import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAdmin, requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, containsText, HttpError, notify, validate } from '../utils';
import { logAdminAction } from '../audit';

export const marketplaceRouter = Router();

/**
 * Marketplace prices are stored in coins. `price` keeps an NPR reference at
 * the money-loader retail rate (NPR 340 per 100 coins = NPR 3.40 per coin).
 */
const COIN_NPR_RATE = 3.4;
const MAX_STOCK = 999;
const PRODUCT_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Books',
  'Study Notes & PDFs',
  'Digital Products',
  'Templates & Designs',
  'Accessories',
  'Home & Living',
  'Sports',
  'Other',
] as const;
const CATEGORY_SCHEMA = z.enum(PRODUCT_CATEGORIES);

function coinsForPrice(price: number) {
  return Math.max(1, Math.round(price / COIN_NPR_RATE));
}

function nprForCoins(coins: number) {
  return Math.round(coins * COIN_NPR_RATE * 100) / 100;
}

function unitCoinsOf(product: any) {
  return product.priceCoins > 0
    ? product.priceCoins
    : coinsForPrice(Number(product.price) || 0);
}

function sellerSummary(user: any) {
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    avatar: user.avatar,
    verified: user.verified,
    district: user.district,
  };
}

function serializeProduct(product: any, viewerId?: string, extra?: { purchased?: boolean }) {
  const priceCoins = unitCoinsOf(product);
  const mine = product.sellerId === viewerId;
  const digital = Boolean(product.digital);
  const canDownload = Boolean(digital && (mine || extra?.purchased));
  const { fileUrl, ...rest } = product;
  return {
    ...rest,
    digital,
    fileUrl: canDownload ? fileUrl || null : null,
    canDownload,
    priceCoins,
    priceNpr: product.price,
    seller: product.seller ? sellerSummary(product.seller) : undefined,
    mine,
  };
}

async function hasPaidOrder(productId: string, buyerId: string) {
  const order = await prisma.order.findFirst({
    where: {
      productId,
      buyerId,
      status: { in: ['shipped', 'delivered', 'disputed'] },
    },
    select: { id: true },
  });
  return Boolean(order);
}

function serializeOrder(order: any, viewerId: string) {
  const sellerId = order.sellerId || order.product?.sellerId;
  const isBuyer = order.buyerId === viewerId;
  const isSeller = sellerId === viewerId;
  const status = order.status;
  const amountCoins =
    order.amountCoins > 0
      ? order.amountCoins
      : Math.max(1, Math.round((Number(order.amount) || 0) / COIN_NPR_RATE));

  return {
    id: order.id,
    productId: order.productId,
    buyerId: order.buyerId,
    sellerId,
    status,
    quantity: order.quantity || 1,
    amountCoins,
    sellerCoins: order.sellerCoins || amountCoins,
    feeCoins: order.feeCoins || 0,
    unitCoins: order.unitCoins || (order.product ? unitCoinsOf(order.product) : 0),
    productTitle: order.productTitle || order.product?.title || '',
    address: order.address,
    note: order.note,
    role: isBuyer ? 'buyer' : isSeller ? 'seller' : 'viewer',
    digital: Boolean(order.product?.digital),
    // Digital files unlock for the buyer as soon as escrow is funded.
    canDownload: Boolean(
      isBuyer && order.product?.digital && ['shipped', 'delivered', 'disputed'].includes(status),
    ),
    fileName: order.product?.digital ? order.product?.fileName || 'Digital file' : null,
    canConfirm: isSeller && status === 'pending',
    canShip: isSeller && status === 'confirmed' && !order.product?.digital,
    canReceive: isBuyer && status === 'shipped',
    canCancel: (isBuyer || isSeller) && ['pending', 'confirmed'].includes(status),
    canDispute: (isBuyer || isSeller) && status === 'shipped',
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    confirmedAt: order.confirmedAt,
    shippedAt: order.shippedAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    refundedAt: order.refundedAt,
    escrowReleasedAt: order.escrowReleasedAt,
    product: order.product ? serializeProduct(order.product, viewerId) : null,
    buyer: order.buyer
      ? {
          id: order.buyer.id,
          name: order.buyer.name,
          handle: order.buyer.handle,
          avatar: order.buyer.avatar,
          verified: order.buyer.verified,
        }
      : undefined,
  };
}

const orderLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthRequest).userId || req.ip || 'anonymous',
  message: { error: 'Too many order attempts. Please wait a minute and try again.' },
});

/* ── Listings ─────────────────────────────────────────────────────────── */

marketplaceRouter.get(
  '/products',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const condition = String(req.query.condition || '').trim();
    const location = String(req.query.location || '').trim();
    const status = String(req.query.status || '').trim();
    const sort = String(req.query.sort || 'newest');
    const mine = req.query.mine === 'true';
    const minCoins = Number(req.query.minCoins || 0);
    const maxCoins = Number(req.query.maxCoins || 0);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(req.query.limit || 20)));

    const where: Record<string, unknown> = {};
    if (mine) {
      where.sellerId = req.userId!;
      if (status) where.status = status;
    } else {
      where.status = status || 'active';
    }

    const filters: Record<string, unknown>[] = [];
    if (q) filters.push({ OR: [{ title: containsText(q) }, { description: containsText(q) }] });
    if (category && category !== 'All') filters.push({ category });
    if (condition && condition !== 'All') filters.push({ condition });
    if (location) filters.push({ location: containsText(location) });
    if (minCoins > 0) filters.push({ priceCoins: { gte: minCoins } });
    if (maxCoins > 0) filters.push({ priceCoins: { lte: maxCoins } });
    if (filters.length) where.AND = filters;

    const orderBy =
      sort === 'oldest'
        ? { createdAt: 'asc' as const }
        : sort === 'price_asc'
          ? { priceCoins: 'asc' as const }
          : sort === 'price_desc'
            ? { priceCoins: 'desc' as const }
            : { createdAt: 'desc' as const };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { seller: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    const mineFlag = mine;
    const productsWithPurchase = await Promise.all(
      products.map(async (product) => ({
        product,
        purchased: !mineFlag && product.digital ? await hasPaidOrder(product.id, req.userId!) : false,
      })),
    );
    res.json({
      products: productsWithPurchase.map(({ product, purchased }) =>
        serializeProduct(product, req.userId, { purchased }),
      ),
      total,
      page,
      hasMore: page * limit < total,
      categories: [...PRODUCT_CATEGORIES],
    });
  }),
);

marketplaceRouter.get(
  '/products/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { seller: true },
    });
    if (!product) throw new HttpError(404, 'Product not found.');
    if (product.status === 'archived' && product.sellerId !== req.userId) {
      throw new HttpError(404, 'Product not found.');
    }

    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { viewsCount: { increment: 1 } },
      include: { seller: true },
    });

    const purchased = await hasPaidOrder(product.id, req.userId!);
    res.json({
      product: serializeProduct(updated, req.userId, { purchased }),
      purchased,
      ordersCount: await prisma.order.count({ where: { productId: product.id } }),
      similar: (
        await prisma.product.findMany({
          where: {
            status: 'active',
            category: product.category,
            id: { not: product.id },
            sellerId: { not: req.userId! },
          },
          include: { seller: true },
          orderBy: { createdAt: 'desc' },
          take: 3,
        })
      ).map((item) => serializeProduct(item, req.userId)),
    });
  }),
);

const MEDIA_URL_RE = /^\/media\/[A-Za-z0-9._-]{1,160}$/;
const digitalFileSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => MEDIA_URL_RE.test(value), 'Upload the digital file again.');

const productSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(5).max(2000),
    priceCoins: z.coerce.number().int().min(1).max(10_000_000).optional(),
    price: z.coerce.number().min(1).max(10_000_000).optional(),
    category: CATEGORY_SCHEMA,
    condition: z.enum(['New', 'Like new', 'Used']).default('Used'),
    image: z.string().trim().max(500).optional(),
    location: z.string().trim().max(80).optional(),
    stock: z.coerce.number().int().min(0).max(MAX_STOCK).optional(),
    digital: z.boolean().optional(),
    fileUrl: digitalFileSchema.optional(),
    fileName: z.string().trim().max(160).optional(),
    fileSize: z.coerce.number().int().min(0).max(200 * 1024 * 1024).optional(),
    fileMime: z.string().trim().max(100).optional(),
  })
  .refine((value) => Boolean(value.priceCoins || value.price), {
    message: 'Set a price in coins.',
    path: ['priceCoins'],
  })
  .refine((value) => !value.digital || Boolean(value.fileUrl), {
    message: 'Upload the PDF or digital file buyers will receive.',
    path: ['fileUrl'],
  });

marketplaceRouter.post(
  '/products',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(productSchema, req.body);
    const priceCoins = body.priceCoins ?? coinsForPrice(body.price!);
    const digital = Boolean(body.digital);
    const stock = digital ? Math.max(1, body.stock ?? MAX_STOCK) : body.stock ?? 1;
    const product = await prisma.product.create({
      data: {
        sellerId: req.userId!,
        title: body.title,
        description: body.description,
        price: body.price ?? nprForCoins(priceCoins),
        priceCoins,
        stock,
        category: body.category,
        condition: digital ? 'New' : body.condition,
        image: body.image,
        location: digital ? 'Instant download' : body.location,
        digital,
        fileUrl: digital ? body.fileUrl : null,
        fileName: digital ? body.fileName || 'Digital file' : null,
        fileSize: digital ? body.fileSize ?? null : null,
        fileMime: digital ? body.fileMime || null : null,
        status: stock > 0 ? 'active' : 'sold',
        soldAt: stock > 0 ? null : new Date(),
      },
      include: { seller: true },
    });
    res.status(201).json({ product: serializeProduct(product, req.userId) });
  }),
);

const productUpdateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  priceCoins: z.coerce.number().int().min(1).max(10_000_000).optional(),
  price: z.coerce.number().min(1).max(10_000_000).optional(),
  category: CATEGORY_SCHEMA.optional(),
  condition: z.enum(['New', 'Like new', 'Used']).optional(),
  image: z.string().trim().max(500).nullable().optional(),
  location: z.string().trim().max(80).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(MAX_STOCK).optional(),
  status: z.enum(['active', 'sold', 'archived']).optional(),
  digital: z.boolean().optional(),
  fileUrl: digitalFileSchema.optional(),
  fileName: z.string().trim().max(160).nullable().optional(),
  fileSize: z.coerce.number().int().min(0).max(200 * 1024 * 1024).nullable().optional(),
  fileMime: z.string().trim().max(100).nullable().optional(),
});

marketplaceRouter.patch(
  '/products/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(productUpdateSchema, req.body);
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) throw new HttpError(404, 'Product not found.');
    if (product.sellerId !== req.userId) throw new HttpError(403, 'You can only edit your own listings.');

    const nextStock = body.stock ?? product.stock;
    const nextStatus = body.status ?? product.status;
    if (nextStatus === 'active' && nextStock < 1) {
      throw new HttpError(400, 'Add stock before making this listing active.');
    }

    let priceCoins = body.priceCoins ?? product.priceCoins;
    let price = body.price ?? product.price;
    if (body.priceCoins !== undefined) {
      price = body.price ?? nprForCoins(body.priceCoins);
    } else if (body.price !== undefined) {
      priceCoins = coinsForPrice(body.price);
    }

    const nextDigital = body.digital ?? product.digital;
    if (nextDigital && !(body.fileUrl ?? product.fileUrl)) {
      throw new HttpError(400, 'Upload the PDF or digital file buyers will receive.');
    }
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(!nextDigital && body.condition !== undefined ? { condition: body.condition } : {}),
        ...(body.image !== undefined ? { image: body.image } : {}),
        ...(body.location !== undefined ? { location: body.location } : {}),
        ...(body.stock !== undefined ? { stock: body.stock } : {}),
        ...(body.digital !== undefined ? { digital: body.digital } : {}),
        ...(body.fileUrl !== undefined ? { fileUrl: body.fileUrl } : {}),
        ...(body.fileName !== undefined ? { fileName: body.fileName } : {}),
        ...(body.fileSize !== undefined ? { fileSize: body.fileSize } : {}),
        ...(body.fileMime !== undefined ? { fileMime: body.fileMime } : {}),
        priceCoins,
        price,
        ...(body.status !== undefined
          ? {
              status: body.status,
              soldAt: body.status === 'sold' ? new Date() : null,
            }
          : {}),
      },
      include: { seller: true },
    });
    res.json({ product: serializeProduct(updated, req.userId) });
  }),
);

marketplaceRouter.delete(
  '/products/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) throw new HttpError(404, 'Product not found.');
    if (product.sellerId !== req.userId) throw new HttpError(403, 'You can only remove your own listings.');

    const orders = await prisma.order.count({ where: { productId: product.id } });
    if (orders > 0) {
      throw new HttpError(409, 'This listing has order history. Archive it instead of deleting it.');
    }
    await prisma.product.delete({ where: { id: product.id } });
    res.json({ ok: true });
  }),
);

/* ── Orders ───────────────────────────────────────────────────────────── */

function serializeOrderList(orders: any[], viewerId: string) {
  return orders.map((order) => serializeOrder(order, viewerId));
}

marketplaceRouter.get(
  '/orders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const take = Math.min(50, Math.max(1, Number(req.query.limit || 50)));
    const [purchases, sales] = await Promise.all([
      prisma.order.findMany({
        where: { buyerId: req.userId! },
        include: { product: { include: { seller: true } }, buyer: true },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      prisma.order.findMany({
        where: {
          OR: [
            { sellerId: req.userId! },
            { sellerId: null, product: { sellerId: req.userId! } },
          ],
        },
        include: { product: { include: { seller: true } }, buyer: true },
        orderBy: { createdAt: 'desc' },
        take,
      }),
    ]);

    res.json({
      purchases: serializeOrderList(purchases, req.userId!),
      sales: serializeOrderList(sales, req.userId!),
    });
  }),
);

marketplaceRouter.get(
  '/orders/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { product: { include: { seller: true } }, buyer: true },
    });
    if (!order) throw new HttpError(404, 'Order not found.');

    const sellerId = order.sellerId || order.product.sellerId;
    const isParticipant = order.buyerId === req.userId || sellerId === req.userId;
    if (!isParticipant && req.userRole !== 'admin') {
      throw new HttpError(403, 'You can only view your own orders.');
    }

    res.json({ order: serializeOrder(order, req.userId!) });
  }),
);

const orderSchema = z.object({
  productId: z.string().trim().min(1, 'Choose a product.'),
  quantity: z.coerce.number().int().min(1).max(MAX_STOCK).default(1),
  address: z.string().trim().max(300).optional(),
  note: z.string().trim().max(300).optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

marketplaceRouter.post(
  '/orders',
  requireAuth,
  orderLimiter,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(orderSchema, req.body);
    const quantity = body.quantity ?? 1;
    const idempotencyKey =
      body.idempotencyKey || String(req.header('Idempotency-Key') || '').trim() || undefined;

    if (idempotencyKey) {
      const existing = await prisma.order.findUnique({
        where: {
          buyerId_idempotencyKey: { buyerId: req.userId!, idempotencyKey },
        },
        include: { product: { include: { seller: true } }, buyer: true },
      });
      if (existing) {
        const buyer = await prisma.user.findUnique({
          where: { id: req.userId! },
          select: { coins: true },
        });
        res.json({
          order: serializeOrder(existing, req.userId!),
          balance: buyer?.coins ?? 0,
          duplicate: true,
          message: 'This order was already placed.',
        });
        return;
      }
    }

    const product = await prisma.product.findUnique({
      where: { id: body.productId },
      include: { seller: true },
    });
    if (!product) throw new HttpError(404, 'Listing not found.');
    if (product.sellerId === req.userId) throw new HttpError(400, 'You cannot order your own listing.');
    if (product.status !== 'active') throw new HttpError(409, 'This item is no longer available.');
    if (product.stock < quantity) {
      throw new HttpError(409, `Only ${product.stock} left in stock.`);
    }

    const unitCoins = unitCoinsOf(product);
    const amountCoins = unitCoins * quantity;

    try {
      const order = await prisma.$transaction(async (tx) => {
        // Atomic, conditional debit: two concurrent orders can never overspend.
        const debit = await tx.user.updateMany({
          where: { id: req.userId!, coins: { gte: amountCoins } },
          data: { coins: { decrement: amountCoins } },
        });
        if (debit.count === 0) {
          throw new HttpError(
            402,
            `Not enough coins. You need ${amountCoins} coins for this order. Recharge your wallet to continue.`,
          );
        }

        const stock = await tx.product.updateMany({
          where: { id: product.id, status: 'active', stock: { gte: quantity } },
          data: { stock: { decrement: quantity }, soldCount: { increment: quantity } },
        });
        if (stock.count === 0) {
          throw new HttpError(409, 'This item just sold out. Your coins were not charged.');
        }

        const created = await tx.order.create({
          data: {
            productId: product.id,
            buyerId: req.userId!,
            sellerId: product.sellerId,
            amount: product.price * quantity,
            amountCoins,
            feeCoins: 0,
            sellerCoins: amountCoins,
            quantity,
            unitCoins,
            productTitle: product.title,
            // Digital products are delivered instantly once coins are in escrow.
            status: product.digital ? 'shipped' : 'pending',
            shippedAt: product.digital ? new Date() : null,
            address: body.address || '',
            note: body.note || '',
            idempotencyKey,
          },
        });

        await tx.coinTransaction.create({
          data: {
            userId: req.userId!,
            amount: -amountCoins,
            type: 'marketplace_hold',
            note: `Held in escrow for “${product.title}”`,
            refId: created.id,
          },
        });

        const remaining = await tx.product.findUnique({
          where: { id: product.id },
          select: { stock: true },
        });
        if (remaining && remaining.stock <= 0) {
          await tx.product.update({
            where: { id: product.id },
            data: { status: 'sold', soldAt: new Date() },
          });
        }
        return created;
      });

      const [full, buyer] = await Promise.all([
        prisma.order.findUnique({
          where: { id: order.id },
          include: { product: { include: { seller: true } }, buyer: true },
        }),
        prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } }),
      ]);

      await notify({
        userId: product.sellerId,
        actorId: req.userId,
        type: 'order',
        text: product.digital
          ? `paid ${amountCoins} coins for “${product.title}”. Confirm delivery to release the coins to your wallet.`
          : `paid ${amountCoins} coins for “${product.title}”. The coins are held safely until you deliver.`,
        link: '/marketplace/orders',
      });

      res.status(201).json({
        order: serializeOrder(full!, req.userId!),
        balance: buyer?.coins ?? 0,
        message: product.digital
          ? 'Payment is held in escrow. Your download is ready now — confirm receipt to release the coins.'
          : `${amountCoins} coins are held in escrow until you receive the item.`,
      });
    } catch (error) {
      if (idempotencyKey && (error as { code?: string }).code === 'P2002') {
        const existing = await prisma.order.findUnique({
          where: { buyerId_idempotencyKey: { buyerId: req.userId!, idempotencyKey } },
          include: { product: { include: { seller: true } }, buyer: true },
        });
        if (existing) {
          const buyer = await prisma.user.findUnique({
            where: { id: req.userId! },
            select: { coins: true },
          });
          res.json({
            order: serializeOrder(existing, req.userId!),
            balance: buyer?.coins ?? 0,
            duplicate: true,
            message: 'This order was already placed.',
          });
          return;
        }
      }
      throw error;
    }
  }),
);

async function loadOrder(id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: { product: { include: { seller: true } }, buyer: true },
  });
  if (!order) throw new HttpError(404, 'Order not found.');
  const sellerId = order.sellerId || order.product.sellerId;
  return { order, sellerId };
}

async function reloadOrder(id: string) {
  const full = await prisma.order.findUnique({
    where: { id },
    include: { product: { include: { seller: true } }, buyer: true },
  });
  if (!full) throw new HttpError(404, 'Order not found.');
  return full;
}

marketplaceRouter.get(
  '/orders/:id/download',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await loadOrder(req.params.id);
    if (order.order.buyerId !== req.userId) {
      throw new HttpError(403, 'Only the buyer can download this file.');
    }
    const product = order.order.product;
    if (!product.digital || !product.fileUrl) {
      throw new HttpError(400, 'This order has no digital file.');
    }
    if (!['shipped', 'delivered', 'disputed'].includes(order.order.status)) {
      throw new HttpError(403, 'Complete payment before downloading.');
    }
    res.json({
      url: product.fileUrl,
      fileName: product.fileName || 'Digital file',
      fileSize: product.fileSize ?? null,
      fileMime: product.fileMime || null,
    });
  }),
);

marketplaceRouter.post(
  '/orders/:id/confirm',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { order, sellerId } = await loadOrder(req.params.id);
    if (sellerId !== req.userId) throw new HttpError(403, 'Only the seller can confirm this order.');

    const moved = await prisma.order.updateMany({
      where: { id: order.id, status: 'pending' },
      data: { status: 'confirmed', confirmedAt: new Date() },
    });
    if (!moved.count) throw new HttpError(409, 'This order can no longer be confirmed.');

    await notify({
      userId: order.buyerId,
      actorId: req.userId,
      type: 'order',
      text: `confirmed your order for “${order.productTitle || order.product.title}”.`,
      link: '/marketplace/orders',
    });
    res.json({ order: serializeOrder(await reloadOrder(order.id), req.userId!) });
  }),
);

marketplaceRouter.post(
  '/orders/:id/ship',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { order, sellerId } = await loadOrder(req.params.id);
    if (sellerId !== req.userId) throw new HttpError(403, 'Only the seller can ship this order.');

    const moved = await prisma.order.updateMany({
      where: { id: order.id, status: 'confirmed' },
      data: { status: 'shipped', shippedAt: new Date() },
    });
    if (!moved.count) throw new HttpError(409, 'Confirm the order before shipping it.');

    await notify({
      userId: order.buyerId,
      actorId: req.userId,
      type: 'order',
      text: `shipped “${order.productTitle || order.product.title}”. Confirm when it arrives.`,
      link: '/marketplace/orders',
    });
    res.json({ order: serializeOrder(await reloadOrder(order.id), req.userId!) });
  }),
);

marketplaceRouter.post(
  '/orders/:id/receive',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { order, sellerId } = await loadOrder(req.params.id);
    if (order.buyerId !== req.userId) {
      throw new HttpError(403, 'Only the buyer can confirm delivery.');
    }

    const payout = order.sellerCoins > 0 ? order.sellerCoins : order.amountCoins;
    const released = await prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: 'shipped' },
        data: {
          status: 'delivered',
          deliveredAt: new Date(),
          escrowReleasedAt: new Date(),
        },
      });
      if (!moved.count) throw new HttpError(409, 'This order is not ready to be received.');

      if (payout > 0) {
        await tx.user.update({
          where: { id: sellerId },
          data: { coins: { increment: payout } },
        });
        await tx.coinTransaction.create({
          data: {
            userId: sellerId,
            amount: payout,
            type: 'marketplace_sale',
            note: `Sale of “${order.productTitle || order.product.title}”`,
            refId: order.id,
          },
        });
      }
      return payout;
    });

    await notify({
      userId: sellerId,
      actorId: req.userId,
      type: 'order',
      text: `confirmed delivery. ${released} coins were released to your wallet.`,
      link: '/marketplace/orders',
    });
    res.json({
      order: serializeOrder(await reloadOrder(order.id), req.userId!),
      releasedCoins: released,
    });
  }),
);

marketplaceRouter.post(
  '/orders/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { order, sellerId } = await loadOrder(req.params.id);
    const isBuyer = order.buyerId === req.userId;
    const isSeller = sellerId === req.userId;
    if (!isBuyer && !isSeller) throw new HttpError(403, 'You are not part of this order.');

    const refund = order.amountCoins > 0 ? order.amountCoins : 0;
    const cancelled = await prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: { in: ['pending', 'confirmed'] } },
        data: {
          status: 'cancelled',
          cancelledAt: new Date(),
          refundedAt: refund > 0 ? new Date() : null,
        },
      });
      if (!moved.count) {
        throw new HttpError(409, 'This order can no longer be cancelled. Contact support if there is a problem.');
      }

      if (refund > 0) {
        await tx.user.update({
          where: { id: order.buyerId },
          data: { coins: { increment: refund } },
        });
        await tx.coinTransaction.create({
          data: {
            userId: order.buyerId,
            amount: refund,
            type: 'marketplace_refund',
            note: `Refund for “${order.productTitle || order.product.title}”`,
            refId: order.id,
          },
        });
      }

      await tx.product.update({
        where: { id: order.productId },
        data: {
          stock: { increment: order.quantity },
          soldCount: { decrement: order.quantity },
          ...(order.product.status === 'sold' ? { status: 'active', soldAt: null } : {}),
        },
      });
      return refund;
    });

    await notify({
      userId: isBuyer ? sellerId : order.buyerId,
      actorId: req.userId,
      type: 'order',
      text: `cancelled the order for “${order.productTitle || order.product.title}”. ${cancelled} coins were refunded to the buyer.`,
      link: '/marketplace/orders',
    });
    res.json({
      order: serializeOrder(await reloadOrder(order.id), req.userId!),
      refundedCoins: cancelled,
    });
  }),
);

marketplaceRouter.post(
  '/orders/:id/dispute',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { order, sellerId } = await loadOrder(req.params.id);
    const isBuyer = order.buyerId === req.userId;
    const isSeller = sellerId === req.userId;
    if (!isBuyer && !isSeller) throw new HttpError(403, 'You are not part of this order.');

    const moved = await prisma.order.updateMany({
      where: { id: order.id, status: 'shipped' },
      data: { status: 'disputed' },
    });
    if (!moved.count) throw new HttpError(409, 'Only shipped orders can be disputed.');

    await notify({
      userId: isBuyer ? sellerId : order.buyerId,
      actorId: req.userId,
      type: 'order',
      text: `opened a dispute for “${order.productTitle || order.product.title}”. Escrow is on hold.`,
      link: '/marketplace/orders',
    });
    res.json({ order: serializeOrder(await reloadOrder(order.id), req.userId!) });
  }),
);

const resolveSchema = z.object({
  action: z.enum(['refund', 'release']),
});

marketplaceRouter.post(
  '/orders/:id/resolve',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(resolveSchema, req.body);
    const { order, sellerId } = await loadOrder(req.params.id);
    if (order.status !== 'disputed') {
      throw new HttpError(409, 'Only disputed orders can be resolved.');
    }

    const payout = order.sellerCoins > 0 ? order.sellerCoins : order.amountCoins;

    if (body.action === 'release') {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.order.updateMany({
          where: { id: order.id, status: 'disputed' },
          data: {
            status: 'delivered',
            deliveredAt: new Date(),
            escrowReleasedAt: new Date(),
          },
        });
        if (!moved.count) throw new HttpError(409, 'This order was already resolved.');
        if (payout > 0) {
          await tx.user.update({ where: { id: sellerId }, data: { coins: { increment: payout } } });
          await tx.coinTransaction.create({
            data: {
              userId: sellerId,
              amount: payout,
              type: 'marketplace_sale',
              note: `Dispute released for “${order.productTitle || order.product.title}”`,
              refId: order.id,
            },
          });
        }
        await logAdminAction(tx, {
          actorId: req.userId!,
          action: 'dispute.release',
          targetUserId: sellerId,
          entity: 'order',
          entityId: order.id,
          amountCoins: payout,
          meta: { buyerId: order.buyerId },
        });
      });
    } else {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.order.updateMany({
          where: { id: order.id, status: 'disputed' },
          data: {
            status: 'refunded',
            cancelledAt: new Date(),
            refundedAt: new Date(),
          },
        });
        if (!moved.count) throw new HttpError(409, 'This order was already resolved.');

        if (order.amountCoins > 0) {
          await tx.user.update({
            where: { id: order.buyerId },
            data: { coins: { increment: order.amountCoins } },
          });
          await tx.coinTransaction.create({
            data: {
              userId: order.buyerId,
              amount: order.amountCoins,
              type: 'marketplace_refund',
              note: `Dispute refund for “${order.productTitle || order.product.title}”`,
              refId: order.id,
            },
          });
        }

        await tx.product.update({
          where: { id: order.productId },
          data: {
            stock: { increment: order.quantity },
            soldCount: { decrement: order.quantity },
            ...(order.product.status === 'sold' ? { status: 'active', soldAt: null } : {}),
          },
        });
        await logAdminAction(tx, {
          actorId: req.userId!,
          action: 'dispute.refund',
          targetUserId: order.buyerId,
          entity: 'order',
          entityId: order.id,
          amountCoins: order.amountCoins,
          meta: { sellerId },
        });
      });
    }

    await notify({
      userId: order.buyerId,
      actorId: req.userId,
      type: 'order',
      text: `resolved your dispute for “${order.productTitle || order.product.title}” (${body.action}).`,
      link: '/marketplace/orders',
    });
    await notify({
      userId: sellerId,
      actorId: req.userId,
      type: 'order',
      text: `resolved the dispute for “${order.productTitle || order.product.title}” (${body.action}).`,
      link: '/marketplace/orders',
    });

    res.json({ order: serializeOrder(await reloadOrder(order.id), req.userId!) });
  }),
);

/* ── Safety ───────────────────────────────────────────────────────────── */

const reportSchema = z.object({
  reason: z.enum(['scam', 'counterfeit', 'prohibited', 'wrong_category', 'other']),
  details: z.string().trim().max(500).optional(),
});

marketplaceRouter.post(
  '/products/:id/report',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(reportSchema, req.body);
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) throw new HttpError(404, 'Listing not found.');
    if (product.sellerId === req.userId) {
      throw new HttpError(400, 'You cannot report your own listing.');
    }

    const open = await prisma.productReport.findFirst({
      where: { productId: product.id, reporterId: req.userId!, status: 'open' },
    });
    if (open) {
      res.json({ ok: true, duplicate: true, message: 'Your report is already with our team.' });
      return;
    }

    await prisma.productReport.create({
      data: {
        productId: product.id,
        reporterId: req.userId!,
        reason: body.reason,
        details: body.details || '',
      },
    });

    res.status(201).json({ ok: true, message: 'Report sent. Our trust & safety team will review it.' });
  }),
);
