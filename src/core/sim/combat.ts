import type { DamageType, Enemy, EnemyDef } from '../types'

/** Réduction physique de type MOBA : 100 / (100 + armure). */
export function physicalMultiplier(armor: number): number {
  const a = Math.max(0, armor)
  return 100 / (100 + a)
}

/** Dégâts réellement encaissés après armure / résistance magique. */
export function mitigate(
  raw: number,
  type: DamageType,
  def: EnemyDef,
  armorPen: number,
): number {
  if (type === 'pure') return raw
  if (type === 'physical') return raw * physicalMultiplier(def.armor - armorPen)
  const mr = Math.min(0.9, Math.max(0, def.magicResist))
  return raw * (1 - mr)
}

export interface DamageResult {
  /** Dégâts effectivement absorbés (bouclier + PV). */
  applied: number
  killed: boolean
}

/** Applique des dégâts déjà atténués : le bouclier absorbe avant les PV. */
export function damageEnemy(enemy: Enemy, amount: number): DamageResult {
  if (!enemy.alive || amount <= 0) return { applied: 0, killed: false }
  let remaining = amount
  let applied = 0

  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remaining)
    enemy.shield -= absorbed
    remaining -= absorbed
    applied += absorbed
  }
  if (remaining > 0) {
    const dealt = Math.min(enemy.hp, remaining)
    enemy.hp -= dealt
    applied += dealt
  }
  if (enemy.hp <= 0) {
    enemy.hp = 0
    enemy.alive = false
    return { applied, killed: true }
  }
  return { applied, killed: false }
}
