import { randomUUID } from 'node:crypto';

export const realms = ['曙光','暮色'];
export const items = ['星铁','月晶','龙鳞'];
export const initial = () => ({ players: [], messages: [], listings: [], rooms: [] });
export class GameError extends Error {}
export function check(ok, msg) {
  if (!ok) throw new GameError(msg);
}
export const member = (state,id) => state.players.find(p => p.id === id);
export function createPlayer(id, name, realm, job) {
  check(realms.includes(realm) && ['warrior','mage','vampire','archer','gunner','necromancer'].includes(job), '请选择区服和职业');
  return {id, name, realm, job, power: 50, coins: 300, inventory: [4,2,1], friends: [],
    requests: [], guild: '', wins: 0, lastChat: 0, result: ''};
}

// Four-week seasons start on Monday at midnight UTC.
export const seasonId = now => Math.floor((now/86400000+3)/28);
function finish(state, room, winner, now) {
  room.status = 'ended';
  room.expires = now + 60000;
  room.winner = winner?.name ?? '';
  for (const f of room.team) {
    const p = member(state,f.id);
    const top = winner && f.id === winner.id;
    const paid = winner && f.damage && (room.mode !== 'arena' || top);
    const coins = paid ? (top ? 120 : 60) : 0;
    p.coins += coins;
    if (paid) {
      if(p.season!==seasonId(now)){p.season=seasonId(now);p.score=0;}
      p.score+=top?30:15;
      p.power += top ? 3 : 1;
      p.inventory[top ? 2 : 1]++;
    }
    if (top && room.mode === 'arena') p.wins++;
    p.result = (winner ? (room.mode==='arena' ? '胜者 ' : '伤害归属 ') + winner.name : '挑战结束，未分出胜负') +
      ' · 伤害 ' + f.damage + (paid ? ` · +${coins} 星币 · +${top?3:1} 战力 · ${items[top?2:1]} ×1` : '');
  }
}
function advance(state, now) {
  for (const room of state.rooms) {
    if (room.status !== 'active') continue;
    if (room.expires <= now) {
      const sorted = room.team.slice().sort((a,b)=>b.hp-a.hp);
      const winner = room.mode === 'arena' && sorted[0].hp > sorted[1].hp ? sorted[0] : null;
      finish(state, room, winner, now);
    }
  }
  state.rooms = state.rooms.filter(r => r.expires > now);
}
function fighter(p) {
  return {id:p.id, name:p.name, job:p.job, hp:1000, damage:0, ready:0, ultimate:0, shield:false};
}
const roomOf = (s, p) => s.rooms.find(r => r.team.some(f=>f.id===p.id) && r.status !== 'ended');
function join(s,p,a,now) {
  check(!roomOf(s,p), '请先离开原来的队伍');
  const mode = a.mode;
  check(['world','party','arena'].includes(mode), '未知战场');
  let room = mode==='world' ? s.rooms.find(r=>r.mode==='world' && r.status==='active') :
    s.rooms.find(r=>r.id===a.room && r.mode===mode);
  if (!room) {
    check(!a.room, '房间已过期');
    const hp = mode==='world' ? 4500 : 2600;
    room = { id:randomUUID(), mode, team:[], hp, max:hp, status:mode==='world'?'active':'waiting',
      expires:now+300000, log:[], winner:'' };
    s.rooms.push(room);
  }
  check(room.status==='waiting' || (mode==='world' && room.status==='active'), '战斗已开始或结束');
  check(room.team.length < (mode==='arena'?2:mode==='party'?4:24), '队伍已满');
  if (mode==='arena' && room.team.length) check(member(s,room.team[0].id).realm!==p.realm, '竞技场需要不同区服的对手');
  room.team.push(fighter(p));
  if (mode==='arena' && room.team.length===2) {
    room.status='active';
    room.expires=now+90000;
  }
}
function hit(s,p,room,skill,now) {
  check(room?.status==='active' && ['attack','burst','guard'].includes(skill),'战斗尚未开始或已结束');
  const me=room.team.find(f=>f.id===p.id);
  check(me.hp>0 && me.ready<=now, '等待行动冷却');
  const opponent=room.mode==='arena' ? room.team.find(f=>f.id!==p.id) : room;
  const burst=skill==='burst', guard=skill==='guard';
  check(!burst || now>=me.ultimate,'奥义冷却中');
  me.ready = now + 900;
  if (burst) me.ultimate = now+4500;
  const atk = 65 + Math.min(110, p.power);
  const raw = Math.round(atk * (burst ? (p.job==='mage'?2.45:p.job==='necromancer'?2.42:p.job==='gunner'?2.38:p.job==='archer'?2.35:2.2) : guard ? .38 : p.job==='gunner'?1.1:p.job==='archer'?1.08:p.job==='necromancer'?1.06:1));
  const dmg = Math.min(opponent.hp,opponent.shield ? Math.ceil(raw * .28) : raw);
  opponent.hp -= dmg;
  if (opponent !== room) opponent.shield=false;
  me.damage += dmg;
  me.shield=guard;
  if (guard || p.job==='vampire' || p.job==='necromancer') me.hp=Math.min(1000,me.hp+(guard?140:p.job==='necromancer'?12:15));
  if (opponent === room && room.hp>0) {
    const counter = room.mode==='world'?46:54;
    me.hp=Math.max(0,me.hp-(guard?0:counter-(p.job==='warrior'?12:0)));
  }
  room.log.unshift(`${p.name} · ${burst?'奥义':guard?'守护':'普攻'}　-${dmg}`);
  room.log.length=Math.min(room.log.length, 6);
  if (opponent.hp<=0) {
    const leader=room.team.slice().sort((a,b)=>b.damage-a.damage)[0];
    finish(s,room,room.mode==='arena'?me:leader,now);
  } else if (!room.team.some(f=>f.hp>0)) finish(s,room,null,now);
}

// Each command runs synchronously inside the database transaction.
export function apply(s, id, a, now=Date.now()) {
  advance(s,now);
  const p=member(s,id), other=member(s,a.target);
  check(p,'角色不存在');
  const room=roomOf(s,p);
  switch(a.op) {
    case 'state': return;
    case 'friend':
      check(other && other!==p && !p.friends.includes(other.id), '无法添加该好友');
      if (p.requests.includes(other.id)) {
        p.friends.push(other.id);
        other.friends.push(p.id);
        p.requests=p.requests.filter(v=>v!==other.id);
      } else if (!other.requests.includes(p.id)) other.requests.push(p.id);
      return;
    case 'unfriend':
      check(other && other!==p,'好友不存在');
      for (const user of [p,other]) {
        const target=user===p?other:p;
        user.friends=user.friends.filter(v=>v!==target.id);
        user.requests=user.requests.filter(v=>v!==target.id);
      }
      return;
    case 'guild':
      check(typeof a.name==='string' && /^[\p{L}\p{N}_]{2,12}$/u.test(a.name),'军团名需为 2 至 12 个文字或数字');
      check(!p.guild,'请先退出当前军团');
      if (a.create) check(!s.players.some(q=>q.guild===a.name),'军团已存在');
      else check(s.players.some(q=>q.guild===a.name),'军团不存在');
      p.guild=a.name;
      return;
    case 'leaveGuild': p.guild=''; return;
    case 'chat': {
      check(typeof a.text==='string' && a.text.trim() && a.text.length<=160,'消息需为 1 至 160 字');
      check(now-p.lastChat>=500,'请稍后再发言');
      const channel = a.channel;
      check(channel==='world' || (channel==='guild' && p.guild) ||
        (channel==='friend' && other && p.friends.includes(other.id)),'无权使用该频道');
      p.lastChat=now;
      s.messages.push({channel,text:a.text.trim(),name:p.name,from:id,at:now,
        guild:channel==='guild'?p.guild:'',to:channel==='friend'?other.id:0});
      if (s.messages.length>500) s.messages.shift();
      return;
    }
    case 'list':
      check(Number.isInteger(a.item) && a.item>=0 && a.item<items.length && p.inventory[a.item]>0,'材料不足');
      check(Number.isInteger(a.price) && a.price>0 && a.price<=9999,'标价范围 1 至 9999');
      check(s.listings.filter(l=>l.seller===id).length<10,'最多同时上架 10 件');
      p.inventory[a.item]--;
      s.listings.push({id:randomUUID(), seller:id, item:a.item, price:a.price});
      return;
    case 'buy':
    case 'cancel': {
      const l=s.listings.find(l=>l.id===a.listing);
      check(l,'商品已售出或下架');
      if (a.op==='cancel') check(l.seller===id,'只能下架自己的商品');
      else {
        check(l.seller!==id && p.coins>=l.price,'不能购买自己的商品或余额不足');
        p.coins-=l.price;
        member(s,l.seller).coins+=l.price;
      }
      p.inventory[l.item]++;
      s.listings.splice(s.listings.indexOf(l),1);
      return;
    }
    case 'upgrade':
      check(p.inventory.every(n=>n>0),'强化需要星铁、月晶、龙鳞各一枚');
      p.inventory=p.inventory.map(n=>n-1); p.power+=4;
      return;
    case 'join': join(s,p,a,now); return;
    case 'start':
      check(room?.mode==='party' && room.team[0].id===id && room.status==='waiting' && room.team.length>=2,'需要队长和至少两位玩家');
      room.status='active'; room.expires=now+180000;
      return;
    case 'hit':
      check(room && room.id===a.room,'战场已更换');
      hit(s,p,room,a.skill,now); return;
    case 'leave':
      check(room,'当前没有队伍');
      if (room.mode==='arena' && room.status==='active') finish(s,room,room.team.find(f=>f.id!==id),now);
      else {
        room.team=room.team.filter(f=>f.id!==id);
        if (!room.team.length) s.rooms.splice(s.rooms.indexOf(room),1);
      }
      return;
    default: throw new GameError('操作不存在');
  }
}
export function view(s,id,online,now=Date.now()) {
  const p=member(s,id);
  const people=s.players.map(({id,name,realm,job,power,wins,guild,requests,season,score})=>({id,name,realm,job,power,wins,guild,
    score:season===seasonId(now)?score:0,
    online: online.has(id), sent:requests.includes(p.id)}));
  return {
    me:{...p,season:seasonId(now),score:p.season===seasonId(now)?p.score:0}, people:people.sort((a,b)=>b.power-a.power || b.wins-a.wins), listings:s.listings,
    messages:s.messages.filter(m=>m.channel==='world' || (m.channel==='guild' && m.guild===p.guild) ||
      m.from===id || m.to===id).slice(-100),
    rooms:s.rooms.filter(r=>r.status!=='ended'||r.team.some(f=>f.id===id)).slice(-60), now,
  };
}
