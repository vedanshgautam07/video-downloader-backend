import { Router } from 'express';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const router = Router();
let active = 0;
const MAX_ACTIVE = 1;
const MAX_BYTES = 250 * 1024 * 1024;

function videoId(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) throw Object.assign(new Error('Invalid URL'), {status:400});
  let u;
  try { u = new URL(raw); } catch { throw Object.assign(new Error('Invalid URL'), {status:400}); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw Object.assign(new Error('HTTPS YouTube URL required'), {status:400});
  const host = u.hostname.toLowerCase();
  let id;
  if (host === 'youtu.be' || host === 'www.youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else if (/^\/(shorts|live)\//.test(u.pathname)) id = u.pathname.split('/')[2];
  }
  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) throw Object.assign(new Error('Unsupported YouTube video URL'), {status:400});
  return id;
}

function run(args, {timeout=120000, maxOutput=2_000_000, signal}={}) {
  return new Promise((resolve, reject) => {
    const child = spawn('yt-dlp', ['--ignore-config', '--no-playlist', '--no-warnings', ...args], {stdio:['ignore','pipe','pipe'], signal});
    child.stderr.on('data', chunk => {
      console.error('[yt-dlp]', chunk.toString());
    });
    child.on('error', error => {
      console.error('yt-dlp process error:', error);
    });
    let stdout = '', stderr = '', settled = false;
    const finish = (error, value) => { if(settled) return; settled=true; clearTimeout(timer); error ? reject(error) : resolve(value); };
    const timer = setTimeout(() => {child.kill('SIGKILL'); finish(Object.assign(new Error('Media processing timed out'),{status:504}));}, timeout);
    child.stdout.on('data', b => {stdout += b.toString(); if(stdout.length > maxOutput) child.kill('SIGKILL');});
    child.stderr.on('data', b => {stderr += b.toString().slice(-4000);});
    child.on('error', e => finish(Object.assign(new Error('yt-dlp unavailable: '+e.message),{status:503})));
    child.on('close', code => code === 0 ? finish(null, stdout) : finish(Object.assign(new Error('Video unavailable or extraction failed'),{status:422})));
  });
}

router.post('/inspect', async (req,res) => {
  try {
    const id = videoId(req.body?.url);
    const raw = await run(['--dump-single-json', '--skip-download', `https://www.youtube.com/watch?v=${id}`]);
    const info = JSON.parse(raw);
    const heights = [...new Set((info.formats||[]).filter(f => f.vcodec && f.vcodec !== 'none' && f.height).map(f=>f.height))].sort((a,b)=>a-b);
    res.json({platform:'youtube', id, title:info.title, thumbnail:info.thumbnail, duration:info.duration, channel:info.channel, qualities:heights.filter(h=>[360,480,720,1080].includes(h)).map(h=>`${h}p`), note:'Only download videos you have permission to save. Available quality and format vary.'});
  } catch(e) {res.status(e.status||500).json({error:e.message});}
});

router.get('/download', async (req,res) => {
  let dir;
  if (active >= MAX_ACTIVE) return res.status(429).json({error:'Server busy; try again later'});
  active++;
  try {
    const id = videoId(req.query.url);
    const quality = String(req.query.quality||'720');
    if (!['360','480','720','1080'].includes(quality)) return res.status(400).json({error:'Unsupported quality'});
    dir = await mkdtemp(join(tmpdir(),'yt-authorized-'));
    const output = join(dir, 'video.%(ext)s');
    const selector = `bv*[height<=${quality}]+ba/b[height<=${quality}]`;
    await run(['--no-progress','--max-filesize','250M','-f',selector,'--merge-output-format','mp4','--recode-video','mp4','-o',output,`https://www.youtube.com/watch?v=${id}`],{timeout:240000});
    const files = await readdir(dir);
    const mp4 = files.find(f=>f.endsWith('.mp4'));
    if(!mp4) throw Object.assign(new Error('MP4 output not available'),{status:422});
    const path = join(dir,mp4);
    const size = (await stat(path)).size;
    if(size > MAX_BYTES) throw Object.assign(new Error('Video exceeds 250MB limit'),{status:413});
    res.setHeader('Content-Type','video/mp4');
    res.setHeader('Content-Length',String(size));
    res.setHeader('Content-Disposition',`attachment; filename="youtube-${id}-${quality}p.mp4"`);
    await pipeline(createReadStream(path),res);
  } catch(e) {
    if(!res.headersSent) res.status(e.status||500).json({error:e.message});
    else res.destroy();
  } finally {
    if(dir) await rm(dir,{recursive:true,force:true}).catch(()=>{});
    active--;
  }
});
export default router;
