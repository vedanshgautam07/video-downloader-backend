import axios from 'axios';
import { validateHttpUrl } from './platform_detector.js';

const videoExtensions = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);

export async function streamDirectVideo(rawUrl, res) {
  const url = validateHttpUrl(rawUrl);
  const pathname = url.pathname.toLowerCase();
  if (![...videoExtensions].some(ext => pathname.endsWith(ext))) {
    throw Object.assign(new Error('Only direct video-file URLs are downloadable in this endpoint.'), { status: 400 });
  }

  const upstream = await axios.get(url.toString(), {
    responseType: 'stream',
    timeout: 20000,
    maxRedirects: 5,
    validateStatus: status => status >= 200 && status < 300,
    headers: { Accept: 'video/*' }
  });

  const contentType = upstream.headers['content-type'] || 'application/octet-stream';
  if (!contentType.startsWith('video/')) {
    upstream.data.destroy();
    throw Object.assign(new Error('The URL did not return a video content type.'), { status: 415 });
  }

  const filename = decodeURIComponent(pathname.split('/').pop() || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  if (upstream.headers['content-length']) res.setHeader('Content-Length', upstream.headers['content-length']);
  upstream.data.on('error', () => res.destroy());
  upstream.data.pipe(res);
}
