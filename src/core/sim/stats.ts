import { AURA_TALENT_IDS, MAX_TOWER_LEVEL, TALENT_BY_ID, heroDef } from '../data/heroes'
import type { DamageType, Tower } from '../types'

export interface EffectiveStats {
  damage: number
  damageType: DamageType
  attackSpeed: number
  range: number
  projectileSpeed: number
  splashRadius: number
  armorPen: number
  critChance: number
  critMult: number
  targetsAir: boolean
  chain: number
  goldPerKill: number
  slow?: { factor: number; duration: number }
  execute?: { threshold: number; bonusMult: number }
  auraRange: number
  auraAttackSpeedMult: number
  auraDamageMult: number
}

/** XP nécessaire pour passer du niveau `level` au suivant. */
export function xpToNextLevel(level: number): number {
  if (level >= MAX_TOWER_LEVEL) return Infinity
  return Math.round(52 * Math.pow(level, 1.55))
}

/** Coût en or d'un entraînement (montée de niveau payante). */
export function trainCost(heroId: string, level: number): number {
  return Math.round(heroDef(heroId).levelCost * (1 + (level - 1) * 0.55))
}

/**
 * Stats d'une tour sans les auras : base + niveaux + talents + maîtrise méta.
 * `masteryDamageMult` est un bonus additif (0.06 = +6 %).
 */
export function selfStats(tower: Tower, masteryDamageMult = 0): EffectiveStats {
  const def = heroDef(tower.heroId)
  const lv = tower.level - 1

  const stats: EffectiveStats = {
    damage: def.damage + def.perLevel.damage * lv,
    damageType: def.damageType,
    attackSpeed: def.attackSpeed + def.perLevel.attackSpeed * lv,
    range: def.range + def.perLevel.range * lv,
    projectileSpeed: def.projectileSpeed,
    splashRadius: def.splashRadius,
    armorPen: def.armorPen,
    critChance: def.critChance,
    critMult: def.critMult,
    targetsAir: def.targetsAir,
    chain: def.chain,
    goldPerKill: 0,
    slow: def.slow ? { ...def.slow } : undefined,
    auraRange: def.aura?.range ?? 0,
    auraAttackSpeedMult: def.aura?.attackSpeedMult ?? 0,
    auraDamageMult: def.aura?.damageMult ?? 0,
  }

  let damageMult = 1
  let attackSpeedMult = 1

  for (const talentId of tower.talents) {
    const talent = TALENT_BY_ID[talentId]
    if (!talent) continue
    // Les talents « aura » du soutien renforcent son aura, pas ses propres tirs.
    const toAura = AURA_TALENT_IDS.has(talentId) && stats.auraRange > 0

    for (const fx of talent.effects) {
      switch (fx.kind) {
        case 'damageMult':
          if (toAura) stats.auraDamageMult += fx.value
          else damageMult += fx.value
          break
        case 'attackSpeedMult':
          if (toAura) stats.auraAttackSpeedMult += fx.value
          else attackSpeedMult += fx.value
          break
        case 'rangeAdd':
          stats.range += fx.value
          if (stats.auraRange > 0) stats.auraRange += fx.value
          break
        case 'critChance':
          stats.critChance += fx.value
          break
        case 'critMult':
          stats.critMult += fx.value
          break
        case 'armorPen':
          stats.armorPen += fx.value
          break
        case 'splashAdd':
          stats.splashRadius += fx.value
          break
        case 'chain':
          stats.chain += fx.targets
          break
        case 'goldPerKill':
          stats.goldPerKill += fx.value
          break
        case 'antiAir':
          stats.targetsAir = true
          break
        case 'slow':
          stats.slow =
            !stats.slow || fx.factor < stats.slow.factor
              ? { factor: fx.factor, duration: fx.duration }
              : stats.slow
          break
        case 'execute':
          if (!stats.execute || fx.bonusMult > stats.execute.bonusMult) {
            stats.execute = { threshold: fx.threshold, bonusMult: fx.bonusMult }
          }
          break
      }
    }
  }

  stats.damage *= damageMult * (1 + masteryDamageMult)
  stats.attackSpeed *= attackSpeedMult
  return stats
}

/**
 * Stats finales : applique les auras des tours de soutien voisines.
 * Une tour ne bénéficie jamais de sa propre aura.
 */
export function effectiveStats(
  tower: Tower,
  towers: Tower[],
  masteryDamageMult: (heroId: string) => number = () => 0,
): EffectiveStats {
  const stats = selfStats(tower, masteryDamageMult(tower.heroId))
  let damageBonus = 0
  let speedBonus = 0

  for (const other of towers) {
    if (other.id === tower.id) continue
    const otherStats = selfStats(other, masteryDamageMult(other.heroId))
    if (otherStats.auraRange <= 0) continue
    const dx = other.tile.x - tower.tile.x
    const dy = other.tile.y - tower.tile.y
    if (Math.hypot(dx, dy) > otherStats.auraRange) continue
    damageBonus += otherStats.auraDamageMult
    speedBonus += otherStats.auraAttackSpeedMult
  }

  stats.damage *= 1 + damageBonus
  stats.attackSpeed *= 1 + speedBonus
  return stats
}
