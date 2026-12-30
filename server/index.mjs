import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { apply, check, createPlayer, GameError, initial, view } from './world.mjs';

const derive = promisify(scrypt);
const lifetime = 7*86400000;
const mime = {html:'text/html; charset=utf-8', js:'text/javascript', css:'text/css',
  json:'application/json', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', png:'image/png', svg:'image/svg+xml', ico:'image/x-icon'};
async function serve(path,res) {
  const file = path==='/' ? '/index.html' : path;
  const ext = file.split('.').at(-1);
  const type = Object.hasOwn(mime,ext) && mime[ext];
  if (!type || !/^\/[\w./-]+$/.test(file) || file.includes('..')) return res.writeHead(404).end();
  const url = new URL('../dist'+file,import.meta.url);
  const info = await stat(url).catch(()=>null);
  if (!info?.isFile()) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});
  createReadStream(url).on('error',()=>res.destroy()).pipe(res);
}
async function request(req) {
  check(req.method==='POST' && req.headers['content-type']?.split(';')[0]==='application/json','需要 JSON 请求');
  check(!req.headers.origin || ['http://','https://'].some(s=>s+req.headers.host===req.headers.origin),'仅接受同源请求');
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    check(size<=2*1024*1024,'请求超过 2 MB');
    chunks.push(chunk);
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks).toString());
    if (typeof data?.op==='string') return data;
  } catch { /* malformed command */ }
  throw new GameError('请求格式错误');
}

export function startServer(file=':memory:') {
  const db=new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE, salt TEXT, digest TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS saves(uid INTEGER, slot INTEGER, data TEXT, at INTEGER, PRIMARY KEY(uid,slot));
    CREATE TABLE IF NOT EXISTS world(id INTEGER PRIMARY KEY, data TEXT);
  `);
  db.prepare('INSERT OR IGNORE INTO world VALUES(1,?)').run(JSON.stringify(initial()));
  const seen=new Map();
  const budget=new Map();
  const transaction=(fn)=>{
    db.exec('BEGIN IMMEDIATE');
    try {
      const prev=db.prepare('SELECT data FROM world WHERE id=1').get().data;
      const state=JSON.parse(prev);
      const result=fn(state);
      const data=JSON.stringify(state);
      if (data!==prev) db.prepare('UPDATE world SET data=? WHERE id=1').run(data);
      db.exec('COMMIT');
      return result;
    } catch(err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
  async function handle(req,res,a) {
    const now=Date.now();
    const key=req.headers.cookie?.match(/(?:^|;\s*)moyu_session=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '';
    const user=db.prepare('SELECT uid FROM sessions WHERE token=? AND expires>?').get(key,now);
    let id=user?.uid;
    const cookie=(token)=>res.setHeader('Set-Cookie',
      `moyu_session=${token}; HttpOnly; Path=/api/; SameSite=Strict; Max-Age=${token?lifetime/1000:0}${req.socket.encrypted?'; Secure':''}`);
    if (a.op==='logout') {
      db.prepare('DELETE FROM sessions WHERE token=?').run(key);
      seen.delete(id);
      cookie('');
      return {me:null};
    }
    if (a.op==='login' || a.op==='register') {
      const ip=req.socket.remoteAddress;
      const attempts=(budget.get(ip)??[]).filter(t=>t>now-60000);
      check(attempts.length<15,'操作频繁，请一分钟后重试');
      budget.set(ip,[...attempts,now]);
      check(typeof a.name==='string' && /^[\p{L}\p{N}_]{2,16}$/u.test(a.name),'账号请用 2 至 16 个文字、数字或下划线');
      check(typeof a.password==='string' && a.password.length>=8 && a.password.length<=100,'密码长度应为 8 至 100 位');
      const account=db.prepare('SELECT * FROM users WHERE name=?').get(a.name);
      const salt=account?.salt??randomBytes(16).toString('hex');
      const digest=await derive(a.password,salt,64);
      if (a.op==='register') {
        id=transaction(state=>{
          check(!db.prepare('SELECT id FROM users WHERE name=?').get(a.name),'账号已存在');
          const record=db.prepare('INSERT INTO users(name,salt,digest) VALUES(?,?,?)').run(a.name,salt,digest.toString('hex'));
          state.players.push(createPlayer(record.lastInsertRowid,a.name,a.realm,a.job));
          return record.lastInsertRowid;
        });
      } else {
        check(account && timingSafeEqual(digest,Buffer.from(account.digest,'hex')),'账号或密码错误');
        id=account.id;
      }
      const token=randomBytes(32).toString('hex');
      db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(key,now);
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,id,now+lifetime);
      cookie(token);
      a={op:'state'};
    }
    if (!id && a.op==='state') return {me:null};
    check(id,'请重新登录');
    let raw;
    if (a.op==='upload'||a.op==='download') {
      check(Number.isInteger(a.slot) && a.slot>=0 && a.slot<3,'槽位无效');
      if (a.op==='upload') {
        let save;
        try { save=JSON.parse(a.raw); } catch { throw new GameError('存档格式错误'); }
        check(typeof a.raw==='string' && save?.hero?.name && save?.journal && Array.isArray(save.bag),'存档不完整');
        db.prepare('INSERT OR REPLACE INTO saves VALUES(?,?,?,?)').run(id,a.slot,a.raw,now);
      } else {
        raw=db.prepare('SELECT data FROM saves WHERE uid=? AND slot=?').get(id,a.slot)?.data;
        check(raw,'该槽位没有存档');
      }
      a={op:'state'};
    }
    seen.set(id,now);
    for(const [uid,t] of seen) if(t<now-15000) seen.delete(uid);
    return transaction(s=>{
      apply(s,id,a,now);
      const slots=db.prepare('SELECT slot,at FROM saves WHERE uid=?').all(id);
      return {...view(s,id,seen,now),slots,raw};
    });
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    try {
      const path=new URL(req.url,'http://localhost').pathname;
      if (path!=='/api/game') return await serve(path,res);
      res.setHeader('Content-Type','application/json');
      res.setHeader('Cache-Control','no-store');
      res.end(JSON.stringify(await handle(req,res,await request(req))));
    } catch(err) {
      if (!(err instanceof GameError)) console.error(err);
      res.writeHead(err instanceof GameError ? 400 : 500,{'Content-Type':'application/json'});
      res.end(JSON.stringify({error:err instanceof GameError ? err.message : '服务暂不可用'}));
    }
  });
  server.on('close',()=>db.close());
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const port=Number(process.env.PORT || 48329);
  const host=process.env.HOST || '127.0.0.1';
  startServer(process.env.MOYU_DB || fileURLToPath(new URL('./moyu.sqlite',import.meta.url)))
    .listen(port,host,()=>console.log(`游戏服务 http://${host}:${port}/`));
}
