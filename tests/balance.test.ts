import { describe, expect, it } from 'vitest'
import { mapDef } from '../src/core/data/maps'
import { autoplay, rankedBuildSites } from '../src/core/sim/autoplay'
import { GameSim } from '../src/core/sim/GameSim'
import { emptySave, masteryXpForLevel, masteryDamageMult } from '../src/core/meta/progression'

/**
 * Garde-fous d'équilibrage : la première carte doit rester accessible,
 * la seconde doit résister à un jeu naïf sans être hors de portée.
 */
describe('équilibrage', () => {
  it('classe les emplacements par couverture du chemin', () => {
    const sim = new GameSim(mapDef('pierregris'))
    const sites = rankedBuildSites(sim)
    expect(sites.length).toBeGreaterThan(20)
    const coverage = (t: { x: number; y: number }) =>
      sim.map.waypoints.filter((wp) => Math.hypot(wp.x - (t.x + 0.5), wp.y - (t.y + 0.5)) <= 3.4)
        .length
    expect(coverage(sites[0])).toBeGreaterThanOrEqual(coverage(sites[sites.length - 1]))
  })

  it('rend la première carte franchissable en jeu simple', () => {
    for (const seed of [1, 2, 3]) {
      const result = autoplay(mapDef('pierregris'), { seed, heroes: ['archer', 'frost'] })
      expect(result.victory, `graine ${seed}`).toBe(true)
      expect(result.lives).toBeGreaterThan(0)
    }
  })

  it('garde la seconde carte exigeante mais atteignable', () => {
    const result = autoplay(mapDef('ombrelune'), { seed: 3, heroes: ['archer', 'frost', 'ballista'] })
    expect(result.wavesCleared).toBeGreaterThanOrEqual(10)
    expect(result.wavesCleared).toBeLessThanOrEqual(mapDef('ombrelune').waves.length)
  })

  it('rend la seconde carte plus abordable avec la maîtrise méta', () => {
    const save = emptySave()
    for (const hero of ['archer', 'frost', 'ballista']) {
      save.mastery[hero] = { xp: masteryXpForLevel(10) }
    }
    const nu = autoplay(mapDef('ombrelune'), { seed: 3, heroes: ['archer', 'frost', 'ballista'] })
    const maitrise = autoplay(mapDef('ombrelune'), {
      seed: 3,
      heroes: ['archer', 'frost', 'ballista'],
      masteryDamageMult: (heroId) => masteryDamageMult(save, heroId),
    })
    expect(maitrise.wavesCleared).toBeGreaterThanOrEqual(nu.wavesCleared)
    expect(maitrise.lives).toBeGreaterThanOrEqual(nu.lives)
  })

  it('perd la partie si le joueur ne construit rien', () => {
    const result = autoplay(mapDef('pierregris'), { seed: 1, heroes: [] })
    expect(result.victory).toBe(false)
    expect(result.lives).toBe(0)
  })
})
