import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MoyuGameEngine } from '../game/gameEngine';
import { HERO_CLASSES } from '../game/data';
import type { HeroClassId } from '../game/types';
import { parseSave } from '../game/save';
import { gothicConfirm, GothicSelect } from './GothicControls';

type Person = { id:number; name:string; job:HeroClassId; realm:string; guild:string; power:number; score:number; wins:number; online:boolean; sent:boolean };
type Fighter = Pick<Person,'id'|'name'|'job'> & {hp:number; damage:number; ready:number; ultimate:number};
const modes = { world:'世界 BOSS', party:'组队副本', arena:'跨服竞技' };
type Room = { id:string; team:Fighter[]; hp:number; max:number; mode:keyof typeof modes; status:string; expires:number; log:string[] };
interface World {
  me: Person & { coins:number; friends:number[]; requests:number[]; result:string; inventory:number[] };
  now:number;
  people:Person[];
  slots:{slot:number;at:number}[];
  messages:{channel:string;name:string;from:number;to:number;text:string;at:number}[];
  listings:{id:string;item:number;seller:number;price:number}[];
  rooms:Room[];
}
type Command = {op:string; [k:string]:unknown};
const materials=['星铁','月晶','龙鳞'];
const tabs=['战场','战力榜与好友','聊天与军团','交易行','云存档'];
interface Props {engine:MoyuGameEngine; restore:(raw:string)=>string|null; show:(text:string)=>void}
export function Online({engine,restore,show}:Props) {
  const [state,set]=useState<World>();
  const [connected,connect]=useState<boolean>();
  const notify=show;
  const retry=useRef({at:0,delay:1000});
  const [seasonal,rank]=useState(false);
  const polling=useRef(true);
  const [tab,select]=useState(0);
  const [name,account]=useState('');
  const [password,secret]=useState('');
  const [realm,choose]=useState('曙光');
  const [guild,edit]=useState('');
  const [channel,switchTo]=useState('world');
  const [message,compose]=useState('');
  const [price,offer]=useState(50);
  const [item,pick]=useState(0);
  const [clock,tick]=useState(Date.now());
  const offset=useRef(0);
  const active=useRef<AbortController|null>(null);
  const busy=useRef(false);

  const send=useCallback(async (cmd:Command)=>{
    const poll=cmd.op==='state';
    if (busy.current || (poll && active.current)) return;
    active.current?.abort();
    const control=new AbortController();
    active.current=control;
    busy.current=!poll;
    if (!poll) notify('');
    const timer=setTimeout(()=>control.abort(),8000);
    try {
      const response=await fetch('./api/game',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(cmd),signal:control.signal});
      const data=await response.json();
      if(active.current!==control) return;
      if(response.status>=500)throw Error();
      if(data.error) { notify(data.error); return; }
      if(!response.ok || !('me' in data)) throw Error();
      if(retry.current.at)notify('已恢复连接，请核对上次操作结果');
      retry.current={at:0,delay:1000};
      polling.current=!!data.me;
      connect(true);
      set(data.me ? data : undefined);
      if(data.now) offset.current=data.now-Date.now();
      if(cmd.op==='login'||cmd.op==='register'||cmd.op==='logout') {
        secret(''); select(0); compose(''); switchTo('world');
      }
      if (cmd.op==='chat') compose('');
      if (cmd.op==='upload') notify('云存档已更新');
      if (cmd.op==='download') {
        const save=parseSave(data.raw);
        if(!save) notify('存档无法读取，已保留本地进度');
        else if(await gothicConfirm({title:'覆盖本地存档',message:`用「${save.hero.name}」Lv.${save.hero.level} 覆盖当前本地槽位 ${engine.slotIndex+1}？`,confirmText:'确认覆盖',danger:true})) {
          notify(restore(data.raw)??'已恢复');
        }
      }
    } catch {
      if(active.current===control) {
        const delay=retry.current.delay;
        retry.current={at:Date.now()+delay,delay:Math.min(30000,delay*2)};
        polling.current=true;connect(false);
      }
    } finally {
      clearTimeout(timer);
      if(active.current===control) {active.current=null;busy.current=false;}
    }
  },[engine,restore]);
  const latest=useRef(send);
  latest.current=send;
  useEffect(()=>{
    const poll=()=>{if(polling.current && !document.hidden && Date.now()>=retry.current.at) void latest.current({op:'state'});};
    poll();
    const resume=()=>{retry.current.at=0;poll()};
    window.addEventListener('online',resume);
    const timer=setInterval(poll,950);
    const clock=setInterval(()=>tick(Date.now()+offset.current),200);
    return ()=>{window.removeEventListener("online",resume);clearInterval(timer);clearInterval(clock);active.current?.abort();active.current=null;};
  },[]);
  if(connected===false) return <><h3>联机服务未连接</h3>
    <p>{Math.max(0,Math.ceil((retry.current.at-clock+offset.current)/1000))} 秒后自动重连。只恢复状态，不会重复发送操作。</p>
    {state?.rooms.filter(r=>r.team.some(f=>f.id===state.me.id)&&r.status!=='ended').map(r=>
      <p key={r.id}>{modes[r.mode]} · 上次同步剩余 {Math.max(0,Math.ceil((r.expires-clock)/1000))} 秒</p>)}
    <p>静态版可继续单机游戏。在项目目录运行 npm run build 和 npm start，再打开服务地址。仅手动上传时才会发送本地存档。</p>
    <button onClick={()=>send({op:'state'})}>重试连接</button></>;
  if(!state) return <><h3>联机大厅</h3><p>注册后以当前职业「{HERO_CLASSES[engine.hero.classId].name}」建立独立的线上角色。账号名公开显示，请使用专用密码。已有账号可直接登录。</p>
    <form className="hb-grid" onSubmit={ev=>{ev.preventDefault();void send({op:'login',name,password});}}>
      <input aria-label="账号" placeholder="账号 · 2–16 位" autoComplete="username" maxLength={16} value={name} onChange={ev=>account(ev.target.value)}/>
      <input aria-label="密码" type="password" autoComplete="current-password" maxLength={100} placeholder="密码 · 至少 8 位" value={password} onChange={ev=>secret(ev.target.value)}/>
      <GothicSelect ariaLabel="注册区服" value={realm} options={[{value:'曙光',label:'曙光'},{value:'暮色',label:'暮色'}]} onChange={choose}/>
      <div className="hb-actions"><button type="submit" className="chosen" disabled={!connected}>登录</button>
        <button type="button" disabled={!connected} onClick={()=>send({op:'register',name,password,realm,job:engine.hero.classId})}>注册并进入</button></div>
    </form></>;
  const {me,people,messages,listings,rooms,slots}=state;
  const person=(id:number)=>people.find(p=>p.id===id);
  const room=rooms.find(r=>r.status!=='ended'&&r.team.some(f=>f.id===me.id));
  const mine=room?.team.find(f=>f.id===me.id);
  const cd=(until:number)=>Math.max(0,Math.ceil((until-clock)/1000));
  const target=Number(channel);
  const chat=()=>send({op:'chat',channel:target?'friend':channel,target,text:message});
  return <>
    <h3>{me.name} · {me.realm}<small>战力 {me.power}　星币 {me.coins}　{me.guild||'暂无军团'}</small>
      <button onClick={()=>send({op:'logout'})}>退出账号</button></h3>
    <div className="hb-actions">{tabs.map((t,i)=><button key={t} className={i===tab?'chosen':''} onClick={()=>{select(i);notify('');}}>{t}</button>)}</div>
    {tab===0 && <>
      {me.result&&<article>上场结算　{me.result}</article>}
      {!room && <>
        <h3>挑战大厅</h3>
        <p>世界 BOSS 可随时参战。副本需要 2–4 人，由队长开始。竞技场需另一逻辑区服的对手加入。关闭面板后联机战斗仍会计时。</p>
        <div className="hb-actions">{Object.entries(modes).map(([mode,label])=>
          <button key={mode} className="chosen" onClick={()=>send({op:'join',mode})}>{mode==='world'?'挑战':'创建'}{label}</button>)}</div>
        {rooms.filter(r=>r.status==='waiting'||(r.status==='active'&&r.mode==='world')).map(r=>
          <article key={r.id}><div>{modes[r.mode]} · {person(r.team[0].id)?.realm} · {r.team[0].name}　{r.team.length} 人</div>
            <button onClick={()=>send({op:'join',mode:r.mode,room:r.id})}>加入</button></article>)}
      </>}
      {room && mine && <>
        <h3>{modes[room.mode]} · {cd(room.expires)} 秒
          <button onClick={()=>send({op:'leave'})}>{room.mode==='arena'&&room.status==='active'?'认输':'离队'}</button></h3>
        {room.status==='waiting'&&<article><div>正在等待队友或对手</div>{room.mode==='party'&&room.team[0].id===me.id &&
          <button disabled={room.team.length<2} onClick={()=>send({op:'start'})}>开始副本</button>}</article>}
        {room.mode!=='arena'&&<article className="online-boss">
          <img src={room.mode==='world'?'./assets/sprites/boss_demon_emperor.webp':'./assets/sprites/boss_barlog.webp'} alt=""/>
          <div><b>{room.mode==='world'?'深渊魔皇':'烈焰领主'}　{room.hp}/{room.max}</b><progress max={room.max} value={room.hp}/></div></article>}
        {room.status==='active'&&<div className="hb-actions">{['attack','burst','guard'].map((skill,i)=>{
          const wait=cd(Math.max(mine.ready,i===1?mine.ultimate:0));
          return <button key={skill} disabled={!mine.hp || !!wait} className="chosen" onClick={()=>send({op:'hit',room:room.id,skill})}>
            {['普攻','奥义','守护'][i]}{wait?' '+wait+'s':''}</button>;
        })}<small>守护可回血并抵挡伤害</small></div>}
        <div className="hb-grid">{room.team.map(f=><article key={f.id}>
          <img alt="" src={`./assets/sprites/hero_${f.job}.webp`}/><div style={{flex:1}}><b>{f.name}{f.id===me.id?'（我）':''}</b>
            <progress max={1000} value={f.hp}/><p>生命 {f.hp} · 伤害 {f.damage}</p></div></article>)}</div>
        {room.log.map((v,i)=><p key={i}>{v}</p>)}
      </>}
    </>}
    {tab===1 && <h3>联机排行 <button onClick={()=>rank(!seasonal)}>{seasonal?'查看战力榜':'查看赛季榜'}</button>
      <small>{seasonal?'每四周按 UTC 周一重置 · 胜者 30 分，协战 15 分':'按战力排序'}</small></h3>}
    {tab===1 && (seasonal?[...people].sort((a,b)=>b.score-a.score):people).map((p,i)=><article key={p.id}><div><b>#{i+1}　{p.name} · {p.realm}</b>　{p.online?'在线':'离线'}
      <p>{HERO_CLASSES[p.job].name} · 战力 {p.power} · 赛季 {p.score} 分 · 竞技胜场 {p.wins} · {p.guild||'暂无军团'}</p></div>
      {p.id!==me.id && (me.friends.includes(p.id)?<>
        <button onClick={()=>{switchTo(String(p.id));select(2);}}>私聊</button>
        <button onClick={()=>send({op:'unfriend',target:p.id})}>移除</button></>:<>
        <button disabled={p.sent} onClick={()=>send({op:'friend',target:p.id})}>{me.requests.includes(p.id)?'同意':p.sent?'已申请':'加好友'}</button>
        {me.requests.includes(p.id)&&<button onClick={()=>send({op:'unfriend',target:p.id})}>拒绝</button>}</>)}</article>)}
    {tab===2 && <>
      <h3>军团</h3>
      {me.guild?<article><div>{me.guild} · {people.filter(p=>p.guild===me.guild).map(p=>p.name).join('、')}</div>
        <button onClick={()=>{switchTo('world');void send({op:'leaveGuild'});}}>退出军团</button></article>:
        <div className="hb-actions"><input value={guild} placeholder="军团名" maxLength={12} onChange={ev=>edit(ev.target.value)}/>
          <button onClick={()=>send({op:'guild',create:true,name:guild})}>创建军团</button>
          {[...new Set(people.map(p=>p.guild).filter(Boolean))].map(g=><button key={g} onClick={()=>send({op:'guild',name:g})}>加入 {g}</button>)}</div>}
      <h3>频道</h3>
      <GothicSelect
        ariaLabel="聊天频道"
        value={channel}
        options={[
          { value: 'world', label: '世界' },
          ...(me.guild ? [{ value: 'guild', label: '军团' }] : []),
          ...me.friends.map((id) => ({ value: String(id), label: '私聊 · ' + (person(id)?.name || id) })),
        ]}
        onChange={switchTo}
      />
      <form className="hb-actions" style={{margin:'8px 0'}} onSubmit={ev=>{ev.preventDefault();void chat();}}>
        <input style={{flex:1}} placeholder="输入消息" maxLength={160} value={message} onChange={ev=>compose(ev.target.value)}/><button>发送</button>
      </form>
      {messages.filter(m=>target?m.channel==='friend'&&(m.from===target||m.to===target):m.channel===channel)
        .reverse().map(m=><p key={m.at+'-'+m.from}><b>{m.name}</b>　{m.text}</p>)}
    </>}
    {tab===3 && <>
      <h3>线上材料</h3>
      <p>{materials.map((m,i)=>m+' ×'+me.inventory[i]).join('　')}　强化消耗每种材料各一件，战力 +4。</p>
      <div className="hb-grid">
        <GothicSelect ariaLabel="材料" value={item} options={materials.map((m,i)=>({value:i,label:m}))} onChange={pick}/>
        <input type="number" aria-label="星币标价" min={1} max={9999} value={price} onChange={ev=>offer(+ev.target.value)}/>
        <button onClick={()=>send({op:'list',item,price})}>上架一件 · {price} 星币</button>
        <button onClick={()=>send({op:'upgrade'})}>强化</button>
      </div>
      {listings.map(l=><article key={l.id}><div>{materials[l.item]} · {l.price} 星币 · {person(l.seller)?.name}</div>
        <button onClick={()=>send({op:l.seller===me.id?'cancel':'buy',listing:l.id})}>{l.seller===me.id?'下架':'购买'}</button></article>)}
    </>}
    {tab===4 && <>
      <h3>云存档 · 当前本地槽位 {engine.slotIndex+1}</h3>
      <p>存档仅保存在当前服务。手动同步单机进度不会影响线上排名或交易资产。</p>
      {[0,1,2].map(slot=>{
        const saved=slots.find(v=>v.slot===slot);
        return <article key={slot}><div>云端 {slot+1}<p>{saved?new Date(saved.at).toLocaleString():'空槽'}</p></div>
          <button onClick={async ()=>{if(!saved||await gothicConfirm({title:'覆盖云端存档',message:`确认覆盖云端槽位 ${slot+1}？`,confirmText:'确认上传',danger:true}))void send({op:'upload',slot,raw:engine.exportSaveJson()});}}>上传</button>
          <button disabled={!saved} onClick={()=>send({op:'download',slot})}>取回</button></article>;
      })}
    </>}
  </>;
}
