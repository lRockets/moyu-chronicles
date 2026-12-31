import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.mjs';
import { apply, initial, createPlayer, view } from '../server/world.mjs';

test('两个账号登录、隔离存档、好友、聊天、军团、交易防重入与退出', async t=>{
  const server=startServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const client=()=>{
    let cookie='';
    return async(op,fields={})=>{
      const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/game',{
        method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({op,...fields})
      });
      if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
      const data=await r.json();
      if(!r.ok)throw Error(data.error);
      return data;
    };
  };
  const a=client(), b=client();
  const creds={name:'甲玩家',password:'local-test-only',realm:'曙光',job:'mage'};
  const id=(await a('register',creds)).me.id;
  const other=(await b('register',{...creds,name:'乙玩家',realm:'暮色'})).me.id;
  const raw=JSON.stringify({hero:{name:'勇士'},journal:{},bag:[]});
  await a('upload',{slot:1,raw});
  assert.equal((await a('download',{slot:1})).raw,raw);
  await assert.rejects(b('download',{slot:1}),/没有存档/);
  await assert.rejects(b('chat',{channel:'friend',target:id,text:'test'}),/无权/);
  await a('friend',{target:other});
  assert.deepEqual((await b('friend',{target:id})).me.friends,[id]);
  await b('chat',{channel:'friend',target:id,text:'测试'});
  assert.equal((await a('state')).messages[0].text,'测试');
  await a('guild',{name:'试炼',create:true});
  assert.equal((await b('guild',{name:'试炼'})).me.guild,'试炼');
  const listing=(await a('list',{item:1,price:15})).listings[0].id;
  const results=await Promise.allSettled([b('buy',{listing}),b('buy',{listing})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await a('state')).me.coins,315);
  assert.equal((await b('state')).me.inventory[1],3);
  await a('logout');
  await assert.rejects(a('list',{item:0,price:3}),/登录/);
  await assert.rejects(a('login',{...creds,password:'wrong password'}),/账号或密码错误/);
  assert.equal((await a('login',creds)).me.id,id);
});

for(const mode of ['party','world','arena']) test('同屏战斗、冷却、结算和重复操作 '+mode,()=>{
  const s=initial();
  s.players=[createPlayer(1,'测试甲','曙光','mage'),createPlayer(2,'测试乙','暮色','warrior')];
  let clock=10000;
  const send=(id,op,args={})=>apply(s,id,{op,...args},clock);
  send(1,'join',{mode});
  const room=s.rooms[0];
  if(mode==='party')assert.throws(()=>send(1,'start'));
  send(2,'join',{mode,room:room.id});
  if(mode==='party')send(1,'start');
  const hit=(id,skill)=>send(id,'hit',{skill,room:room.id});
  hit(1,'burst');
  assert.throws(()=>hit(1,'attack'),/冷却/);
  hit(2,'attack');
  assert.equal(view(s,2,new Set(),clock).rooms[0].team[0].damage,282);
  assert.ok(room.team[0].hp<1000);
  for(let i=0;i<50 && room.status==='active';i++){
    clock+=1000;
    hit(1,i%5===4?'burst':'attack');
    if(room.status==='active' && mode!=='arena') hit(2,'attack');
  }
  assert.equal(room.status,'ended');
  assert.equal(room.winner,'测试甲');
  const coins=s.players[0].coins;
  assert.equal(coins,420);
  const read=at=>view(s,1,new Set(),at);
  assert.equal(read(clock).me.score,30);
  assert.equal(read(clock).people.find(x=>x.id===2).score,mode==='arena'?0:15);
  assert.equal(read(clock+28*86400000).me.score,0);
  assert.equal(read(clock+28*86400000).me.power,53);
  assert.throws(()=>hit(1,'attack'));
  assert.equal(s.players[0].coins,coins);
  if(mode==='arena')assert.equal(s.players[0].wins,1);
});

test('联机大厅支持游侠、枪手与死灵师职业创建与战斗',()=>{
  const s=initial();
  s.players=[
    createPlayer(1,'苍穹箭神','曙光','archer'),
    createPlayer(2,'暗夜枪神','暮色','gunner'),
    createPlayer(3,'冥渊死神','曙光','necromancer'),
  ];
  apply(s,1,{op:'join',mode:'arena'},1000);
  apply(s,2,{op:'join',mode:'arena',room:s.rooms[0].id},1000);
  apply(s,1,{op:'hit',room:s.rooms[0].id,skill:'attack'},1000);
  apply(s,2,{op:'hit',room:s.rooms[0].id,skill:'burst'},1000);
  assert.ok(s.rooms[0].team[0].damage>0);
  assert.ok(s.rooms[0].team[1].damage>0);
  apply(s,3,{op:'join',mode:'world'},1000);
  const worldRoom=s.rooms.find(r=>r.mode==='world');
  apply(s,3,{op:'hit',room:worldRoom.id,skill:'burst'},1000);
  assert.ok(worldRoom.team[0].damage>0);
});
