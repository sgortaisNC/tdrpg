import { describe, expect, it } from 'vitest'
import { mapDef } from '../src/core/data/maps'
import { GameSim, SELL_REFUND } from '../src/core/sim/GameSim'
import { isBuildable } from '../src/core/map'
import { heroDef } from '../src/core/data/heroes'
import type { SimEvent, Vec2 } from '../src/core/types'

const DT = 1 / 60

function run(sim: GameSim, seconds: number): SimEvent[] {
  const collected: SimEvent[] = []
  const steps = Math.round(seconds / DT)
  for (let i = 0; i < steps; i++) {
    sim.tick(DT)
    collected.push(...sim.drainEvents())
  }
  return collected
}

/** Avance la simulation jusqu'à ce qu'un évènement attendu survienne. */
function runUntil(
  sim: GameSim,
  predicate: (e: SimEvent) => boolean,
  maxSeconds = 120,
): SimEvent[] {
  const collected: SimEvent[] = []
  const steps = Math.round(maxSeconds / DT)
  for (let i = 0; i < steps; i++) {
    sim.tick(DT)
    const batch = sim.drainEvents()
    collected.push(...batch)
    if (batch.some(predicate)) break
  }
  return collected
}

/** Une salve d'évènements par tick, pour observer ce qui se passe simultanément. */
function runTicks(sim: GameSim, seconds: number): SimEvent[][] {
  const out: SimEvent[][] = []
  const steps = Math.round(seconds / DT)
  for (let i = 0; i < steps; i++) {
    sim.tick(DT)
    out.push(sim.drainEvents())
  }
  return out
}

/**
 * Meilleurs emplacements de tour : les cases constructibles qui couvrent
 * le plus de chemin (ce que ferait un joueur correct).
 */
function bestTiles(sim: GameSim, count: number, range = 3.2): Vec2[] {
  const scored: { tile: Vec2; covered: number }[] = []
  for (let y = 0; y < sim.map.height; y++) {
    for (let x = 0; x < sim.map.width; x++) {
      if (!isBuildable(sim.map, { x, y })) continue
      const covered = sim.map.waypoints.filter(
        (wp) => Math.hypot(wp.x - (x + 0.5), wp.y - (y + 0.5)) <= range,
      ).length
      if (covered > 0) scored.push({ tile: { x, y }, covered })
    }
  }
  scored.sort((a, b) => b.covered - a.covered || a.tile.y - b.tile.y || a.tile.x - b.tile.x)
  return scored.slice(0, count).map((s) => s.tile)
}

function newSim(seed = 7) {
  return new GameSim(mapDef('pierregris'), { seed })
}

describe('mise en place', () => {
  it('démarre en phase de construction avec l’or et les vies de la carte', () => {
    const sim = newSim()
    const def = mapDef('pierregris')
    expect(sim.state.phase).toBe('building')
    expect(sim.state.gold).toBe(def.startGold)
    expect(sim.state.lives).toBe(def.lives)
    expect(sim.wavesTotal).toBe(def.waves.length)
  })

  it('accorde les bonus de méta', () => {
    const sim = new GameSim(mapDef('pierregris'), { extraGold: 100, extraLives: 5 })
    expect(sim.state.gold).toBe(mapDef('pierregris').startGold + 100)
    expect(sim.state.lives).toBe(mapDef('pierregris').lives + 5)
  })
})

describe('construction', () => {
  it('construit sur le sol, débite l’or', () => {
    const sim = newSim()
    const tile = bestTiles(sim, 1)[0]
    const gold = sim.state.gold
    const tower = sim.build('archer', tile)
    expect(tower).not.toBeNull()
    expect(sim.state.gold).toBe(gold - heroDef('archer').cost)
    expect(sim.towerAt(tile)?.id).toBe(tower!.id)
  })

  it('refuse le chemin, les doublons, l’or manquant et les héros verrouillés', () => {
    const sim = new GameSim(mapDef('pierregris'), { unlocked: new Set(['archer']) })
    const path = sim.map.waypoints[4]
    expect(sim.canBuild('archer', { x: Math.floor(path.x), y: Math.floor(path.y) })).toBe(
      'not-buildable',
    )
    const tile = bestTiles(sim, 1)[0]
    sim.build('archer', tile)
    expect(sim.canBuild('archer', tile)).toBe('occupied')
    expect(sim.canBuild('ballista', bestTiles(sim, 2)[1])).toBe('locked')

    sim.state.gold = 0
    expect(sim.canBuild('archer', bestTiles(sim, 3)[2])).toBe('no-gold')
    expect(sim.build('archer', bestTiles(sim, 3)[2])).toBeNull()
  })

  it('rembourse une partie de l’or investi à la vente', () => {
    const sim = newSim()
    const tile = bestTiles(sim, 1)[0]
    const tower = sim.build('archer', tile)!
    const gold = sim.state.gold
    expect(sim.sell(tower.id)).toBe(true)
    expect(sim.state.gold).toBe(gold + Math.floor(heroDef('archer').cost * SELL_REFUND))
    expect(sim.towerAt(tile)).toBeUndefined()
    expect(sim.sell(tower.id)).toBe(false)
  })
})

describe('vagues', () => {
  it('démarre automatiquement après le temps de préparation', () => {
    const sim = newSim()
    const events = run(sim, 26)
    expect(events.some((e) => e.type === 'waveStart')).toBe(true)
    expect(sim.state.phase).toBe('wave')
    expect(sim.state.enemies.length).toBeGreaterThan(0)
  })

  it('récompense le lancement anticipé', () => {
    const sim = newSim()
    const gold = sim.state.gold
    expect(sim.startNextWave()).toBe(true)
    expect(sim.state.gold).toBeGreaterThan(gold)
    expect(sim.state.phase).toBe('wave')
    expect(sim.startNextWave()).toBe(false)
  })

  it('fait perdre des vies quand rien ne défend', () => {
    const sim = newSim()
    sim.startNextWave()
    const events = run(sim, 120)
    expect(events.some((e) => e.type === 'leak')).toBe(true)
    expect(sim.state.lives).toBeLessThan(mapDef('pierregris').lives)
    expect(sim.state.leaks).toBeGreaterThan(0)
  })

  it('nettoie la vague et enchaîne sur la phase de construction', () => {
    const sim = newSim()
    for (const tile of bestTiles(sim, 4)) sim.build('archer', tile)
    sim.startNextWave()
    const events = runUntil(sim, (e) => e.type === 'waveClear')
    const clear = events.find((e) => e.type === 'waveClear')
    expect(clear).toEqual({ type: 'waveClear', wave: 1, reward: mapDef('pierregris').waves[0].rewardGold })
    expect(sim.state.lives).toBe(mapDef('pierregris').lives)
    expect(sim.state.waveIndex).toBe(1)
    expect(sim.state.phase).toBe('building')
  })
})

describe('combat', () => {
  it('tue des ennemis, rapporte de l’or et de l’XP à la tour', () => {
    const sim = newSim()
    const tower = sim.build('archer', bestTiles(sim, 1)[0])!
    sim.startNextWave()
    const events = run(sim, 60)
    expect(events.some((e) => e.type === 'kill')).toBe(true)
    expect(tower.kills).toBeGreaterThan(0)
    expect(tower.damageDealt).toBeGreaterThan(0)
    expect(sim.state.goldEarned).toBeGreaterThan(0)
    expect(tower.level + tower.xp).toBeGreaterThan(1)
  })

  it('ne cible pas les volants sans tir antiaérien', () => {
    const sim = newSim()
    const tower = sim.build('ballista', bestTiles(sim, 1)[0])!
    sim.state.waveIndex = 7 // vague 8 : uniquement des vouivres
    sim.startNextWave()
    run(sim, 25)
    expect(sim.state.enemies.length).toBeGreaterThan(0)
    expect(sim.state.enemies.every((e) => e.defId === 'wyrm')).toBe(true)
    expect(tower.damageDealt).toBe(0)
  })

  it('cible les volants avec le talent adéquat', () => {
    const sim = newSim()
    const tower = sim.build('ballista', bestTiles(sim, 1)[0])!
    tower.talents.push('ballista-flak')
    sim.state.waveIndex = 7
    sim.startNextWave()
    run(sim, 40)
    expect(tower.damageDealt).toBeGreaterThan(0)
  })

  it('ralentit les ennemis avec le mage de givre', () => {
    const sim = newSim()
    sim.build('frost', bestTiles(sim, 1)[0])
    sim.startNextWave()
    run(sim, 12)
    const ralenti = sim.state.enemies.some((e) => e.slowRemaining > 0 && e.slowFactor < 1)
    expect(ralenti).toBe(true)
  })

  it('touche plusieurs cibles d’un seul tir avec les dégâts de zone', () => {
    const sim = newSim()
    const bomber = sim.build('bomber', bestTiles(sim, 1)[0])!
    sim.startNextWave()
    const ticks = runTicks(sim, 30)
    const maxHitsInOneTick = Math.max(
      ...ticks.map((batch) => batch.filter((e) => e.type === 'hit').length),
    )
    expect(maxHitsInOneTick).toBeGreaterThan(1)
    expect(bomber.damageDealt).toBeGreaterThan(0)
  })

  it('fait ricocher le rayon de la sentinelle arcanique', () => {
    const sim = newSim()
    const arcanist = sim.build('arcanist', bestTiles(sim, 1)[0])!
    sim.startNextWave()
    const ticks = runTicks(sim, 30)
    const maxHitsInOneTick = Math.max(
      ...ticks.map((batch) => batch.filter((e) => e.type === 'hit').length),
    )
    expect(maxHitsInOneTick).toBeGreaterThan(1)
    expect(arcanist.damageDealt).toBeGreaterThan(0)
  })
})

describe('progression d’une tour', () => {
  it('monte de niveau contre de l’or et bloque au palier de talent', () => {
    const sim = newSim()
    sim.state.gold = 5000
    const tower = sim.build('archer', bestTiles(sim, 1)[0])!

    expect(sim.train(tower.id)).toBe(true)
    expect(tower.level).toBe(2)
    expect(sim.train(tower.id)).toBe(true)
    expect(tower.level).toBe(3)
    expect(tower.pendingTalentLevel).toBe(3)

    // Palier atteint : plus rien ne progresse avant le choix du talent.
    expect(sim.train(tower.id)).toBe(false)
    expect(sim.chooseTalent(tower.id, 'frost-deep')).toBe(false)
    expect(sim.chooseTalent(tower.id, 'archer-volley')).toBe(true)
    expect(tower.talents).toEqual(['archer-volley'])
    expect(tower.pendingTalentLevel).toBeNull()
    expect(sim.train(tower.id)).toBe(true)
    expect(tower.level).toBe(4)
  })

  it('plafonne au niveau maximum', () => {
    const sim = newSim()
    sim.state.gold = 100000
    const tower = sim.build('archer', bestTiles(sim, 1)[0])!
    for (let i = 0; i < 20; i++) {
      if (tower.pendingTalentLevel !== null) {
        const tier = heroDef('archer').talents.find((t) => t.level === tower.pendingTalentLevel)!
        sim.chooseTalent(tower.id, tier.options[0].id)
      }
      sim.train(tower.id)
    }
    expect(tower.level).toBe(10)
    expect(sim.train(tower.id)).toBe(false)
  })

  it('renforce réellement la tour après entraînement', () => {
    const sim = newSim()
    sim.state.gold = 5000
    const tower = sim.build('archer', bestTiles(sim, 1)[0])!
    const avant = sim.statsOf(tower).damage
    sim.train(tower.id)
    expect(sim.statsOf(tower).damage).toBeGreaterThan(avant)
  })

  it('émet un évènement quand un talent devient disponible', () => {
    const sim = newSim()
    sim.build('archer', bestTiles(sim, 3)[0])
    sim.build('archer', bestTiles(sim, 3)[1])
    sim.startNextWave()
    const events = run(sim, 200)
    expect(events.some((e) => e.type === 'levelUp')).toBe(true)
  })
})

describe('fin de manche', () => {
  it('déclare la défaite quand les vies tombent à zéro', () => {
    const sim = newSim()
    sim.state.lives = 1
    sim.startNextWave()
    const events = run(sim, 120)
    expect(sim.state.phase).toBe('defeat')
    expect(sim.state.lives).toBe(0)
    expect(events.some((e) => e.type === 'defeat')).toBe(true)
  })

  it('gèle la simulation après la fin', () => {
    const sim = newSim()
    sim.state.phase = 'defeat'
    const time = sim.state.time
    run(sim, 5)
    expect(sim.state.time).toBe(time)
  })

  it('déclare la victoire après la dernière vague', () => {
    const sim = newSim()
    sim.state.waveIndex = sim.wavesTotal - 1
    sim.state.towers.length = 0
    sim.state.lives = 9999
    sim.startNextWave()
    const events = run(sim, 400)
    expect(sim.state.phase).toBe('victory')
    expect(events.some((e) => e.type === 'victory')).toBe(true)
  })
})

describe('déterminisme', () => {
  it('produit deux manches identiques à graine et actions égales', () => {
    const play = (seed: number) => {
      const sim = new GameSim(mapDef('pierregris'), { seed })
      for (const tile of bestTiles(sim, 3)) sim.build('archer', tile)
      sim.startNextWave()
      run(sim, 60)
      return {
        gold: sim.state.gold,
        lives: sim.state.lives,
        damage: Math.round(sim.state.totalDamage),
        kills: sim.state.towers.map((t) => t.kills),
      }
    }
    expect(play(42)).toEqual(play(42))
  })
})
