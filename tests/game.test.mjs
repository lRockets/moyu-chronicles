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

function restore(s = Game.loadSave()) {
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
  assert.deepEqual(Game.getSaveSlots().filter(Boolean).map(s => s.classId), ['warrior', 'mage', 'vampire']);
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

test('战斗关卡不刷新非怪兽的 AI 冒险者与 NPC，仅主城保留安全区氛围', () => {
  const e = fresh();
  assert.ok(e.rivals.length > 0, '主城安全区可保留巡游冒险者');
  for (const [mapId, mapDef] of Object.entries(MAPS)) {
    if (mapDef.isSafeZone) continue;
    e.enterMap(mapId);
    assert.equal(e.rivals.length, 0, `${mapId} 关卡不应出现 AI 冒险者角色`);
    assert.equal(mapDef.npcs.length, 0, `${mapId} 关卡不应出现 NPC 角色`);
  }
});

test('AI 独自击杀小怪计入清关，玩家参与才结算奖励', () => {
  const e = fresh();
  e.enterMap('treeheart');
  const mockRival = { id: 'rival_mock_1', name: '测试对手' };
  const [first, second] = e.monsters;
  e.applyRivalDamageToMonster(mockRival, first, first.hp);
  assert.equal(e.hero.kills, 0);
  assert.equal(e.hero.exp, 0);
  assert.equal(e.groundLoot.length, 0);
  assert.equal(e.stage.left, 27);
  e.applyDamageToMonster(second, 10, false);
  e.applyRivalDamageToMonster(mockRival, second, second.hp);
  assert.equal(e.hero.kills, 1);
  assert.ok(e.groundLoot.length > 0);
});

test('BOSS 按个人实际伤害判归属，重载与传送都不能复活已击败的 BOSS', () => {
  const e = fresh();
  e.enterMap('treeheart');
  const b = e.monsters.find(m => m.isBoss);
  const a = { id: 'rival_mock_a', name: '血刃狂魔' };
  const c = { id: 'rival_mock_c', name: '冰月法神' };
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
  assert.equal(e.mapId, 'treeheart');
  e.stages.treeheart.cleared = true;
  e.handleWorldClick(portal.x, portal.y);
  e.update(1 / 60, 844, 390);
  assert.equal(e.mapId, portal.targetMap);
});
const { act, dayId } = await vite.ssrLoadModule('/src/game/quests/journal.ts');
const { backups } = await vite.ssrLoadModule('/src/game/save/backups.ts');
const { incomingDamage } = await vite.ssrLoadModule('/src/game/combat/damage.ts');

test('十关数量固定，清空不刷怪，首通奖励提示仅一次，再进可重新挑战', () => {
  let e=fresh();
  for(const [map,total] of Object.entries({
    treeheart:28,swamp:26,gobi:28,icefield:26,abyss:26,
    volcano:26,frostpeak:26,citadel:27,sanctum:25,throne:26,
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
  assert.equal(e.stage.total,32);
  const m=e.monsters[0];
  e.applyDamageToMonster(m,15,false);
  e.enterMap('treeheart',1000,800);
  assert.equal(e.monsters[0].hp,m.maxHp-15);
  assert.equal(restore().stage.total,32);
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
  assert.equal(e.monsters.length,8);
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

test('性能优化回归：普通小怪击杀不阻塞写盘、特效/飘字受上限约束且渲染零 shadowBlur/filter',()=>{
  const e=new Game('vampire','性能测试');
  e.enterMap('treeheart',600,600);
  const writesBefore=writes;
  // 连续击杀 3 只普通小怪（未清关且非 BOSS）不应触发同步 localStorage 写盘卡顿
  const normalMobs=e.monsters.filter(m=>!m.isBoss).slice(0,3);
  for(const mob of normalMobs) {
    e.applyDamageToMonster(mob,mob.hp+999,false);
  }
  assert.equal(writes,writesBefore,'普通小怪击杀不应每只都同步写盘');

  // 击杀 BOSS 时仍应立即同步存档保证不回档复活
  const boss=e.monsters.find(m=>m.isBoss);
  e.applyDamageToMonster(boss,boss.hp+999,false);
  assert.ok(writes>writesBefore,'BOSS 击杀应立即同步落盘');

  // 飘字与特效上限防爆炸
  for(let i=0;i<80;i++) e.addFloatingText(600+i,600,`-${i}`,'#fff',15,false);
  assert.ok(e.floatingTexts.length<=36,'飘字数量应受上限控制');

  // 渲染全程零 shadowBlur / ctx.filter 开销
  e.hero.xpEnergy=100;
  e.castSkill(0,0);
  e.castSkill(1);
  e.castSkill(2);
  e.castSkill(3);
  let usedBlur=false, usedFilter=false;
  const strictCtx=new Proxy({},{
    get:(_,prop)=>prop==='measureText'?()=>({width:60}):()=>({addColorStop(){},width:60}),
    set:(_,prop,val)=>{
      if(prop==='shadowBlur'&&Number(val)>0) usedBlur=true;
      if(prop==='filter'&&val&&val!=='none') usedFilter=true;
      return true;
    },
  });
  const renderer=new MoyuRenderer();
  renderer.render(strictCtx,e,1366,820,1);
  assert.equal(usedBlur,false,'渲染管线不应使用高开销 shadowBlur');
  assert.equal(usedFilter,false,'渲染管线不应使用高开销 ctx.filter');
});

const {adventure,rating,emptyRun,season,addScore}=await vite.ssrLoadModule('/src/game/world/progression.ts');
const {fields:campaign}=await vite.ssrLoadModule('/src/game/world/stages.ts');
const {recycle,swapGear}=await vite.ssrLoadModule('/src/game/equipment/drops.ts');
function defeatAll(e){
  for(const mob of [...e.monsters])e.applyDamageToMonster(mob,1e9,false);
}

test('普通、困难、地狱逐级解锁，首通和扫荡受限，关卡记录可恢复',()=>{
  const e=fresh(),id=campaign[0];
  assert.equal(e.travel(campaign[1]),false);
  assert.equal(e.travel(id,0,0,1),false);
  assert.equal(e.travel(id),true);
  assert.match(adventure(e,'sweep'),/需要/);
  defeatAll(e);
  assert.equal(e.result.stars,3);
  assert.equal(e.progress.relics.length,1);
  assert.equal(e.isUnlocked(campaign[1]),true);
  assert.equal(e.travel(id,undefined,undefined,2),false);
  assert.equal(e.travel(id,undefined,undefined,1),true);
  const boss=e.monsters.find(m=>m.isBoss);
  e.applyDamageToMonster(boss,Math.ceil(boss.maxHp*.7),false);
  assert.ok(boss.ward);
  assert.equal(e.monsters.filter(m=>m.summoned).length,2);
  defeatAll(e);
  assert.equal(e.stage.left,0);
  assert.equal(e.travel(id,undefined,undefined,2),true);
  defeatAll(e);
  assert.deepEqual(e.progress.stars[0],[3,3,3]);
  for(let i=0;i<3;i++)assert.match(adventure(e,'sweep'),/完成/);
  const loaded=restore();
  assert.equal(loaded.progress.relics.length,1);
  assert.match(adventure(loaded,'sweep'),/已扫荡/);
  assert.equal(rating({...emptyRun(),seconds:61},0,.9),2);
  assert.equal(rating({...emptyRun(),falls:1},0,1),1);
  assert.equal(rating(emptyRun(),0,.49),2);
});

test('限时试炼只发一次奖励、超时可重试、无尽只在主动进入后推进',()=>{
  const e=fresh();
  assert.match(e.startTrial(6),/解锁/);
  e.progress.hidden=true;
  for(const id of [0,1,2,3,4,6]){
    assert.equal(e.startTrial(id),'');
    assert.equal(e.monsters.length,5);
    defeatAll(e);
    assert.ok(e.trial.finished);
    assert.equal(e.hero.towerMaxFloor,0);
    assert.equal(e.monsters.length,0);
    act(e,'home');
    assert.match(e.startTrial(id),/本期已通关/);
    assert.ok(parseSave(e.exportSaveJson()));
  }
  assert.equal(e.startTrial(5),'');
  defeatAll(e);
  assert.equal(e.progress.endless,1);
  assert.equal(e.monsters.length,5);
  act(e,'home');
  assert.equal(e.trial,null);
  const retry=fresh();
  retry.startTrial(0);
  retry.trial.seconds=90;
  retry.update(1/30,844,390);
  assert.equal(retry.trial.finished,true);
  act(retry,'home');
  assert.equal(retry.startTrial(0),'');
});

test('锁定保护、传承交换、穿戴预览、批量分解与满仓 BOSS 装备保留',()=>{
  const e=fresh(),old=e.hero.equipment.weapon;
  Object.assign(old,{soulLevel:8,sockets:2,gemPower:10,locked:true});
  const better={...old,quality:'divine',soulLevel:1,sockets:0,gemPower:0,locked:false};
  const pack=e.journal.gear;
  pack.push(better);
  assert.equal(swapGear(e.hero.equipment,pack,0,true),false);
  assert.equal(e.forgeEquipment('weapon','soul').ok,false);
  act(e,'best');
  assert.equal(e.hero.equipment.weapon,old);
  old.locked=false;
  const preview=e.previewGear(better,true);
  assert.equal(old.soulLevel,8);
  assert.equal(swapGear(e.hero.equipment,pack,0,true),true);
  e.recalcHeroStats();
  assert.equal(preview.battlePower,e.hero.battlePower);
  assert.equal(better.soulLevel,8);
  assert.equal(old.soulLevel,1);
  assert.equal(old.gemPower,0);
  assert.equal(better.gemPower,10);
  const junk={...old,quality:'normal',soulLevel:0};
  pack.push(junk,{...junk,locked:true},{...junk,quality:'elite'},{...junk});
  assert.equal(recycle(pack,pack.slice(0,4)),1);
  assert.equal(pack.length,4);
  while(pack.length<60)pack.push({...junk});
  e.enterMap(campaign[0]);
  e.applyDamageToMonster(e.monsters.find(m=>m.isBoss),1e9,false);
  assert.equal(restore().progress.reserve.length,1);
});

test('汲血精英仅在玩家真实掉血后回复 2%，死亡记录保留来源',()=>{
  const e=fresh();
  e.enterMap(campaign[0]);
  const m=e.monsters[0];
  e.monsters=[m];
  Object.assign(m,{elite:'汲血',hp:400,maxHp:1000,attackCd:0,specialCd:10});
  e.hero.x=m.x;e.hero.y=m.y;
  e.hero.invincibleUntil=e.now()+10000;
  e.updateMonsters(.02,e.now());
  assert.equal(m.hp,400);
  e.hero.invincibleUntil=0;
  m.attackCd=0;
  e.updateMonsters(.02,e.now());
  assert.equal(m.hp,420);
  assert.ok(e.hero.hp<e.hero.maxHp);
  assert.equal(e.hits[0].source,m.name);
});

test('强化保底、技能、幻兽与赛季进度可存盘，损坏主档回退至上次有效记录',t=>{
  const e=fresh();
  e.hero.gold=100000;
  e.addItemToBag('magic_soul_stone',4);
  e.hero.equipment.weapon.soulLevel=9;
  t.mock.method(Math,'random',()=>.99);
  for(let i=0;i<3;i++)assert.equal(e.forgeEquipment('weapon','soul').ok,false);
  assert.equal(e.forgeEquipment('weapon','soul').ok,true);
  assert.equal(e.progress.pity[0],0);
  const id=e.eudemons[0].id;
  adventure(e,'skill',1);adventure(e,'rune',1,'3');adventure(e,'pet',0,id);
  adventure(e,'arena',0,id);
  assert.match(adventure(e,'arena',0,id),/限一场/);
  e.progress.season=season()-1;e.progress.score=100;
  addScore(e.progress,1);
  assert.equal(e.progress.score,1);
  assert.equal(e.progress.history[0].score,100);
  e.saveGame();
  e.hero.gold++;
  e.saveGame();
  const primary=[...store.keys()].find(k=>k.endsWith('_slot_0'));
  assert.ok(primary);
  store.set(primary,'broken');
  const loaded=restore();
  assert.equal(loaded.hero.gold,e.hero.gold-1);
  assert.equal(loaded.progress.runes[1],3);
  assert.equal(loaded.progress.pets[0].rank,1);
  const bad=JSON.parse(e.exportSaveJson());
  bad.progress.stars[0][0]=5;
  assert.equal(parseSave(JSON.stringify(bad)),null);
  delete bad.progress;
  delete bad.journal.settings.shake;
  assert.equal(restore(parseSave(JSON.stringify(bad))).journal.settings.shake,true);
});

test('五职业自动依序推完十关，每关限时 300 秒，结算停机',t=>{
  // Avoid retaining a mock call record for every frame, projectile and particle.
  let seed=1,now=0;
  const random=Math.random,clock=Date.now,descriptor=Object.getOwnPropertyDescriptor(performance,'now');
  t.after(()=>{
    Math.random=random;Date.now=clock;
    if(descriptor)Object.defineProperty(performance,'now',descriptor);
    else delete performance.now;
  });
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  Date.now=()=>1800000000000+now;
  for(const job of ['warrior','mage','vampire','archer','gunner','necromancer']){
    seed=1;now=0;
    const e=new Game(job,'测试');
    for(const map of campaign){
      assert.ok(e.travel(map));
      e.toggleAutoBattle();
      for(let frame=0;frame<9000&&e.autoBattle;frame++){
        now+=1000/30;e.update(1/30,1082,500);
      }
      assert.equal(e.stage.left,0,job+' '+map);
      assert.equal(e.monsters.length,0);
      assert.equal(e.autoBattle,false);
      assert.ok(e.result.stars>=1);
      assert.ok(e.result.recap && e.result.recap.totalDamage > 0, job+' '+map+' recap');
      act(e,'best');
    }
  }
});

test('护盾挡住的伤害不触发吸血，多枚投射物同帧结束试炼只结算一次',()=>{
  const e=fresh();
  e.startTrial(0);
  const boss=e.monsters.find(m=>m.isBoss);
  for(const m of [...e.monsters])if(m!==boss)e.applyDamageToMonster(m,1e8,false);
  const gold=e.hero.gold;
  boss.ward=100;
  const bolt={x:boss.x,y:boss.y,targetMonsterId:boss.id,life:2,speed:500,color:'#fff',damage:50,lifestealPct:.5};
  e.hero.hp=50;
  e.projectiles=[{...bolt}];
  e.updateProjectiles(.02);
  assert.equal(e.hero.hp,50);
  assert.equal(boss.ward,50);
  e.projectiles=[{...bolt},{...bolt,damage:1e8}];
  e.updateProjectiles(.02);
  assert.equal(e.hero.gold,gold+12000);
  assert.equal(e.projectiles.length,0);
  assert.ok(e.trial.finished);
});

test('转职觉醒、成长与符文可跨存档恢复，眩晕能阻止攻击',()=>{
  const e=new Game('archer','测试');
  e.hero.level=40;
  e.hero.gold=1e6;
  const before=e.hero.totalPatk;
  adventure(e,'job',1);
  adventure(e,'awake');
  adventure(e,'artifact');
  adventure(e,'wings');
  adventure(e,'mount');
  assert.ok(e.hero.totalPatk>before);
  adventure(e,'skill',0);
  adventure(e,'rune',0,'4');
  const h=restore();
  assert.ok(h.progress.awake);
  assert.equal(h.progress.job,1);
  assert.equal(h.progress.mount,1);
  h.travel('treeheart');
  const m=h.monsters[0];
  h.hero.x=m.x-50;h.hero.y=m.y;
  h.selectedTargetId=m.id;
  assert.ok(h.castSkill(0));
  assert.equal(m.effect.name,'眩晕');
  const hp=h.hero.hp;
  h.monsters=[m];
  h.updateMonsters(.03,h.now());
  assert.equal(h.hero.hp,hp);
});

test('怪物脱战回位无抽搐、同点怪群自动分离且攻击姿态稳定',()=>{
  const e=fresh();
  e.enterMap('treeheart');
  const mobs=e.monsters.filter(m=>!m.isBoss&&!m.isTreasureGoblin).slice(0,2);
  assert.equal(mobs.length,2);
  const [a,b]=mobs;
  e.monsters=[a,b];
  // 1) Leash hysteresis: pulling past 680px calmly returns without flipping back to chase every frame
  a.spawnX=500;a.spawnY=500;
  a.x=1190;a.y=500;
  e.hero.x=1220;e.hero.y=500;
  a.aiState='chase';
  let flips=0,prevState=a.aiState;
  for(let i=0;i<20;i++){
    e.updateMonsters(0.05,e.now());
    if(a.aiState!==prevState){flips++;prevState=a.aiState;}
  }
  assert.equal(a.leashReturning,true);
  assert.equal(a.aiState,'wander');
  assert.ok(flips<=1,'怪物在拉脱边缘不应频繁来回切换状态');
  assert.ok(a.x<1190,'拉脱后应持续平稳回位');

  // 2) Overlapping monsters separate smoothly and enter stable attack state in melee range
  a.leashReturning=false;b.leashReturning=false;
  a.spawnX=900;a.spawnY=700;b.spawnX=900;b.spawnY=700;
  a.x=900;a.y=700;b.x=900;b.y=700;
  e.hero.x=955;e.hero.y=700;
  a.attackCd=0;b.attackCd=1;
  e.updateMonsters(0.05,e.now());
  assert.ok((a.attackAnimTimer??0)>0,'攻击瞬间应驱动平滑独立攻击计时');
  for(let i=0;i<11;i++)e.updateMonsters(0.05,e.now());
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>10,'重叠怪群应自动分开避免 Z 轴闪烁');
  assert.equal(a.aiState,'attack');
  assert.equal(a.isMoving,false);
  assert.equal(a.attackAnimTimer,0,'挥击动画结束后应归零不滞留');
});

test('关卡 BOSS 三段大招轮换：安全内环、引力漩涡、蓄力冲锋、瞬移与汲血均生效',()=>{
  const e=fresh();
  // 1) Barlog: step 0 dual-ring (circle + donut), step 1 chargeToEnd line dash, step 2 meteor rain
  e.enterMap('gobi');
  e.hero.maxHp=50000;e.hero.hp=50000;
  const barlog=e.monsters.find(m=>m.templateId==='boss_barlog');
  assert.ok(barlog);
  barlog.x=1000;barlog.y=700;
  e.hero.x=1180;e.hero.y=700;
  e.castBossTelegraph(barlog);
  const donut=e.telegraphs.find(t=>t.kind==='donut');
  assert.ok(donut,'巴洛克一招应包含内外双环安全区预警');
  assert.equal(e.isPointInsideTelegraph(donut.x,donut.y,donut),false,'环形安全内圈不应吃伤');
  assert.equal(e.isPointInsideTelegraph(donut.x+(donut.innerRadius+25),donut.y,donut),true,'危险外环内应命中');
  assert.equal(e.isPointInsideTelegraph(donut.x+donut.radius+25,donut.y,donut),false,'外环之外不应吃伤');
  e.telegraphs=[];

  const startX=barlog.x;
  e.castBossTelegraph(barlog);
  const charge=e.telegraphs.find(t=>t.chargeToEnd);
  assert.ok(charge,'巴洛克二招应为蓄力冲锋');
  e.updateTelegraphs(charge.duration+0.05);
  assert.ok(Math.hypot(barlog.x-startX,barlog.y-700)>120,'冲锋引爆时 BOSS 应实际突进位移');

  // 2) Dracula: step 0 lifesteal blood moon, step 1 cross, step 2 blink + vortex donut
  e.enterMap('citadel');
  const dracula=e.monsters.find(m=>m.templateId==='boss_dracula');
  assert.ok(dracula);
  dracula.x=1000;dracula.y=700;
  dracula.hp=Math.round(dracula.maxHp*0.6);
  e.hero.x=1060;e.hero.y=700;
  e.hero.invincibleUntil=0;
  e.castBossTelegraph(dracula);
  const blood=e.telegraphs.find(t=>t.lifestealPct);
  assert.ok(blood,'德古拉一招应附带汲血特效');
  const beforeBossHp=dracula.hp;
  e.updateTelegraphs(blood.duration+0.05);
  assert.ok(dracula.hp>beforeBossHp,'德古拉大招命中玩家后应汲血回复生命');

  e.telegraphs=[];
  e.castBossTelegraph(dracula); // step 1: blood cross
  assert.ok(e.telegraphs.some(t=>t.vfxKind==='blood_cross'));
  e.telegraphs=[];
  const preBlinkX=dracula.x;
  e.hero.x=1400;e.hero.y=760;
  e.castBossTelegraph(dracula); // step 2: shadow blink + pull donut
  assert.ok(Math.hypot(dracula.x-preBlinkX,dracula.y-700)>80,'德古拉三招应瞬移贴近目标');
  const pullTg=e.telegraphs.find(t=>t.pullStrength);
  assert.ok(pullTg,'三招应带引力漩涡牵引');
  e.hero.x=pullTg.x+170;e.hero.y=pullTg.y;
  const distBefore=Math.hypot(e.hero.x-pullTg.x,e.hero.y-pullTg.y);
  e.updateTelegraphs(0.25);
  const distAfter=Math.hypot(e.hero.x-pullTg.x,e.hero.y-pullTg.y);
  assert.ok(distAfter<distBefore-8,'引力漩涡蓄力期间应持续牵引玩家向中心移动');

  // 3) Ice Dragon step 1 grants ward shield + frost_ring donut
  e.enterMap('icefield');
  const dragon=e.monsters.find(m=>m.templateId==='boss_ice_dragon');
  assert.ok(dragon);
  dragon.bossSkillStep=1;
  e.castBossTelegraph(dragon);
  assert.ok((dragon.ward??0)>0,'冰霜巨龙二招应开启冰晶龙鳞护盾');
  assert.ok(e.telegraphs.some(t=>t.kind==='donut'&&t.vfxKind==='frost_ring'));
});

test('第六职业死灵师：召唤军团、残骸连锁尸爆、XP深渊死神与跨存档生效',()=>{
  const e=new Game('necromancer','冥渊死神');
  assert.equal(e.hero.classId,'necromancer');
  e.enterMap('treeheart');
  // 1) Skill 1 raises undead minions even before targeting
  assert.ok(e.castSkill(0));
  assert.equal(e.summons.length,2,'骸骨召唤应唤出 2 名亡灵随从');
  // 2) Killing mobs creates glowing corpses, Skill 2 detonates multiple corpses
  const mobs=e.monsters.filter(m=>!m.isBoss).slice(0,3);
  e.monsters=[...mobs];
  mobs[0].x=e.hero.x+90;mobs[0].y=e.hero.y;
  mobs[1].x=e.hero.x+110;mobs[1].y=e.hero.y+10;
  mobs[2].x=e.hero.x+120;mobs[2].y=e.hero.y-10;
  mobs[2].hp=mobs[2].maxHp=50000;
  e.applyDamageToMonster(mobs[0],1e7,false);
  e.applyDamageToMonster(mobs[1],1e7,false);
  assert.ok(e.corpses.length>=2,'击杀怪物后死灵师应在地面留下可引爆残骸');
  const hpBefore=mobs[2].hp;
  e.selectedTargetId=mobs[2].id;
  assert.ok(e.castSkill(1));
  assert.equal(e.corpses.length,0,'连锁尸爆应消耗区域内残骸');
  assert.ok(mobs[2].hp<hpBefore,'连锁尸爆应对周边敌怪造成伤害');
  // 3) Solo target fallback with 0 corpses still detonates and spawns 1 corpse
  e.monsters=[mobs[2]];
  e.hero.skillCds={};
  assert.ok(e.castSkill(1));
  assert.equal(e.corpses.length,1,'无残骸时尸爆应保底凝骸留下一具残骸');
  // 4) XP Ultimate summons Doom Reaper and fills undead army
  e.hero.xpEnergy=100;
  e.hero.skillCds={};
  assert.ok(e.castSkill(3));
  assert.ok(e.summons.some(s=>s.kind==='reaper'),'XP 亡灵天灾应唤出深渊死神');
  // 5) Save & restore Necromancer cleanly
  e.saveGame();
  const loaded=restore();
  assert.equal(loaded.hero.classId,'necromancer');
});

test('精品/神器装备唯一机制特效：升品觉醒、重铸切换、战斗触发与存档校验',()=>{
  const e=fresh();
  e.hero.gold=50000;
  e.addItemToBag('soul_stone',10);
  // Upgrade weapon good -> superior -> elite (auto-awakens unique effect!)
  assert.ok(e.forgeEquipment('weapon','quality').ok);
  assert.ok(e.forgeEquipment('weapon','quality').ok);
  assert.equal(e.hero.equipment.weapon.quality,'elite');
  const firstUid=e.hero.equipment.weapon.uniqueEffect;
  assert.ok(firstUid,'升品至精品应自动觉醒唯一特效');
  // Reforge unique switches to the other slot unique
  const rf=e.forgeEquipment('weapon','reforge_unique');
  assert.ok(rf.ok);
  assert.notEqual(e.hero.equipment.weapon.uniqueEffect,firstUid,'重铸唯一特效应切换为同部位另一特效');

  // Equip specific uniques and verify actual combat triggers!
  e.hero.equipment.armor.quality='divine';
  e.hero.equipment.armor.uniqueEffect='immortal_aegis';
  e.hero.equipment.helmet.quality='divine';
  e.hero.equipment.helmet.uniqueEffect='soul_harvest';
  e.hero.equipment.boots.quality='elite';
  e.hero.equipment.boots.uniqueEffect='phantom_stride';
  e.recalcHeroStats();
  e.enterMap('treeheart');

  // 1) immortal_aegis triggers ward when HP drops below 32%
  e.hero.hp=Math.round(e.hero.maxHp*0.35);
  e.hero.dodge=0;
  e.hero.block=0;
  e.hero.invincibleUntil=0;
  e.applyDamageToHero(Math.round(e.hero.maxHp*0.18),e.hero.battlePower,{source:'测试首领'});
  assert.ok(e.heroWard>0,'不灭圣盾在低血受击时应自动触发护盾');
  const wardBefore=e.heroWard;
  const hpBeforeWard=e.hero.hp;
  e.applyDamageToHero(50,e.hero.battlePower,{source:'测试小怪'});
  assert.ok(e.heroWard<wardBefore,'后续受击应优先由圣盾吸收');
  assert.equal(e.hero.hp,hpBeforeWard,'圣盾充足时主角不应扣血');

  // 2) phantom_stride shortens dash CD and blasts nearby mob at origin
  const mob=e.monsters[0];
  mob.x=e.hero.x+40;mob.y=e.hero.y;
  const mobHpBefore=mob.hp;
  const t0=e.now();
  assert.ok(e.performDash());
  assert.ok(e.hero.dashCdUntil-t0<1600,'幻影疾风靴应缩短冲刺冷却');
  assert.ok(mob.hp<mobHpBefore,'幻影疾风靴冲刺应在起点引爆残影伤害');

  // 3) soul_harvest refunds MP and cuts skill CD on kill
  e.hero.mp=50;
  const skId='w_whirl';
  e.hero.skillCds[skId]=e.now()+5000;
  const targetMob=e.monsters.find(m=>!m.isBoss&&m.hp>0);
  e.applyDamageToMonster(targetMob,1e7,false);
  assert.ok(e.hero.mp>50,'噬魂贤者冕击杀应回复魔力');
  assert.ok(e.hero.skillCds[skId]<e.now()+4500,'噬魂贤者冕击杀应缩减技能冷却');

  // 4) Persists across save/parse and rejects tampered uniqueEffect
  e.saveGame();
  const loaded=restore();
  assert.equal(loaded.hero.equipment.armor.uniqueEffect,'immortal_aegis');
  const tampered=JSON.parse(e.exportSaveJson());
  tampered.hero.equipment.armor.uniqueEffect='hacked_effect';
  assert.equal(parseSave(JSON.stringify(tampered)),null);
});

test('BOSS 击杀终结演出保持满速不卡顿，及角色皮肤幻化解锁与存档持久化',()=>{
  const e=new Game('warrior','战神测试');
  e.enterMap('treeheart');
  const boss=e.monsters.find(m=>m.isBoss);
  assert.ok(boss);
  e.applyDamageToMonster(boss,1e8,true);
  assert.ok(e.slowMoTimer>0.5,'击杀 BOSS 应触发轻量化终结斩杀提示');
  assert.equal(e.slowMoScale,1,'击杀 BOSS 不应拖慢游戏速度造成卡顿感');
  assert.equal(e.hitstopTimer,0,'击杀 BOSS 不应定帧冻屏');
  assert.ok(e.slowMoFocus&&e.slowMoFocus.name===boss.name);
  // Advance real time until celebration banner finishes cleanly
  for(let i=0;i<20;i++)e.update(0.05,1082,500);
  assert.equal(e.slowMoTimer,0,'终结斩杀提示应在 0.85s 后自然消退');
  assert.equal(e.slowMoScale,1);

  // Skin Transmog: warrior_c unlocks for free once bossKills >= 1!
  assert.ok(e.hero.bossKills>=1);
  const eqC=e.equipOrUnlockSkin('warrior_c');
  assert.ok(eqC.ok,'击杀 BOSS 后应可免费幻化深渊战魔皮肤');
  assert.equal(e.journal.skinId,'warrior_c');

  // Locked skin warrior_d fails if Magic Stones insufficient, succeeds when sufficient
  e.hero.magicStones=50;
  e.hero.battlePower=40;
  const failD=e.equipOrUnlockSkin('warrior_d');
  assert.equal(failD.ok,false,'魔石与里程碑均不足时不应解锁神话幻化');
  e.hero.magicStones=350;
  const okD=e.equipOrUnlockSkin('warrior_d');
  assert.ok(okD.ok,'魔石充足时应可提前解锁并穿戴');
  assert.equal(e.journal.skinId,'warrior_d');
  assert.equal(e.hero.magicStones,70);

  // Persists across save slots and rejects invalid skinId
  e.saveGame();
  const slot=Game.getSaveSlots()[0];
  assert.equal(slot.skinId,'warrior_d');
  const loaded=restore();
  assert.equal(loaded.journal.skinId,'warrior_d');
  const bad=JSON.parse(e.exportSaveJson());
  bad.journal.skinId='non_existent_skin';
  assert.equal(parseSave(JSON.stringify(bad)),null);
});

test('死灵师智能挂机、BOSS 韧性破防打断、野外神龛宝箱与魔塔/试炼复盘均生效',()=>{
  // 1) Necromancer smart auto-battle prioritizes Summon (<2) and Corpse Blast (>=2 corpses)
  const n=new Game('necromancer','智能死灵');
  n.enterMap('treeheart');
  const m=n.monsters.find(x=>!x.isBoss);
  const boss=n.monsters.find(x=>x.isBoss);
  assert.ok(m && boss && boss.maxStagger===100);
  m.hp=m.maxHp=50000;
  m.x=n.hero.x+160;m.y=n.hero.y;
  boss.hp=boss.maxHp=100000;
  boss.x=n.hero.x+850;boss.y=n.hero.y;
  n.monsters=[m,boss];
  n.selectedTargetId=m.id;
  n.autoBattle=true;
  n.runAutoBattleTick(n.now());
  assert.ok(n.summons.length>=2,'死灵挂机亡灵不足 2 名时应优先施放骸骨召唤');
  n.hero.skillCds={};
  n.corpses=[];
  n.spawnCorpse(m.x+15,m.y);
  n.spawnCorpse(m.x-15,m.y);
  const hpBeforeBlast=m.hp;
  n.runAutoBattleTick(n.now());
  assert.equal(n.corpses.length,0,'地面存在 >=2 残骸时挂机应优先触发连锁尸爆');
  assert.ok(m.hp<hpBeforeBlast);

  // 2) Interactive Field Shrines, Secret Chest & Dynamic Encounter spawn on wild stage and activate cleanly
  assert.equal(n.worldInteractables.length,3,'野外关卡应刷新 1 座神龛、1 个秘藏宝箱与 1 个动态奇遇');
  const shrine=n.worldInteractables.find(i=>i.kind==='shrine_fury'||i.kind==='shrine_spring');
  const chest=n.worldInteractables.find(i=>i.kind==='chest_secret');
  assert.ok(shrine && chest);
  shrine.kind='shrine_fury';
  const goldBeforeChest=n.hero.gold;
  const gearBeforeChest=n.journal.gear.length;
  assert.ok(n.activateInteractable(shrine));
  assert.ok(n.getActiveBuffs().some(b=>b.id==='shrine_fury'),'激活狂怒祭坛应显示实时神龛 Buff');
  assert.ok(n.activateInteractable(chest));
  assert.ok(n.hero.gold>goldBeforeChest && n.journal.gear.length>gearBeforeChest,'秘藏宝箱应奖励金币与装备');

  // 3) BOSS Stagger / Break bar interrupts telegraph, stuns boss, and grants +35% damage vulnerability
  boss.stagger=92;
  n.telegraphs.push({id:999,kind:'circle',x:boss.x,y:boss.y,angle:0,radius:120,elapsed:0.3,duration:1.5,damage:100,attackerBp:boss.battlePower,bossId:boss.id,label:'测试大招',color:'#ef4444'});
  n.applyDamageToMonster(boss,200,true);
  assert.ok(boss.brokenUntil>n.now(),'韧性打满后 BOSS 应进入破防虚弱状态');
  assert.equal(n.telegraphs.length,0,'破防应立即打断 BOSS 当前蓄力红圈');
  const hpBeforeBrokenHit=boss.hp;
  n.applyDamageToMonster(boss,1000,false);
  assert.equal(hpBeforeBrokenHit-boss.hp,1350,'破防虚弱期间应受到 +35% 易伤加成');

  // 4) Magic Tower & Trial generate CombatRecap cleanly
  n.enterMagicTower(1);
  for(const tm of [...n.monsters])n.applyDamageToMonster(tm,1e8,true);
  assert.ok(n.towerClearRecap && n.towerClearRecap.recap.totalDamage>0,'魔塔通关应生成本层伤害复盘');
  n.startTrial(0);
  for(const trm of [...n.monsters])n.applyDamageToMonster(trm,1e8,false);
  assert.ok(n.trial.finished && n.trial.recap && n.trial.recap.totalDamage>0,'限时试炼结算应生成伤害复盘');
});

test('双流派配装预设无损切换、秘匣一键全开、黑市赌装保底与 XP 动态时长',()=>{
  const e=new Game('warrior','配装测试');
  e.hero.gold=200000;
  e.hero.level=25;
  e.journal.talents=[3,2,0];
  // Equip xp_overdrive necklace -> XP duration extends to 17000ms on divine!
  e.hero.equipment.necklace.quality='divine';
  e.hero.equipment.necklace.uniqueEffect='xp_overdrive';
  e.recalcHeroStats();
  e.enterMap('treeheart');
  e.hero.xpEnergy=100;
  assert.ok(e.castSkill(3));
  assert.equal(e.xpDurationMs,17000,'星辉充能链极品神器应将 XP 总时长同步更新为 17000ms');
  assert.ok(e.getActiveBuffs().some(b=>b.id==='xp_awaken'));

  // Save Preset 0, gamble a new weapon on Black Market, equip it, save Preset 1, then switch back to Preset 0!
  const origWeaponName=e.hero.equipment.weapon.name;
  assert.ok(e.saveLoadoutPreset(0).ok);
  const g1=e.gambleBlackMarketGear('weapon');
  assert.ok(g1.ok && g1.item);
  // Equip gambled weapon from warehouse
  const idx=e.journal.gear.indexOf(g1.item);
  assert.ok(idx>=0);
  act(e,'equip',idx);
  assert.equal(e.hero.equipment.weapon.name,g1.item.name);
  e.journal.talents=[0,5,0];
  assert.ok(e.saveLoadoutPreset(1).ok);

  // Switch back to Preset 0 -> restores original weapon & talents with zero item loss!
  const totalItemsBefore=e.journal.gear.length+6;
  assert.ok(e.applyLoadoutPreset(0).ok);
  assert.equal(e.hero.equipment.weapon.name,origWeaponName);
  assert.deepEqual(e.journal.talents,[3,2,0]);
  assert.equal(e.journal.gear.length+6,totalItemsBefore,'配装预设切换不得复制或丢失装备');

  // Black Market daily limits (3 soul stones, 1 BP gem) + 5-pull pity!
  for(let i=0;i<3;i++)assert.ok(e.buyBlackMarketItem('soul_stone').ok);
  assert.equal(e.buyBlackMarketItem('soul_stone').ok,false,'每日灵魂晶石限购 3 颗');
  assert.ok(e.buyBlackMarketItem('bp_gem').ok);
  assert.equal(e.buyBlackMarketItem('bp_gem').ok,false,'每日战力宝石限购 1 颗');

  // Batch open gear boxes
  e.addItemToBag('gear_box',3);
  const batch=e.openAllGearBoxes();
  assert.ok(batch.ok && batch.opened===3,'批量开匣应一次性开启全部 3 个神装秘匣');
  assert.equal(e.getItemCount('gear_box'),0);

  // Persists cleanly through save/parse
  e.saveGame();
  const loaded=restore();
  assert.equal(loaded.journal.presets.length,2);
  assert.equal(loaded.journal.blackMarketSoulBuys,3);
});

test('BOSS 物理多阶段动作状态机：近战蓄力斩击、冲锋残影、腾空砸地、狂暴咆哮、破防打断与零开销渲染',()=>{
  const e=new Game('warrior','首领动作测试');
  e.enterMap('gobi');
  const boss=e.monsters.find(m=>m.templateId==='boss_barlog');
  assert.ok(boss,'应存在地狱炎魔·巴洛克 BOSS');
  e.monsters=[boss];
  boss.leashReturning=false;
  boss.x=1000;boss.y=700;
  boss.spawnX=1000;boss.spawnY=700;
  e.hero.x=1075;e.hero.y=700;
  e.hero.hp=e.hero.maxHp;
  e.hero.invincibleUntil=0;
  boss.attackCd=0;
  boss.specialCd=99;

  // 1) Melee two-phase windup -> strike (damage lands on strike, not on frame 0)
  const hpBeforeMelee=e.hero.hp;
  e.updateMonsters(0.05,e.now());
  assert.equal(boss.bossAction?.kind,'melee_windup','BOSS 近战起手应先进入蓄力抬手阶段');
  assert.equal(e.hero.hp,hpBeforeMelee,'蓄力前摇阶段不应瞬间造成伤害');
  e.updateMonsters(0.24,e.now());
  assert.equal(boss.bossAction?.kind,'melee_strike','蓄力结束应切入物理斩击并触发攻击帧');
  assert.ok((boss.attackAnimTimer??0)>0,'斩击瞬间应同步驱动攻击动画计时');
  assert.ok(e.hero.hp<hpBeforeMelee,'斩击帧落地应造成真实近战伤害');
  e.updateMonsters(0.4,e.now());
  assert.equal(boss.bossAction,undefined,'近战收招完成后应回归常规姿态');

  // 2) Telegraph-coupled cast_charge -> leap_slam (step 0 dual ring)
  boss.bossSkillStep=0;
  e.castBossTelegraph(boss);
  assert.equal(boss.bossAction?.kind,'cast_charge','释放范围大招预警时 BOSS 应进入蓄力腾空/施法姿态');
  const tg0=e.telegraphs[0];
  assert.ok(tg0);
  e.updateTelegraphs(tg0.duration+0.05);
  assert.equal(boss.bossAction?.kind,'leap_slam','范围大招引爆瞬间 BOSS 应转入重击砸地动作');

  // 3) Telegraph-coupled dash_windup -> dash_charge with trailing afterimages (step 1 line charge)
  e.telegraphs=[];
  e.bossAfterimages=[];
  boss.bossAction=undefined;
  boss.bossSkillStep=1;
  e.castBossTelegraph(boss);
  assert.equal(boss.bossAction?.kind,'dash_windup','冲锋预警阶段 BOSS 应进入压低俯冲前倾蓄力姿态');
  const chargeTg=e.telegraphs.find(t=>t.chargeToEnd);
  assert.ok(chargeTg);
  e.updateTelegraphs(chargeTg.duration+0.05);
  assert.equal(boss.bossAction?.kind,'dash_charge','冲锋引爆后应进入高速突进态');
  assert.ok(boss.bossAction?.startX!==undefined && boss.bossAction?.targetX!==undefined,'突进态应记录起止点用于平滑视觉滑行');
  assert.ok(e.bossAfterimages.length>=5,'冲锋突进应生成至少 5 枚动态残影');

  // 4) Rage transition -> rage_roar
  e.hero.invincibleUntil=e.now()+10000;
  boss.enraged=false;
  boss.hp=Math.round(boss.maxHp*0.42);
  e.applyDamageToMonster(boss,Math.round(boss.maxHp*0.08),false);
  assert.equal(boss.enraged,true,'血量跌破 40% 应触发二阶段狂暴');
  assert.equal(boss.bossAction?.kind,'rage_roar','触发狂暴应播放仰天咆哮动作');

  // 5) Stagger break clears active bossAction and enters slumped broken posture
  boss.ward=0;
  boss.stagger=boss.maxStagger-5;
  e.applyDamageToMonster(boss,200,true);
  assert.ok((boss.brokenUntil??0)>e.now(),'打满韧性应进入破防虚弱');
  assert.equal(boss.bossAction,undefined,'破防应立即打断并清空当前 BOSS 动作态');

  // 6) Renderer renders all Boss physical states & afterimages with zero shadowBlur/ctx.filter
  let usedBlur=false, usedFilter=false;
  const strictCtx=new Proxy({},{
    get:(_,prop)=>prop==='measureText'?()=>({width:60}):()=>({addColorStop(){},width:60}),
    set:(_,prop,val)=>{
      if(prop==='shadowBlur'&&Number(val)>0) usedBlur=true;
      if(prop==='filter'&&val&&val!=='none') usedFilter=true;
      return true;
    },
  });
  const renderer=new MoyuRenderer();
  const states=[
    {kind:'melee_windup',elapsed:0.12,duration:0.22,angle:0},
    {kind:'melee_strike',elapsed:0.1,duration:0.34,angle:0},
    {kind:'dash_windup',elapsed:0.5,duration:1.1,angle:0.2},
    {kind:'dash_charge',elapsed:0.08,duration:0.28,angle:0.2,startX:boss.x-180,startY:boss.y,targetX:boss.x,targetY:boss.y},
    {kind:'cast_charge',elapsed:0.6,duration:1.4,angle:0,style:'slam'},
    {kind:'leap_slam',elapsed:0.15,duration:0.42,angle:0,style:'slam'},
    {kind:'cast_release',elapsed:0.15,duration:0.4,angle:0,style:'beam'},
    {kind:'rage_roar',elapsed:0.25,duration:0.72,angle:0},
  ];
  for(const actState of states){
    boss.brokenUntil=0;
    boss.bossAction=actState;
    renderer.render(strictCtx,e,1280,720,1);
  }
  boss.bossAction=undefined;
  boss.brokenUntil=e.now()+4000;
  renderer.render(strictCtx,e,1280,720,1);
  assert.equal(usedBlur,false,'BOSS 多阶段动作与残影渲染不得使用 shadowBlur');
  assert.equal(usedFilter,false,'BOSS 多阶段动作与残影渲染不得使用 ctx.filter');
});

test('六大职业各自独享独立存档记录、旧3槽死灵存档无损迁移及类Driver.js引导步骤完备',async()=>{
  // 1) All 6 classes persist independently into their own slots (0..5) without overwriting one another
  const roster=[
    ['warrior','亚特战神'],
    ['mage','星陨法神'],
    ['vampire','猩红血皇'],
    ['archer','苍穹箭神'],
    ['gunner','暗夜枪神'],
    ['necromancer','冥渊死神'],
  ];
  roster.forEach(([cid,name],idx)=>{
    const g=new Game(cid,name);
    g.hero.level=10+idx*5;
    g.recalcHeroStats();
    assert.equal(g.slotIndex,idx,`职业 ${cid} 应自动分配至专属槽位 ${idx}`);
    assert.ok(g.saveGame());
  });
  const allSlots=Game.getSaveSlots();
  assert.equal(allSlots.length,6,'应提供 6 个独立职业存档位');
  roster.forEach(([cid,name],idx)=>{
    assert.equal(allSlots[idx]?.classId,cid);
    assert.equal(allSlots[idx]?.name,name);
    assert.equal(allSlots[idx]?.level,10+idx*5);
    assert.equal(Game.hasClassSlot(cid),true);
  });

  // Deleting/restarting one class must NOT touch the other 5 classes
  assert.ok(Game.deleteClassSlot('vampire'));
  assert.equal(Game.loadClassSlot('vampire'),null);
  assert.equal(Game.loadClassSlot('necromancer')?.hero.name,'冥渊死神');
  assert.equal(Game.loadClassSlot('warrior')?.hero.name,'亚特战神');

  // 2) Lossless migration from legacy 3-slot layout (e.g. necromancer sitting in old slot_2)
  Game.clearSave();
  const wSave=new Game('warrior','旧战士'); wSave.hero.level=35; wSave.recalcHeroStats();
  const mSave=new Game('mage','旧法师'); mSave.hero.level=12; mSave.recalcHeroStats();
  const nSave=new Game('necromancer','旧死灵'); nSave.hero.level=30; nSave.recalcHeroStats();
  localStorage.setItem('moyu_chronicles_slot_0',wSave.exportSaveJson());
  localStorage.setItem('moyu_chronicles_slot_1',mSave.exportSaveJson());
  localStorage.setItem('moyu_chronicles_slot_2',nSave.exportSaveJson()); // legacy slot 2 held necromancer!

  const migrated=Game.getSaveSlots();
  assert.equal(migrated[0]?.classId,'warrior');
  assert.equal(migrated[0]?.name,'旧战士');
  assert.equal(migrated[1]?.classId,'mage');
  assert.equal(migrated[1]?.name,'旧法师');
  assert.equal(migrated[2],null,'旧槽位 2 迁出后应腾空给血族');
  assert.equal(migrated[5]?.classId,'necromancer','死灵师应自动无损迁移至专属槽位 5');
  assert.equal(migrated[5]?.name,'旧死灵');
  assert.equal(migrated[5]?.level,30);

  // Subsequent reads should fast-path with zero extra writes
  const writesBeforeRead=writes;
  Game.getSaveSlots();
  assert.equal(writes,writesBeforeRead,'迁移完成后再次读取存档列表不应产生多余写入');

  // 3) Driver.js-style spotlight tour step structure covers desktop & mobile cleanly
  const { buildTourSteps } = await vite.ssrLoadModule('/src/components/SpotlightTour.tsx');
  const desktopSteps=buildTourSteps(false,true);
  const mobileSteps=buildTourSteps(true,true);
  assert.equal(desktopSteps.length,8,'桌面端应具备 8 步完整功能引导');
  assert.equal(mobileSteps.length,8,'移动端应具备 8 步完整功能引导');
  assert.ok(desktopSteps.some(s=>s.hudHint==='expand-left'),'应包含自动展开左侧幻兽/任务面板的引导步骤');
  assert.ok(desktopSteps.some(s=>s.hudHint==='open-menu'),'应包含自动打开核心功能总控菜单的引导步骤');
  assert.ok(mobileSteps.some(s=>s.fallbackNote),'移动端安全区隐藏技能轮盘时应具备友好说明');
});

test('10项深度优化回归：飘字防叠、极限闪避反击、四大套装羁绊、诅咒祭坛/流浪神匠及新Boss/地砖',async()=>{
  const { MONSTER_TEMPLATES } = await vite.ssrLoadModule('/src/game/data.ts');
  const { sound } = await vite.ssrLoadModule('/src/game/audio.ts');
  const { getActiveEquipmentSets } = await vite.ssrLoadModule('/src/game/equipment/sets.ts');

  // 1) Late-game unique Boss shapes & dedicated seamless floor tiles (#4, #6)
  assert.equal(MONSTER_TEMPLATES.boss_lucifer.shape,'boss_lucifer','路西法应使用专属炽天使建模而非蜘蛛');
  assert.equal(MONSTER_TEMPLATES.boss_dracula.shape,'boss_dracula','德古拉应使用专属血皇建模');
  assert.equal(MONSTER_TEMPLATES.boss_frostqueen.shape,'boss_frostqueen','极寒女王应使用专属冰皇建模');
  assert.equal(MAPS.volcano.tileAsset,'./assets/tile_volcano.webp');
  assert.equal(MAPS.citadel.tileAsset,'./assets/tile_citadel.webp');
  assert.equal(MAPS.sanctum.tileAsset,'./assets/tile_sanctum.webp');
  assert.equal(MAPS.throne.tileAsset,'./assets/tile_throne.webp');

  // 2) Dedicated Boss physical SFX & Perfect Dodge SFX execute cleanly headless (#3)
  sound.playBossHeavySlash();
  sound.playBossDashWhoosh();
  sound.playBossLeapSlam();
  sound.playBossRageRoar();
  sound.playPerfectDodge();

  // 3) Floating text fans left/right, anti-stacks, and coalesces rapid multi-hits on the same target (#1)
  const e=new Game('warrior','全优化测试');
  e.enterMap('gobi');
  e.addFloatingText(500,500,'暴击 999!','#fde047',18,true);
  e.addFloatingText(500,500,'暴击 888!','#fde047',18,true);
  assert.equal(e.floatingTexts.length,2);
  assert.ok(e.floatingTexts[0].vx!==0 && e.floatingTexts[1].vx!==0,'战斗暴击飘字应具备左右抛物线散射初速度');
  assert.notEqual(Math.sign(e.floatingTexts[0].vx),Math.sign(e.floatingTexts[1].vx),'相邻暴击飘字应左右交替分流防遮挡');
  e.floatingTexts=[];
  const rapidMob=e.monsters.find(m=>!m.isBoss);
  assert.ok(rapidMob);
  rapidMob.hp=rapidMob.maxHp=999999;
  // Option C: Ordinary non-crit hits do not clutter the screen
  e.applyDamageToMonster(rapidMob,300,false,false,false);
  e.applyDamageToMonster(rapidMob,200,false,false,true);
  assert.equal(e.floatingTexts.length,0,'普通非暴击/幻兽普攻不飘白字刷屏');
  // Rapid crits within 0.24s coalesce cleanly
  for(let k=0;k<6;k++) e.applyDamageToMonster(rapidMob,500,true);
  assert.equal(e.floatingTexts.length,1,'同目标 0.24s 内高频连击应合并为 1 条紧凑跳字不挡视线');
  assert.ok(!e.floatingTexts[0].text.includes('暴击'),'紧凑暴击数字不应带冗长「暴击 」前缀');
  assert.equal(e.floatingTexts[0].amount,3000,'合并后的跳字应准确累加 6 次连击总伤');
  // Spaced-out crits on the SAME monster never exceed 3 concurrent floating texts
  for(let k=0;k<5;k++){
    for(const f of e.floatingTexts) f.life=Math.max(0.15,f.maxLife-0.3);
    e.applyDamageToMonster(rapidMob,600+k*10,true);
  }
  const perMobCount=e.floatingTexts.filter(f=>f.targetKey===rapidMob.id).length;
  assert.equal(perMobCount,3,'单个怪物头顶同时最多保留 3 条飘字');

  // 3b) Boss death rallies all remaining stage minions across the map (ignoring leash) to attack the hero
  const rallyGame=new Game('warrior','反扑测试');
  rallyGame.enterMap('swamp');
  const stageBoss=rallyGame.monsters.find(m=>m.isBoss);
  assert.ok(stageBoss);
  const farMinion=rallyGame.monsters.find(m=>!m.isBoss&&!m.isTreasureGoblin&&Math.hypot(m.x-stageBoss.x,m.y-stageBoss.y)>750);
  const nearGuard=rallyGame.monsters.find(m=>!m.isBoss&&!m.isTreasureGoblin&&Math.hypot(m.x-stageBoss.x,m.y-stageBoss.y)<=360);
  assert.ok(farMinion && nearGuard,'毒沼地图应同时存在 Boss 附近护卫与远处小怪');
  rallyGame.hero.x=stageBoss.x+90;rallyGame.hero.y=stageBoss.y;
  nearGuard.aiState='idle';
  rallyGame.applyDamageToMonster(stageBoss,100,false);
  assert.equal(nearGuard.aiState,'chase','Boss 遇袭时贴身护卫小兵应立即援护追击');
  const startDist=Math.hypot(farMinion.x-rallyGame.hero.x,farMinion.y-rallyGame.hero.y);
  rallyGame.applyDamageToMonster(stageBoss,stageBoss.maxHp*2,true);
  assert.equal(farMinion.rallyHunt,true,'关卡 Boss 阵亡后，剩余小兵应立刻进入全图反扑状态');
  assert.equal(farMinion.aiState,'chase');
  for(let step=0;step<25;step++) rallyGame.updateMonsters(0.1,rallyGame.now()+step*100);
  const afterDist=Math.hypot(farMinion.x-rallyGame.hero.x,farMinion.y-rallyGame.hero.y);
  assert.equal(farMinion.leashReturning,false,'反扑小兵不应触发 680px 拉脱回位');
  assert.ok(afterDist<startDist-180,`Boss 死后远处小兵应持续加速迎上来进攻 (start=${Math.round(startDist)}, after=${Math.round(afterDist)})`);

  // 4) Perfect Dodge counter-window (#7): CD refund + +18% XP + guaranteed Crit + 2x Boss stagger!
  const boss=e.monsters.find(m=>m.isBoss);
  assert.ok(boss);
  boss.x=1000;boss.y=700;
  e.hero.x=1000;e.hero.y=700;
  e.hero.facing=0;
  e.hero.xpEnergy=20;
  e.hero.dashCdUntil=0;
  e.hero.skillCds['w_whirl']=e.now()+5000;
  e.telegraphs=[{
    id:777,kind:'circle',x:1000,y:700,angle:0,radius:110,elapsed:0.9,duration:1.2,
    damage:500,attackerBp:boss.battlePower,bossId:boss.id,label:'测试红圈',color:'#ef4444'
  }];
  assert.ok(e.performDash(),'应成功向安全区闪避');
  assert.ok(e.perfectDodgeUntil>e.now(),'躲出红圈应激活极限闪避破绽反击窗口');
  assert.equal(e.hero.xpEnergy,38,'极限闪避应奖励 +18% XP 怒气');
  assert.ok(e.hero.skillCds['w_whirl']<=e.now()+3600,'极限闪避应缩减非XP技能冷却 1.5s');
  assert.ok(e.getActiveBuffs().some(b=>b.id==='perfect_dodge'),'HUD Buff 栏应展示破绽反击');
  assert.equal(e.calcHeroDamage(1,boss).isCrit,true,'破绽反击窗口内攻击应 100% 必定暴击');
  boss.stagger=0;
  e.applyDamageToMonster(boss,100,true);
  const staggerDuringCounter=boss.stagger;
  e.perfectDodgeUntil=0;
  boss.stagger=0;
  e.applyDamageToMonster(boss,100,true);
  assert.ok(staggerDuringCounter>boss.stagger*1.7,'破绽反击期间对 BOSS 破韧效率应翻倍');

  // 5) Thematic Equipment Sets (2/4/6pc) stats, combat procs, save & tamper rejection (#8)
  const slots=['weapon','armor','helmet','necklace','bracelet','boots'];
  const baseAtkBefore=e.hero.totalPatk;
  slots.forEach(s=>{ e.hero.equipment[s].setId='inferno'; });
  e.recalcHeroStats();
  const infSets=getActiveEquipmentSets(e.hero.equipment);
  assert.equal(infSets.auraSet?.id,'inferno','穿戴 6 件炼狱炎魔应激活 6 件套光环');
  assert.ok(e.hero.totalPatk>baseAtkBefore,'炼狱炎魔 2 件套应提升全攻击力');
  assert.ok(e.getActiveBuffs().some(b=>b.id==='set_inferno'),'HUD Buff 栏应展示已激活套装');

  // Frost Dragon 4pc triggers shield on dash
  slots.forEach(s=>{ e.hero.equipment[s].setId='frost_dragon'; });
  e.recalcHeroStats();
  e.heroWard=0;
  e.hero.dashCdUntil=0;
  e.telegraphs=[];
  assert.ok(e.performDash());
  assert.ok(e.heroWard>0,'霜龙圣咏 4 件套闪避时应触发霜晶护盾');

  // Save/parse persistence & tamper rejection for setId
  e.saveGame();
  const loaded=restore();
  assert.equal(loaded.hero.equipment.weapon.setId,'frost_dragon');
  const badSet=JSON.parse(e.exportSaveJson());
  badSet.hero.equipment.weapon.setId='invalid_set';
  assert.equal(parseSave(JSON.stringify(badSet)),null,'非法套装 ID 存档必须被拒绝');

  // 6) Dynamic Field Encounters: Wandering Smith & Cursed Altar (#9)
  const smithItem={id:'test_smith',kind:'wandering_smith',x:900,y:650,name:'神秘流浪神匠',used:false};
  const prevSoul=Math.min(...Object.values(e.hero.equipment).map(q=>q.soulLevel));
  assert.ok(e.activateInteractable(smithItem));
  assert.ok(Object.values(e.hero.equipment).some(q=>q.soulLevel>prevSoul),'流浪神匠应免费强化最低魔魂装备 +1');

  const soulBefore=e.getItemCount('soul_stone');
  const xoBefore=e.getItemCount('egg_spirit_xo');
  const gearBefore=e.journal.gear.length;
  const altarItem={id:'test_altar',kind:'cursed_altar',x:960,y:650,name:'诅咒灵魂祭坛',used:false};
  assert.ok(e.activateInteractable(altarItem));
  assert.equal(e.cursedAmbush?.remaining,3,'诅咒祭坛应刷出 3 名限时诅咒精英');
  const cursedMobs=e.monsters.filter(m=>m.cursedWave);
  assert.equal(cursedMobs.length,3);
  cursedMobs.forEach(cm=>e.applyDamageToMonster(cm,1e8,true));
  assert.equal(e.cursedAmbush,null,'清空 3 名诅咒精英后试炼应完成结算');
  assert.equal(e.getItemCount('soul_stone'),soulBefore+2,'诅咒试炼应奖励灵魂晶石 ×2');
  assert.equal(e.getItemCount('egg_spirit_xo'),xoBefore+1,'诅咒试炼应奖励极品XO幻兽蛋 ×1');
  assert.ok(e.journal.gear.length>gearBefore,'诅咒试炼应奖励精品主题套装装备');

  // 7) Renderer handles new Bosses, attacking Pets, 6pc Aura, Cursed Altar & Smith with zero shadowBlur/filter
  let usedBlur=false, usedFilter=false;
  const strictCtx=new Proxy({},{
    get:(_,prop)=>prop==='measureText'?()=>({width:60}):()=>({addColorStop(){},width:60}),
    set:(_,prop,val)=>{
      if(prop==='shadowBlur'&&Number(val)>0) usedBlur=true;
      if(prop==='filter'&&val&&val!=='none') usedFilter=true;
      return true;
    },
  });
  const renderer=new MoyuRenderer();
  if(e.eudemons[0]){ e.eudemons[0].state='deployed'; e.eudemons[0].attackCd=0.82; }
  e.worldInteractables=[
    {id:'r1',kind:'cursed_altar',x:e.hero.x+90,y:e.hero.y,name:'诅咒祭坛',used:false},
    {id:'r2',kind:'wandering_smith',x:e.hero.x-90,y:e.hero.y,name:'流浪神匠',used:false},
  ];
  for(const shape of ['boss_lucifer','boss_dracula','boss_frostqueen']){
    boss.shape=shape;
    renderer.render(strictCtx,e,1280,720,1);
  }
  assert.equal(usedBlur,false,'新 Boss/幻兽攻击帧/奇遇与套装光环渲染不得使用 shadowBlur');
  assert.equal(usedFilter,false,'新 Boss/幻兽攻击帧/奇遇与套装光环渲染不得使用 ctx.filter');
});

test('关卡 BOSS 挑战度强化：阶梯韧性、未破防霸体减伤、单次防秒杀与 50% 锁血狂暴血盾',()=>{
  const e=new Game('warrior','首领难度测试');
  // 1) Tier-scaled Boss tenacity: good/superior=100, elite=140, mythic=180
  e.enterMap('treeheart');
  const pumpkin=e.monsters.find(m=>m.templateId==='boss_pumpkin');
  assert.equal(pumpkin.maxStagger,100);

  e.enterMap('gobi');
  const barlog=e.monsters.find(m=>m.templateId==='boss_barlog');
  assert.equal(barlog.maxStagger,140,'精品级首领韧性条应提升至 140');
  assert.ok(barlog.specialCd<=2.0,'首领开战 2 秒内即应准备首个招牌大招');

  // 2) Unbroken Super-Armor (-18% in calcHeroDamage) + Anti-One-Shot Cap (24% maxHp) + 50% Phase-2 Gate with Rage Ward
  barlog.brokenUntil=0;
  e.hero.totalPatk=2000;
  e.hero.battlePower=barlog.battlePower;
  const unbrokenSamples=Array.from({length:20},()=>e.calcHeroDamage(1.0,barlog,-10).damage);
  barlog.brokenUntil=e.now()+5000;
  const brokenSamples=Array.from({length:20},()=>e.calcHeroDamage(1.0,barlog,-10).damage);
  const avgUnbroken=unbrokenSamples.reduce((a,b)=>a+b,0)/unbrokenSamples.length;
  const avgBroken=brokenSamples.reduce((a,b)=>a+b,0)/brokenSamples.length;
  assert.ok(avgUnbroken<avgBroken*0.9,'未破防状态下 BOSS 应具备 18% 霸体减伤');
  barlog.brokenUntil=0;

  // Over-leveled hero single hit is capped at <=24% Boss maxHp in calcHeroDamage
  e.hero.totalPatk=500000;
  e.hero.battlePower=999;
  const burst=e.calcHeroDamage(5.0,barlog,1);
  assert.ok(burst.damage<=Math.round(barlog.maxHp*0.24),'实战单次爆发伤害不得超过 BOSS 最大生命的 24%');

  // Huge hit (70% maxHp) cannot skip 50% Phase-2 Rage straight to 0 HP!
  barlog.hp=Math.round(barlog.maxHp*0.62);
  barlog.enraged=false;
  barlog.ward=0;
  e.applyDamageToMonster(barlog,Math.round(barlog.maxHp*0.7),true,false);
  assert.equal(barlog.enraged,true,'跌破 50% 血量应强制触发二阶段狂暴');
  assert.ok(barlog.hp>=Math.round(barlog.maxHp*0.49),'单次非秒杀大招不得跳过 50% 狂暴阶段直接秒杀 BOSS');
  assert.ok((barlog.ward??0)>=Math.round(barlog.maxHp*0.11),'普通难度狂暴二阶段也应开启 12% 狂暴血盾');

  // 3) Mythic tier tenacity = 180
  e.enterMap('abyss');
  const emperor=e.monsters.find(m=>m.templateId==='boss_demon_emperor');
  assert.equal(emperor.maxStagger,180,'神话级首领韧性条应提升至 180');
});
