import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { MoyuGameEngine: Game } = await vite.ssrLoadModule('/src/game/gameEngine.ts');
const { MoyuRenderer } = await vite.ssrLoadModule('/src/game/renderer.ts');
const { MAPS } = await vite.ssrLoadModule('/src/game/data.ts');
const { parseSave } = await vite.ssrLoadModule('/src/game/save.ts');

const store = new Map();
let writes;
beforeEach(() => {
  writes = 0;
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => store.get(k) ?? null,
    setItem(k, v) { store.set(k, v); if (!k.startsWith('moyu_history_')) writes++; },
    removeItem: k => store.delete(k),
  } });
});

function fresh() {
  return new Game('warrior', '测试');
}

function restore(s = Game.loadSlot(0)) {
  assert.ok(s);
  return new Game(s.hero.classId, s.hero.name, s);
}

test('旧版三个职业的存档可独立恢复，旧装备缺失的宝石孔会补齐', () => {
  ['warrior', 'mage', 'vampire'].forEach((id, index) => {
    const old = JSON.parse(new Game(id, id).exportSaveJson());
    delete old.version;
    delete old.journal;
    delete old.hero.equipment.helmet.sockets;
    delete old.hero.towerMaxFloor;
    delete old.bossRespawns;
    const loaded = Game.importGame(JSON.stringify(old), index);
    assert.ok(loaded instanceof Game);
    assert.equal(loaded.hero.equipment.helmet.sockets, 0);
    assert.equal(loaded.hero.towerMaxFloor, 0);
  });
  assert.deepEqual(Game.getSaveSlots().map(s => s.classId), ['warrior', 'mage', 'vampire']);
});

test('坏档、未知版本和写入失败均不覆盖当前角色', () => {
  const game = fresh();
  game.saveGame();
  for (const corrupt of [
    s => s.version = 999,
    s => s.mapId = 'bad_map',
    s => s.hero.classId = 'invalid',
    s => delete s.hero.equipment.helmet,
    s => s.hero.maxDeployCount = 1000,
    s => s.hero.equipment.weapon.quality = 'unknown',
    s => s.eudemons[0].speciesId = 'bad',
    s => s.bag[0].count = -1,
    s => s.hatchSlots = [null],
    s => s.pendingOfflineReward = {},
  ]) {
    const s = JSON.parse(game.exportSaveJson());
    corrupt(s);
    assert.equal(typeof Game.importGame(JSON.stringify(s), 0), 'string');
  }
  assert.equal(parseSave('{'), null);
  assert.equal(writes, 1);
  localStorage.setItem = () => { throw Error('quota'); };
  assert.equal(typeof Game.importGame(new Game('mage', '另一角色').exportSaveJson(), 0), 'string');
  assert.equal(Game.loadSlot(0).hero.name, '测试');
});

test('自动存档、刷新和再次离线不会丢失或重复领取奖励，累计上限 12 小时', () => {
  const e = fresh();
  e.computeOfflineRewards(Date.now() - 3600_000);
  const pending = e.pendingOfflineReward;
  assert.ok(pending);
  e.lastSaveTime = -8000;
  e.update(1 / 60, 800, 400);
  const f = restore();
  assert.deepEqual(f.pendingOfflineReward, pending);
  f.computeOfflineRewards(Date.now() - 12 * 3600_000);
  assert.equal(f.pendingOfflineReward.cappedSeconds, 43200);
  const gold = f.hero.gold + f.pendingOfflineReward.gold;
  assert.ok(f.claimOfflineReward());
  assert.equal(f.claimOfflineReward(), false);
  assert.equal(restore().hero.gold, gold);
  assert.equal(restore().pendingOfflineReward, null);
});

test('批量孵化和收取各提交一次，旧 HUD 快照不受后续修改影响', () => {
  const e = fresh();
  e.addItemToBag('egg_spirit_o', 2);
  const snaps = [];
  e.onUiUpdate = snap => snaps.push(snap);
  assert.equal(e.batchStartHatching().added, 5);
  assert.equal(writes, 1);
  assert.equal(snaps.length, 1);
  e.hatchSlots = e.hatchSlots.map(h => ({ ...h, startedAt: 0 }));
  assert.equal(e.batchClaimHatched().claimed, 5);
  assert.equal(writes, 2);
  assert.equal(snaps.length, 2);
  assert.equal(snaps[0].hatchSlots.length, 5);
  assert.equal(restore().eudemons.length, 8);
});

test('AI 独自击杀小怪计入清关，玩家参与才结算奖励', () => {
  const e = fresh();
  e.enterMap('treeheart');
  const [first, second] = e.monsters;
  e.applyRivalDamageToMonster(e.rivals[0], first, first.hp);
  assert.equal(e.hero.kills, 0);
  assert.equal(e.hero.exp, 0);
  assert.equal(e.groundLoot.length, 0);
  assert.equal(e.stage.left, 17);
  e.applyDamageToMonster(second, 10, false);
  e.applyRivalDamageToMonster(e.rivals[0], second, second.hp);
  assert.equal(e.hero.kills, 1);
  assert.ok(e.groundLoot.length > 0);
});

test('BOSS 按个人实际伤害判归属，重载与传送都不能复活已击败的 BOSS', () => {
  const e = fresh();
  e.enterMap('treeheart');
  const b = e.monsters.find(m => m.isBoss);
  const [a, c] = e.rivals;
  const first = Math.round(b.maxHp * 0.35);
  e.applyDamageToMonster(b, Math.round(b.maxHp * 0.4), false);
  e.applyRivalDamageToMonster(a, b, first);
  assert.ok(b.enraged);
  const remaining = b.hp;
  e.applyRivalDamageToMonster(c, b, b.maxHp);
  assert.equal(b.rivalContributions.get(c.id), remaining);
  assert.equal(b.rivalDamage, first);
  assert.equal(b.topRivalName, a.name);
  assert.ok(e.chatLog.some(m => m.text.includes('归属胜出')));
  const f = restore();
  const matches = () => f.monsters.filter(m => m.templateId === b.templateId).length;
  assert.equal(matches(), 0);
  f.enterMap('cronus');
  f.enterMap('treeheart');
  assert.equal(matches(), 0);
  assert.equal(f.bossStates.get(b.templateId).alive,false);
});

test('移动端只绘制视野附近的怪物，保留远处怪物的世界状态', () => {
  const e = fresh();
  e.enterMap('abyss');
  e.update(0, 844 / 0.78, 390 / 0.78);
  const all = e.monsters.length;
  const renderer = new MoyuRenderer();
  let drawn = 0;
  renderer.drawMonster = () => drawn++;
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 80 }) });
  renderer.render(ctx, e, 844, 390, 0.78);
  assert.ok(drawn > 0 && drawn < all, `drawn=${drawn}, total=${all}`);
  assert.equal(e.monsters.length, all);
});

test('移动时沿用幻兽列表，受伤和锻造后旧快照保持原值', () => {
  const e = fresh();
  const snaps = [];
  e.onUiUpdate = s => snaps.push(s);
  e.emitUiSnapshot();
  e.eudemons[0].x += 10;
  e.emitUiSnapshot();
  assert.equal(snaps[0].eudemons, snaps[1].eudemons);
  assert.notDeepEqual(snaps[0].minimapPets, snaps[1].minimapPets);
  const hp = e.eudemons[0].hp;
  e.eudemons[0].hp--;
  e.forgeEquipment('weapon', 'soul');
  assert.equal(snaps[0].hero.equipment.weapon.soulLevel, 3);
  assert.equal(snaps[2].hero.equipment.weapon.soulLevel, 4);
  assert.equal(snaps[0].eudemons[0].hp, hp);
  assert.equal(snaps[2].eudemons[0].hp, hp - 1);
});

test('切图清理旧特效，魔塔存档在主城恢复且保留最高层', () => {
  const e = fresh();
  e.addFloatingText(100, 100, '旧地图', '#fff');
  e.hero.towerMaxFloor = 4;
  e.enterMagicTower(5);
  assert.equal(e.floatingTexts.length, 0);
  assert.equal(e.mapId, 'tower');
  const f = restore();
  assert.equal(f.mapId, 'cronus');
  assert.equal(f.hero.towerMaxFloor, 4);
});

test('挂机经过传送门留在当前地图，主动点击仍可跨图', () => {
  const e = fresh();
  const portal = MAPS.treeheart.portals[1];
  e.enterMap('treeheart', portal.x, portal.y);
  e.toggleAutoBattle();
  e.update(1 / 60, 844, 390);
  assert.equal(e.mapId, 'treeheart');
  e.handleWorldClick(portal.x, portal.y);
  e.update(1 / 60, 844, 390);
  assert.equal(e.mapId, portal.targetMap);
});
const { act, dayId } = await vite.ssrLoadModule('/src/game/quests/journal.ts');
const { backups } = await vite.ssrLoadModule('/src/game/save/backups.ts');
const { incomingDamage } = await vite.ssrLoadModule('/src/game/combat/damage.ts');

test('十关数量固定，清空停留不刷怪，首次通关仅提示一次，下次再进可重新挑战且不重复弹窗', () => {
  let e=fresh();
  for(const [map,total] of Object.entries({
    treeheart:18,swamp:15,gobi:17,icefield:15,abyss:15,
    volcano:16,frostpeak:16,citadel:17,sanctum:17,throne:18,
  })) {
    e.enterMap(map);
    assert.equal(e.monsters.length,total);
    e.toggleAutoBattle();
    let goblins=0;
    while(e.monsters.length) {
      const m=e.monsters.find(m=>m.isTreasureGoblin) ?? e.monsters[0];
      if (m.isTreasureGoblin) goblins++;
      e.applyDamageToMonster(m,m.hp,false);
      assert.ok(goblins<=1);
    }
    assert.equal(e.autoBattle,false);
    assert.equal(e.stage.left,0);
    assert.ok(e.stageClearNotice,'首次通关应提示一次');
    e.dismissStageClearNotice();
    assert.equal(e.stageClearNotice,null);

    e=restore();
    assert.equal(e.monsters.length,0,'同图读档仍保持已清空状态');
    assert.equal(e.stageClearNotice,null,'读档不应重复弹窗');
    for(let i=0;i<1800;i++) e.update(.05,844,390);
    assert.equal(e.monsters.length,0,'停留在已清空地图不会原地无限刷怪');

    // 离开后下一次重新进入，自动开启新一轮满怪
    e.enterMap('cronus');
    e.enterMap(map);
    assert.equal(e.monsters.length,total,'已通关地图下次进入应自动刷新怪物');
    assert.ok(e.monsters.some(m=>m.isBoss));

    // 第二次清空不再重复弹窗
    while(e.monsters.length) {
      const m=e.monsters.find(m=>m.isTreasureGoblin) ?? e.monsters[0];
      e.applyDamageToMonster(m,m.hp,false);
    }
    assert.equal(e.stageClearNotice,null,'已通关过的地图再次清空不再重复弹窗');
  }
});

test('入侵最多额外四只，受伤怪同图传送不重置，坏进度拒绝导入',()=>{
  const e=fresh();
  assert.ok(e.startInvasion());
  assert.equal(e.startInvasion(),false);
  assert.equal(e.stage.total,22);
  const m=e.monsters[0];
  e.applyDamageToMonster(m,15,false);
  e.enterMap('treeheart',1000,800);
  assert.equal(e.monsters[0].hp,m.maxHp-15);
  assert.equal(restore().stage.total,22);
  const payload=JSON.parse(e.exportSaveJson());
  payload.stages.treeheart.defeated=[1,1];
  assert.equal(parseSave(JSON.stringify(payload)),null);
});

test('五职业真实接触掉血，合体总计最多分担35%，野外升级不回满，红药有冷却',()=>{
  for(const job of ['warrior','mage','vampire','archer','gunner']) {
    const e=new Game(job,'测试');
    e.enterMap('treeheart');
    const m=e.monsters[0];
    e.hero.x=m.x; e.hero.y=m.y;
    const hp=e.hero.hp, damage=incomingDamage(e.hero,m.atk,m.battlePower);
    e.updateMonsters(.02,e.now());
    assert.equal(hp-e.hero.hp,damage-Math.floor(damage*.35));
    e.grantHeroExp(e.hero.maxExp);
    assert.ok(e.hero.hp<e.hero.maxHp);
    e.hero.hp=10;
    const count=e.getItemCount('hp_potion');
    assert.equal(e.useBagItem('hp_potion'),null);
    assert.equal(e.hero.hp,10+Math.round(e.hero.maxHp*.25));
    assert.match(e.useBagItem('hp_potion'),/冷却/);
    assert.equal(e.getItemCount('hp_potion'),count-1);
  }
});

test('致死伤害中止战斗，读档仍需复活，安全区与无敌期间不扣血',()=>{
  const e=fresh();
  e.enterMap('abyss'); e.toggleAutoBattle();
  e.applyDamageToHero(999999,500);
  assert.ok(e.death);
  assert.equal(e.autoBattle,false);
  const f=restore();
  assert.ok(f.death);
  assert.equal(f.hero.hp,0);
  assert.ok(f.revive(false));
  assert.equal(f.mapId,'cronus');
  f.applyDamageToHero(99999,500);
  assert.equal(f.hero.hp,f.hero.maxHp);
  f.enterMap('treeheart');
  f.applyDamageToHero(99999,500);
  assert.equal(f.hero.hp,f.hero.maxHp);
});

test('签到、每日奖励、天赋与远征不可重复领取，保留三份备份',()=>{
  const e=fresh(), j=e.journal;
  act(e,'sign');
  assert.match(act(e,'sign'),/已经签到/);
  j.signDay=dayId()-1;
  act(e,'sign');
  assert.equal(j.streak,2);
  e.hero.kills+=20;
  act(e,'task');
  assert.equal(act(e,'task'),'暂不可领');
  j.daily.day--;
  assert.equal(act(e,'task'),'暂不可领');
  const atk=e.hero.totalPatk;
  act(e,'talent');
  assert.ok(e.hero.totalPatk>atk);
  const pet=e.eudemons.find(p=>p.state==='rest');
  act(e,'send',0,pet.id);
  assert.equal(restore().journal.mission.pet,pet.id);
  j.mission.ready=0;
  act(e,'return');
  assert.equal(act(e,'return'),'远征尚未完成');
  assert.equal(backups(0).length,3);
  assert.equal(restore().journal.mission,null);
});

test('仓库按评分换装并分解旧装备，暂停保持战斗时间',()=>{
  const e=fresh();
  const item={...e.hero.equipment.weapon,baseAtk:5000};
  e.journal.gear.push(item);
  act(e,'best');
  assert.equal(e.hero.equipment.weapon,item);
  const before=e.getItemCount('magic_soul_stone');
  act(e,'salvage');
  assert.ok(e.getItemCount('magic_soul_stone')>before);
  assert.equal(restore().journal.gear.length,0);
  e.setPaused(true);
  const time=e.now();
  e.update(.05,800,400);
  assert.equal(e.now(),time);
});
test('固定随机种子下五职业挂机会受伤、寻敌清关并停机，跨过旧刷新周期后仍无敌人',t=>{
  let seed=7, now=0;
  t.mock.method(Math,'random',()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296));
  t.mock.method(performance,'now',()=>now);
  t.mock.method(Date,'now',()=>1800000000000+now);
  for(const job of ['warrior','mage','vampire','archer','gunner']){
    const e=new Game(job,'勇士');
    e.enterMap('treeheart');
    e.toggleAutoBattle();
    let injured=false;
    for(let tick=0;tick<30*120&&e.autoBattle;tick++) {
      now+=1000/30;
      e.update(1/30,1082,500);
      injured ||= e.hero.hp<e.hero.maxHp;
    }
    assert.ok(injured,job);
    assert.equal(e.stage.left,0,job);
    assert.equal(e.autoBattle,false);
    const kills=e.hero.kills;
    now+=180000;
    for(let i=0;i<60;i++)e.update(1/30,1082,500);
    assert.equal(e.monsters.length,0);
    assert.equal(e.hero.kills,kills);
    assert.equal(restore().stage.left,0);
  }
});

test('魔塔清层后等候手动前进，开启挂机不会连续出怪',()=>{
  const e=fresh();
  e.enterMagicTower(1);
  e.toggleAutoBattle();
  for(const m of [...e.monsters])e.applyDamageToMonster(m,m.hp,false);
  assert.equal(e.autoBattle,false);
  e.toggleAutoBattle();
  for(let i=0;i<160;i++)e.update(.05,844,390);
  assert.equal(e.monsters.length,0);
  assert.equal(e.hero.towerMaxFloor,1);
  e.advanceTowerFloor();
  assert.equal(e.monsters.length,5);
  assert.equal(e.towerFloor,2);
});

test('多只合体幻兽共享吸收上限，吸血仅补足每秒额度，药水冷却结束后可再用',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  const e=fresh();
  e.enterMap('swamp');
  e.eudemons[0].state='fused';
  e.recalcHeroStats();
  const hp=e.hero.hp;
  const amount=incomingDamage(e.hero,600,150);
  e.applyDamageToHero(600,150);
  assert.equal(hp-e.hero.hp,Math.ceil(amount*.65));
  e.hero.hp=1;
  for(let i=0;i<10;i++)e.lifeSteal(99999);
  assert.equal(e.hero.hp,1+Math.floor(hp*.015));
  assert.equal(e.useBagItem('hp_potion'),null);
  time+=5999;
  assert.match(e.useBagItem('hp_potion'),/冷却/);
  time++;
  assert.equal(e.useBagItem('hp_potion'),null);
});

test('低品质过滤只影响自动拾取，手动拾取和金币不受限',()=>{
  const e=fresh();
  e.enterMap('treeheart');
  e.journal.settings.minQuality=4;
  assert.ok(e.allowsLoot({category:'gold',quality:'normal'}));
  assert.ok(e.allowsLoot({category:'ms',quality:'normal'}));
  assert.ok(!e.allowsLoot({category:'gem',quality:'normal'}));
  const before=e.getItemCount('hp_potion');
  e.groundLoot.push({id:'test',category:'material',itemId:'hp_potion',quality:'normal',x:e.hero.x,y:e.hero.y,count:1});
  e.pickupAllNearbyLoot();
  assert.equal(e.getItemCount('hp_potion'),before+1);
});

test('野外脱战 6 秒后缓慢自动回血，战斗行为会重新打断计时',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  const e=fresh();
  e.enterMap('treeheart',80,80);
  e.monsters=[];
  e.rivals=[];
  e.applyDamageToHero(500,50);
  const hurtHp=e.hero.hp;
  const fused=e.eudemons.find(p=>p.state==='fused');
  const hurtPetHp=fused.hp;
  assert.ok(hurtHp<e.hero.maxHp);

  time+=5900;
  e.update(0.05,844,390);
  assert.equal(e.hero.hp,hurtHp);

  time+=100;
  for(let i=0;i<20;i++) {
    time+=50;
    e.update(0.05,844,390);
  }
  const gained=e.hero.hp-hurtHp;
  assert.ok(gained>0 && gained<=e.hero.maxHp*0.025,'脱战超过 6 秒后应按约 2%/秒缓慢回血');
  assert.ok(fused.hp>hurtPetHp,'存活合体幻兽也应随脱战缓慢回血');

  const afterRegen=e.hero.hp;
  e.applyDamageToHero(120,50);
  const hurtAgain=e.hero.hp;
  assert.ok(hurtAgain<afterRegen);
  time+=3000;
  e.update(0.05,844,390);
  assert.equal(e.hero.hp,hurtAgain,'再次受击后 6 秒内不应继续回血');
});

test('商城可用金币购买圣血魔药和星蓝魔药并持久化，金币不足或非法参数拒绝',()=>{
  const e=fresh();
  const goldBefore=e.hero.gold;
  const hpBefore=e.getItemCount('hp_potion');
  const mpBefore=e.getItemCount('mp_potion');
  assert.equal(e.buyItemWithGold('hp_potion',1),null);
  assert.equal(e.buyItemWithGold('hp_potion',10),null);
  assert.equal(e.buyItemWithGold('mp_potion',2),null);
  assert.equal(e.getItemCount('hp_potion'),hpBefore+11);
  assert.equal(e.getItemCount('mp_potion'),mpBefore+2);
  assert.equal(e.hero.gold,goldBefore-150*11-120*2);
  assert.equal(restore().getItemCount('hp_potion'),hpBefore+11);

  e.hero.gold=100;
  assert.match(e.buyItemWithGold('hp_potion',1),/金币不足/);
  assert.equal(e.hero.gold,100);
  assert.match(e.buyItemWithGold('unknown',1),/不存在/);
  assert.match(e.buyItemWithGold('hp_potion',0),/无效/);
});

test('未开挂机时身边有怪会自动普攻，击杀后切下一只，远离或点空地走位不被拉回',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(Math,'random',()=>0.9);
  const e=fresh();
  e.enterMap('treeheart',800,800);
  e.rivals=[];
  e.monsters=e.monsters.slice(0,3);
  const [near,nextNear,far]=e.monsters;
  near.x=860; near.y=800; near.maxHp=near.hp=5000;
  nextNear.x=870; nextNear.y=810; nextNear.maxHp=nextNear.hp=5000;
  far.x=1500; far.y=1500;
  const hp0=near.hp;

  assert.equal(e.autoBattle,false);
  time+=50;
  e.update(0.05,844,390);
  assert.equal(e.selectedTargetId,near.id);
  assert.ok(near.hp<hp0,'未开挂机时身边有怪应自动攻击');

  e.handleWorldClick(300,300);
  assert.equal(e.selectedTargetId,null);
  assert.equal(e.hero.targetX,300);
  time+=50;
  e.update(0.05,844,390);
  assert.equal(e.hero.targetX,300,'点空地走位时不应被身边怪物重新拉回');

  e.hero.x=800; e.hero.y=800; e.hero.targetX=null; e.hero.targetY=null;
  e.selectedTargetId=near.id;
  e.applyDamageToMonster(near,near.hp,false);
  assert.equal(e.selectedTargetId,null);
  e.hero.attackCd=0;
  const nextHp0=nextNear.hp;
  time+=50;
  e.update(0.05,844,390);
  assert.equal(e.selectedTargetId,nextNear.id,'打死当前怪后应自动切换攻击身边下一只怪');
  assert.ok(nextNear.hp<nextHp0);

  e.hero.x=200; e.hero.y=200; e.hero.targetX=null; e.hero.targetY=null;
  e.selectedTargetId=null;
  const farHp=far.hp;
  time+=50;
  e.update(0.05,844,390);
  assert.equal(e.selectedTargetId,null,'远处怪物不应触发自动攻击');
  assert.equal(far.hp,farHp);
});

test('牺牲时记录碑铭并播放演出特效，死亡画布可无错渲染且不推进战斗时间，复活触发圣光重燃',()=>{
  const e=fresh();
  e.enterMap('abyss');
  e.applyDamageToHero(999999,500,{isBoss:true,source:'混沌魔皇'});
  assert.ok(e.death);
  assert.equal(e.death.source,'混沌魔皇');
  assert.equal(e.death.mapName,MAPS.abyss.name);
  assert.ok(e.death.epitaph.length>0);
  assert.ok(e.slashes.length>=2);
  assert.ok(e.chatLog.some(m=>m.text.includes('陨落碑铭')));

  const wt=e.getWorldTime();
  const shake0=e.screenShake;
  e.updateDeathVfx(0.05,844,390);
  assert.equal(e.getWorldTime(),wt,'死亡演出不应推进战斗世界时间');
  assert.ok(e.screenShake<shake0);

  const renderer=new MoyuRenderer();
  const ctx=new Proxy({},{get:()=>()=>({addColorStop(){},width:80})});
  renderer.render(ctx,e,844,390,1);

  assert.ok(e.revive(true));
  assert.equal(e.death,null);
  assert.ok(e.slashes.some(s=>s.kind==='pillar'&&s.color==='#fde047'));
  assert.ok(e.chatLog.some(m=>m.text.includes('圣光重生')));
});

test('金币和魔石在 380px 内落地后自动磁吸拾取，普通掉落不受磁铁影响',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  const e=fresh();
  e.enterMap('treeheart',800,800);
  e.monsters=[];
  e.rivals=[];
  const gold0=e.hero.gold, ms0=e.hero.magicStones;
  e.groundLoot.push(
    {id:'g1',x:1080,y:800,startX:1080,startY:800,targetX:1080,targetY:800,spawnTime:time,itemId:'gold',name:'250 金币',category:'gold',count:250,quality:'normal'},
    {id:'m1',x:800,y:1120,startX:800,startY:1120,targetX:800,targetY:1120,spawnTime:time,itemId:'ms',name:'35 魔石',category:'ms',count:35,quality:'divine'},
    {id:'gem1',x:1060,y:800,startX:1060,startY:800,targetX:1060,targetY:800,spawnTime:time,itemId:'soul_stone',name:'灵魂晶石',category:'gem',count:1,quality:'elite'}
  );

  time+=200;
  e.update(0.05,844,390);
  assert.equal(e.hero.gold,gold0,'爆出落地前不应提前吸走');

  time+=250;
  for(let i=0;i<24;i++) {
    time+=50;
    e.update(0.05,844,390);
  }
  assert.equal(e.hero.gold,gold0+250,'范围内金币应被自动磁吸拾取');
  assert.equal(e.hero.magicStones,ms0+35,'范围内魔石应被自动磁吸拾取');
  assert.equal(e.groundLoot.length,1,'普通宝石仍留在地面等待靠近或一键拾取');
  assert.equal(e.groundLoot[0].id,'gem1');
});

test('游侠职业普攻箭矢、裂风三连箭穿透、翡翠箭雨、追星贯日与存档恢复均正常',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(Math,'random',()=>0.5);
  const e=new Game('archer','苍穹箭神');
  assert.equal(e.hero.classId,'archer');
  assert.equal(e.hero.equipment.weapon.name,'苍穹逐风长弓');
  e.enterMap('treeheart',600,600);
  e.rivals=[];
  e.monsters=e.monsters.slice(0,2);
  const [m1,m2]=e.monsters;
  m1.x=760; m1.y=600; m1.maxHp=m1.hp=50000;
  m2.x=860; m2.y=600; m2.maxHp=m2.hp=50000;

  // 普攻发射追踪物理箭矢
  e.selectedTargetId=m1.id;
  e.triggerBasicAttack();
  assert.equal(e.projectiles.length,1);
  assert.equal(e.projectiles[0].kind,'arrow');
  for(let i=0;i<10;i++) { time+=50; e.update(0.05,844,390); }
  assert.ok(m1.hp<50000,'普攻箭矢应命中目标');

  // 技能 1：裂风三连箭（3 支穿透箭穿过两个排队怪物）
  m1.x=760; m1.y=600; m2.x=860; m2.y=600;
  const m1Before=m1.hp, m2Before=m2.hp;
  assert.ok(e.castSkill(0,0));
  assert.ok(e.projectiles.filter(p=>p.kind==='arrow'&&p.pierce).length===3);
  for(let i=0;i<12;i++) { time+=50; e.update(0.05,844,390); }
  assert.ok(m1.hp<m1Before && m2.hp<m2Before,'穿透三连箭应击中路径上多个目标');

  // 技能 2：翡翠箭雨 & 技能 3：追星贯日
  m1.x=760; m1.y=600; m2.x=860; m2.y=600;
  const m1Rain=m1.hp;
  assert.ok(e.castSkill(1));
  assert.ok(m1.hp<m1Rain,'翡翠箭雨应造成范围伤害');

  const m2Snipe=m2.hp;
  assert.ok(e.castSkill(2,0));
  assert.ok(m2.hp<m2Snipe,'追星贯日应穿透打击直线上后排目标');

  // 存档导出再导入
  const imported=Game.importGame(e.exportSaveJson(),0);
  assert.ok(imported instanceof Game);
  assert.equal(imported.hero.classId,'archer');
  assert.equal(imported.hero.name,'苍穹箭神');
});

test('枪手职业高速双枪子弹、烈焰霰弹、爆裂榴弹、魔导加农炮与存档恢复均正常',t=>{
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(Math,'random',()=>0.5);
  const e=new Game('gunner','暗夜枪神');
  assert.equal(e.hero.classId,'gunner');
  assert.equal(e.hero.equipment.weapon.name,'双子魔导左轮');
  e.enterMap('treeheart',600,600);
  e.rivals=[];
  e.monsters=e.monsters.slice(0,2);
  const [m1,m2]=e.monsters;
  m1.x=740; m1.y=600; m1.maxHp=m1.hp=50000;
  m2.x=830; m2.y=600; m2.maxHp=m2.hp=50000;

  // 普攻发射高速魔导子弹
  e.selectedTargetId=m1.id;
  e.triggerBasicAttack();
  assert.equal(e.projectiles.length,1);
  assert.equal(e.projectiles[0].kind,'bullet');
  for(let i=0;i<8;i++) { time+=50; e.update(0.05,844,390); }
  assert.ok(m1.hp<50000,'普攻子弹应命中目标');

  // 技能 1：烈焰霰弹（5 枚穿透散弹）
  m1.x=740; m1.y=600; m2.x=830; m2.y=600;
  const m1Shot=m1.hp, m2Shot=m2.hp;
  assert.ok(e.castSkill(0,0));
  assert.equal(e.projectiles.filter(p=>p.kind==='bullet'&&p.pierce).length,5);
  for(let i=0;i<10;i++) { time+=50; e.update(0.05,844,390); }
  assert.ok(m1.hp<m1Shot && m2.hp<m2Shot,'烈焰霰弹应命中扇形路径上的怪物');

  // 技能 2：爆裂榴弹 & 技能 3：魔导加农炮
  m1.x=740; m1.y=600; m2.x=830; m2.y=600;
  const m1Gren=m1.hp;
  assert.ok(e.castSkill(1));
  assert.ok(m1.hp<m1Gren,'爆裂榴弹应造成范围伤害');

  const m2Can=m2.hp;
  assert.ok(e.castSkill(2,0));
  assert.ok(m2.hp<m2Can,'魔导加农炮应穿透并爆破后排目标');

  const imported=Game.importGame(e.exportSaveJson(),0);
  assert.ok(imported instanceof Game);
  assert.equal(imported.hero.classId,'gunner');
  assert.equal(imported.hero.name,'暗夜枪神');
});

test('新手指引点击关闭后全局持久化，新建角色也不再显示',()=>{
  const a=fresh();
  assert.equal(a.journal.guide,0);
  act(a,'guide',5);
  assert.equal(a.journal.guide,5);
  const b=new Game('gunner','二号角色');
  assert.equal(b.journal.guide,5,'后续新建角色也不应再次弹出新手指引');
});

test('关卡引导按安全区、清怪、BOSS决战与通关进门分阶段指引，点击前进可直达目标',()=>{
  const e=fresh();
  // 1. 卡诺萨城默认指引第1关传送门，并提示第2关需先通关第1关推荐
  const gCronus=e.getStageGuide();
  assert.equal(gCronus.kind,'enter_stage');
  assert.equal(gCronus.recommendedStageId,'treeheart');
  assert.equal(gCronus.target?.kind,'portal');
  assert.equal(gCronus.target?.id,'to_treeheart');
  assert.equal(gCronus.portalHints.to_treeheart?.role,'recommended');
  assert.equal(gCronus.portalHints.to_treeheart?.badge,'前进 →');
  assert.equal(gCronus.portalHints.to_swamp?.role,'locked_hint');

  // 点击引导前进后，角色目标设为树心城外传送门
  e.followStageGuide();
  const p1=MAPS.cronus.portals.find(p=>p.id==='to_treeheart');
  assert.equal(e.hero.targetX,p1.x);
  assert.equal(e.hero.targetY,p1.y);

  // 2. 进入第1关：先引导清理普通魔怪，右侧传送门标记剩余敌数
  e.enterMap('treeheart');
  const gMobs=e.getStageGuide();
  assert.equal(gMobs.kind,'clear_mobs');
  assert.equal(gMobs.target?.kind,'monster');
  assert.equal(gMobs.portalHints.tree_to_swamp?.role,'locked_hint');

  // 3. 清理所有普通怪后仅剩 BOSS：转为 BOSS 决战追踪引导
  for(const m of [...e.monsters].filter(x=>!x.isBoss)) {
    e.applyDamageToMonster(m,m.hp+999,false);
  }
  const gBoss=e.getStageGuide();
  assert.equal(gBoss.kind,'slay_boss');
  assert.equal(gBoss.target?.kind,'boss');

  // 4. 击败全部 BOSS 清空第1关：转为「前进 →」引导进入第2关传送门
  for(const m of [...e.monsters]) {
    e.applyDamageToMonster(m,m.hp+999,false);
  }
  const gClear=e.getStageGuide();
  assert.equal(gClear.kind,'stage_clear');
  assert.equal(gClear.target?.kind,'portal');
  assert.equal(gClear.target?.id,'tree_to_swamp');
  assert.equal(gClear.portalHints.tree_to_swamp?.role,'recommended');
  assert.equal(gClear.portalHints.tree_to_swamp?.badge,'前进 →');

  // 点击前进将寻路至第2关传送门
  e.followStageGuide();
  const p2=MAPS.treeheart.portals.find(p=>p.id==='tree_to_swamp');
  assert.equal(e.hero.targetX,p2.x);
  assert.equal(e.hero.targetY,p2.y);

  // 5. 返回卡诺萨城后，默认推荐自动推进至第2关迷梦沼泽
  e.enterMap('cronus');
  const gCronus2=e.getStageGuide();
  assert.equal(gCronus2.recommendedStageId,'swamp');
  assert.equal(gCronus2.portalHints.to_swamp?.role,'recommended');
});

test('强制软横屏与竖屏模式视口指标及 ±90° 触控坐标逆映射准确无漂移',async()=>{
  const {
    detectViewportMetrics,
    toStageLocal,
    toStageDelta,
    saveOrientationPrefs,
    loadOrientationPrefs,
  }=await vite.ssrLoadModule('/src/game/orientation.ts');

  // 竖屏浏览器（390x844）：auto 弹出引导，soft_landscape 交换逻辑宽高为 844x390，portrait 保持竖屏直接玩
  const autoVp=detectViewportMetrics(390,844,true,'auto',90);
  assert.equal(autoVp.showRotatePrompt,true);
  assert.equal(autoVp.isSoftRotated,false);

  const softVp=detectViewportMetrics(390,844,true,'soft_landscape',90);
  assert.equal(softVp.showRotatePrompt,false);
  assert.equal(softVp.isSoftRotated,true);
  assert.equal(softVp.rotation,90);
  assert.equal(softVp.w,844);
  assert.equal(softVp.h,390);
  assert.equal(softVp.isPortraitPlay,false);

  const portraitVp=detectViewportMetrics(390,844,true,'portrait',90);
  assert.equal(portraitVp.showRotatePrompt,false);
  assert.equal(portraitVp.isSoftRotated,false);
  assert.equal(portraitVp.isPortraitPlay,true);
  assert.equal(portraitVp.w,390);
  assert.equal(portraitVp.h,844);

  // 真横屏（844x390）下即便偏好为 soft_landscape 也不会重复旋转
  const nativeLand=detectViewportMetrics(844,390,true,'soft_landscape',90);
  assert.equal(nativeLand.isSoftRotated,false);
  assert.equal(nativeLand.rotation,0);

  // 顺时针 +90°：物理右上角 (390, 0) 为逻辑左上角 (0, 0)；物理左下角 (0, 844) 为逻辑右下角 (844, 390)
  const rect={ left:0, top:0, right:390, bottom:844, width:390, height:844 };
  assert.deepEqual(toStageLocal(390,0,rect,90),{ x:0, y:0, width:844, height:390 });
  assert.deepEqual(toStageLocal(0,844,rect,90),{ x:844, y:390, width:844, height:390 });
  assert.deepEqual(toStageDelta(10,25,90),{ dx:25, dy:-10 });

  // 逆时针 -90°：物理左下角 (0, 844) 为逻辑左上角 (0, 0)；物理右上角 (390, 0) 为逻辑右下角 (844, 390)
  assert.deepEqual(toStageLocal(0,844,rect,-90),{ x:0, y:0, width:844, height:390 });
  assert.deepEqual(toStageLocal(390,0,rect,-90),{ x:844, y:390, width:844, height:390 });
  assert.deepEqual(toStageDelta(10,25,-90),{ dx:-25, dy:10 });

  // 偏好持久化
  saveOrientationPrefs({ mode:'soft_landscape', softRotation:-90 });
  assert.deepEqual(loadOrientationPrefs(),{ mode:'soft_landscape', softRotation:-90 });
});

test('五职业普攻、技能、旋风、XP与闪避触发对应动态姿态并在主城不绘制地面/越屏引导',()=>{
  const renderer=new MoyuRenderer();
  const ctx=new Proxy({},{ get:()=>()=>({ addColorStop(){}, width:80 }) });

  // 1. 主城不绘制地面引导箭头与越屏浮标，但保留传送门路标提示
  const town=fresh();
  let pathCalls=0, edgeCalls=0;
  renderer.drawGuidePath=()=>pathCalls++;
  renderer.drawOffscreenWaypoint=()=>edgeCalls++;
  renderer.render(ctx,town,1366,820,1);
  assert.equal(pathCalls,0);
  assert.equal(edgeCalls,0);
  assert.equal(town.getStageGuide().portalHints.to_treeheart?.badge,'前进 →');

  // 2. 野外关卡触发各类技能动作姿态并可多阶段渲染
  const cases=[
    ['warrior',0,'slash'],
    ['warrior',1,'spin'],
    ['mage',2,'cast'],
    ['archer',2,'heavy_shot'],
    ['gunner',0,'shoot'],
    ['gunner',2,'heavy_shot'],
    ['vampire',0,'slash'],
    ['vampire',1,'cast'],
    ['vampire',2,'cast'],
  ];
  for(const [cls,skillIdx,expectedKind] of cases) {
    const g=new Game(cls,'动效测试');
    g.enterMap('treeheart',600,600);
    g.monsters[0].x=670; g.monsters[0].y=600;
    g.selectedTargetId=g.monsters[0].id;
    assert.ok(g.castSkill(skillIdx));
    assert.equal(g.hero.attackAnimKind,expectedKind);
    assert.ok((g.hero.attackAnimDuration||0)>0);
    // 模拟前摇/爆发/收招三个阶段渲染无报错
    const dur=g.hero.attackAnimDuration||0.4;
    for(const frac of [0.9,0.55,0.15]) {
      g.hero.attackAnimTimer=dur*frac;
      renderer.render(ctx,g,1280,720,1);
    }
  }

  // 验证五职业核心技能差异化机制与专属特效（无重复模板）
  const v=new Game('vampire','血皇测试');
  v.enterMap('treeheart',600,600);
  v.monsters[0].x=690; v.monsters[0].y=600;
  v.selectedTargetId=v.monsters[0].id;
  const vx0=v.hero.x;
  assert.ok(v.castSkill(0,0));
  assert.ok(v.hero.x>vx0+100,'血族1技能应实现穿怪瞬步位移');
  assert.ok(v.castSkill(1));
  assert.equal(v.projectiles.filter(p=>p.kind==='bat').length,6,'血族2技能应召唤6只追踪魔蝠');
  assert.ok(v.castSkill(2));
  assert.ok(v.slashes.some(s=>s.kind==='blood_cross'),'血族3技能应释放猩红十字裁决');
  v.hero.xpEnergy=100;
  assert.ok(v.castSkill(3));
  assert.ok(v.slashes.some(s=>s.kind==='blood_moon'),'血族XP应召唤血月圣域');
  renderer.render(ctx,v,1280,720,1);

  const m=new Game('mage','法神测试');
  m.enterMap('treeheart',600,600);
  m.monsters[0].x=700; m.monsters[0].y=600; m.monsters[0].maxHp=m.monsters[0].hp=50000;
  m.monsters[1].x=810; m.monsters[1].y=620; m.monsters[1].maxHp=m.monsters[1].hp=50000;
  m.selectedTargetId=m.monsters[0].id;
  assert.ok(m.castSkill(0));
  assert.ok(m.projectiles.some(p=>p.frostNova),'法师1技能应触发极寒冰星爆');
  assert.ok(m.castSkill(1));
  assert.ok(m.slashes.some(s=>s.kind==='tornado'),'法师2技能应召唤火龙卷');
  assert.ok(m.castSkill(2));
  assert.ok(m.slashes.some(s=>s.kind==='chain_lightning'),'法师3技能应在敌群间触发连锁闪电');
  m.hero.xpEnergy=100;
  assert.ok(m.castSkill(3));
  assert.ok(m.slashes.some(s=>s.kind==='comet'),'法师XP应降下斜坠彗星陨雨');
  renderer.render(ctx,m,1280,720,1);

  const g2=new Game('gunner','枪神测试');
  g2.enterMap('treeheart',600,600);
  g2.monsters[0].x=700; g2.monsters[0].y=600;
  g2.selectedTargetId=g2.monsters[0].id;
  assert.ok(g2.castSkill(1));
  assert.equal(g2.slashes.filter(s=>s.kind==='plasma_mine').length,3,'枪手2技能应引爆三角三联磁暴雷阵');
  g2.hero.xpEnergy=100;
  assert.ok(g2.castSkill(3));
  assert.ok(g2.slashes.some(s=>s.kind==='orbital_laser'),'枪手XP应召唤轨道激光轰炸');
  renderer.render(ctx,g2,1280,720,1);

  // XP 觉醒（战士天威剑阵）与闪避姿态
  const w=fresh();
  w.enterMap('treeheart',600,600);
  w.hero.xpEnergy=100;
  assert.ok(w.castSkill(3));
  assert.equal(w.hero.attackAnimKind,'xp');
  assert.ok(w.slashes.some(s=>s.kind==='sword_fall'),'战士XP应召唤万剑天降');
  renderer.render(ctx,w,1280,720,1);
  assert.ok(w.performDash());
  assert.ok((w.hero.dashAnimTimer||0)>0);
  renderer.render(ctx,w,1280,720,1);
});
