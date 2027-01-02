import { buildLabel } from '../updates';
import React, { useEffect, useState } from 'react';
import { BookOpen, Castle, Swords, Shield, Star, Feather, Compass, Map, Sliders, Archive, Scroll, Globe, Sparkles, X } from 'lucide-react';
import { EUDEMON_SPECIES, HERO_CLASSES, ITEM_CATALOG, QUALITY_META, QUALITY_ORDER } from '../game/data';
import type { MoyuGameEngine as Engine } from '../game/gameEngine';
import { act, activities, branches, dayId, defaults, eventId, events, gifts, hints, medals, points, ranges, routes, type Action, type Preferences } from '../game/quests/journal';
import { SkillLayout } from './SkillLayout';
import { talentNotes } from '../game/world/progression';
import type { StageRotation } from '../game/orientation';
import { backups } from '../game/save/backups';
import { parseSave } from '../game/save';
import { gothicConfirm, GothicSelect, GothicToast } from './GothicControls';

const AdventurePanels=React.lazy(()=>import('./AdventurePanels').then(m=>({default:m.AdventurePanels})));
const Warehouse=React.lazy(()=>import('./Warehouse').then(m=>({default:m.Warehouse})));
const Online = React.lazy(() => import('./Online').then(m => ({ default:m.Online })));
const pages = [
  ['今日冒险', BookOpen], ['装备仓库', Shield], ['幻兽图鉴', Feather], ['成就称号', Star],
  ['职业天赋', Swords], ['幻兽远征', Compass], ['世界事件', Map], ['联机大厅', Globe],
  ['战斗设置', Sliders], ['存档回溯', Archive], ['公告指南', Scroll],
  ['挑战赛季', Castle], ['技能转职', Star], ['幻兽培养', Feather], ['角色成长', Shield],
  ['幻化衣橱', Sparkles],
] as const;
export const tips = [
  '拖动左侧摇杆或使用 WASD 移动。点击地面可以自动绕开障碍。',
  '打开关卡前往树心城外，点击怪物攻击。按住技能拖动可指定方向。',
  '在幻兽军团选择合体，所有合体幻兽合计最多分担 35% 伤害。出征幻兽会主动攻击。',
  '在幻化祭坛选择同种副宠或 O 型副宠，提升星级。副宠会被消耗。',
  '打开冒险手册签到、分配天赋。仓库可穿戴战利品，空闲幻兽可以远征。',
];
const pct = (n: number) => Math.round(n * 100) + '%';
export function combatText(e: Engine) {
  const m = e.meter;
  return `DPS ${m.dps} · 伤害 ${m.damage} · 幻兽 ${pct(m.pets / (m.damage || 1))}`;
}
function duration(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s/60)} 分 ${s%60} 秒`;
}
interface Props {
  e: Engine;
  page: number;
  rotation: StageRotation;
  close: () => void;
  restore: (raw: string) => string | null;
  open: (kind: 'hatchery'|'evolution'|'forge'|'map') => void;
  onStartTour?: () => void;
}
export function Handbook({ e, page, close, restore, open, rotation, onStartTour }: Props) {
  const [tab, select] = useState(page);
  const [notice, show] = useState('');
  const [route, choose] = useState(0);
  const [history] = useState(() => backups(e.slotIndex));
  const j = e.journal, h = e.hero, cfg = j.settings, flags = hints(e);
  const d = j.daily, today = dayId(), event = eventId(), mission = j.mission;
  const checked = j.signDay === today;
  const next = j.signDay === today - 1 ? j.streak % 7 : 0;
  const dot = [flags.tasks || flags.ready, flags.gear, false, flags.badges,
    flags.talent, flags.mission];
  const run = (action: Action, i = 0, pet = '') => show(act(e, action, i, pet));
  const change = (patch: Partial<Preferences>) => {
    Object.assign(cfg, patch);
    e.emitUiSnapshot(true);
  };
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => show(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (tab !== 8) return;
    return () => { if (e.onUiUpdate) e.saveGame(); };
  }, [tab,e]);
  const range = (key: keyof Preferences, label: string, unit = '%', step = 1) => {
    const [min,max] = ranges[key]!;
    return <label key={key}>{label} <b>{cfg[key]}{unit}</b>
      <input type="range" min={min} max={max} step={step} value={Number(cfg[key])} onChange={ev => change({[key]:Number(ev.target.value)})}/>
    </label>;
  };
  const toggle = (key: keyof Preferences, label: string) => <label className="hb-row">
    <span>{label}</span><input type="checkbox" checked={!!cfg[key]} onChange={ev => change({[key]:ev.target.checked})}/>
  </label>;
  return <div className="hb-mask" onClick={close}>
    <section role="dialog" aria-label="冒险手册" className="gothic-panel hb" onClick={ev=>ev.stopPropagation()}>
      <header className="gothic-header">
        <h2><BookOpen size={18}/> 冒险手册</h2>
        <span>金币 {h.gold.toLocaleString()}　◈ {h.magicStones}</span>
        <button onClick={() => { run('home'); close(); }}><Castle size={14}/> 回城</button>
        <button aria-label="关闭手册" onClick={close}><X size={16}/></button>
      </header>
      <nav className="gothic-scroll">{pages.map(([label,Icon],i) =>
        <button key={label} className={i===tab?'chosen':''} onClick={()=>{select(i);show('');}}>
          <Icon size={15}/>{label}{dot[i] && <i className="hb-dot"/>}
        </button>)}</nav>
      <GothicToast text={notice} onDismiss={() => show('')} top={58} />
      <main className="gothic-scroll" key={tab}>
        <React.Suspense fallback={<p>正在加载手册…</p>}>
        {tab===0 && <>
          <div className="hb-actions">{pages.slice(11).map(([name,Icon],i)=>
            <button key={name} onClick={()=>select(i+11)}><Icon size={14}/>{name}</button>)}</div>
          <h3>七日签到 <small>连续签到，断签后从第一天重新开始</small></h3>
          <div className="hb-week">{gifts.map((id,i) => {
            const done = checked ? i < j.streak : i < next;
            return <button key={id} className={!checked && i===next?'chosen':''} disabled={checked || i!==next} onClick={()=>run('sign')}>
              {done?'✓ 已领':!checked && i===next?'签到':'第 '+(i+1)+' 天'}
              <strong>{ITEM_CATALOG[id].icon}</strong>{ITEM_CATALOG[id].name}
            </button>;
          })}</div>
          <h3>每日悬赏 <small>本地零点刷新 · 活跃度 {d.claimed.length * 25}/100</small></h3>
          <progress value={d.claimed.length} max={4}/>
          {activities.map(([key,name,total],i) => {
            const n = Math.max(0,h[key]-d.start[i]);
            return <article key={key}><div><b>{name}</b>　{Math.min(total,n)}/{total}<p>魔石 ×30 · 活跃度 +25</p></div>
              {!d.claimed.includes(i) && n >= total ? <button className="chosen" onClick={()=>run('task',i)}>领取</button> :
              <button disabled={d.claimed.includes(i)} onClick={()=>open(i===1?'hatchery':i===2?'evolution':'map')}>{d.claimed.includes(i)?'已领取':'前往'}</button>}</article>;
          })}
          <article>满活跃宝箱 · XO 幻兽蛋<button disabled={d.chest||d.claimed.length!==4} onClick={()=>run('chest')}>{d.chest?'已开启':'开宝箱'}</button></article>
          <div className="hb-actions">
            <button onClick={()=>open('hatchery')}>孵化所 {flags.ready && <i className="hb-dot"/>}</button>
            <button onClick={()=>open('forge')}>锻造炉 {flags.forge && <i className="hb-dot"/>}</button>
            <button onClick={()=>select(7)}>联机大厅</button>
          </div>
        </>}
        {tab===1 && <>
          <Warehouse e={e} show={show}/>
          <button onClick={()=>open('forge')}>查看背包与锻造</button>
        </>}
        {tab===2 && <>
          <h3>幻兽图鉴　{j.known.length}/{Object.keys(EUDEMON_SPECIES).length} <small>永久战力 +{j.known.length*2}</small></h3>
          <p>每发现一种幻兽，永久增加 2 点战力。作为副宠消耗后依然保留记录。</p>
          <div className="hb-grid">{Object.values(EUDEMON_SPECIES).map(p => {
            const found = j.known.includes(p.id);
            return <article key={p.id}><img alt="" className={found?'':'silhouette'} src={p.portrait}/>
              <div><b>{found?p.name:'未解锁'}</b><p>{found?p.skillName:`孵化${p.name}蛋解锁`}</p></div>
            </article>;
          })}</div>
          <button onClick={()=>open('hatchery')}>前往孵化所</button>
        </>}
        {tab===3 && <>
          <h3>荣誉之路 <small>称号显示在角色头顶</small></h3>
          {medals.map(([key,n,name],i) => <article key={key}>
            <div><b>{name}</b>　{['首杀世界 BOSS','最高连击','战斗力','魔塔通关','击杀总数','孵化总数'][i]} {Math.min(n,h[key])}/{n}<p>奖励 80 魔石与专属称号</p></div>
            {j.titles.includes(i)?<button onClick={()=>run('title',i)}>{j.title===i?'卸下':'佩戴'}</button>:
            <button disabled={h[key]<n} onClick={()=>run('medal',i)}>领取</button>}
          </article>)}
        </>}
        {tab===4 && <>
          <h3>{HERO_CLASSES[h.classId].name} · 天赋树 <small>剩余 {points(h)-j.talents.reduce((a,b)=>a+b)} 点</small></h3>
          <p>初始 3 点，10 级后每升 3 级获得 1 点，最多 15 点。分支满级解锁额外效果。</p>
          {branches[h.classId].map((branch,i) => <article key={branch}>
            <div><b>{branch}　{j.talents[i]}/5</b><p>{['每级攻击 +4% · 满级暴击 +8%','每级生命 +6% · 满级吸血 +4%','每级移速 +3%、冷却 -4% · 满级额外冷却 -5%'][i]} · {talentNotes[h.classId][i]}</p>
            <progress value={j.talents[i]} max={5}/></div>
            <button disabled={j.talents[i]>=5 || j.talents.reduce((a,b)=>a+b)>=points(h)} onClick={()=>run('talent',i)}>投入 1 点</button>
          </article>)}
          <button onClick={()=>run('reset')}>免费重置</button>
        </>}
        {tab===5 && <>
          <h3>离线远征 <small>每 10 星额外获得一份物品</small></h3>
          {mission ? <article><div><b>{e.eudemons.find(p=>p.id===mission.pet)?.name} · {routes[mission.route].name}</b>
            <p>剩余 {duration(mission.ready-Date.now())}</p></div>
            <button disabled={mission.ready>Date.now()} onClick={()=>run('return')}>领取并归队</button></article> :
          <>
            {routes.map((r,i)=><article key={r.name}><div><b>{r.name} · {r.minutes} 分钟</b><p>金币 ×{r.gold} · {ITEM_CATALOG[r.item].name}</p></div>
            <button className={route===i?'chosen':''} onClick={()=>choose(i)}>{route===i?'已选':'选择'}</button></article>)}
            <h3>派遣休息中的幻兽</h3>
            <p>远征中无法出征、骑乘或幻化。没有可选幻兽时请先召回或孵化。</p>
            {e.eudemons.filter(p=>p.state==='rest'&&!p.isDead&&p.id!==h.mountedPetId).map(p=>
              <article key={p.id}>{p.name}　{p.stars}★<button onClick={()=>run('send',route,p.id)}>派遣</button></article>)}
          </>}
        </>}
        {tab===6 && <>
          <h3>世界事件 <small>每 10 分钟轮换</small></h3>
          {[0,1,2].map(offset=>{
            const i=(event+offset)%3;
            return <article key={i}><div><b>{events[i]}</b>　{offset?'距开始':'剩余'} {duration((event+(offset||1))*600000-Date.now())}
              <p>{['传送至树心城外，迎击四名精英，每轮、每局各限一次。','野外和魔塔的物品掉落表与装备掉率翻倍。','每轮限购一枚 XO 幻兽蛋，售价 1,200 金币。'][i]}</p></div>
              {!offset && (i===1 ? <button onClick={()=>open('map')}>前往</button> :
                <button disabled={event===(i===0?j.invasion:j.merchant)} onClick={()=>{run(i===0?'invade':'buy');if(i===0 && j.invasion===event)close();}}>{i===0?'迎战':'购买'}</button>)}
            </article>;
          })}
        </>}
        {tab===7 && <React.Suspense fallback={<p>正在加载联机大厅…</p>}><Online engine={e} restore={restore} show={show}/></React.Suspense>}
        {tab===8 && <>
          <h3>自动战斗</h3>
          <div className="hb-field hb-row">
            <span className="hb-field-label">挂机策略</span>
            <GothicSelect
              ariaLabel="挂机策略"
              value={cfg.strategy}
              options={['优先地精', '优先首领', '优先清小怪', '保命 · 红药阈值至少 72%'].map((label, i) => ({ value: i, label }))}
              onChange={(strategy) => change({ strategy })}
            />
          </div>
          <p>关卡清空后停止挂机；身边有怪时会自动攻击。脱战 6 秒后每秒自动回复 2% 生命，野外升级保留生命比例，吸血每秒最多恢复 1.5% 生命。红药回复 25%，冷却 6 秒，可在商城用金币购买。</p>
          <div className="hb-grid">
            {range('hp','生命药水阈值')}{range('mp','魔力药水阈值')}{range('radius','搜敌范围',' px',50)}
            <div className="hb-field">
              <span className="hb-field-label">技能优先级</span>
              <GothicSelect
                ariaLabel="技能优先级"
                value={cfg.order}
                options={['321', '312', '231', '213', '132', '123'].map((order) => ({
                  value: order,
                  label: order.split('').map((k) => HERO_CLASSES[h.classId].skills[Number(k) - 1].shortName).join(' → '),
                }))}
                onChange={(order) => change({ order })}
              />
            </div>
            <div className="hb-field">
              <span className="hb-field-label">自动拾取最低品质</span>
              <GothicSelect
                ariaLabel="自动拾取最低品质"
                value={cfg.minQuality}
                options={QUALITY_ORDER.map((q, i) => ({ value: i, label: QUALITY_META[q].label }))}
                onChange={(minQuality) => change({ minQuality })}
              />
            </div>
            {toggle('hideLow','隐藏低品质掉落')}
          </div>
          <p>BOSS 和地精战利品、金币和魔石始终拾取。低于阈值的物品保留 3 分钟，可手动拾取。</p>
          <h3>画面与界面</h3>
          <div className="hb-grid">
            <div className="hb-field">
              <span className="hb-field-label">画质</span>
              <GothicSelect
                ariaLabel="画质"
                value={cfg.quality}
                options={['低 · 省电', '中 · 均衡', '高 · 精细'].map((label, i) => ({ value: i, label }))}
                onChange={(quality) => change({ quality })}
              />
            </div>
            <div className="hb-field">
              <span className="hb-field-label">帧率上限</span>
              <GothicSelect
                ariaLabel="帧率上限"
                value={cfg.fps}
                options={[{ value: 30, label: '30 FPS' }, { value: 60, label: '60 FPS' }]}
                onChange={(fps) => change({ fps })}
              />
            </div>
            {range('effects','粒子密度')}{toggle('pause','打开面板时暂停单机战斗')}
            {toggle('stats','显示实时伤害')}{toggle('monitor','性能监控')}
            {h.classId==='warrior' && toggle('warrior3d','战士 3D 骨骼模型（实验性）')}
            {toggle('simple','精简界面')}{toggle('numbers','战斗飘字')}{toggle('shake','屏幕震动')}
            {toggle('adaptive','自适应分辨率')}{toggle('economy','省电模式 · 30 帧和标准分辨率')}
          </div>
          <h3>手机操作布局</h3>
          <div className="hb-grid">{range('scale','技能大小')}{range('opacity','按键不透明度')}
            {range('insetX','技能左移',' px')}{range('insetY','技能上移',' px')}{range('stickX','摇杆右移',' px')}{range('stickY','摇杆上移',' px')}
          </div>
          <SkillLayout e={e} rotation={rotation}/>
          <button onClick={()=>{e.progress.positions=[];change(defaults)}}>恢复默认设置</button>
        </>}
        {tab===9 && <>
          <h3>槽位 {e.slotIndex+1} · 本机历史</h3>
          <p>保留最近三次有效存档。回溯将替换本槽位进度，删除槽位时一并清除。</p>
          {!history.length && <p>尚未生成备份，下一次保存后可查看。</p>}
          {history.map((raw,i)=>{const s=parseSave(raw)!; return <article key={i}><div><b>{s.hero.name}　Lv.{s.hero.level}</b> · 战力 {s.hero.battlePower}
            <p>{s.savedAt?new Date(s.savedAt).toLocaleString():'早期存档'}　金币 {s.hero.gold}</p></div>
            <button onClick={async ()=>{if(await gothicConfirm({title:'回溯本地存档',message:'确认使用此备份替换当前槽位进度？',confirmText:'确认回溯',danger:true}))show(restore(raw)??'已恢复');}}>回溯</button>
          </article>;})}
        </>}
        {tab===10 && <>
          <h3>亚特编年史 · {buildLabel}</h3>
          {onStartTour && (
            <div style={{ marginBottom: 10 }}>
              <button
                type="button"
                className="gothic-btn gothic-btn-gold"
                onClick={() => { close(); onStartTour(); }}
              >
                🎓 重新开启新手功能引导（聚光灯演示）
              </button>
            </div>
          )}
          <p>野外关卡有固定数量的怪物。消灭全部敌人后停止挂机，并自动拾取符合筛选条件的掉落。切图和读档保留击败记录，重新挑战可重置本关。宝藏地精是额外奇遇，每局最多一次。</p>
          <p>新增每日悬赏、精英入侵、随机装备和远征。联机大厅提供跨区战斗，单机存档可手动上传与下载。</p>
          {tips.map((tip,i)=><article key={i}><b>0{i+1}</b><div>{tip}</div></article>)}
          <p>J 手册　P 幻兽　B 背包　M 地图　Z 挂机　F 拾取　Esc 返回或退出</p>
        </>}
        {tab>=11&&<AdventurePanels e={e} tab={tab} close={close} show={show}/>}
        </React.Suspense>
      </main>
    </section>
  </div>;
}
