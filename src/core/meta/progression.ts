import { HEROES } from '../data/heroes'
import type { GameState, MapDef, Tower } from '../types'

/** Niveau de maîtrise maximum d'un héros (progression méta, entre les manches). */
export const MAX_MASTERY = 10
/** Bonus de dégâts permanent par niveau de maîtrise. */
export const MASTERY_DAMAGE_PER_LEVEL = 0.03

export interface HeroMastery {
  xp: number
}

export interface MapProgress {
  bestWave: number
  cleared: boolean
}

export interface SaveData {
  version: 1
  renown: number
  mastery: Record<string, HeroMastery>
  maps: Record<string, MapProgress>
  settings: { sound: boolean; speed: number }
}

export function emptySave(): SaveData {
  return {
    version: 1,
    renown: 0,
    mastery: {},
    maps: {},
    settings: { sound: true, speed: 1 },
  }
}

/** XP cumulée nécessaire pour atteindre un niveau de maîtrise. */
export function masteryXpForLevel(level: number): number {
  if (level <= 1) return 0
  return Math.round(320 * Math.pow(level - 1, 1.7))
}

export function masteryLevel(xp: number): number {
  let level = 1
  while (level < MAX_MASTERY && xp >= masteryXpForLevel(level + 1)) level++
  return level
}

export function masteryProgress(xp: number): { level: number; into: number; needed: number } {
  const level = masteryLevel(xp)
  if (level >= MAX_MASTERY) return { level, into: 1, needed: 1 }
  const base = masteryXpForLevel(level)
  const next = masteryXpForLevel(level + 1)
  return { level, into: xp - base, needed: next - base }
}

export function masteryDamageMult(save: SaveData, heroId: string): number {
  const xp = save.mastery[heroId]?.xp ?? 0
  return (masteryLevel(xp) - 1) * MASTERY_DAMAGE_PER_LEVEL
}

export function unlockedHeroes(save: SaveData): Set<string> {
  return new Set(HEROES.filter((h) => h.unlockRenown <= save.renown).map((h) => h.id))
}

export function nextUnlock(save: SaveData): { hero: string; renown: number } | null {
  const locked = HEROES.filter((h) => h.unlockRenown > save.renown).sort(
    (a, b) => a.unlockRenown - b.unlockRenown,
  )
  if (locked.length === 0) return null
  return { hero: locked[0].id, renown: locked[0].unlockRenown }
}

export interface RunReward {
  renown: number
  /** XP de maîtrise gagnée, par héros. */
  masteryXp: Record<string, number>
  wavesCleared: number
  victory: boolean
}

/**
 * Récompenses de fin de manche.
 * La renommée dépend des vagues franchies et des vies restantes ;
 * la maîtrise récompense chaque héros au prorata des dégâts qu'il a infligés.
 */
export function computeRunReward(state: GameState, map: MapDef): RunReward {
  const wavesCleared = state.waveIndex
  const victory = state.phase === 'victory'
  const base = wavesCleared * 6 + Math.max(0, state.lives) * 2
  // Les cartes plus longues sont plus difficiles : elles rapportent davantage.
  const difficultyBonus = map.waves.length >= 20 ? 1.35 : 1
  const renown = Math.round(base * (victory ? 1.6 : 1) * difficultyBonus)

  const masteryXp: Record<string, number> = {}
  for (const tower of state.towers) {
    masteryXp[tower.heroId] = (masteryXp[tower.heroId] ?? 0) + towerMasteryXp(tower)
  }
  return { renown, masteryXp, wavesCleared, victory }
}

function towerMasteryXp(tower: Tower): number {
  // Une tour de haut niveau qui a beaucoup frappé rapporte plus de maîtrise.
  return Math.round(tower.damageDealt / 40 + tower.level * 12 + tower.kills * 2)
}

export function applyRunReward(save: SaveData, mapId: string, reward: RunReward): SaveData {
  const next: SaveData = {
    ...save,
    renown: save.renown + reward.renown,
    mastery: { ...save.mastery },
    maps: { ...save.maps },
  }
  for (const [heroId, xp] of Object.entries(reward.masteryXp)) {
    const current = next.mastery[heroId]?.xp ?? 0
    next.mastery[heroId] = { xp: current + xp }
  }
  const progress = next.maps[mapId] ?? { bestWave: 0, cleared: false }
  next.maps[mapId] = {
    bestWave: Math.max(progress.bestWave, reward.wavesCleared),
    cleared: progress.cleared || reward.victory,
  }
  return next
}
