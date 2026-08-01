import { describe, expect, it } from 'vitest'
import { enemyDef } from '../src/core/data/enemies'
import { damageEnemy, mitigate, physicalMultiplier } from '../src/core/sim/combat'
import type { Enemy } from '../src/core/types'

function makeEnemy(hp: number, shield = 0): Enemy {
  return {
    id: 1,
    defId: 'grunt',
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    pos: { x: 0, y: 0 },
    wpIndex: 1,
    progress: 0,
    slowFactor: 1,
    slowRemaining: 0,
    alive: true,
    spawnOrder: 1,
  }
}

describe('atténuation des dégâts', () => {
  it('réduit les dégâts physiques selon l’armure', () => {
    expect(physicalMultiplier(0)).toBe(1)
    expect(physicalMultiplier(100)).toBeCloseTo(0.5, 6)
    expect(physicalMultiplier(-50)).toBe(1)
  })

  it('applique la pénétration d’armure', () => {
    const brute = enemyDef('brute')
    const sansPen = mitigate(100, 'physical', brute, 0)
    const avecPen = mitigate(100, 'physical', brute, brute.armor)
    expect(avecPen).toBeGreaterThan(sansPen)
    expect(avecPen).toBeCloseTo(100, 6)
  })

  it('applique la résistance magique, plafonnée à 90 %', () => {
    const wisp = enemyDef('wisp')
    expect(mitigate(100, 'magic', wisp, 0)).toBeCloseTo(40, 6)
    expect(mitigate(100, 'magic', { ...wisp, magicResist: 5 }, 0)).toBeCloseTo(10, 6)
  })

  it('ignore toute résistance pour les dégâts purs', () => {
    expect(mitigate(100, 'pure', enemyDef('warlord-boss'), 0)).toBe(100)
  })
})

describe('application des dégâts', () => {
  it('consomme le bouclier avant les points de vie', () => {
    const enemy = makeEnemy(100, 50)
    const result = damageEnemy(enemy, 30)
    expect(result.applied).toBe(30)
    expect(enemy.shield).toBe(20)
    expect(enemy.hp).toBe(100)
    expect(result.killed).toBe(false)
  })

  it('déborde du bouclier vers les points de vie', () => {
    const enemy = makeEnemy(100, 50)
    damageEnemy(enemy, 80)
    expect(enemy.shield).toBe(0)
    expect(enemy.hp).toBe(70)
  })

  it('tue et ne compte pas les dégâts en excès', () => {
    const enemy = makeEnemy(40)
    const result = damageEnemy(enemy, 999)
    expect(result.killed).toBe(true)
    expect(result.applied).toBe(40)
    expect(enemy.alive).toBe(false)
    expect(enemy.hp).toBe(0)
  })

  it('ne frappe pas un ennemi déjà mort', () => {
    const enemy = makeEnemy(10)
    damageEnemy(enemy, 10)
    expect(damageEnemy(enemy, 10).applied).toBe(0)
  })
})
