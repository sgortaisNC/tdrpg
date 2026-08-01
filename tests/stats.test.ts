import { describe, expect, it } from 'vitest'
import { HEROES, MAX_TOWER_LEVEL, TALENT_LEVELS, heroDef } from '../src/core/data/heroes'
import { effectiveStats, selfStats, trainCost, xpToNextLevel } from '../src/core/sim/stats'
import type { Tower } from '../src/core/types'

function tower(heroId: string, over: Partial<Tower> = {}): Tower {
  return {
    id: 1,
    heroId,
    tile: { x: 0, y: 0 },
    level: 1,
    xp: 0,
    cooldown: 0,
    talents: [],
    pendingTalentLevel: null,
    targeting: 'first',
    kills: 0,
    damageDealt: 0,
    investedGold: 0,
    ...over,
  }
}

describe('données des héros', () => {
  it('donne un talent par palier, deux options chacun', () => {
    for (const hero of HEROES) {
      expect(hero.talents.map((t) => t.level)).toEqual(TALENT_LEVELS)
      for (const tier of hero.talents) {
        expect(tier.options).toHaveLength(2)
        expect(tier.options[0].id).not.toBe(tier.options[1].id)
      }
    }
  })

  it('n’a aucun identifiant de talent en doublon', () => {
    const ids = HEROES.flatMap((h) => h.talents.flatMap((t) => t.options.map((o) => o.id)))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('stats effectives', () => {
  it('monte en puissance avec le niveau', () => {
    const lv1 = selfStats(tower('archer'))
    const lv10 = selfStats(tower('archer', { level: MAX_TOWER_LEVEL }))
    expect(lv10.damage).toBeGreaterThan(lv1.damage * 2)
    expect(lv10.attackSpeed).toBeGreaterThan(lv1.attackSpeed)
    expect(lv10.range).toBeGreaterThan(lv1.range)
  })

  it('applique les talents multiplicatifs et additifs', () => {
    const base = selfStats(tower('archer', { level: 3 }))
    const rapide = selfStats(tower('archer', { level: 3, talents: ['archer-volley'] }))
    const longue = selfStats(tower('archer', { level: 3, talents: ['archer-eagle'] }))
    expect(rapide.attackSpeed).toBeCloseTo(base.attackSpeed * 1.25, 6)
    expect(longue.range).toBeCloseTo(base.range + 1.2, 6)
  })

  it('débloque le tir antiaérien via un talent', () => {
    expect(selfStats(tower('ballista')).targetsAir).toBe(false)
    expect(selfStats(tower('ballista', { talents: ['ballista-flak'] })).targetsAir).toBe(true)
  })

  it('garde le meilleur ralentissement', () => {
    const stats = selfStats(tower('frost', { talents: ['frost-deep', 'frost-absolute'] }))
    expect(stats.slow?.factor).toBeCloseTo(0.25, 6)
    expect(stats.slow?.duration).toBeCloseTo(2.4, 6)
  })

  it('applique le bonus de maîtrise aux dégâts', () => {
    const base = selfStats(tower('archer'))
    const maitrise = selfStats(tower('archer'), 0.3)
    expect(maitrise.damage).toBeCloseTo(base.damage * 1.3, 6)
  })

  it('route les talents d’aura vers l’aura et non vers les tirs', () => {
    const base = selfStats(tower('warlord'))
    const drums = selfStats(tower('warlord', { talents: ['warlord-drums'] }))
    expect(drums.attackSpeed).toBeCloseTo(base.attackSpeed, 6)
    expect(drums.auraAttackSpeedMult).toBeCloseTo(base.auraAttackSpeedMult + 0.1, 6)
  })
})

describe('auras', () => {
  it('booste les tours voisines mais pas la tour elle-même', () => {
    const archer = tower('archer', { id: 1, tile: { x: 0, y: 0 } })
    const support = tower('warlord', { id: 2, tile: { x: 1, y: 0 } })
    const aura = heroDef('warlord').aura!

    const seul = effectiveStats(archer, [archer])
    const soutenu = effectiveStats(archer, [archer, support])
    expect(soutenu.damage).toBeCloseTo(seul.damage * (1 + aura.damageMult), 6)
    expect(soutenu.attackSpeed).toBeCloseTo(seul.attackSpeed * (1 + aura.attackSpeedMult), 6)

    const supportSeul = effectiveStats(support, [archer, support])
    expect(supportSeul.damage).toBeCloseTo(selfStats(support).damage, 6)
  })

  it('n’a aucun effet hors de portée', () => {
    const archer = tower('archer', { id: 1, tile: { x: 0, y: 0 } })
    const support = tower('warlord', { id: 2, tile: { x: 12, y: 9 } })
    expect(effectiveStats(archer, [archer, support]).damage).toBeCloseTo(
      effectiveStats(archer, [archer]).damage,
      6,
    )
  })
})

describe('courbes de progression', () => {
  it('demande de plus en plus d’XP', () => {
    for (let level = 1; level < MAX_TOWER_LEVEL - 1; level++) {
      expect(xpToNextLevel(level + 1)).toBeGreaterThan(xpToNextLevel(level))
    }
    expect(xpToNextLevel(MAX_TOWER_LEVEL)).toBe(Infinity)
  })

  it('rend l’entraînement de plus en plus cher', () => {
    expect(trainCost('archer', 4)).toBeGreaterThan(trainCost('archer', 1))
  })
})
