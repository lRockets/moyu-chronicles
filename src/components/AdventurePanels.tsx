import React from 'react';
import type { MoyuGameEngine } from '../game/gameEngine';
import { HERO_CLASSES, MAPS } from '../game/data';
import { getActiveUniques } from '../game/equipment/uniques';
import { getActiveSkin, getClassSkins, isSkinUnlocked } from '../game/skins';
import { fields } from '../game/world/stages';
import {
  type AdventureAction,
  adventure,
  clockDay,
  petArts,
  runes,
  specializations,
  trials,
  week,
} from '../game/world/progression';
import { gothicConfirm, GothicSelect } from './GothicControls';

interface Props {
  e: MoyuGameEngine;
  tab: number;
  close: () => void;
  show: (text: string) => void;
}
export function AdventurePanels({ e, tab, close, show }: Props) {
  const { hero: h, progress: p, build } = e;
  const run = (op: AdventureAction, i = 0, id = '') => show(adventure(e, op, i, id));
  if (tab === 11)
    return (
      <>
        <h3>
          限时试炼 <small>每日刷新 · 每周魔王在周一刷新</small>
        </h3>
        <p>
          清除所有敌人即可领奖。未通关可重试，离开将结束本次试炼。无尽生存会连续出怪，最高通过 {p.endless} 波。
        </p>
        {trials.map((name, i) => {
          const done = i !== 5 && p.claimed[i] === (i === 4 ? week() : clockDay());
          return (
            <article key={name}>
              <div>
                <b>{name}</b>　{i === 5 ? '不限时' : i === 4 ? '180 秒' : '90 秒'}
                <p>
                  {
                    [
                      '12,000 金币',
                      '当前等级一整级经验',
                      '神装秘匣 ×2、魔魂晶石 ×8',
                      'XO 幻兽蛋 ×3',
                      '魔石 ×400、技能书',
                      '每波金币 +250 × 波次',
                      '魔石 ×150、奇迹龙蛋',
                    ][i]
                  }
                </p>
              </div>
              <button
                disabled={done || !!e.trial}
                onClick={async () => {
                  if (
                    i === 5 &&
                    !(await gothicConfirm({
                      title: '开启无尽生存',
                      message: '无尽生存会连续开启下一波，随时可回城结束。确认进入挑战？',
                      confirmText: '进入无尽',
                    }))
                  )
                    return;
                  const reason = e.startTrial(i);
                  if (reason) show(reason);
                  else close();
                }}
              >
                {done ? '已领取' : i === 6 && !p.hidden ? '解锁条件' : '挑战'}
              </button>
            </article>
          );
        })}
        <h3>
          单机赛季 · 第 {(week() % 4) + 1}/4 周 <small>{p.score} 分</small>
        </h3>
        <p>每星 5 分，困难翻倍，地狱三倍。普通试炼 20 分，每周魔王 80 分，无尽每波 5 分，幻兽胜场 30 分。</p>
        <article>
          <progress value={p.score} max={300} />
          <button disabled={p.prize === 3 || p.score < (p.prize + 1) * 100} onClick={() => run('season')}>
            {p.prize === 3 ? '已领完' : (p.prize + 1) * 100 + ' 分领取等量魔石'}
          </button>
        </article>
        {p.history.map((a) => (
          <p key={a.season}>
            第 {a.season} 赛季 · {a.score} 分
          </p>
        ))}
        <h3>三星遗物 · {p.relics.length}/10</h3>
        <p>每关首次三星永久增加 2 战力。集齐三枚或完成出现隐月裂隙的关卡可开启秘境。</p>
        <div className="hb-grid">
          {fields.map((id, i) => (
            <article key={id}>
              {p.relics.includes(i) ? '◆' : '◇'} {MAPS[id].name}
            </article>
          ))}
        </div>
      </>
    );
  if (tab === 12)
    return (
      <>
        <h3>
          技能铭刻 <small>每级伤害 +8% · 换招连携 +12%</small>
        </h3>
        <p>升级后可以自由切换符文。灼烧、中毒造成持续伤害，冰冻、眩晕打断行动，首领控制时间缩短。</p>
        {HERO_CLASSES[h.classId].skills.map((sk, i) => (
          <article key={sk.id}>
            <div>
              <b>
                {sk.name} · {p.levels[i]}/5
              </b>
              <div style={{ marginTop: 6, maxWidth: 200 }}>
                <GothicSelect
                  ariaLabel={sk.name + '符文'}
                  disabled={!p.levels[i]}
                  value={p.runes[i]}
                  options={runes.map((r, j) => ({ value: j, label: r }))}
                  onChange={(val) => run('rune', i, String(val))}
                />
              </div>
            </div>
            <button disabled={p.levels[i] >= 5} onClick={() => run('skill', i)}>
              {p.levels[i] >= 5 ? '已满级' : '升级 · ' + 500 * (1 + p.levels[i]) + ' 金币'}
            </button>
          </article>
        ))}
        <h3>转职与觉醒</h3>
        <p>25 级可自由转职，40 级觉醒后永久增加 10% 攻击。</p>
        {specializations[h.classId].map((name, i) => (
          <article key={name}>
            <div>
              <b>{name}</b>
              <p>{i ? '生命 +20% · 闪避 +5%' : '攻击 +12%'}</p>
            </div>
            <button disabled={h.level < 25 || p.job === i + 1} onClick={() => run('job', i + 1)}>
              {p.job === i + 1 ? '当前职业' : '转职'}
            </button>
          </article>
        ))}
        <button disabled={p.awake || !p.job || h.level < 40} onClick={() => run('awake')}>
          {p.awake ? '已觉醒' : '觉醒 · 200 魔石'}
        </button>
      </>
    );
  if (tab === 13)
    return (
      <>
        <h3>
          幻兽竞技 · 镜像守卫 <small>累计胜利 {p.arena} 场</small>
        </h3>
        <p>
          每日挑战一次，胜利获得 50 魔石。每只幻兽可学一项技能，出征或合体时生效。猛袭每级增加 6%
          幻兽伤害，守护增加 2% 格挡，灵泉每 6 秒恢复 0.8% 生命。
        </p>
        <article>
          双防与凯隆、莎菲或魅影冥龙同时上阵，攻击与生命 +5%<b>{build.bond ? '已激活' : '未激活'}</b>
        </article>
        {e.eudemons.map((pet) => {
          const a = p.pets.find((x) => x.id === pet.id);
          return (
            <article className="hb-stack" key={pet.id}>
              <div>
                <b>
                  {pet.name} · {pet.stars}★　{a ? petArts[a.art] + ' ' + a.rank + '/5' : '未学习'}
                </b>
                <p>{a?.rank === 5 ? '已满级' : '消耗 ' + 500 * ((a?.rank ?? 0) + 1) + ' 金币'}</p>
              </div>
              <div className="hb-actions">
                {petArts.map(
                  (name, i) =>
                    (!a || a.art === i) && (
                      <button key={name} disabled={a?.rank === 5} onClick={() => run('pet', i, pet.id)}>
                        {a ? '升级' : name}
                      </button>
                    )
                )}
                {a && (
                  <button
                    onClick={async () => {
                      if (
                        await gothicConfirm({
                          title: '遗忘幻兽技能',
                          message: '遗忘技能将清除等级且不返还金币，确认继续？',
                          confirmText: '确认遗忘',
                          danger: true,
                        })
                      )
                        run('forget', 0, pet.id);
                    }}
                  >
                    遗忘
                  </button>
                )}
                <button
                  disabled={p.arenaDay === clockDay() || pet.isDead || pet.id === e.journal.mission?.pet}
                  onClick={() => run('arena', 0, pet.id)}
                >
                  {p.arenaDay === clockDay() ? '今日已战' : '参赛'}
                </button>
              </div>
            </article>
          );
        })}
      </>
    );
  if (tab === 15) {
    const skins = getClassSkins(h.classId);
    const activeSkin = getActiveSkin(h.classId, e.journal.skinId);
    return (
      <>
        <h3>
          {HERO_CLASSES[h.classId].name} · 皮肤幻化衣橱 <small>当前魔石 ◈ {h.magicStones}</small>
        </h3>
        <p>切换外观立即同步左侧头像、选角槽立绘、实机战袍染色、光翼与脚下魔法阵！达成里程碑可免费解锁，也可消耗魔石提前解锁。</p>
        <div className="hb-skin-grid">
          {skins.map((skin) => {
            const equipped = activeSkin.id === skin.id;
            const unlocked = isSkinUnlocked(skin, h, p, e.journal.unlockedSkins);
            return (
              <article
                key={skin.id}
                className={`hb-skin-card${equipped ? ' is-equipped' : ''}`}
                style={{ borderColor: equipped ? '#fde047' : `${skin.accentColor}66` }}
              >
                <div className="hb-skin-media">
                  <img src={skin.portrait} alt={skin.name} />
                  <span className="hb-skin-tag" style={{ background: `${skin.accentColor}cc` }}>
                    {skin.tag}
                  </span>
                  {equipped && <span className="hb-skin-active">已幻化</span>}
                </div>
                <div className="hb-skin-body">
                  <b>{skin.name}</b>
                  <small style={{ color: skin.accentColor }}>{skin.title}</small>
                  <div className="hb-skin-swatches">
                    <span title="主光效" style={{ background: skin.accentColor }} />
                    <span title="羽翼光色" style={{ background: skin.wingColor }} />
                    <span title="脚下法阵" style={{ background: skin.auraColor }} />
                    <span className="hb-skin-unlock">{unlocked ? '已解锁 · 永久可用' : skin.unlockText}</span>
                  </div>
                  <button
                    className={equipped ? 'chosen' : ''}
                    disabled={equipped}
                    onClick={() => {
                      const res = e.equipOrUnlockSkin(skin.id);
                      show(res.message);
                    }}
                  >
                    {equipped ? '✓ 当前穿戴中' : unlocked ? '✨ 立即幻化' : `◈ ${skin.unlockCostMs} 魔石解锁`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </>
    );
  }
  const activeUniques = Object.values(getActiveUniques(h.equipment)).filter(Boolean);
  return (
    <>
      <h3>
        角色成长 <small>每级额外战力 +1</small>
      </h3>
      {(['artifact', 'wings', 'mount'] as const).map((key, i) => (
        <article key={key}>
          <div>
            <b>
              {['神器', '羽翼', '坐骑'][i]} · {p[key]}/10
            </b>
            <p>每级{['增加 2% 攻击和 1% 破甲', '增加 2% 生命和 1% 命中', '增加 3% 骑乘移速'][i]}</p>
            <progress value={p[key]} max={10} />
          </div>
          <button disabled={p[key] === 10} onClick={() => run(key)}>
            {p[key] === 10 ? '已满级' : '提升 · ' + 1000 * (p[key] + 1) + ' 金币'}
          </button>
        </article>
      ))}
      <h3>生效中的精品/神器唯一特效 · {activeUniques.length}/6</h3>
      {activeUniques.length === 0 ? (
        <p>穿戴或锻造升品出【精品】/【极品神器】装备即可激活强力机制特效（雷链、圣盾、斩杀、噬魂回冷等）。</p>
      ) : (
        activeUniques.map((u) => (
          <article key={u!.def.id}>
            <div>
              <b style={{ color: u!.def.color }}>
                {u!.def.badge} {u!.def.name} {u!.divine ? '【极品强化】' : ''}
              </b>
              <p>{u!.def.description}</p>
            </div>
          </article>
        ))
      )}
      <h3>战斗属性 · 战力 {h.battlePower}</h3>
      <p>
        格挡 {build.block}%　闪避 {build.dodge}%　破甲 {build.pierce}%　普攻命中 {Math.min(100, build.hit)}%
      </p>
      <p>
        物攻 {h.totalPatk}　魔攻 {h.totalMatk}　物防 {h.totalPdef}　魔防 {h.totalMdef}　生命 {h.maxHp}
      </p>
      <h3>上品套装 · {build.set}/6</h3>
      {['攻击 +4%', '格挡 +5%', '暴击 +6%'].map((label, i) => (
        <article key={label}>
          {(i + 1) * 2} 件 · {label}
          <b>{build.set >= (i + 1) * 2 ? '已激活' : '未激活'}</b>
        </article>
      ))}
    </>
  );
}
