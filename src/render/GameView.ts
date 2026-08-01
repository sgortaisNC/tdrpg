import { Container, Graphics, Text, TextStyle } from 'pixi.js'
import { enemyDef } from '../core/data/enemies'
import { heroDef } from '../core/data/heroes'
import type { GameSim } from '../core/sim/GameSim'
import type { Tower, Vec2 } from '../core/types'

const COLORS = {
  ground: 0x121826,
  groundAlt: 0x161d2d,
  path: 0x4e5f82,
  pathEdge: 0x8296bd,
  spawn: 0x3f8a4d,
  exit: 0xa33e5c,
  grid: 0x263049,
  ghostOk: 0x63d97b,
  ghostBad: 0xe05a6a,
  hp: 0x62d16a,
  hpLow: 0xe0653f,
  shield: 0x7fc4ff,
  selection: 0xffe27a,
}

export interface ViewInsets {
  top: number
  bottom: number
  left: number
  right: number
}

interface Spark {
  x: number
  y: number
  life: number
  max: number
  color: number
  radius: number
}

/**
 * Couche de rendu Pixi. Elle ne contient aucune règle de jeu : elle dessine
 * l'état de la simulation, en coordonnées « tuiles » converties par un scale.
 */
export class GameView {
  readonly root = new Container()

  private world = new Container()
  private terrain = new Graphics()
  private rangeLayer = new Graphics()
  private towerLayer = new Container()
  private enemyLayer = new Graphics()
  private projectileLayer = new Graphics()
  private fxLayer = new Graphics()
  private ghostLayer = new Graphics()

  private towerSprites = new Map<number, Container>()
  private sparks: Spark[] = []
  private selectedId: number | null = null
  private ghost: { heroId: string; tile: Vec2; valid: boolean } | null = null
  private tileSize = 32

  constructor(private sim: GameSim) {
    this.world.addChild(
      this.terrain,
      this.rangeLayer,
      this.ghostLayer,
      this.towerLayer,
      this.projectileLayer,
      this.enemyLayer,
      this.fxLayer,
    )
    this.root.addChild(this.world)
    this.drawTerrain()
  }

  /* --------------------------------------------------------------- caméra */

  /** Ajuste l'échelle pour que la carte tienne dans la zone utile de l'écran. */
  layout(width: number, height: number, insets: ViewInsets): void {
    const usableW = Math.max(80, width - insets.left - insets.right)
    const usableH = Math.max(80, height - insets.top - insets.bottom)
    const { width: mapW, height: mapH } = this.sim.map
    this.tileSize = Math.max(12, Math.min(usableW / mapW, usableH / mapH))
    this.world.scale.set(this.tileSize)
    this.world.position.set(
      insets.left + (usableW - mapW * this.tileSize) / 2,
      insets.top + (usableH - mapH * this.tileSize) / 2,
    )
  }

  /** Convertit une position écran (px) en coordonnées de tuile entières. */
  screenToTile(x: number, y: number): Vec2 {
    return {
      x: Math.floor((x - this.world.position.x) / this.tileSize),
      y: Math.floor((y - this.world.position.y) / this.tileSize),
    }
  }

  get scaleFactor(): number {
    return this.tileSize
  }

  /* -------------------------------------------------------------- terrain */

  private drawTerrain(): void {
    const g = this.terrain
    g.clear()
    const { map } = this.sim
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const kind = map.tiles[y][x]
        if (kind === 'blocked') continue
        let color = (x + y) % 2 === 0 ? COLORS.ground : COLORS.groundAlt
        if (kind === 'path') color = COLORS.path
        else if (kind === 'spawn') color = COLORS.spawn
        else if (kind === 'exit') color = COLORS.exit
        g.rect(x + 0.02, y + 0.02, 0.96, 0.96).fill({ color })
        if (kind === 'ground') {
          g.rect(x + 0.02, y + 0.02, 0.96, 0.96).stroke({ width: 0.02, color: COLORS.grid })
        }
      }
    }
    // Liseré du chemin, pour lire la trajectoire d'un coup d'œil.
    const wps = map.waypoints
    for (let i = 1; i < wps.length; i++) {
      g.moveTo(wps[i - 1].x, wps[i - 1].y).lineTo(wps[i].x, wps[i].y)
    }
    g.stroke({ width: 0.06, color: COLORS.pathEdge, alpha: 0.55 })
  }

  /* ---------------------------------------------------------------- tours */

  /** Crée ou supprime les visuels de tour pour coller à l'état de la manche. */
  syncTowers(): void {
    const live = new Set(this.sim.state.towers.map((t) => t.id))
    for (const [id, sprite] of this.towerSprites) {
      if (!live.has(id)) {
        sprite.destroy({ children: true })
        this.towerSprites.delete(id)
      }
    }
    for (const tower of this.sim.state.towers) {
      if (!this.towerSprites.has(tower.id)) {
        const sprite = this.makeTowerSprite(tower)
        this.towerSprites.set(tower.id, sprite)
        this.towerLayer.addChild(sprite)
      }
    }
  }

  private makeTowerSprite(tower: Tower): Container {
    const def = heroDef(tower.heroId)
    const node = new Container()
    node.position.set(tower.tile.x + 0.5, tower.tile.y + 0.5)

    const base = new Graphics()
    base.circle(0, 0, 0.4).fill({ color: 0x0f1420, alpha: 0.85 })
    base.circle(0, 0, 0.36).fill({ color: def.color, alpha: 0.22 })
    base.circle(0, 0, 0.36).stroke({ width: 0.05, color: def.color })
    node.addChild(base)

    const glyph = new Text({
      text: def.glyph,
      style: new TextStyle({ fontSize: 40, fill: def.color, fontWeight: '700' }),
    })
    glyph.anchor.set(0.5)
    glyph.scale.set(0.014)
    node.addChild(glyph)

    const badge = new Graphics()
    badge.circle(0.29, 0.29, 0.155).fill({ color: 0x0b0e14, alpha: 0.9 })
    badge.circle(0.29, 0.29, 0.155).stroke({ width: 0.028, color: def.color, alpha: 0.9 })
    node.addChild(badge)

    const level = new Text({
      text: '1',
      style: new TextStyle({ fontSize: 32, fill: 0xffffff, fontWeight: '700' }),
    })
    level.anchor.set(0.5)
    level.scale.set(0.0085)
    level.position.set(0.29, 0.29)
    level.label = 'level'
    node.addChild(level)

    return node
  }

  /* ---------------------------------------------------------- interaction */

  setSelected(towerId: number | null): void {
    this.selectedId = towerId
  }

  setGhost(heroId: string | null, tile: Vec2 | null, valid = false): void {
    this.ghost = heroId && tile ? { heroId, tile, valid } : null
  }

  addSpark(x: number, y: number, color: number, radius = 0.35, life = 0.28): void {
    if (this.sparks.length > 160) this.sparks.shift()
    this.sparks.push({ x, y, color, radius, life, max: life })
  }

  /* --------------------------------------------------------------- rendu */

  render(dt: number): void {
    this.syncTowers()
    this.drawTowerOverlays()
    this.drawRange()
    this.drawGhost()
    this.drawEnemies()
    this.drawProjectiles()
    this.drawFx(dt)
  }

  private drawTowerOverlays(): void {
    for (const tower of this.sim.state.towers) {
      const sprite = this.towerSprites.get(tower.id)
      if (!sprite) continue
      const label = sprite.children.find((c) => c.label === 'level') as Text | undefined
      if (label) {
        const text = tower.pendingTalentLevel !== null ? '★' : String(tower.level)
        if (label.text !== text) label.text = text
      }
      sprite.alpha = tower.pendingTalentLevel !== null ? 0.75 + 0.25 * Math.sin(this.sim.state.time * 8) : 1
    }
  }

  private drawRange(): void {
    const g = this.rangeLayer
    g.clear()
    if (this.selectedId === null) return
    const tower = this.sim.towerById(this.selectedId)
    if (!tower) return
    const stats = this.sim.statsOf(tower)
    const cx = tower.tile.x + 0.5
    const cy = tower.tile.y + 0.5
    g.circle(cx, cy, stats.range).fill({ color: COLORS.selection, alpha: 0.07 })
    g.circle(cx, cy, stats.range).stroke({ width: 0.04, color: COLORS.selection, alpha: 0.55 })
    g.rect(tower.tile.x, tower.tile.y, 1, 1).stroke({ width: 0.05, color: COLORS.selection })
    if (stats.auraRange > 0) {
      g.circle(cx, cy, stats.auraRange).stroke({
        width: 0.04,
        color: 0xffd76e,
        alpha: 0.4,
      })
    }
  }

  private drawGhost(): void {
    const g = this.ghostLayer
    g.clear()
    if (!this.ghost) return
    const { tile, heroId, valid } = this.ghost
    const def = heroDef(heroId)
    const color = valid ? COLORS.ghostOk : COLORS.ghostBad
    g.rect(tile.x + 0.04, tile.y + 0.04, 0.92, 0.92).fill({ color, alpha: 0.18 })
    g.rect(tile.x + 0.04, tile.y + 0.04, 0.92, 0.92).stroke({ width: 0.05, color })
    if (valid) {
      g.circle(tile.x + 0.5, tile.y + 0.5, def.range).stroke({
        width: 0.04,
        color,
        alpha: 0.5,
      })
    }
  }

  private drawEnemies(): void {
    const g = this.enemyLayer
    g.clear()
    for (const enemy of this.sim.state.enemies) {
      const def = enemyDef(enemy.defId)
      const { x, y } = enemy.pos
      if (def.flying) {
        g.circle(x, y + 0.18, def.radius * 0.9).fill({ color: 0x000000, alpha: 0.25 })
      }
      g.circle(x, y, def.radius).fill({ color: def.color })
      g.circle(x, y, def.radius).stroke({ width: 0.035, color: 0x0b0e14, alpha: 0.8 })
      if (enemy.slowRemaining > 0) {
        g.circle(x, y, def.radius + 0.08).stroke({ width: 0.05, color: COLORS.shield, alpha: 0.7 })
      }

      // Barre de vie (et de bouclier) au-dessus de l'ennemi.
      const w = Math.max(0.5, def.radius * 2.2)
      const top = y - def.radius - 0.2
      g.rect(x - w / 2, top, w, 0.1).fill({ color: 0x000000, alpha: 0.55 })
      const hpRatio = Math.max(0, enemy.hp / enemy.maxHp)
      g.rect(x - w / 2, top, w * hpRatio, 0.1).fill({
        color: hpRatio > 0.35 ? COLORS.hp : COLORS.hpLow,
      })
      if (enemy.maxShield > 0 && enemy.shield > 0) {
        g.rect(x - w / 2, top - 0.13, w * (enemy.shield / enemy.maxShield), 0.08).fill({
          color: COLORS.shield,
        })
      }
      if (def.boss) {
        g.circle(x, y, def.radius + 0.16).stroke({ width: 0.05, color: def.color, alpha: 0.6 })
      }
    }
  }

  private drawProjectiles(): void {
    const g = this.projectileLayer
    g.clear()
    for (const p of this.sim.state.projectiles) {
      g.circle(p.pos.x, p.pos.y, 0.11).fill({ color: p.color })
      g.circle(p.pos.x, p.pos.y, 0.18).fill({ color: p.color, alpha: 0.25 })
    }
  }

  private drawFx(dt: number): void {
    const g = this.fxLayer
    g.clear()
    if (this.sparks.length === 0) return
    const alive: Spark[] = []
    for (const spark of this.sparks) {
      spark.life -= dt
      if (spark.life <= 0) continue
      const t = spark.life / spark.max
      g.circle(spark.x, spark.y, spark.radius * (1.4 - t)).stroke({
        width: 0.06,
        color: spark.color,
        alpha: t * 0.9,
      })
      alive.push(spark)
    }
    this.sparks = alive
  }

  destroy(): void {
    this.root.destroy({ children: true })
  }
}
