
import { Router } from 'express';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const router = Router();
const MAX_ACTIVE = 1;
const MAX_BYTES = 250 * 1024 * 1024;
let active = 0;

function httpError(message, status = 500) {
  return Object.assign(new Error(message), { status });
}

function videoId(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) {
    throw httpError('Invalid URL', 400);
  }

  let url;

  try {
    url = new URL(raw);
  } catch {
    throw httpError('Invalid URL', 400);
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw httpError('HTTPS YouTube URL required', 400);
  }

  const host = url.hostname.toLowerCase();
  let id;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com'
  ) {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else if (/^\/(shorts|live)\//.test(url.pathname)) {
      id = url.pathname.split('/')[2];
    }
  }

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    throw httpError('Unsupported YouTube video URL', 400);
  }

  return id;
}

function run(args, options = {}) {
  const {
    timeout = 120000,
    maxOutput = 2000000,
    signal
  } = options;

  return new Promise((resolve, reject) => {
    let child;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let outputExceeded = false;
    let timedOut = false;

    if (signal?.aborted) {
      reject(httpError('Request cancelled', 499));
      return;
    }

    try {
      child = spawn(
        'yt-dlp',
        [
          '--ignore-config',
          '--no-playlist',
          '--no-warnings',
          ...args
        ],
        {
          stdio: ['ignore', 'pipe', 'pipe']
        }
      );
    } catch (error) {
      reject(httpError(`yt-dlp unavailable: ${error.message}`, 503));
      return;
    }

    const finish = (error, result) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);

      if (error) reject(error);
      else resolve(result);
    };

    const abort = () => {
      child.kill('SIGKILL');
      finish(httpError('Request cancelled', 499));
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeout);

    signal?.addEventListener('abort', abort, { once: true });

    child.stdout.on('data', chunk => {
      stdout += chunk.toString();

      if (stdout.length > maxOutput) {
        outputExceeded = true;
        child.kill('SIGKILL');
      }
    });

    child.stderr.on('data', chunk => {
      const message = chunk.toString();

      stderr = (stderr + message).slice(-8000);
      console.error('[yt-dlp]', message.trim());
    });

    child.on('error', error => {
      console.error('[yt-dlp process error]', error);
      finish(httpError(`yt-dlp unavailable: ${error.message}`, 503));
    });

    child.on('close', code => {
      if (settled) return;

      if (signal?.aborted) {
        finish(httpError('Request cancelled', 499));
        return;
      }

      if (timedOut) {
        finish(httpError('Media processing timed out', 504));
        return;
      }

      if (outputExceeded) {
        finish(httpError('Extractor output exceeded limit', 422));
        return;
      }

     if (code !== 0) {
  console.error('[yt-dlp failure]', {
    exitCode: code,
    stderr
  });

  if (stderr.includes('Sign in to confirm')) {
    finish(
      httpError(
        'YouTube requires additional verification. Download is unavailable from this server.',
        403
      )
    );
    return;
  }

  finish(
    httpError('Video unavailable or extraction failed', 422)
  );
  return;
}
      finish(null, stdout);
    });
  });
}

router.post('/inspect', async (req, res) => {
  const controller = new AbortController();

  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };

  res.on('close', onClose);

  try {
    const id = videoId(req.body?.url);
    const url = `https://www.youtube.com/watch?v=${id}`;

    const raw = await run(
      ['--dump-single-json', '--skip-download', url],
      {
        timeout: 90000,
        signal: controller.signal
      }
    );

    const info = JSON.parse(raw);

    const heights = [
      ...new Set(
        (info.formats || [])
          .filter(format =>
            format.vcodec &&
            format.vcodec !== 'none' &&
            Number.isFinite(format.height)
          )
          .map(format => format.height)
      )
    ].sort((a, b) => a - b);

    res.json({
      platform: 'youtube',
      id,
      title: info.title || 'YouTube Video',
      thumbnail: info.thumbnail || null,
      duration: info.duration || null,
      channel: info.channel || null,
      qualities: heights
        .filter(height => [360, 480, 720, 1080].includes(height))
        .map(height => `${height}p`),
      note: 'Download only videos you have permission to save.'
    });
  } catch (error) {
    console.error('[YouTube inspect]', error.message);

    if (!res.headersSent && !res.destroyed) {
      res.status(error.status === 499 ? 408 : error.status || 500)
        .json({ error: error.message });
    }
  } finally {
    res.off('close', onClose);
  }
});

router.get('/download', async (req, res) => {
  if (active >= MAX_ACTIVE) {
    return res.status(429).json({
      error: 'Server busy. Try again later.'
    });
  }

  let dir;
  let completed = false;
  const controller = new AbortController();

  const onClose = () => {
    if (!completed && !res.writableEnded) {
      controller.abort();
    }
  };

  active++;
  res.on('close', onClose);

  try {
    const id = videoId(req.query.url);
    const quality = String(req.query.quality || '720');

    if (!['360', '480', '720', '1080'].includes(quality)) {
      throw httpError('Unsupported quality', 400);
    }

    dir = await mkdtemp(join(tmpdir(), 'yt-authorized-'));

    const output = join(dir, 'video.%(ext)s');
    const url = `https://www.youtube.com/watch?v=${id}`;

    const selector = [
      `bv*[ext=mp4][height<=${quality}]+ba[ext=m4a]`,
      `b[ext=mp4][height<=${quality}]`,
      `bv*[height<=${quality}]+ba`,
      `b[height<=${quality}]`
    ].join('/');

    await run(
      [
        '--no-progress',
        '--no-part',
        '--max-filesize',
        '250M',
        '-f',
        selector,
        '--merge-output-format',
        'mp4',
        '-o',
        output,
        url
      ],
      {
        timeout: 180000,
        signal: controller.signal
      }
    );

    const files = await readdir(dir);
    const mp4 = files.find(file => file.endsWith('.mp4'));

    if (!mp4) {
      throw httpError('MP4 output not available', 422);
    }

    const path = join(dir, mp4);
    const size = (await stat(path)).size;

    if (size <= 0) {
      throw httpError('Downloaded video is empty', 422);
    }

    if (size > MAX_BYTES) {
      throw httpError('Video exceeds 250MB limit', 413);
    }

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', String(size));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="youtube-${id}-${quality}p.mp4"`
    );

    await pipeline(createReadStream(path), res);

    completed = true;
  } catch (error) {
    console.error('[YouTube download]', error.message);

    if (!res.headersSent && !res.destroyed) {
      res.status(error.status === 499 ? 408 : error.status || 500)
        .json({ error: error.message });
    } else if (!res.destroyed) {
      res.destroy();
    }
  } finally {
    completed = true;
    res.off('close', onClose);

    if (dir) {
      await rm(dir, {
        recursive: true,
        force: true
      }).catch(error => {
        console.error('[Cleanup error]', error.message);
      });
    }

    active--;
  }
});

export default router;
