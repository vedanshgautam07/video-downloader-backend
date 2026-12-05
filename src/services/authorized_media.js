import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';

const badIp = ip => {
  if (ip.includes(':')) return true; // IPv6 disabled in this starter
  const x=ip.split('.').map(Number);
  return x.length!==4 || x.some(n=>!Number.isInteger(n)||n<0||n>255) ||
    x[0]===0 || x[0]===10 || x[0]===127 || x[0]>=224 ||
    (x[0]===169&&x[1]===254) || (x[0]===172&&x[1]>=16&&x[1]<=31) ||
    (x[0]===192&&x[1]===168) || (x[0]===100&&x[1]>=64&&x[1]<=127) ||
    (x[0]===192&&x[1]===0) || (x[0]===198&&(x[1]===18||x[1]===19)) ||
    (x[0]===192&&x[1]===0&&x[2]===2) || (x[0]===198&&x[1]===51&&x[2]===100) ||
    (x[0]===203&&x[1]===0&&x[2]===113);
};
export async function parseAllowedUrl(raw) {
  if(typeof raw!=='string'||raw.length>4096) throw Object.assign(new Error('A valid url string is required'),{status:400});
  let u; try {u=new URL(raw);}catch{throw Object.assign(new Error('Invalid URL'),{status:400});}
  if(u.protocol!=='https:'||u.username||u.password||u.port) throw Object.assign(new Error('HTTPS URL without credentials or custom port required'),{status:400});
  const allowed=(process.env.ALLOWED_MEDIA_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!allowed.includes(u.hostname.toLowerCase())) throw Object.assign(new Error('Media host not configured as authorized'),{status:403});
  if(isIP(u.hostname)) throw Object.assign(new Error('IP hosts are not allowed'),{status:403});
  const ips=await lookup(u.hostname,{all:true});
  if(!ips.length||ips.some(({address})=>badIp(address))) throw Object.assign(new Error('Non-public media host'),{status:403});
  return u;
}
export function variants(u) {
  const q = ['360','720','1080'].filter(v=>u.searchParams.has('q'+v));
  // Optional variants passed as q360, q720, q1080 query parameters; each is validated separately.
  return q.length ? q.map(v=>({quality:v+'p',url:u.searchParams.get('q'+v)})) : [{quality:'source',url:u.toString()}];
}
