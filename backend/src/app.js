import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Built React app (present in production/Docker builds; absent during local dev,
// where Vite serves the storefront on :5173 and proxies /api + /uploads here).
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
const frontendIndex = path.join(frontendDist, 'index.html');

const app = express();

// CLIENT_URL may hold a comma-separated list of allowed browser origins.
const allowedOrigins = new Set(
  env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        // Admin image previews / generated files may use blob: URLs.
        'img-src': ["'self'", 'data:', 'blob:'],
        // Only force HTTPS upgrades in production; allows plain http://localhost testing.
        ...(env.nodeEnv === 'production' ? {} : { 'upgrade-insecure-requests': null }),
      },
    },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      // No Origin header = same-origin navigation, curl, or server-to-server.
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));

// Local image uploads (used when Cloudinary is not configured). Revalidate on
// every request while local: seeded placeholder files can be replaced in place.
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: 0 }));

app.use('/api', routes);

// Hosted/production deployments serve the built SPA from the same origin, so the
// frontend's relative /api and /uploads URLs keep working without extra config.
if (fs.existsSync(frontendIndex)) {
  app.use(
    express.static(frontendDist, {
      index: false,
      setHeaders(res, filePath) {
        // Vite emits content-hashed filenames under /assets — safe to cache forever.
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );

  // Client-side routing fallback (React Router). API and upload URLs still 404 normally.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    if (req.path === '/uploads' || req.path.startsWith('/uploads/')) return next();
    if (req.path.startsWith('/assets/')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(frontendIndex);
  });
}

app.use(notFound);
app.use(errorHandler);

export default app;
