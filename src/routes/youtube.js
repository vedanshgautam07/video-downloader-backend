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
