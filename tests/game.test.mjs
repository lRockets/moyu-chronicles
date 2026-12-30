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

test('五关数量固定，关卡进度跨地图、重载保留，只有主动重开才能再次刷怪', () => {
  let e=fresh();
  for(const [map,total] of Object.entries({treeheart:18,swamp:15,gobi:17,icefield:15,abyss:15})) {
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
    e=restore();
    e.enterMap('cronus');
    e.enterMap(map);
    assert.equal(e.monsters.length,0);
    for(let i=0;i<1800;i++) e.update(.05,844,390);
    assert.equal(e.monsters.length,0);
    e.restartStage();
    assert.equal(e.monsters.length,total);
    assert.ok(e.monsters.some(m=>m.isBoss));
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

test('三职业真实接触掉血，合体总计最多分担35%，野外升级不回满，红药有冷却',()=>{
  for(const job of ['warrior','mage','vampire']) {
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
test('固定随机种子下三职业挂机会受伤、寻敌清关并停机，跨过旧刷新周期后仍无敌人',t=>{
  let seed=7, now=0;
  t.mock.method(Math,'random',()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296));
  t.mock.method(performance,'now',()=>now);
  t.mock.method(Date,'now',()=>1800000000000+now);
  for(const job of ['warrior','mage','vampire']){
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
