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
      ctx.globalAlpha = fade * 0.9;
      const rOuter = kind === 'combo' ? 92 : 80;
      const rInner = kind === 'combo' ? 28 : 24;
      const anticlockwise = reverseSwing;
      const arcGrad = ctx.createRadialGradient(0, 0, rInner, 0, 0, rOuter);
      arcGrad.addColorStop(0, 'rgba(0,0,0,0)');
      arcGrad.addColorStop(0.42, classId === 'warrior' ? 'rgba(185,28,28,0.42)' : accentColor + '77');
      arcGrad.addColorStop(0.72, accentColor + 'cc');
      arcGrad.addColorStop(0.9, classId === 'vampire' ? '#fda4af' : '#fde68a');
      arcGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = arcGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, trailAng, curAng, anticlockwise);
      ctx.arc(0, 0, rInner, curAng, trailAng, !anticlockwise);
      ctx.closePath();
      ctx.fill();

      if (classId === 'warrior') {
        // Style A Sanctum winged molten greatsword sweeping along curAng
        ctx.save();
        ctx.rotate(curAng);
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        // Outer amber-gold blade aura
        ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.beginPath();
        ctx.moveTo(14, -7.5);
        ctx.lineTo(rOuter + 12, 0);
        ctx.lineTo(14, 7.5);
        ctx.closePath();
        ctx.fill();
        // Incandescent runed steel core
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(15, -4.8);
        ctx.lineTo(rOuter + 7, 0);
        ctx.lineTo(15, 4.8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Swept golden winged crossguard
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(11, -13);
        ctx.lineTo(18, -7);
        ctx.lineTo(15, 0);
        ctx.lineTo(18, 7);
        ctx.lineTo(11, 13);
        ctx.lineTo(8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Trailing golden-crimson ember sparks along cleave rim
        ctx.fillStyle = '#fde68a';
        for (let k = 0; k < 4; k++) {
          const sa = trailAng + (curAng - trailAng) * (0.35 + k * 0.2);
          const sr = rOuter - 5 - (k % 2) * 10;
          ctx.beginPath();
          ctx.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, 2.2 - k * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Vampire Style A (绯红伯爵): 4 razor-sharp crimson blood-crystal claw streaks + silver glint + ruby droplets
        for (let c = -1.5; c <= 1.5; c += 1) {
          const rClaw = rOuter - 10 + c * 8;
          ctx.strokeStyle = Math.abs(c) < 1 ? '#ffe4e6' : '#f43f5e';
          ctx.lineWidth = Math.abs(c) < 1 ? 3.2 : 2.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, rClaw, trailAng, curAng, anticlockwise);
          ctx.stroke();
        }
        ctx.fillStyle = '#fda4af';
        for (let k = 0; k < 4; k++) {
          const sa = trailAng + (curAng - trailAng) * (0.3 + k * 0.22);
          const sr = rOuter - 4 - (k % 2) * 14;
          ctx.beginPath();
          ctx.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, 2.1 - k * 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 4. MAGE & NECROMANCER: Rotating Arcane Astrolabe / Spectral Soul Sigil & Scythe Wave
  if (classId === 'mage' || classId === 'necromancer') {
    const isNecro = classId === 'necromancer';
    const tipX = dir * (20 + Math.sin(p * Math.PI) * 18);
    const tipY = -28 - Math.sin(p * Math.PI) * 16;
    const pulse = Math.sin(p * Math.PI);
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.globalAlpha = Math.max(0, pulse * 0.96);

    // Outer gilded astrolabe / violet necromancy sigil ring
    ctx.save();
    ctx.rotate(-p * Math.PI * 2.2 * dir);
    ctx.strokeStyle = isNecro ? '#a855f7' : '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 18 + pulse * 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner cyan-violet arcane / emerald spectral sigil ring
    ctx.save();
    ctx.rotate(p * Math.PI * 3.4 * dir);
    ctx.strokeStyle = isNecro ? '#2dd4bf' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 12 + pulse * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Star-crystal / soul-flame bloom
    const flare = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * pulse + 4);
    flare.addColorStop(0, '#ffffff');
    flare.addColorStop(0.4, isNecro ? '#2dd4bf' : '#38bdf8');
    flare.addColorStop(0.75, '#a855f7');
    flare.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(0, 0, 26 * pulse + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  // 5. ARCHER STYLE A (翡翠圣羽): Antique-gold curved elven bow + emerald fletched wind arrow + twin snap wave
  if (classId === 'archer') {
    const releaseP = kind === 'heavy_shot' ? 0.34 : 0.28;
    ctx.save();
    ctx.scale(dir, 1);
    ctx.translate(22, -6);

    if (p < releaseP) {
      const draw = p / releaseP;
      const pullX = -17 * draw;
      // Gilded elven bow arc silhouette
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(4, -26);
      ctx.quadraticCurveTo(18, 0, 4, 26);
      ctx.stroke();

      // Glowing emerald bowstring
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(4, -25);
      ctx.lineTo(pullX, 0);
      ctx.lineTo(4, 25);
      ctx.stroke();

      // Glowing nocked energy wind arrow
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = kind === 'heavy_shot' ? 3.6 : 2.5;
      ctx.beginPath();
      ctx.moveTo(pullX, 0);
      ctx.lineTo(25 + draw * 11, 0);
      ctx.stroke();

      const tipR = (kind === 'heavy_shot' ? 19 : 12) * draw + 3;
      const tipGlow = ctx.createRadialGradient(25 + draw * 9, 0, 1, 25 + draw * 9, 0, tipR);
      tipGlow.addColorStop(0, '#ffffff');
      tipGlow.addColorStop(0.48, '#34d399');
      tipGlow.addColorStop(0.82, '#fde04788');
      tipGlow.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(25 + draw * 9, 0, tipR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Twin emerald & antique-gold release shockwave rings
      const u = (p - releaseP) / (1 - releaseP);
      const fade = Math.max(0, 1 - u);
      ctx.globalAlpha = fade * 0.92;
      ctx.strokeStyle = kind === 'heavy_shot' ? '#fde047' : '#34d399';
      ctx.lineWidth = (kind === 'heavy_shot' ? 3.6 : 2.3) * fade;
      ctx.beginPath();
      ctx.ellipse(24 + u * 18, 0, 7 + u * 11, 14 + u * (kind === 'heavy_shot' ? 30 : 18), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.4 * fade;
      ctx.beginPath();
      ctx.ellipse(16 + u * 12, 0, 4 + u * 7, 10 + u * 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // 6. GUNNER STYLE A (秘法猎魔): Purple-gold arcane alchemy seal ring + starburst muzzle flash
  if (classId === 'gunner') {
    ctx.save();
    ctx.scale(dir, 1);
    const gunY = comboStep % 2 === 0 ? -10 : -2;
    const muzzleX = 36;

    if (kind === 'heavy_shot' && p < 0.3) {
      const c = p / 0.3;
      const r = 8 + c * 23;
      // Spinning violet-gold alchemy charge seal
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(muzzleX, gunY, r * 0.38, r * 0.95, 0, 0, Math.PI * 2);
      ctx.stroke();

      const cg = ctx.createRadialGradient(muzzleX, gunY, 2, muzzleX, gunY, r);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.42, '#fde047');
      cg.addColorStop(0.75, '#a855f7');
      cg.addColorStop(1, 'rgba(168,85,247,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(muzzleX, gunY, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const startP = kind === 'heavy_shot' ? 0.3 : 0;
      const u = Math.min(1, Math.max(0, (p - startP) / (kind === 'heavy_shot' ? 0.45 : 0.6)));
      const fade = Math.max(0, 1 - u);
      if (fade > 0.02) {
        const scale = kind === 'heavy_shot' ? 1.7 : 1.08;
        ctx.translate(muzzleX + u * 8, gunY);
        ctx.globalAlpha = fade;

        // Arcane violet-gold muzzle seal ring expanding on recoil
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.8 * fade;
        ctx.beginPath();
        ctx.ellipse(-2, 0, (4 + u * 6) * scale, (10 + u * 12) * scale, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Starburst flash
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const len = (i % 2 === 0 ? 27 : 8.5) * scale * (0.65 + fade * 0.45);
          const px = Math.cos(ang) * len;
          const py = Math.sin(ang) * len * (i === 0 ? 1.24 : 0.72);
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
