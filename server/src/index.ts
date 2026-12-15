import path from 'path';
import fs from 'fs';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './env';
import { prisma } from './prisma';
import { attachUser, type AuthRequest } from './auth';
import { asyncHandler, HttpError } from './utils';
import { setIO } from './realtime';
import {
  getDbMedia,
  maxUploadLabel,
  StorageError,
  streamDbMedia,
  usesDbMedia,
} from './storage';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { postsRouter } from './routes/posts';
import { messagesRouter } from './routes/messages';
import { groupsRouter, notificationsRouter } from './routes/notifications';
import { jobsRouter } from './routes/jobs';
import { freelancersRouter } from './routes/freelancers';
import { marketplaceRouter } from './routes/marketplace';
import { walletRouter } from './routes/wallet';
import { giftsRouter } from './routes/gifts';
import { agencyRouter } from './routes/agency';
import { analyticsRouter, monetizationRouter } from './routes/monetization';
import { coinsRouter } from './routes/coins';
import { adminRouter } from './routes/admin';
import { liveRouter } from './routes/live';
import { verificationRouter } from './routes/verification';
import { expireVerifications, purgeExpiredDeletions } from './routes/auth';

const app = express();
const server = http.createServer(app);
const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

app.set('trust proxy', 1);
app.disable('x-powered-by');

const allowedOrigins = new Set(env.corsOrigins);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) return callback(null, true);
      if (env.nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'blob:', 'https:'],
        connectSrc: ["'self'", 'https:', 'wss:', 'blob:'],
        frameSrc: ['https://accounts.google.com'],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
    crossOriginResourcePolicy: false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true, limit: '3mb' }));
app.use(attachUser);

// Restricted accounts can still read the app, manage their login and open
// notifications, but every write action is blocked until an admin lifts the
// restriction. Keeping this in one middleware means new routes are covered
// automatically.
app.use('/api', (req: AuthRequest, res, next) => {
  if (!req.userId || !req.userRestricted) return next();
  if (req.userRole === 'admin' || req.userRole === 'moderator') return next();
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  if (req.path.startsWith('/auth/')) return next();
  if (/^\/notifications\/(read-all|[^/]+\/read)$/.test(req.path)) return next();
  const reason = req.userRestrictedReason?.trim();
  return res.status(403).json({
    error: reason
      ? `Your account is restricted: ${reason}`
      : 'Your account is restricted. Contact Sathi support to appeal.',
    restricted: true,
  });
});

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1200,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path.startsWith('/media'),
  }),
);

app.use(
  '/media',
  asyncHandler(async (req, res, next) => {
    // On free hosts the disk is ephemeral, so uploads live in the database.
    // Files still present on disk (local dev, Docker) keep being served by
    // the static handler below.
    if (!usesDbMedia) return next();
    const name = decodeURIComponent(req.path.replace(/^\//, ''));
    if (!name || name.includes('/')) return next();
    const media = await getDbMedia(name);
    if (!media) return next();
    if (media.chunked) {
      await streamDbMedia(req, res, media);
      return;
    }
    if (!media.data) return next();
    const data = Buffer.from(media.data);
    const total = data.length;
    let start = 0;
    let end = total - 1;
    let status = 200;

    // Small videos uploaded through the single-request endpoint (25 MB cap)
    // have no chunks. Serve them with the same Range support as chunked files
    // so older uploads also seek correctly.
    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match || (match[1] === '' && match[2] === '')) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`);
        return res.end();
      }
      if (match[1] === '') {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`);
          return res.end();
        }
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = Number(match[1]);
        end = match[2] ? Number(match[2]) : total - 1;
      }
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end < start ||
        start >= total
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`);
        return res.end();
      }
      end = Math.min(end, total - 1);
      status = 206;
    }

    res.status(status);
    res.setHeader('Content-Type', media.mime);
    res.setHeader('Content-Length', String(end - start + 1));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (status === 206) {
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    }
    return res.send(data.subarray(start, end + 1));
  }),
);

app.use(
  '/media',
  express.static(uploadsDir, {
    maxAge: '7d',
    fallthrough: true,
    setHeaders(res) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    },
  }),
);

app.get('/api', (_req, res) => {
  res.json({
    service: 'sathi-api',
    version: '1.5.0',
    health: '/api/health',
    auth: '/api/auth',
    feed: '/api/feed',
  });
});

const releaseDir = path.resolve(__dirname, '../../release');

/**
 * Public download for the signed Android build so a tester can install the same
 * APK from a phone. In production the APK is distributed from the store or a
 * CDN instead.
 */
app.get('/download/sathi.apk', (_req, res) => {
  try {
    const apk = fs
      .readdirSync(releaseDir)
      .filter((name) => /^sathi-\d+\.\d+\.\d+-online\.apk$/.test(name))
      .map((name) => ({
        name,
        version: name
          .replace(/^sathi-/, '')
          .replace(/-online\.apk$/, '')
          .split('.')
          .map(Number),
      }))
      .sort((a, b) => {
        for (let i = 0; i < 3; i += 1) {
          const diff = (b.version[i] ?? 0) - (a.version[i] ?? 0);
          if (diff !== 0) return diff;
        }
        return 0;
      })[0];
    if (!apk) return res.status(404).json({ error: 'APK is not available yet.' });
    res.download(path.join(releaseDir, apk.name), apk.name);
  } catch {
    res.status(404).json({ error: 'APK is not available yet.' });
  }
});

app.get('/api/health', async (_req, res) => {
  const database = (process.env.DATABASE_URL || '').startsWith('postgres')
    ? 'postgresql'
    : 'sqlite';

  let databaseOk = true;
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
  } catch {
    databaseOk = false;
  }

  res.status(databaseOk ? 200 : 503).json({
    ok: databaseOk,
    service: 'sathi-api',
    version: '1.5.0',
    payments: 'money-loader',
    database,
    databaseOk,
    storage: env.gcsBucket ? 'gcs' : usesDbMedia ? 'db' : 'local',
    time: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api', usersRouter);
app.use('/api', postsRouter);
app.use('/api', messagesRouter);
app.use('/api', groupsRouter);
app.use('/api', notificationsRouter);
app.use('/api', jobsRouter);
app.use('/api', freelancersRouter);
app.use('/api', marketplaceRouter);
app.use('/api', walletRouter);
app.use('/api', giftsRouter);
app.use('/api', agencyRouter);
app.use('/api', monetizationRouter);
app.use('/api', analyticsRouter);
app.use('/api', coinsRouter);
app.use('/api', liveRouter);
app.use('/api', verificationRouter);
app.use('/api/admin', adminRouter);

// Serve the built web app in production (single-URL deployment).
const webDist = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error instanceof StorageError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (error?.code === 'P2002') {
    return res.status(409).json({ error: 'That record already exists.' });
  }
  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `File is too large. Maximum size is ${maxUploadLabel}.` });
  }
  if (error?.name === 'MulterError') {
    return res.status(400).json({ error: error.message });
  }
  console.error('[api] unhandled error', error);
  return res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const io = new Server(server, {
  cors: {
    origin: [...env.corsOrigins, /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/],
    methods: ['GET', 'POST'],
  },
});
setIO(io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('Unauthorized'));
    const payload = jwt.verify(token, env.jwtSecret) as { sub: string };
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true } });
    if (!user) return next(new Error('Unauthorized'));
    socket.data.userId = user.id;
    return next();
  } catch {
    return next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.data.userId as string;
  socket.join(`user:${userId}`);

  socket.on('conversation:join', async (conversationId: string) => {
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (member) socket.join(`conversation:${conversationId}`);
  });

  socket.on('conversation:leave', (conversationId: string) => {
    socket.leave(`conversation:${conversationId}`);
  });

  socket.on('typing', async (payload: { conversationId: string }) => {
    if (!payload?.conversationId) return;
    socket.to(`conversation:${payload.conversationId}`).emit('typing', {
      conversationId: payload.conversationId,
      userId,
    });
  });

  socket.on('disconnect', () => {
    // no-op
  });
});

server.listen(env.port, '0.0.0.0', () => {
  console.log('');
  console.log('  ███████╗ █████╗ ████████╗██╗  ██╗██╗');
  console.log('  ██╔════╝██╔══██╗╚══██╔══╝██║  ██║██║');
  console.log('  ███████╗███████║   ██║   ███████║██║');
  console.log('  ╚════██║██╔══██║   ██║   ██╔══██║██║');
  console.log('  ███████║██║  ██║   ██║   ██║  ██║██║');
  console.log('  ╚══════╝╚═╝  ╚═╝   ╚═╝   ╚═╝  ╚═╝╚═╝');
  console.log(`\n  API ready     http://localhost:${env.port}/api`);
  console.log(`  Payments      money loaders (no gateway)`);
  console.log(`  Web app       ${env.appUrl}`);
  console.log(`  Uploads       ${usesDbMedia ? 'database (MediaObject)' : uploadsDir}\n`);
});

// Account lifecycle + paid blue-check upkeep. Runs in-process so free hosting
// needs no extra worker or cron service.
async function runMaintenance() {
  try {
    await expireVerifications();
  } catch (error) {
    console.error('[maintenance] verification expiry failed', error);
  }
  try {
    const removed = await purgeExpiredDeletions();
    if (removed > 0) console.log(`[maintenance] removed ${removed} expired account(s)`);
  } catch (error) {
    console.error('[maintenance] account cleanup failed', error);
  }
}
const maintenanceTimer = setInterval(runMaintenance, 30 * 60 * 1000);
maintenanceTimer.unref();
void runMaintenance();

async function shutdown() {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
