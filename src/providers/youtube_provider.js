import axios from 'axios';

function extractYouTubeId(raw) {
  const url = new URL(raw);
  if (url.hostname.endsWith('youtu.be')) return url.pathname.split('/').filter(Boolean)[0] || null;
  if (url.hostname.endsWith('youtube.com')) {
    if (url.searchParams.get('v')) return url.searchParams.get('v');
    const parts = url.pathname.split('/').filter(Boolean);
    if (['shorts', 'embed', 'live'].includes(parts[0])) return parts[1] || null;
  }
  return null;
}

export class YouTubeProvider {
  async inspect(rawUrl) {
    const id = extractYouTubeId(rawUrl);
    if (!id) throw Object.assign(new Error('Could not identify YouTube video ID'), { status: 400 });
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) {
      return {
        platform: 'youtube', status: 'setup_required', id,
        title: null, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        duration: null, playbackUrl: `https://www.youtube.com/watch?v=${id}`,
        downloadable: false, message: 'Set YOUTUBE_API_KEY in backend .env to fetch metadata.'
      };
    }
    const response = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
      params: { part: 'snippet,contentDetails', id, key },
      timeout: 12000
    });
    const item = response.data.items?.[0];
    if (!item) throw Object.assign(new Error('Video unavailable or not accessible through the API'), { status: 404 });
    const s = item.snippet;
    return {
      platform: 'youtube', status: 'ok', id,
      title: s.title, channel: s.channelTitle,
      thumbnail: s.thumbnails?.high?.url || s.thumbnails?.default?.url,
      duration: item.contentDetails?.duration,
      playbackUrl: `https://www.youtube.com/watch?v=${id}`,
      downloadable: false,
      message: 'Metadata available. YouTube Data API does not provide a general MP4 download endpoint.'
    };
  }
}
