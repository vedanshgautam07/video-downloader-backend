import {Router} from 'express';
import {Readable} from 'node:stream';
import {parseAllowedUrl} from '../services/authorized_media.js';
const router=Router();
const fail=(res,e)=>res.status(e.status||502).json({error:e.status?e.message:'Media source unavailable'});
async function mediaFetch(u,method='GET') {
  const response=await fetch(u,{method,redirect:'manual',signal:AbortSignal.timeout(20000),headers:{Accept:'video/*'}});
  if(response.status>=300&&response.status<400) throw Object.assign(new Error('Redirects are not permitted'),{status:400});
  if(!response.ok) throw Object.assign(new Error('Media source HTTP '+response.status),{status:502});
  if(!response.headers.get('content-type')?.toLowerCase().startsWith('video/')) throw Object.assign(new Error('Source did not return video content'),{status:415});
  return response;
}
router.post('/inspect',async(req,res)=>{
 try {
  const url=await parseAllowedUrl(req.body?.url);
  const items=[];
  for(const candidate of [{quality:'source',url:url.toString()}]) {
   const r=await mediaFetch(candidate.url,'HEAD');
   items.push({quality:candidate.quality,contentType:r.headers.get('content-type'),bytes:Number(r.headers.get('content-length'))||null});
  }
  res.json({platform:'authorized-direct',title:decodeURIComponent(url.pathname.split('/').pop()||'video'),thumbnail:null,downloadable:true,qualities:items});
 } catch(e){fail(res,e);}
});
router.get('/download',async(req,res)=>{
 try {
  const url=await parseAllowedUrl(req.query.url);
  const upstream=await mediaFetch(url.toString());
  const filename=(decodeURIComponent(url.pathname.split('/').pop()||'video.mp4').replace(/[^\w.\-]/g,'_')).slice(0,120);
  res.setHeader('Content-Type',upstream.headers.get('content-type'));
  res.setHeader('Content-Disposition',`attachment; filename="${filename}"`);
  if(upstream.headers.get('content-length')) res.setHeader('Content-Length',upstream.headers.get('content-length'));
  if(!upstream.body) throw Object.assign(new Error('Empty media body'),{status:502});
  const stream=Readable.fromWeb(upstream.body);
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
 } catch(e){if(res.headersSent)res.destroy();else fail(res,e);}
});
export default router;
