import {defaultLayout} from './SkillLayout';
import { useSkillGesture, type SkillInput } from './skillGesture';
import React, { useRef, useState } from 'react';
import { HERO_CLASSES } from '../game/data';
import { toStageLocal, type StageRotation } from '../game/orientation';
import { UiSnapshot } from '../game/types';

interface JoystickProps {
  onMove: (dx: number, dy: number) => void;
  rotation?: StageRotation;
}

/**
 * Dynamic Floating Multi-Touch Virtual Joystick:
 * Touching anywhere inside the generous bottom-left thumb zone snaps the joystick center
 * right under the user's thumb, and returns gracefully to rest on release.
 */
export const VirtualJoystick: React.FC<JoystickProps> = ({ onMove, rotation = 0 }) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const [basePos, setBasePos] = useState({ x: 70, y: 102 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = 40;

  const updateStick = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    if (!zone) return;
    const local = toStageLocal(clientX, clientY, zone.getBoundingClientRect(), rotation);
    const rawX = local.x - originRef.current.x;
    const rawY = local.y - originRef.current.y;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(maxRadius, dist);
    const nx = dist > 0.001 ? (rawX / dist) * clamped : 0;
    const ny = dist > 0.001 ? (rawY / dist) * clamped : 0;
    setKnob({ x: nx, y: ny });
    onMove(nx / maxRadius, ny / maxRadius);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setActive(false);
    setBasePos({ x: 70, y: 102 });
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      ref={zoneRef}
      className="touch-zone"
      style={{
        position: 'relative',
        width: 196,
        height: 168,
        cursor: 'pointer',
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        const zone = zoneRef.current;
        if (!zone) return;
        const local = toStageLocal(e.clientX, e.clientY, zone.getBoundingClientRect(), rotation);
        const localX = Math.max(58, Math.min(local.width - 58, local.x));
        const localY = Math.max(58, Math.min(local.height - 58, local.y));

        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        originRef.current = { x: localX, y: localY };
        setBasePos({ x: localX, y: localY });
        setActive(true);
        updateStick(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateStick(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onLostPointerCapture={(e) => { if (pointerIdRef.current === e.pointerId) reset(); }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        reset();
      }}
    >
      <div
        className="joystick-base"
        style={{
          position: 'absolute',
          left: basePos.x - 61,
          top: basePos.y - 61,
          opacity: active ? 1 : 0.78,
          transition: active ? 'none' : 'left 0.14s ease, top 0.14s ease, opacity 0.15s',
        }}
      >
        <span style={{ position: 'absolute', top: 6, fontSize: 9, color: 'rgba(253,230,138,0.45)', pointerEvents: 'none' }}>▲</span>
        <span style={{ position: 'absolute', bottom: 6, fontSize: 9, color: 'rgba(253,230,138,0.45)', pointerEvents: 'none' }}>▼</span>
        <span style={{ position: 'absolute', left: 7, fontSize: 9, color: 'rgba(253,230,138,0.45)', pointerEvents: 'none' }}>◀</span>
        <span style={{ position: 'absolute', right: 7, fontSize: 9, color: 'rgba(253,230,138,0.45)', pointerEvents: 'none' }}>▶</span>
        <div
          className="joystick-knob"
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
        />
      </div>
    </div>
  );
};

interface SkillClusterProps extends SkillInput {
  snap: UiSnapshot;
  rotation?: StageRotation;
  onHoldAttack: (holding: boolean) => void;
  onCastPetSynergy: () => void;
  onDash: () => void;
}

export const MobileSkillCluster: React.FC<SkillClusterProps> = ({
  snap,
  rotation = 0,
  onHoldAttack,
  onCastSkill,
  onAim,
  onCastPetSynergy,
  onDash,
}) => {
  const { hero, petSynergy } = snap;
  const classDef = HERO_CLASSES[hero.classId];
  const gesture = useSkillGesture({ onCastSkill, onAim }, hero.facing, rotation);
  const now = snap.clock;
  const isXpActive = now < hero.xpActiveUntil;
  const xpReady = hero.xpEnergy >= 100;
  const dashCd = Math.max(0, (hero.dashCdUntil - now) / 1000);

  const s1 = classDef.skills[0];
  const s2 = classDef.skills[1];
  const s3 = classDef.skills[2];
  const sXp = classDef.skills[3];

  const renderSkillOrb = (
    sk: typeof s1,
    idx: number,
    size: number,
    style: React.CSSProperties
  ) => {
    const cdRemain = Math.max(0, ((hero.skillCds[sk.id] || 0) - now) / 1000);
    const disabled = sk.isXp ? !xpReady : cdRemain > 0 || hero.mp < sk.mpCost;
    const xpFill = isXpActive ? ((hero.xpActiveUntil - now) / Math.max(12000, snap.xpDurationMs || 12000)) * 100 : hero.xpEnergy;

    return (
      <button
        key={sk.id}
        type="button"
        className={`mobile-skill-orb ${sk.isXp && xpReady ? 'xp-ready-btn' : ''}`}
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderColor: sk.isXp ? (xpReady || isXpActive ? '#fef08a' : '#b45309') : sk.color,
          opacity: disabled && !sk.isXp ? 0.65 : 1,
          ...style,...snap.positions[idx],
        }}
        {...gesture(idx)}
      >
        {sk.isXp && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${Math.min(100, Math.max(0, xpFill))}%`,
              background: isXpActive
                ? 'linear-gradient(180deg, rgba(253,224,71,0.55), rgba(220,38,38,0.75))'
                : 'linear-gradient(180deg, rgba(251,191,36,0.35), rgba(185,28,28,0.65))',
              pointerEvents: 'none',
            }}
          />
        )}
        <span
          style={{
            position: 'relative',
            zIndex: 2,
            fontSize: sk.shortName.length >= 4 ? 9.5 : 11,
            fontWeight: 900,
            color: sk.isXp ? '#fef08a' : sk.color,
            textShadow: '0 1px 3px #000',
            lineHeight: 1.1,
          }}
        >
          {sk.isXp ? (isXpActive ? '觉醒' : 'XP') : sk.shortName}
        </span>
        <span style={{ position: 'relative', zIndex: 2, fontSize: 8, color: '#e5d4b0', opacity: 0.9 }}>
          {sk.isXp ? `${Math.floor(xpFill)}%` : idx === 2 && hero.skillMastery > 0 ? `奥义${hero.skillMastery}` : `${sk.mpCost}MP`}
        </span>
        {cdRemain > 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.75)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              fontWeight: 900,
              color: '#fef08a',
              zIndex: 3,
            }}
          >
            {cdRemain.toFixed(1)}
          </div>
        )}
      </button>
    );
  };

  return (
    <div
      className="touch-zone"
      style={{
        position: 'relative',
        width: 214,
        height: 196,
        pointerEvents: 'none',
      }}
    >
      {/* Clean 7-Orb Combat Arc: Spacious >=16px gaps between every button to prevent mis-taps */}

      {/* Dash / Dodge Orb */}
      <button
        type="button"
        className="mobile-skill-orb"
        style={{
          position: 'absolute',
          right: 160,
          bottom: 12,
          width: 46,
          height: 46,
          borderColor: '#38bdf8',
          background: 'radial-gradient(circle at 35% 30%, #0369a1, #0c1f3d)',
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onDash();
        }}
      >
        <span style={{ fontSize: 13, lineHeight: 1 }}>💨</span>
        <span style={{ fontSize: 8.5, color: '#bae6fd' }}>闪避</span>
        {dashCd > 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.75)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 900,
              color: '#7dd3fc',
            }}
          >
            {dashCd.toFixed(1)}
          </div>
        )}
      </button>

      {/* XP Ultimate Orb */}
      {renderSkillOrb(sXp, 3, 48, defaultLayout[3])}

      {/* Eudemon Synergy Ultimate Orb */}
      {petSynergy && (
        <button
          type="button"
          className={`mobile-skill-orb ${petSynergy.cdRemain <= 0 ? 'xp-ready-btn' : ''}`}
          style={{
            position: 'absolute',
            right: 92,
            bottom: 142,
            width: 46,
            height: 46,
            borderColor: petSynergy.skill.color,
            background: 'radial-gradient(circle at 35% 30%, rgba(120,53,15,0.92), rgba(20,10,36,0.95))',
            opacity: petSynergy.cdRemain > 0 ? 0.65 : 1,
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onCastPetSynergy();
          }}
        >
          <span style={{ fontSize: 12, lineHeight: 1 }}>🐉</span>
          <span style={{ fontSize: 8, fontWeight: 900, color: '#fef08a', lineHeight: 1.1 }}>
            {petSynergy.skill.shortName.slice(0, 4)}
          </span>
          {petSynergy.cdRemain > 0 && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.75)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                fontWeight: 900,
                color: '#fde047',
              }}
            >
              {petSynergy.cdRemain.toFixed(0)}
            </div>
          )}
        </button>
      )}

      {/* 3 Core Skills in Generously Spaced Thumb Arc */}
      {renderSkillOrb(s1, 0, 50, defaultLayout[0])}
      {renderSkillOrb(s2, 1, 50, defaultLayout[1])}
      {renderSkillOrb(s3, 2, 52, defaultLayout[2])}

      {/* Giant Hold-to-Attack Primary Button */}
      <button
        type="button"
        className="mobile-atk-btn"
        style={{ position: 'absolute', right: 6, bottom: 8 }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          onHoldAttack(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onHoldAttack(false);
        }}
        onPointerCancel={() => onHoldAttack(false)}
        onLostPointerCapture={() => onHoldAttack(false)}
      >
        <span style={{ fontSize: 22, lineHeight: 1 }}>⚔</span>
        <span style={{ fontSize: 11, color: '#fef08a', marginTop: 1 }}>攻击</span>
      </button>
    </div>
  );
};

interface UtilityDockProps {
  snap: UiSnapshot;
  onUseItem: (itemId: string) => void;
  onToggleAuto: () => void;
  onPickupAll: () => void;
  onCycleTarget: () => void;
  onToggleMount: () => void;
}

/** Clean Bottom-Center Utility Dock separated from right combat thumb arc to prevent mis-taps. */
export const MobileUtilityDock: React.FC<UtilityDockProps> = ({
  snap,
  onUseItem,
  onToggleAuto,
  onPickupAll,
  onCycleTarget,
  onToggleMount,
}) => {
  const hpPotCount = snap.bag.find((b) => b.itemId === 'hp_potion')?.count || 0;
  const mpPotCount = snap.bag.find((b) => b.itemId === 'mp_potion')?.count || 0;
  const showMount = snap.canMount || Boolean(snap.mountedPetName);

  const pillStyle: React.CSSProperties = {
    minWidth: 42,
    height: 36,
    padding: '2px 7px',
    borderRadius: 8,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    position: 'relative',
    touchAction: 'none',
  };

  return (
    <div
      className="gothic-panel touch-zone mobile-dock"
      style={{
        padding: '3px 5px',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        background: 'rgba(10, 7, 16, 0.58)',
        backdropFilter: 'blur(4px)',
        borderColor: 'rgba(180, 138, 66, 0.48)',
      }}
    >
      <button
        type="button"
        className="gothic-btn"
        style={{ ...pillStyle, borderColor: 'rgba(239,68,68,0.65)' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onUseItem('hp_potion');
        }}
      >
        <span style={{ fontSize: 12, lineHeight: 1 }}>🧪</span>
        <span style={{ fontSize: 8.5, color: '#fca5a5', lineHeight: 1 }}>{snap.potionSeconds ? snap.potionSeconds+'s' : '×'+hpPotCount}</span>
      </button>

      <button
        type="button"
        className="gothic-btn"
        style={{ ...pillStyle, borderColor: 'rgba(56,189,248,0.65)' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onUseItem('mp_potion');
        }}
      >
        <span style={{ fontSize: 12, lineHeight: 1 }}>💧</span>
        <span style={{ fontSize: 8.5, color: '#bae6fd', lineHeight: 1 }}>×{mpPotCount}</span>
      </button>

      <button
        type="button"
        className={`gothic-btn ${snap.autoBattle ? 'gothic-btn-gold' : ''}`}
        style={pillStyle}
        onPointerDown={(e) => {
          e.stopPropagation();
          onToggleAuto();
        }}
      >
        <span style={{ fontSize: 11.5, lineHeight: 1 }}>{snap.autoBattle ? '⚔' : '🤖'}</span>
        <span style={{ fontSize: 8.5, color: '#fef08a', lineHeight: 1 }}>{snap.autoBattle ? '挂机' : '自动'}</span>
      </button>

      <button
        type="button"
        className="gothic-btn"
        style={{ ...pillStyle, borderColor: snap.minimapLootCount > 0 ? '#c084fc' : undefined }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onPickupAll();
        }}
      >
        <span style={{ fontSize: 12, lineHeight: 1 }}>💎</span>
        <span style={{ fontSize: 8.5, color: '#e9d5ff', lineHeight: 1 }}>拾取</span>
        {snap.minimapLootCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              background: '#9333ea',
              color: '#fff',
              fontSize: 8,
              fontWeight: 900,
              borderRadius: 7,
              padding: '0 4px',
              border: '1px solid #fde047',
            }}
          >
            {snap.minimapLootCount}
          </span>
        )}
      </button>

      <button
        type="button"
        className="gothic-btn"
        style={{ ...pillStyle, borderColor: 'rgba(251,191,36,0.6)' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onCycleTarget();
        }}
      >
        <span style={{ fontSize: 12, lineHeight: 1 }}>🎯</span>
        <span style={{ fontSize: 8.5, color: '#fde68a', lineHeight: 1 }}>锁敌</span>
      </button>

      {showMount && (
        <button
          type="button"
          className={`gothic-btn ${snap.mountedPetName ? 'gothic-btn-gold' : ''}`}
          style={pillStyle}
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleMount();
          }}
        >
          <span style={{ fontSize: 12, lineHeight: 1 }}>🐎</span>
          <span style={{ fontSize: 8.5, color: '#fef08a', lineHeight: 1 }}>
            {snap.mountedPetName ? '下马' : '骑乘'}
          </span>
        </button>
      )}
    </div>
  );
};
