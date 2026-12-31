import type { MoyuGameEngine } from '../gameEngine';

export function drawHeroWeaponMotion(
  ctx: CanvasRenderingContext2D,
  classId: MoyuGameEngine['hero']['classId'],
  kind: NonNullable<MoyuGameEngine['hero']['attackAnimKind']>,
  p: number,
  comboStep: number,
  faceLeft: boolean,
  accentColor: string,
  bodyLiftY: number
) {
  const dir = faceLeft ? -1 : 1;
  ctx.save();
  ctx.translate(0, -56 - bodyLiftY);
  ctx.globalCompositeOperation = 'lighter';

  // 1. SPIN ATTACK (烈焰旋风斩 / 血袭风暴): Full 360° blazing weapon blade ring whirling around hero
  if (kind === 'spin') {
    const spinAngle = p * Math.PI * 5 * dir;
    const alpha = Math.sin(p * Math.PI) * 0.92;
    ctx.save();
    ctx.scale(1, 0.56);
    ctx.globalAlpha = Math.max(0, alpha);
    for (let b = 0; b < 2; b++) {
      ctx.save();
      ctx.rotate(spinAngle + b * Math.PI);
      const bladeColor = classId === 'vampire' ? '#f43f5e' : '#fbbf24';
      const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, 96);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, bladeColor + 'cc');
      grad.addColorStop(0.88, '#fef08a');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 68, -0.5, 1.85);
      ctx.stroke();

      // Physical glowing greatsword/claw silhouette cutting along leading edge
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.moveTo(22, -4);
      ctx.lineTo(94, -2);
      ctx.lineTo(84, 7);
      ctx.lineTo(22, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // 2. XP AWAKEN: Rising spiral energy ribbons & blazing weapon pillar
  if (kind === 'xp') {
    const burst = Math.sin(p * Math.PI);
    ctx.save();
    ctx.globalAlpha = Math.max(0, burst * 0.9);
    for (let i = 0; i < 3; i++) {
      const a = p * 8 + (i * Math.PI * 2) / 3;
      const r = 24 + p * 46;
      const sx = Math.cos(a) * r;
      const sy = 36 - p * 92 + Math.sin(a) * 14;
      const orb = ctx.createRadialGradient(sx, sy, 1, sx, sy, 18);
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.5, accentColor);
      orb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    const pillar = ctx.createLinearGradient(0, 48, 0, -90);
    pillar.addColorStop(0, accentColor + 'aa');
    pillar.addColorStop(0.5, '#fef08a88');
    pillar.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pillar;
    ctx.fillRect(-24 * burst, -90, 48 * burst, 138);
    ctx.restore();
    ctx.restore();
    return;
  }

  // 3. WARRIOR / VAMPIRE MELEE WEAPON SWING (斩魂 / 飞天连斩 / 血袭 / 血影轮回)
  if (classId === 'warrior' || classId === 'vampire') {
    const strikeU = Math.max(0, Math.min(1, (p - 0.14) / 0.56));
    if (strikeU > 0 && strikeU < 1) {
      const fade = Math.sin(strikeU * Math.PI);
      const reverseSwing = comboStep === 1;
      ctx.save();
      ctx.scale(dir, 1);
      ctx.translate(10, -2);

      // Sweeping sword / twin-claw angle from raised backswing through forward follow-through
      const startAng = reverseSwing ? 1.45 : -2.15;
      const endAng = reverseSwing ? -1.45 : 0.95;
      const ease = 1 - Math.pow(1 - strikeU, 3);
      const curAng = startAng + (endAng - startAng) * ease;
      const trailAng = startAng + (endAng - startAng) * Math.max(0, ease - 0.48);

      // Broad smeared weapon motion-blur crescent
      ctx.globalAlpha = fade * 0.85;
      const rOuter = kind === 'combo' ? 84 : 74;
      const rInner = kind === 'combo' ? 30 : 26;
      const anticlockwise = reverseSwing;
      const arcGrad = ctx.createRadialGradient(0, 0, rInner, 0, 0, rOuter);
      arcGrad.addColorStop(0, 'rgba(0,0,0,0)');
      arcGrad.addColorStop(0.55, accentColor + 'aa');
      arcGrad.addColorStop(0.85, classId === 'vampire' ? '#fda4af' : '#fef08a');
      arcGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = arcGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, trailAng, curAng, anticlockwise);
      ctx.arc(0, 0, rInner, curAng, trailAng, !anticlockwise);
      ctx.closePath();
      ctx.fill();

      if (classId === 'warrior') {
        // Physical glowing molten greatsword swinging along curAng!
        ctx.save();
        ctx.rotate(curAng);
        ctx.globalAlpha = Math.min(1, fade * 1.15);
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(14, -4.5);
        ctx.lineTo(rOuter + 6, 0);
        ctx.lineTo(14, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // Golden crossguard
        ctx.fillStyle = '#fde047';
        ctx.fillRect(10, -10, 4.5, 20);
        ctx.restore();
      } else {
        // Vampire: 3 razor-sharp glowing crimson claw streaks raking across the arc!
        for (let c = -1; c <= 1; c++) {
          ctx.strokeStyle = c === 0 ? '#ffffff' : '#f43f5e';
          ctx.lineWidth = c === 0 ? 3.2 : 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, rOuter - 8 + c * 9, trailAng, curAng, anticlockwise);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 4. MAGE STAFF CASTING MOTION (风珠 / 火旋风 / 爆雷术)
  if (classId === 'mage') {
    const tipX = dir * (20 + Math.sin(p * Math.PI) * 18);
    const tipY = -28 - Math.sin(p * Math.PI) * 16;
    const pulse = Math.sin(p * Math.PI);
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.globalAlpha = Math.max(0, pulse * 0.95);

    // Spinning arcane rune ring right at the raised staff tip
    ctx.save();
    ctx.rotate(p * Math.PI * 3 * dir);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const flare = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * pulse + 4);
    flare.addColorStop(0, '#ffffff');
    flare.addColorStop(0.45, '#a855f7');
    flare.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(0, 0, 24 * pulse + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  // 5. ARCHER BOW DRAW & SNAP RELEASE (裂风三连箭 / 翡翠箭雨 / 追星贯日)
  if (classId === 'archer') {
    const releaseP = kind === 'heavy_shot' ? 0.34 : 0.28;
    ctx.save();
    ctx.scale(dir, 1);
    ctx.translate(22, -6);

    if (p < releaseP) {
      // Drawing glowing emerald bowstring backward + charging energy arrow tip!
      const draw = p / releaseP;
      const pullX = -16 * draw;
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -24);
      ctx.lineTo(pullX, 0);
      ctx.lineTo(6, 24);
      ctx.stroke();

      // Glowing nocked energy arrow
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = kind === 'heavy_shot' ? 3.5 : 2.4;
      ctx.beginPath();
      ctx.moveTo(pullX, 0);
      ctx.lineTo(24 + draw * 10, 0);
      ctx.stroke();

      const tipR = (kind === 'heavy_shot' ? 18 : 11) * draw + 3;
      const tipGlow = ctx.createRadialGradient(24 + draw * 8, 0, 1, 24 + draw * 8, 0, tipR);
      tipGlow.addColorStop(0, '#ffffff');
      tipGlow.addColorStop(0.5, '#34d399');
      tipGlow.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(24 + draw * 8, 0, tipR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Crisp bowstring snap shockwave ring!
      const u = (p - releaseP) / (1 - releaseP);
      const fade = Math.max(0, 1 - u);
      ctx.globalAlpha = fade * 0.9;
      ctx.strokeStyle = kind === 'heavy_shot' ? '#fde047' : '#6ee7b7';
      ctx.lineWidth = (kind === 'heavy_shot' ? 3.5 : 2.2) * fade;
      ctx.beginPath();
      ctx.ellipse(24 + u * 16, 0, 7 + u * 10, 14 + u * (kind === 'heavy_shot' ? 28 : 16), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // 6. GUNNER DUAL-PISTOL MUZZLE FLASH & CANNON CHARGE/BLAST (双枪 / 霰弹 / 榴弹 / 魔导加农炮)
  if (classId === 'gunner') {
    ctx.save();
    ctx.scale(dir, 1);
    const gunY = comboStep % 2 === 0 ? -10 : -2;
    const muzzleX = 36;

    if (kind === 'heavy_shot' && p < 0.3) {
      // Swelling purple-gold plasma charge core at barrel tip before blast!
      const c = p / 0.3;
      const r = 8 + c * 22;
      const cg = ctx.createRadialGradient(muzzleX, gunY, 2, muzzleX, gunY, r);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.45, '#fde047');
      cg.addColorStop(0.75, '#a855f7');
      cg.addColorStop(1, 'rgba(168,85,247,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(muzzleX, gunY, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Explosive 4-point starburst muzzle flash + directional recoil blast cone!
      const startP = kind === 'heavy_shot' ? 0.3 : 0;
      const u = Math.min(1, Math.max(0, (p - startP) / (kind === 'heavy_shot' ? 0.45 : 0.6)));
      const fade = Math.max(0, 1 - u);
      if (fade > 0.02) {
        const scale = kind === 'heavy_shot' ? 1.65 : 1.05;
        ctx.translate(muzzleX + u * 8, gunY);
        ctx.globalAlpha = fade;

        // Starburst flash
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const len = (i % 2 === 0 ? 26 : 8) * scale * (0.65 + fade * 0.45);
          const px = Math.cos(ang) * len;
          const py = Math.sin(ang) * len * (i === 0 ? 1.2 : 0.72);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // Muzzle blast cone
        const cone = ctx.createLinearGradient(0, 0, 44 * scale, 0);
        cone.addColorStop(0, '#fde047dd');
        cone.addColorStop(0.55, '#fb923c88');
        cone.addColorStop(1, 'rgba(168,85,247,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(0, -4 * scale);
        ctx.lineTo(44 * scale, -18 * scale);
        ctx.lineTo(44 * scale, 18 * scale);
        ctx.lineTo(0, 4 * scale);
        ctx.closePath();
        ctx.fill();

        // Recoil ring
        ctx.strokeStyle = kind === 'heavy_shot' ? '#c084fc' : '#fde047';
        ctx.lineWidth = 2 * fade;
        ctx.beginPath();
        ctx.ellipse(10 + u * 16, 0, 5 + u * 8, 12 + u * 18 * scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}
