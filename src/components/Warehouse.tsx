import React, { useState } from 'react';
import type { MoyuGameEngine } from '../game/gameEngine';
import type { EquipmentItem } from '../game/types';
import { EQUIP_SLOT_LABELS, QUALITY_META, QUALITY_ORDER } from '../game/data';
import { gearScore, recyclable, recycle, salvageValue, swapGear } from '../game/equipment/drops';
import { act } from '../game/quests/journal';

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
        <select aria-label="品质" value={quality} onChange={(ev) => filter(ev.target.value)}>
          <option value="">全部品质</option>
          {QUALITY_ORDER.map((q) => (
            <option key={q} value={q}>
              {QUALITY_META[q].label}
            </option>
          ))}
        </select>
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
        onClick={() => {
          if (
            !confirm('分解筛选结果中的 ' + batch.length + ' 件装备，获得 ' + value + ' 魔魂晶石？此操作不可撤销。')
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
                onClick={() => {
                  if (!item.locked && confirm('确定分解「' + item.name + '」？该装备及镶嵌宝石将消失。')) {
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
