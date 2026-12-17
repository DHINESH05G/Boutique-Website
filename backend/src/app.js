import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));

// Local image uploads (used when Cloudinary is not configured). Revalidate on
// every request while local: seeded placeholder files can be replaced in place.
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: 0 }));

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
