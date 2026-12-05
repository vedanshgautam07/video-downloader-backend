import { Router } from 'express';
import { detectPlatform, validateHttpUrl } from '../services/platform_detector.js';
import { streamDirectVideo } from '../services/download_service.js';
import { YouTubeProvider } from '../providers/youtube_provider.js';
import { InstagramProvider } from '../providers/instagram_provider.js';
import { FacebookProvider } from '../providers/facebook_provider.js';
import { ThreadsProvider } from '../providers/threads_provider.js';
import { XProvider } from '../providers/x_provider.js';
import { SnapchatProvider } from '../providers/snapchat_provider.js';

const router = Router();
const providers = {
  youtube: new YouTubeProvider(),
  instagram: new InstagramProvider(),
  facebook: new FacebookProvider(),
  threads: new ThreadsProvider(),
  x: new XProvider(),
  snapchat: new SnapchatProvider()
};

router.post('/inspect', async (req, res, next) => {
  try {
    const rawUrl = req.body?.url?.trim();
      if (!rawUrl) {
        return res.status(400).json({
        error: 'Video URL missing',
        message: 'Send JSON body with a url field'
      });
    }
    validateHttpUrl(rawUrl);
    const platform = detectPlatform(rawUrl);
    if (platform === 'direct') {
      return res.json({
        platform, status: 'direct_url', title: null, thumbnail: null,
        downloadable: true, message: 'Direct file URL detected. Use the download endpoint.'
      });
    }
    const provider = providers[platform];
    if (!provider) return res.status(400).json({ error: 'Unsupported URL platform' });
    res.json(await provider.inspect(rawUrl));
  } catch (error) { next(error); }
});

router.post('/download', async (req, res, next) => {
  try {
   const rawUrl = req.body?.url?.trim();
   if (!rawUrl) {
      return res.status(400).json({
      error: 'Video URL missing',
      message: 'Send JSON body with a url field'
    });
  }
    validateHttpUrl(rawUrl);
    const platform = detectPlatform(rawUrl);
    if (platform !== 'direct') {
      throw Object.assign(new Error('This platform does not expose a generic authorized download URL in this starter. Use its official export or authorized media integration.'), { status: 403 });
    }
    await streamDirectVideo(rawUrl, res);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    next(error);
  }
});

export default router;
