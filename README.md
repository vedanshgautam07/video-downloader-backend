# Authorized direct-media downloader starter

This is a separate safe starter, not a drop-in patch for existing YouTube metadata routes. Keep your existing YouTube metadata provider if you need it; merge routes carefully. It **does not** extract MP4s from YouTube, Instagram, Facebook, X, Threads, or Snapchat.

Node.js 20+ required (native fetch). Deploy to Render with build `npm install`, start `npm start` and health `/health`.

Render environment variables:
- `ALLOWED_MEDIA_HOSTS=media.your-own-domain.com` (exact HTTPS hostnames, comma-separated; only servers you control or are authorized to proxy)
- `CORS_ORIGIN=https://your-flutter-web-site.example` (comma-separated origins; for Hoppscotch testing include `https://hoppscotch.io`)

Test with an authorized HTTPS video URL from an allowed host:
- POST `/api/media/inspect` with `Content-Type: application/json`, body `{"url":"https://media.your-own-domain.com/sample.mp4"}`.
- GET `/api/media/download?url=ENCODED_HTTPS_VIDEO_URL` (streaming progress is measured client-side).

Notes: `/inspect` requires the upstream media host to support HEAD; `/download` supports GET. Source quality is reported only; 360p/720p/1080p selection requires actual separate authorized renditions and a provider-specific integration. No FFmpeg conversion included. The server performs host allowlisting, public DNS check, HTTPS-only enforcement and blocks redirects, but a hardened production proxy must also pin verified DNS resolutions to prevent DNS rebinding, impose bandwidth/file-size/concurrency limits, authenticate users, and use egress restrictions. Do not expose this starter as a public unrestricted proxy. Render files are ephemeral; streamed files are not stored on the server.
