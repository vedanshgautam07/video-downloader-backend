const hostMap = [
  ['youtube.com', 'youtube'], ['youtu.be', 'youtube'],
  ['instagram.com', 'instagram'],
  ['facebook.com', 'facebook'], ['fb.watch', 'facebook'],
  ['threads.net', 'threads'],
  ['x.com', 'x'], ['twitter.com', 'x'],
  ['snapchat.com', 'snapchat'],
];

export function detectPlatform(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return 'unknown'; }
  if (!['http:', 'https:'].includes(url.protocol)) return 'unknown';
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  for (const [domain, platform] of hostMap) {
    if (host === domain || host.endsWith(`.${domain}`)) return platform;
  }
  return 'direct';
}

export function validateHttpUrl(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { throw Object.assign(new Error('Invalid URL'), { status: 400 }); }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw Object.assign(new Error('Only HTTP and HTTPS URLs are supported'), { status: 400 });
  }
  return url;
}
