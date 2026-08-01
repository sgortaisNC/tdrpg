import { enemyDef } from '../data/enemies'
import { MAX_TOWER_LEVEL, TALENT_LEVELS, heroDef } from '../data/heroes'
import { buildMap, isBuildable, type GameMap } from '../map'
import { Rng } from '../rng'
import type {
  Enemy,
  GameState,
  HitPayload,
  MapDef,
  Projectile,
  SimEvent,
  TargetingMode,
  Tower,
  Vec2,
} from '../types'
import { damageEnemy, mitigate } from './combat'
import { effectiveStats, trainCost, xpToNextLevel, type EffectiveStats } from './stats'

/** Temps de préparation avant la première vague, puis entre deux vagues. */
export const FIRST_BUILD_TIME = 25
export const BUILD_TIME = 15
/** Part de l'or investi rendue à la vente. */
export const SELL_REFUND = 0.7
/** Portée du ricochet, en tuiles. */
const CHAIN_RANGE = 1.8
/** Part des dégâts transmise aux cibles secondaires. */
const CHAIN_FALLOFF = 0.6
const SPLASH_FALLOFF = 0.7
/** Distance à laquelle un projectile est considéré comme touchant sa cible. */
const HIT_EPSILON = 0.14

export interface SimConfig {
  seed?: number
  /** Bonus de dégâts permanent par héros (0.06 = +6 %), issu de la maîtrise. */
  masteryDamageMult?: (heroId: string) => number
  extraLives?: number
  extraGold?: number
  /** Héros autorisés à la construction. `undefined` = tous. */
  unlocked?: Set<string>
}

export type BuildError =
  | 'ok'
  | 'locked'
  | 'occupied'
  | 'not-buildable'
  | 'no-gold'
  | 'run-over'

export class GameSim {
  readonly map: GameMap
  readonly state: GameState
  events: SimEvent[] = []

  private rng: Rng
  private nextEntityId = 1
  private spawnQueue: { at: number; enemy: string; hpMult: number }[] = []
  private spawnCursor = 0
  private waveStartTime = 0
  private statsCache = new Map<number, EffectiveStats>()
  private config: SimConfig

  constructor(def: MapDef, config: SimConfig = {}) {
    this.map = buildMap(def)
    this.config = config
    this.rng = new Rng(config.seed ?? 1)
    this.state = {
      time: 0,
      gold: def.startGold + (config.extraGold ?? 0),
      lives: def.lives + (config.extraLives ?? 0),
      phase: 'building',
      waveIndex: 0,
      nextWaveIn: FIRST_BUILD_TIME,
      enemies: [],
      towers: [],
      projectiles: [],
      totalDamage: 0,
      leaks: 0,
      goldEarned: 0,
    }
  }

  /* ------------------------------------------------------------- lecture */

  get wavesTotal(): number {
    return this.map.def.waves.length
  }

  /** Numéro de vague affiché (1-indexé). */
  get waveNumber(): number {
    return Math.min(this.state.waveIndex + 1, this.wavesTotal)
  }

  statsOf(tower: Tower): EffectiveStats {
    const cached = this.statsCache.get(tower.id)
    if (cached) return cached
    const stats = effectiveStats(
      tower,
      this.state.towers,
      this.config.masteryDamageMult ?? (() => 0),
    )
    this.statsCache.set(tower.id, stats)
    return stats
  }

  towerAt(tile: Vec2): Tower | undefined {
    return this.state.towers.find((t) => t.tile.x === tile.x && t.tile.y === tile.y)
  }

  towerById(id: number): Tower | undefined {
    return this.state.towers.find((t) => t.id === id)
  }

  enemyById(id: number): Enemy | undefined {
    return this.state.enemies.find((e) => e.id === id)
  }

  drainEvents(): SimEvent[] {
    const out = this.events
    this.events = []
    return out
  }

  /** Le cache doit être vidé dès qu'une tour, un niveau ou un talent change. */
  private invalidateStats(): void {
    this.statsCache.clear()
  }

  /* ------------------------------------------------------------- actions */

  canBuild(heroId: string, tile: Vec2): BuildError {
    if (this.state.phase === 'victory' || this.state.phase === 'defeat') return 'run-over'
    if (this.config.unlocked && !this.config.unlocked.has(heroId)) return 'locked'
    if (!isBuildable(this.map, tile)) return 'not-buildable'
    if (this.towerAt(tile)) return 'occupied'
    if (this.state.gold < heroDef(heroId).cost) return 'no-gold'
    return 'ok'
  }

  build(heroId: string, tile: Vec2): Tower | null {
    if (this.canBuild(heroId, tile) !== 'ok') return null
    const cost = heroDef(heroId).cost
    this.state.gold -= cost
    const tower: Tower = {
      id: this.nextEntityId++,
      heroId,
      tile: { x: tile.x, y: tile.y },
      level: 1,
      xp: 0,
      cooldown: 0,
      talents: [],
      pendingTalentLevel: null,
      targeting: 'first',
      kills: 0,
      damageDealt: 0,
      investedGold: cost,
    }
    this.state.towers.push(tower)
    this.invalidateStats()
    this.events.push({ type: 'built', towerId: tower.id })
    return tower
  }

  sell(towerId: number): boolean {
    const index = this.state.towers.findIndex((t) => t.id === towerId)
    if (index < 0) return false
    const tower = this.state.towers[index]
    const refund = Math.floor(tower.investedGold * SELL_REFUND)
    this.state.towers.splice(index, 1)
    this.state.gold += refund
    this.invalidateStats()
    this.events.push({ type: 'sold', towerId, refund })
    return true
  }

  trainCostOf(tower: Tower): number {
    return trainCost(tower.heroId, tower.level)
  }

  /** Montée de niveau payante. Bloquée tant qu'un talent est en attente. */
  train(towerId: number): boolean {
    const tower = this.towerById(towerId)
    if (!tower) return false
    if (tower.pendingTalentLevel !== null) return false
    if (tower.level >= MAX_TOWER_LEVEL) return false
    const cost = this.trainCostOf(tower)
    if (this.state.gold < cost) return false
    this.state.gold -= cost
    tower.investedGold += cost
    this.levelUp(tower)
    return true
  }

  chooseTalent(towerId: number, talentId: string): boolean {
    const tower = this.towerById(towerId)
    if (!tower || tower.pendingTalentLevel === null) return false
    const tier = heroDef(tower.heroId).talents.find((t) => t.level === tower.pendingTalentLevel)
    if (!tier || !tier.options.some((o) => o.id === talentId)) return false
    tower.talents.push(talentId)
    tower.pendingTalentLevel = null
    this.invalidateStats()
    return true
  }

  setTargeting(towerId: number, mode: TargetingMode): void {
    const tower = this.towerById(towerId)
    if (tower) tower.targeting = mode
  }

  /** Lance la vague suivante ; en avance, l'or non consommé rapporte un bonus. */
  startNextWave(): boolean {
    if (this.state.phase !== 'building') return false
    if (this.state.waveIndex >= this.wavesTotal) return false
    const bonus = Math.max(0, Math.round(this.state.nextWaveIn * 2))
    if (bonus > 0) this.addGold(bonus)
    this.beginWave()
    return true
  }

  /* ---------------------------------------------------------------- tick */

  /** Avance la simulation d'un pas fixe (typiquement 1/60 s). */
  tick(dt: number): void {
    if (this.state.phase === 'victory' || this.state.phase === 'defeat') return
    this.state.time += dt

    if (this.state.phase === 'building') {
      this.state.nextWaveIn -= dt
      if (this.state.nextWaveIn <= 0) this.beginWave()
    }

    if (this.state.phase === 'wave') this.spawnDue()

    this.updateEnemies(dt)
    this.updateTowers(dt)
    this.updateProjectiles(dt)
    this.cullEnemies()

    if (this.state.lives <= 0) {
      this.state.lives = 0
      this.state.phase = 'defeat'
      this.events.push({ type: 'defeat' })
      return
    }

    if (this.state.phase === 'wave' && this.waveFinished()) this.endWave()
  }

  private beginWave(): void {
    const wave = this.map.def.waves[this.state.waveIndex]
    if (!wave) return
    this.spawnQueue = []
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({
          at: group.delay + i * group.interval,
          enemy: group.enemy,
          hpMult: wave.hpMult,
        })
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at)
    this.spawnCursor = 0
    this.waveStartTime = this.state.time
    this.state.phase = 'wave'
    this.events.push({ type: 'waveStart', wave: this.state.waveIndex + 1 })
  }

  private spawnDue(): void {
    const elapsed = this.state.time - this.waveStartTime
    while (this.spawnCursor < this.spawnQueue.length && this.spawnQueue[this.spawnCursor].at <= elapsed) {
      const entry = this.spawnQueue[this.spawnCursor++]
      this.spawnEnemy(entry.enemy, entry.hpMult)
    }
  }

  private spawnEnemy(defId: string, hpMult: number): Enemy {
    const def = enemyDef(defId)
    const hp = Math.round(def.hp * hpMult)
    const shield = Math.round(def.shield * hpMult)
    const start = this.map.waypoints[0]
    const id = this.nextEntityId++
    const enemy: Enemy = {
      id,
      defId,
      hp,
      maxHp: hp,
      shield,
      maxShield: shield,
      pos: { x: start.x, y: start.y },
      wpIndex: 1,
      progress: 0,
      slowFactor: 1,
      slowRemaining: 0,
      alive: true,
      spawnOrder: id,
    }
    this.state.enemies.push(enemy)
    return enemy
  }

  private waveFinished(): boolean {
    return (
      this.spawnCursor >= this.spawnQueue.length &&
      !this.state.enemies.some((e) => e.alive)
    )
  }

  private endWave(): void {
    const wave = this.map.def.waves[this.state.waveIndex]
    const reward = wave?.rewardGold ?? 0
    this.addGold(reward)
    this.events.push({ type: 'waveClear', wave: this.state.waveIndex + 1, reward })
    this.state.waveIndex++

    if (this.state.waveIndex >= this.wavesTotal) {
      this.state.phase = 'victory'
      this.events.push({ type: 'victory' })
      return
    }
    this.state.phase = 'building'
    this.state.nextWaveIn = BUILD_TIME
  }

  private addGold(amount: number): void {
    this.state.gold += amount
    this.state.goldEarned += amount
  }

  /* -------------------------------------------------------------- ennemis */

  private updateEnemies(dt: number): void {
    const { waypoints } = this.map
    for (const enemy of this.state.enemies) {
      if (!enemy.alive) continue
      const def = enemyDef(enemy.defId)

      if (enemy.slowRemaining > 0) {
        enemy.slowRemaining -= dt
        if (enemy.slowRemaining <= 0) enemy.slowFactor = 1
      }
      if (def.regen > 0 && enemy.hp < enemy.maxHp) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + def.regen * dt)
      }

      let budget = def.speed * enemy.slowFactor * dt
      while (budget > 0 && enemy.wpIndex < waypoints.length) {
        const target = waypoints[enemy.wpIndex]
        const dx = target.x - enemy.pos.x
        const dy = target.y - enemy.pos.y
        const dist = Math.hypot(dx, dy)
        if (dist <= budget) {
          enemy.pos.x = target.x
          enemy.pos.y = target.y
          enemy.progress += dist
          budget -= dist
          enemy.wpIndex++
        } else {
          enemy.pos.x += (dx / dist) * budget
          enemy.pos.y += (dy / dist) * budget
          enemy.progress += budget
          budget = 0
        }
      }

      if (enemy.wpIndex >= waypoints.length) {
        enemy.alive = false
        this.state.lives -= def.leak
        this.state.leaks++
        this.events.push({
          type: 'leak',
          x: enemy.pos.x,
          y: enemy.pos.y,
          lives: def.leak,
        })
      }
    }
  }

  private cullEnemies(): void {
    if (this.state.enemies.some((e) => !e.alive)) {
      this.state.enemies = this.state.enemies.filter((e) => e.alive)
    }
  }

  /* ---------------------------------------------------------------- tours */

  private updateTowers(dt: number): void {
    for (const tower of this.state.towers) {
      if (tower.cooldown > 0) tower.cooldown -= dt
      if (tower.cooldown > 0) continue
      const stats = this.statsOf(tower)
      const target = this.acquireTarget(tower, stats)
      if (!target) {
        tower.cooldown = 0
        continue
      }
      tower.cooldown = Math.max(0.05, 1 / Math.max(0.05, stats.attackSpeed))
      this.fire(tower, stats, target)
    }
  }

  private acquireTarget(tower: Tower, stats: EffectiveStats): Enemy | null {
    const cx = tower.tile.x + 0.5
    const cy = tower.tile.y + 0.5
    let best: Enemy | null = null
    let bestScore = -Infinity

    for (const enemy of this.state.enemies) {
      if (!enemy.alive) continue
      const def = enemyDef(enemy.defId)
      if (def.flying && !stats.targetsAir) continue
      const dist = Math.hypot(enemy.pos.x - cx, enemy.pos.y - cy)
      if (dist > stats.range + def.radius) continue

      let score: number
      switch (tower.targeting) {
        case 'first':
          score = enemy.progress
          break
        case 'last':
          score = -enemy.progress
          break
        case 'strongest':
          score = enemy.hp + enemy.shield
          break
        case 'closest':
          score = -dist
          break
      }
      // Départage déterministe : le plus ancien ennemi gagne.
      if (score > bestScore || (score === bestScore && best && enemy.spawnOrder < best.spawnOrder)) {
        bestScore = score
        best = enemy
      }
    }
    return best
  }

  private fire(tower: Tower, stats: EffectiveStats, target: Enemy): void {
    const crit = stats.critChance > 0 && this.rng.chance(stats.critChance)
    const payload: HitPayload = {
      raw: stats.damage * (crit ? stats.critMult : 1),
      damageType: stats.damageType,
      armorPen: stats.armorPen,
      splashRadius: stats.splashRadius,
      chain: stats.chain,
      crit,
      goldPerKill: stats.goldPerKill,
      towerId: tower.id,
      slow: stats.slow,
      execute: stats.execute,
    }

    if (stats.projectileSpeed <= 0) {
      this.impact(payload, target, { x: target.pos.x, y: target.pos.y })
      return
    }

    this.state.projectiles.push({
      id: this.nextEntityId++,
      pos: { x: tower.tile.x + 0.5, y: tower.tile.y + 0.5 },
      aim: { x: target.pos.x, y: target.pos.y },
      targetId: target.id,
      speed: stats.projectileSpeed,
      color: heroDef(tower.heroId).color,
      payload,
    })
  }

  /* ---------------------------------------------------------- projectiles */

  private updateProjectiles(dt: number): void {
    if (this.state.projectiles.length === 0) return
    const survivors: Projectile[] = []

    for (const p of this.state.projectiles) {
      const target = this.enemyById(p.targetId)
      if (target?.alive) {
        p.aim.x = target.pos.x
        p.aim.y = target.pos.y
      }
      const dx = p.aim.x - p.pos.x
      const dy = p.aim.y - p.pos.y
      const dist = Math.hypot(dx, dy)
      const step = p.speed * dt

      if (dist <= Math.max(step, HIT_EPSILON)) {
        p.pos.x = p.aim.x
        p.pos.y = p.aim.y
        this.impact(p.payload, target?.alive ? target : null, p.pos)
        continue
      }
      p.pos.x += (dx / dist) * step
      p.pos.y += (dy / dist) * step
      survivors.push(p)
    }
    this.state.projectiles = survivors
  }

  /* ------------------------------------------------------------- dégâts */

  private impact(payload: HitPayload, primary: Enemy | null, at: Vec2): void {
    if (primary) this.hit(payload, primary, 1)

    if (payload.splashRadius > 0) {
      for (const enemy of this.state.enemies) {
        if (!enemy.alive || enemy === primary) continue
        const def = enemyDef(enemy.defId)
        const dist = Math.hypot(enemy.pos.x - at.x, enemy.pos.y - at.y)
        if (dist <= payload.splashRadius + def.radius) this.hit(payload, enemy, SPLASH_FALLOFF)
      }
      return
    }

    if (payload.chain > 0 && primary) {
      const others = this.state.enemies
        .filter((e) => e.alive && e !== primary)
        .map((e) => ({ e, d: Math.hypot(e.pos.x - at.x, e.pos.y - at.y) }))
        .filter((c) => c.d <= CHAIN_RANGE)
        .sort((a, b) => a.d - b.d || a.e.spawnOrder - b.e.spawnOrder)
        .slice(0, payload.chain)
      for (const { e } of others) this.hit(payload, e, CHAIN_FALLOFF)
    }
  }

  private hit(payload: HitPayload, enemy: Enemy, factor: number): void {
    const def = enemyDef(enemy.defId)
    let raw = payload.raw * factor
    if (payload.execute && enemy.hp / enemy.maxHp <= payload.execute.threshold) {
      raw *= 1 + payload.execute.bonusMult
    }
    const amount = mitigate(raw, payload.damageType, def, payload.armorPen)
    const result = damageEnemy(enemy, amount)
    if (result.applied <= 0 && !result.killed) return

    this.state.totalDamage += result.applied
    const tower = this.towerById(payload.towerId)
    if (tower) {
      tower.damageDealt += result.applied
      const pool = Math.max(1, enemy.maxHp + enemy.maxShield)
      this.awardXp(tower, def.xp * (result.applied / pool))
    }

    this.events.push({
      type: 'hit',
      x: enemy.pos.x,
      y: enemy.pos.y,
      amount: result.applied,
      crit: payload.crit && factor === 1,
      damageType: payload.damageType,
    })

    if (payload.slow) this.applySlow(enemy, payload.slow)

    if (result.killed) {
      this.addGold(def.bounty + (tower ? payload.goldPerKill : 0))
      if (tower) {
        tower.kills++
        this.awardXp(tower, def.xp * 0.2)
      }
      this.events.push({
        type: 'kill',
        x: enemy.pos.x,
        y: enemy.pos.y,
        enemy: enemy.defId,
        bounty: def.bounty,
      })
    }
  }

  private applySlow(enemy: Enemy, slow: { factor: number; duration: number }): void {
    if (enemy.slowRemaining <= 0 || slow.factor <= enemy.slowFactor) {
      enemy.slowFactor = slow.factor
      enemy.slowRemaining = slow.duration
    } else {
      enemy.slowRemaining = Math.max(enemy.slowRemaining, slow.duration * 0.5)
    }
  }

  private awardXp(tower: Tower, amount: number): void {
    if (amount <= 0) return
    tower.xp += amount
    while (
      tower.pendingTalentLevel === null &&
      tower.level < MAX_TOWER_LEVEL &&
      tower.xp >= xpToNextLevel(tower.level)
    ) {
      tower.xp -= xpToNextLevel(tower.level)
      this.levelUp(tower)
    }
  }

  private levelUp(tower: Tower): void {
    tower.level++
    this.invalidateStats()
    this.events.push({ type: 'levelUp', towerId: tower.id, level: tower.level })
    if (TALENT_LEVELS.includes(tower.level)) {
      tower.pendingTalentLevel = tower.level
      this.events.push({ type: 'talentReady', towerId: tower.id, level: tower.level })
    }
  }
}
