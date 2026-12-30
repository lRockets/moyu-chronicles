import { EUDEMON_SPECIES } from './data';
import { Eudemon, EvolutionResult, RosterPet } from './types';

let petUidCounter = 1;

export function nextPetId(): string {
  return `pet_${Date.now().toString(36)}_${petUidCounter++}`;
}

export function getEvolutionStage(stars: number): 1 | 2 | 3 {
  if (stars >= 20) return 3;
  if (stars >= 10) return 2;
  return 1;
}

export function recalcEudemonStats(pet: Eudemon): Eudemon {
  const sp = EUDEMON_SPECIES[pet.speciesId] || EUDEMON_SPECIES.kailong;

  // Classic 魔域 star scoring formula:
  // Main growth score + initial attribute score + sub/luck score + thunder bonus (+100 = +1★) + rebirth bonus
  const thunderBonus = pet.isThunder ? 100 : 0;
  const rebirthBonus = pet.rebirthCount * 22;
  const luckBonus = Math.max(0, (pet.luck - 50) * 3);

  const starScore = Math.round(
    pet.mainGrowth * 8.5 +
      pet.initialScore +
      pet.subScore +
      thunderBonus +
      rebirthBonus +
      luckBonus
  );

  const stars = Math.round((starScore / 100) * 100) / 100;
  const stage = getEvolutionStage(stars);

  // Level + Star scaling
  const lvFactor = 1 + (pet.level - 1) * 0.085;
  const starFactor = 1 + stars * 0.145;
  const stageBonus = stage === 3 ? 1.25 : stage === 2 ? 1.12 : 1.0;
  const mult = lvFactor * starFactor * stageBonus;

  const prevMaxHp = pet.maxHp || sp.baseHp;
  const hpRatio = prevMaxHp > 0 ? Math.min(1, pet.hp / prevMaxHp) : 1;

  pet.starScore = starScore;
  pet.stars = stars;
  pet.evolutionStage = stage;
  pet.maxHp = Math.round(sp.baseHp * mult);
  pet.hp = pet.isDead ? 0 : Math.max(1, Math.round(pet.maxHp * hpRatio));
  pet.patk = Math.round(sp.basePatk * mult);
  pet.matk = Math.round(sp.baseMatk * mult);
  pet.pdef = Math.round(sp.basePdef * mult);
  pet.mdef = Math.round(sp.baseMdef * mult);
  pet.maxExp = Math.round(120 * Math.pow(1.16, pet.level - 1));

  return pet;
}

export function createEudemonFromSpecies(
  speciesId: string,
  options?: { starter?: boolean; x?: number; y?: number }
): Eudemon {
  const sp = EUDEMON_SPECIES[speciesId] || EUDEMON_SPECIES.kailong;

  // Roll authentic initial attributes!
  const rarityBoost =
    sp.rarity === 'legendary'
      ? 320
      : sp.rarity === 'epic'
      ? 145
      : sp.rarity === 'rare'
      ? 55
      : 10;

  const isSupreme = options?.starter ? false : Math.random() < (sp.rarity === 'legendary' ? 0.35 : 0.16);
  const isThunder = options?.starter ? false : Math.random() < (sp.rarity === 'legendary' ? 0.4 : 0.2);

  const mainGrowth = Math.round(
    sp.baseGrowth * (0.88 + Math.random() * 0.32) + (isSupreme ? 18 : 0)
  );
  const initialScore = Math.round(
    55 + rarityBoost + Math.random() * 110 + (isSupreme ? 120 : 0)
  );
  const subScore = Math.round(25 + Math.random() * 65);
  const luck = Math.round(52 + Math.random() * 24 + (isSupreme ? 12 : 0));

  const pet: Eudemon = {
    id: nextPetId(),
    speciesId: sp.id,
    name: sp.name,
    level: options?.starter ? 5 : 1,
    exp: 0,
    maxExp: 120,
    hp: sp.baseHp,
    maxHp: sp.baseHp,
    state: 'rest',
    isDead: false,
    rebirthCount: 0,
    luck,
    isThunder,
    isSupreme,
    mainGrowth,
    initialScore,
    subScore,
    starScore: 0,
    stars: 0,
    patk: sp.basePatk,
    matk: sp.baseMatk,
    pdef: sp.basePdef,
    mdef: sp.baseMdef,
    evolutionStage: 1,
    x: options?.x ?? 850,
    y: options?.y ?? 600,
    facing: 0,
    attackCd: 0,
    hurtFlash: 0,
    animPhase: Math.random() * 10,
  };

  recalcEudemonStats(pet);
  pet.hp = pet.maxHp;
  return pet;
}

export function canUseAsSubEudemon(mainPet: RosterPet, subPet: RosterPet): boolean {
  if (mainPet.id === subPet.id) return false;
  if (subPet.state !== 'rest') return false;
  const subSp = EUDEMON_SPECIES[subPet.speciesId];
  if (!subSp) return false;
  // Universal O / XO pets can feed ANY main pet!
  if (subSp.isUniversalSub) return true;
  // Same species can always evolve each other
  return mainPet.speciesId === subPet.speciesId;
}

export type EvolutionMode = 'main' | 'initial' | 'luck';

export function performEudemonEvolution(
  mainPet: Eudemon,
  subPet: Eudemon,
  mode: EvolutionMode,
  useLuckyClover: boolean
): EvolutionResult {
  const subSp = EUDEMON_SPECIES[subPet.speciesId];
  const beforeScore = mainPet.starScore;
  const beforeStars = mainPet.stars;
  const beforeStage = mainPet.evolutionStage;

  const cloverMult = useLuckyClover ? 1.6 : 1.0;
  const xoMult = subPet.speciesId === 'spirit_xo' ? 1.95 : subPet.speciesId === 'spirit_o' ? 1.25 : 1.35;
  const subBonus = Math.max(1, 1 + subPet.stars * 0.18);

  if (mode === 'main') {
    // 主属性幻化：核心涨星方式
    const growthGain = Math.round((8 + Math.random() * 7) * cloverMult * xoMult * subBonus);
    mainPet.mainGrowth += growthGain;
    mainPet.subScore += Math.round((12 + Math.random() * 14) * cloverMult);
  } else if (mode === 'initial') {
    // 初始属性幻化：取副宠较高初始评分并额外突破
    const targetInit = Math.max(mainPet.initialScore, subPet.initialScore);
    const gain = Math.round((55 + Math.random() * 55) * cloverMult * xoMult);
    mainPet.initialScore = targetInit + gain;
    if (subPet.isSupreme) mainPet.isSupreme = true;
  } else {
    // 幸运值与雷属性幻化
    const luckGain = Math.round((6 + Math.random() * 7) * cloverMult * (subPet.speciesId === 'spirit_xo' ? 1.5 : 1.0));
    mainPet.luck = Math.min(180, mainPet.luck + luckGain);
    mainPet.subScore += Math.round((35 + Math.random() * 35) * cloverMult * xoMult);
  }

  mainPet.rebirthCount += 1;

  // Chance to awaken Thunder attribute (雷属性 +1★)
  let becameThunder = false;
  if (!mainPet.isThunder) {
    const thunderChance =
      (subPet.isThunder ? 0.85 : 0.12) + (useLuckyClover ? 0.16 : 0) + (mode === 'luck' ? 0.18 : 0);
    if (Math.random() < thunderChance) {
      mainPet.isThunder = true;
      becameThunder = true;
    }
  }

  // Classic 魔域 mechanic: evolving grants a small level-reset feel?
  // For smoother web ARPG fun, keep at least 85% level so players never feel punished mid-combat,
  // and full-heal the evolved pet!
  mainPet.isDead = false;
  recalcEudemonStats(mainPet);
  mainPet.hp = mainPet.maxHp;

  const scoreGain = mainPet.starScore - beforeScore;
  const evolvedStageUp = mainPet.evolutionStage > beforeStage;

  const modeLabel =
    mode === 'main' ? '主属性幻化' : mode === 'initial' ? '初始属性幻化' : '幸运灵性幻化';

  const extras: string[] = [];
  if (becameThunder) extras.push('⚡觉醒稀有【雷属性】(+1.00★)!');
  if (evolvedStageUp) {
    extras.push(
      mainPet.evolutionStage === 3
        ? '🔥 突破 20★ 晋升【神域完全体】形态!'
        : '✨ 突破 10★ 晋升【二次进化】形态!'
    );
  }

  return {
    success: true,
    mainBeforeStars: beforeStars,
    mainAfterStars: mainPet.stars,
    scoreGain,
    evolvedStageUp,
    becameThunder,
    message: `${modeLabel}成功！评分 +${scoreGain}（${beforeStars.toFixed(2)}★ → ${mainPet.stars.toFixed(2)}★）${
      extras.length ? ' ' + extras.join(' ') : ''
    }`,
  };
}

export function grantEudemonExp(pet: Eudemon, amount: number): boolean {
  if (pet.isDead) return false;
  pet.exp += amount;
  let leveled = false;
  while (pet.exp >= pet.maxExp && pet.level < 130) {
    pet.exp -= pet.maxExp;
    pet.level += 1;
    recalcEudemonStats(pet);
    pet.hp = pet.maxHp;
    leveled = true;
  }
  return leveled;
}
