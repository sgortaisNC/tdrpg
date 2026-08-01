import { heroDef } from '../data/heroes'
import { isBuildable } from '../map'
import type { MapDef, Vec2 } from '../types'
import { GameSim, type SimConfig } from './GameSim'

/**
 * Pilote automatique : sert de mode démonstration et de garde-fou d'équilibrage
 * (les tests vérifient qu'une stratégie raisonnable reste viable).
 */
export interface AutoplayOptions extends SimConfig {
  /** Héros construits, par ordre de priorité. */
  heroes?: string[]
  /** Durée maximale simulée, en secondes. */
  maxSeconds?: number
  /** Or gardé en réserve avant d'entraîner une tour. */
  reserve?: number
}

export interface AutoplayResult {
  victory: boolean
  wavesCleared: number
  lives: number
  towers: { heroId: string; level: number; kills: number; damage: number }[]
  seconds: number
}

const DT = 1 / 60
const DECISION_INTERVAL = 0.5

/** Cases constructibles triées par longueur de chemin couverte. */
export function rankedBuildSites(sim: GameSim, range = 3.4): Vec2[] {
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
  return scored.map((s) => s.tile)
}

export function autoplay(def: MapDef, options: AutoplayOptions = {}): AutoplayResult {
  const heroes = options.heroes ?? ['archer', 'frost', 'ballista']
  const maxSeconds = options.maxSeconds ?? 1800
  const reserve = options.reserve ?? 60
  const sim = new GameSim(def, options)
  const sites = rankedBuildSites(sim)

  let nextDecision = 0
  const steps = Math.round(maxSeconds / DT)

  for (let i = 0; i < steps; i++) {
    sim.tick(DT)
    sim.drainEvents()
    if (sim.state.phase === 'victory' || sim.state.phase === 'defeat') break
    if (sim.state.time < nextDecision) continue
    nextDecision = sim.state.time + DECISION_INTERVAL
    decide(sim, heroes, sites, reserve)
  }

  return {
    victory: sim.state.phase === 'victory',
    wavesCleared: sim.state.waveIndex,
    lives: sim.state.lives,
    towers: sim.state.towers.map((t) => ({
      heroId: t.heroId,
      level: t.level,
      kills: t.kills,
      damage: Math.round(t.damageDealt),
    })),
    seconds: Math.round(sim.state.time),
  }
}

function decide(sim: GameSim, heroes: string[], sites: Vec2[], reserve: number): void {
  // 1. Un talent en attente gèle la tour : le résoudre en priorité.
  for (const tower of sim.state.towers) {
    if (tower.pendingTalentLevel === null) continue
    const tier = heroDef(tower.heroId).talents.find((t) => t.level === tower.pendingTalentLevel)
    if (tier) sim.chooseTalent(tower.id, tier.options[0].id)
  }

  // 2. Étendre la couverture tant qu'il reste de bonnes cases.
  for (const heroId of heroes) {
    if (sim.state.gold < heroDef(heroId).cost + reserve) continue
    const site = sites.find((tile) => sim.canBuild(heroId, tile) === 'ok')
    if (site) {
      sim.build(heroId, site)
      return
    }
  }

  // 3. Sinon, renforcer la tour la plus faible.
  const trainable = sim.state.towers
    .filter((t) => t.pendingTalentLevel === null)
    .sort((a, b) => a.level - b.level || a.id - b.id)
  for (const tower of trainable) {
    if (sim.state.gold >= sim.trainCostOf(tower) + reserve && sim.train(tower.id)) return
  }
}
