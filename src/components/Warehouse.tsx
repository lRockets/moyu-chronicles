import React, { useState } from 'react';
import type { MoyuGameEngine } from '../game/gameEngine';
import type { EquipmentItem } from '../game/types';
import { EQUIP_SLOT_LABELS, QUALITY_META, QUALITY_ORDER } from '../game/data';
import { gearScore, recyclable, recycle, salvageValue, swapGear } from '../game/equipment/drops';
import { supportsUniqueEffect, UNIQUE_EFFECTS } from '../game/equipment/uniques';
import { act } from '../game/quests/journal';
import { gothicConfirm, GothicSelect } from './GothicControls';

export function Warehouse({ e, show }: { e: MoyuGameEngine; show: (text: string) => void }) {
  const [overflow, toggle] = useState(false),
    [inherit, change] = useState(false);
  const [limit, more] = useState(20);
  const [quality, filter] = useState(''),
    [level, min] = useState(''),
    [score, max] = useState('');
  const h = e.hero,
    gear = e.journal.gear,
    reserve = e.progress.reserve,
    pack = overflow ? reserve : gear;
  const visible = pack.filter(
    (q) =>
      (!quality || q.quality === quality) && q.level >= Number(level) && (!score || gearScore(q) <= Number(score))
  );
  const batch = visible.filter(recyclable);
  const value = batch.reduce((v, q) => v + salvageValue(q), 0);
  function commit(text: string) {
    e.recalcHeroStats();
    show(e.saveGame() ? text : '保存失败，请导出存档备份');
    e.emitUiSnapshot(true);
  }
  const lock = (item: EquipmentItem, title = '') => (
    <button
      className={item.locked ? 'chosen' : ''}
      onClick={() => {
        item.locked = !item.locked;
        commit(item.name + (item.locked ? ' 已锁定' : ' 已解锁'));
      }}
    >
      {title}
      {item.locked ? '解锁' : '锁定'}
    </button>
  );
  return (
    <>
      <h3>
        已穿戴 · 上品及以上 {e.build.set}/6 <button onClick={() => show(act(e, 'best'))}>一键穿戴最高评分</button>
      </h3>
      <div className="hb-grid" style={{ marginBottom: 8 }}>
        {([0, 1] as const).map((idx) => {
          const preset = e.journal.presets?.[idx];
          const label = preset?.name || (idx === 0 ? '方案一 · 清图速刷' : '方案二 · BOSS攻坚');
          return (
            <article key={idx} className="hb-stack">
              <div>
                <b>{label}</b>
                <p>{preset ? '已保存 6 部位装备与天赋，可一键无损切换' : '尚未保存当前配装'}</p>
              </div>
              <div className="hb-actions">
                <button onClick={() => show(e.saveLoadoutPreset(idx).message)}>保存当前</button>
                <button className={preset ? 'chosen' : ''} disabled={!preset} onClick={() => show(e.applyLoadoutPreset(idx).message)}>
                  一键换装
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="hb-actions">
        {Object.values(h.equipment).map((q) => (
          <span key={q.slot}>{lock(q, EQUIP_SLOT_LABELS[q.slot] + ' · ')}</span>
        ))}
      </div>
      <p>锁定后禁止替换、锻造和分解。仓库满时新装备保留在临时仓，可直接穿戴。</p>
      <h3>
        <span className="hb-actions">
          <button className={overflow ? '' : 'chosen'} onClick={() => toggle(false)}>
            装备仓库 {gear.length}/60
          </button>
          <button className={overflow ? 'chosen' : ''} onClick={() => toggle(true)}>
            临时仓 {reserve.length}
          </button>
        </span>
      </h3>
      <div className="hb-filters">
        <GothicSelect
          ariaLabel="品质"
          value={quality}
          options={[{ value: '', label: '全部品质' }, ...QUALITY_ORDER.map((q) => ({ value: q, label: QUALITY_META[q].label }))]}
          onChange={filter}
        />
        <input
          type="number"
          min="0"
          placeholder="最低等级"
          value={level}
          onChange={(ev) => min(ev.target.value)}
        />
        <input
          type="number"
          min="0"
          placeholder="最高评分"
          value={score}
          onChange={(ev) => max(ev.target.value)}
        />
      </div>
      <label className="hb-row">
        单件穿戴时互换强化与镶嵌
        <input type="checkbox" checked={inherit} onChange={(ev) => change(ev.target.checked)} />
      </label>
      <button
        disabled={!value}
        onClick={async () => {
          if (
            !(await gothicConfirm({
              title: '批量分解装备',
              message: '分解筛选结果中的 ' + batch.length + ' 件装备，获得 ' + value + ' 魔魂晶石？此操作不可撤销。',
              confirmText: '确认分解',
              danger: true,
            }))
          )
            return;
          const n = recycle(pack, batch);
          if (n) e.addItemToBag('magic_soul_stone', n);
          commit('分解完成 · 魔魂晶石 +' + n);
        }}
      >
        批量分解 {batch.length} 件 · +{value} 魔魂
      </button>
      <p>批量分解跳过精品及以上、锁定、强化和镶嵌装备。属性差值已计算共鸣与套装。</p>
      {!visible.length && <p>没有符合条件的装备</p>}
      {visible.slice(0, limit).map((item) => {
        const old = h.equipment[item.slot],
          idx = pack.indexOf(item);
        const next = e.previewGear(item, inherit);
        const diff = (k: 'battlePower' | 'totalPatk' | 'totalMatk' | 'totalPdef' | 'totalMdef' | 'maxHp') =>
          (next[k] >= h[k] ? '+' : '') + (next[k] - h[k]);
        return (
          <article className="hb-stack" key={idx}>
            <div>
              <b style={{ color: QUALITY_META[item.quality].color }}>
                {item.name} +{item.soulLevel}　Lv.{item.level} · {QUALITY_META[item.quality].label}
              </b>
              <p>
                {EQUIP_SLOT_LABELS[item.slot]} 评分 {gearScore(old)} → {gearScore(item)}　{item.affix?.label}　宝石{' '}
                {item.sockets}/3
              </p>
              {item.uniqueEffect && supportsUniqueEffect(item.quality) && UNIQUE_EFFECTS[item.uniqueEffect] && (
                <p style={{ color: UNIQUE_EFFECTS[item.uniqueEffect].color, fontWeight: 700 }}>
                  {UNIQUE_EFFECTS[item.uniqueEffect].badge} 唯一特效【{UNIQUE_EFFECTS[item.uniqueEffect].name}】：
                  {UNIQUE_EFFECTS[item.uniqueEffect].shortDesc}
                </p>
              )}
              <p>
                战力 {diff('battlePower')}　物攻 {diff('totalPatk')}　魔攻 {diff('totalMatk')}　物防{' '}
                {diff('totalPdef')}　魔防 {diff('totalMdef')}　生命 {diff('maxHp')}
              </p>
            </div>
            <div className="hb-actions">
              {lock(item)}
              {overflow && (
                <button
                  disabled={gear.length >= 60}
                  onClick={() => {
                    gear.push(...pack.splice(idx, 1));
                    commit('已转入仓库');
                  }}
                >
                  领取
                </button>
              )}
              <button
                disabled={item.locked || old.locked}
                onClick={() => {
                  if (swapGear(h.equipment, pack, idx, inherit)) commit('已穿戴 ' + item.name);
                }}
              >
                {inherit ? '继承穿戴' : '穿戴'}
              </button>
              <button
                disabled={item.locked}
                onClick={async () => {
                  if (
                    !item.locked &&
                    (await gothicConfirm({
                      title: '分解装备',
                      message: '确定分解「' + item.name + '」？该装备及镶嵌宝石将消失。',
                      confirmText: '确认分解',
                      danger: true,
                    }))
                  ) {
                    pack.splice(idx, 1);
                    e.addItemToBag('magic_soul_stone', salvageValue(item));
                    commit('装备已分解');
                  }
                }}
              >
                分解 +{salvageValue(item)} 魔魂
              </button>
            </div>
          </article>
        );
      })}
      {visible.length > limit && (
        <button onClick={() => more(limit + 20)}>继续查看 · 剩余 {visible.length - limit} 件</button>
      )}
    </>
  );
}
