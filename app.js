
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import media from './src/routes/media.js';
import youtube from './src/routes/youtube.js';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || false
}));
app.use(express.json({ limit: '16kb' }));

app.use('/api', rateLimit({
  windowMs: 60000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'video-downloader-api',
    routes: [
      '/health',
      'POST /api/media/inspect',
      'GET /api/media/download?url=...',
      'POST /api/youtube/inspect',
      'GET /api/youtube/download?url=...&quality=720'
    ]
  });
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'video-downloader-api'
  });
});

app.use('/api/media', media);
app.use('/api/youtube', youtube);

app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({
    error: err.status ? err.message : 'Internal server error'
  });
});

app.listen(
  Number(process.env.PORT) || 3000,
  '0.0.0.0'
);
