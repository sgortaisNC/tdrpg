import { describe, expect, it } from 'vitest'
import { mapDef } from '../src/core/data/maps'
import { HEROES } from '../src/core/data/heroes'
import {
  MASTERY_DAMAGE_PER_LEVEL,
  MAX_MASTERY,
  applyRunReward,
  computeRunReward,
  emptySave,
  masteryDamageMult,
  masteryLevel,
  masteryProgress,
  masteryXpForLevel,
  nextUnlock,
  unlockedHeroes,
} from '../src/core/meta/progression'
import type { GameState, Tower } from '../src/core/types'

function tower(heroId: string, over: Partial<Tower> = {}): Tower {
  return {
    id: 1,
    heroId,
    tile: { x: 0, y: 0 },
    level: 5,
    xp: 0,
    cooldown: 0,
    talents: [],
    pendingTalentLevel: null,
    targeting: 'first',
    kills: 20,
    damageDealt: 4000,
    investedGold: 200,
    ...over,
  }
}

function state(over: Partial<GameState> = {}): GameState {
  return {
    time: 300,
    gold: 100,
    lives: 12,
    phase: 'defeat',
    waveIndex: 8,
    nextWaveIn: 0,
    enemies: [],
    towers: [tower('archer'), tower('frost', { id: 2, level: 3, damageDealt: 1200, kills: 6 })],
    projectiles: [],
    totalDamage: 5200,
    leaks: 3,
    goldEarned: 900,
    ...over,
  }
}

describe('maîtrise des héros', () => {
  it('progresse par paliers croissants', () => {
    expect(masteryLevel(0)).toBe(1)
    expect(masteryXpForLevel(1)).toBe(0)
    for (let level = 2; level < MAX_MASTERY; level++) {
      expect(masteryXpForLevel(level + 1)).toBeGreaterThan(masteryXpForLevel(level))
      expect(masteryLevel(masteryXpForLevel(level))).toBe(level)
      expect(masteryLevel(masteryXpForLevel(level) - 1)).toBe(level - 1)
    }
  })

  it('plafonne au niveau maximum', () => {
    expect(masteryLevel(10_000_000)).toBe(MAX_MASTERY)
    expect(masteryProgress(10_000_000)).toEqual({ level: MAX_MASTERY, into: 1, needed: 1 })
  })

  it('convertit la maîtrise en bonus de dégâts', () => {
    const save = emptySave()
    expect(masteryDamageMult(save, 'archer')).toBe(0)
    save.mastery.archer = { xp: masteryXpForLevel(4) }
    expect(masteryDamageMult(save, 'archer')).toBeCloseTo(3 * MASTERY_DAMAGE_PER_LEVEL, 6)
  })

  it('expose une progression lisible vers le niveau suivant', () => {
    const p = masteryProgress(masteryXpForLevel(3) + 10)
    expect(p.level).toBe(3)
    expect(p.into).toBe(10)
    expect(p.needed).toBe(masteryXpForLevel(4) - masteryXpForLevel(3))
  })
})

describe('déverrouillage des héros', () => {
  it('ne donne au départ que les héros gratuits', () => {
    const unlocked = unlockedHeroes(emptySave())
    expect(unlocked.has('archer')).toBe(true)
    expect(unlocked.has('warlord')).toBe(false)
    expect(unlocked.size).toBe(HEROES.filter((h) => h.unlockRenown === 0).length)
  })

  it('débloque tout avec assez de renommée', () => {
    expect(unlockedHeroes({ ...emptySave(), renown: 99_999 }).size).toBe(HEROES.length)
    expect(nextUnlock({ ...emptySave(), renown: 99_999 })).toBeNull()
  })

  it('annonce le prochain déverrouillage', () => {
    const next = nextUnlock(emptySave())
    expect(next).not.toBeNull()
    expect(next!.renown).toBeGreaterThan(0)
  })
})

describe('récompenses de manche', () => {
  it('récompense les vagues franchies et les vies restantes', () => {
    const petit = computeRunReward(state({ waveIndex: 2, lives: 2 }), mapDef('pierregris'))
    const grand = computeRunReward(state({ waveIndex: 12, lives: 18 }), mapDef('pierregris'))
    expect(grand.renown).toBeGreaterThan(petit.renown)
  })

  it('bonifie la victoire et les cartes difficiles', () => {
    const defeat = computeRunReward(state(), mapDef('pierregris'))
    const victory = computeRunReward(state({ phase: 'victory' }), mapDef('pierregris'))
    const hard = computeRunReward(state(), mapDef('ombrelune'))
    expect(victory.renown).toBeGreaterThan(defeat.renown)
    expect(hard.renown).toBeGreaterThan(defeat.renown)
  })

  it('répartit l’XP de maîtrise selon les tours utilisées', () => {
    const reward = computeRunReward(state(), mapDef('pierregris'))
    expect(reward.masteryXp.archer).toBeGreaterThan(reward.masteryXp.frost)
    expect(reward.masteryXp.ballista).toBeUndefined()
  })

  it('cumule les récompenses dans la sauvegarde sans muter l’ancienne', () => {
    const save = emptySave()
    const reward = computeRunReward(state({ phase: 'victory' }), mapDef('pierregris'))
    const next = applyRunReward(save, 'pierregris', reward)

    expect(save.renown).toBe(0)
    expect(save.mastery).toEqual({})
    expect(next.renown).toBe(reward.renown)
    expect(next.mastery.archer.xp).toBe(reward.masteryXp.archer)
    expect(next.maps.pierregris).toEqual({ bestWave: reward.wavesCleared, cleared: true })

    const again = applyRunReward(next, 'pierregris', reward)
    expect(again.mastery.archer.xp).toBe(reward.masteryXp.archer * 2)
    expect(again.renown).toBe(reward.renown * 2)
  })

  it('conserve le meilleur score d’une carte', () => {
    const save = applyRunReward(
      emptySave(),
      'pierregris',
      computeRunReward(state({ waveIndex: 10, phase: 'victory' }), mapDef('pierregris')),
    )
    const worse = applyRunReward(
      save,
      'pierregris',
      computeRunReward(state({ waveIndex: 3 }), mapDef('pierregris')),
    )
    expect(worse.maps.pierregris).toEqual({ bestWave: 10, cleared: true })
  })
})
