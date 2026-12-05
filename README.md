# YouTube yt-dlp + FFmpeg integration (authorized use only)

This is an ADD-ON to the existing `video-downloader-authorized` Node.js project, not a replacement. It does not bypass DRM, logins, or anti-bot controls, and availability is not guaranteed. Respect platform terms and content permissions.

1. Copy `src/routes/youtube.js` into the existing repository.
2. In `app.js`, add `import youtube from './src/routes/youtube.js';` with imports, and add `app.use('/api/youtube', youtube);` after `app.use(express.json(...))` and before the error handler.
3. Add `app.set('trust proxy', 1);` immediately after `const app = express();` if missing.
4. Add `Dockerfile` to repository root. Add `.dockerignore` excluding `node_modules`, `.env`, `.git`, and downloaded media.
5. In Render, deploy as a **Docker** web service (existing Node runtime services may need a new Docker service). Use the Dockerfile. Render plan needs sufficient CPU, RAM, temporary storage, and request timeouts for transcoding. Do not expose this unprotected in production; add auth and per-user quotas.
6. POST `/api/youtube/inspect` with JSON `{"url":"https://www.youtube.com/watch?v=VIDEO_ID"}`. GET `/api/youtube/download?url=ENCODED_URL&quality=720` for authorized video. Download may fail on some videos or formats.
7. Flutter can use `Dio().download(Uri.parse('$base/api/youtube/download').replace(queryParameters:{'url': videoUrl,'quality':'720'}).toString(), savePath, onReceiveProgress: ...)` on Android/iOS. Do not replace existing Flutter files; add the YouTube-specific endpoint separately.

Security/operations: server-side yt-dlp processes can be resource intensive. Current implementation limits concurrency to one and output to 250MB after conversion. Production use needs authentication, stronger quotas, job queues, timeouts, and storage cleanup. This is a starter, not a guaranteed all-public-video downloader. Avoid using it for copyrighted content without permission.
