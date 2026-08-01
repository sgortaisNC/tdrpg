import { Application, Container } from 'pixi.js'
import { enemyDef } from '../core/data/enemies'
import { HEROES, heroDef } from '../core/data/heroes'
import { mapDef } from '../core/data/maps'
import { applyRunReward, computeRunReward, masteryDamageMult, unlockedHeroes, type SaveData } from '../core/meta/progression'
import { loadSave, resetSave, writeSave } from '../core/meta/save'
import { GameSim, type BuildError } from '../core/sim/GameSim'
import { GameView } from '../render/GameView'
import { Hud } from '../ui/Hud'
import { Menu } from '../ui/Menu'
import { TARGETING_MODES, type SimEvent, type Tower } from '../core/types'

/** Pas de simulation fixe : le jeu se comporte pareil à 60 ou 120 Hz. */
const DT = 1 / 60
/** Plafond de rattrapage (onglet en arrière-plan, iPhone verrouillé…). */
const MAX_STEPS_PER_FRAME = 12
const SPEEDS = [1, 2, 3]

export class App {
  private app = new Application()
  private stage = new Container()
  private hud: Hud
  private menu: Menu
  private save: SaveData
  private sim: GameSim | null = null
  private view: GameView | null = null
  private mapId = ''
  private accumulator = 0
  private speedIndex = 0
  private paused = false
  private pickedHero: string | null = null
  private selectedTowerId: number | null = null
  private resultShown = false
  private lastInsets = ''
  private portraitHintShown = false

  constructor(private host: HTMLElement) {
    this.save = loadSave()
    this.speedIndex = Math.max(0, SPEEDS.indexOf(this.save.settings.speed))

    this.hud = new Hud({
      onPickHero: (heroId) => this.pickHero(heroId),
      onStartWave: () => this.sim?.startNextWave(),
      onCycleSpeed: () => this.cycleSpeed(),
      onTogglePause: () => this.togglePause(),
      onOpenMenu: () => this.openMenu(),
      onTrain: () => this.trainSelected(),
      onSell: () => this.sellSelected(),
      onCycleTargeting: () => this.cycleTargeting(),
      onPickTalent: (id) => this.pickTalent(id),
    })

    this.menu = new Menu({
      onPlay: (mapId) => this.startRun(mapId),
      onResume: () => this.resume(),
      onReset: () => {
        this.save = resetSave()
        this.openMenu()
      },
    })
  }

  async init(): Promise<void> {
    await this.app.init({
      background: 0x0b0e14,
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      resizeTo: window,
      preference: 'webgl',
    })
    this.app.stage.addChild(this.stage)
    this.host.append(this.app.canvas as HTMLCanvasElement)
    this.host.append(this.hud.root, this.menu.root)

    this.app.stage.eventMode = 'static'
    this.app.stage.hitArea = { contains: () => true }
    this.app.stage.on('pointertap', (event) => this.onTap(event.global.x, event.global.y))
    this.app.stage.on('pointermove', (event) => this.onHover(event.global.x, event.global.y))

    window.addEventListener('resize', () => this.layout())
    window.addEventListener('keydown', (event) => this.onKey(event))
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.paused = true
    })

    this.app.ticker.add((ticker) => this.frame(ticker.deltaMS / 1000))
    this.openMenu()
  }

  /* ------------------------------------------------------------- manches */

  private startRun(mapId: string): void {
    this.disposeRun()
    this.mapId = mapId
    this.sim = new GameSim(mapDef(mapId), {
      seed: (Date.now() % 100000) + 1,
      masteryDamageMult: (heroId) => masteryDamageMult(this.save, heroId),
      unlocked: unlockedHeroes(this.save),
    })
    this.view = new GameView(this.sim)
    this.stage.addChild(this.view.root)
    this.selectedTowerId = null
    this.pickedHero = HEROES.find((h) => unlockedHeroes(this.save).has(h.id))?.id ?? null
    this.paused = false
    this.resultShown = false
    this.accumulator = 0
    this.menu.hide()
    this.layout()
    this.hud.toast('Place tes héros, la vague arrive', 'info')
  }

  private disposeRun(): void {
    if (this.view) {
      this.stage.removeChild(this.view.root)
      this.view.destroy()
      this.view = null
    }
    this.sim = null
  }

  private openMenu(): void {
    this.paused = true
    const running = this.sim !== null && (this.sim.state.phase === 'building' || this.sim.state.phase === 'wave')
    this.menu.showHome(this.save, running)
  }

  private resume(): void {
    this.menu.hide()
    this.paused = false
  }

  private finishRun(): void {
    if (!this.sim || this.resultShown) return
    this.resultShown = true
    const reward = computeRunReward(this.sim.state, mapDef(this.mapId))
    this.save = applyRunReward(this.save, this.mapId, reward)
    writeSave(this.save)
    const mapName = mapDef(this.mapId).name
    this.menu.showResult(
      mapName,
      reward,
      this.save,
      () => this.startRun(this.mapId),
      () => {
        this.disposeRun()
        this.openMenu()
      },
    )
  }

  /* ---------------------------------------------------------------- boucle */

  private frame(elapsed: number): void {
    const sim = this.sim
    const view = this.view
    if (!sim || !view) return

    if (!this.paused && !this.menu.visible) {
      this.accumulator += Math.min(elapsed, 0.25) * SPEEDS[this.speedIndex]
      let steps = 0
      while (this.accumulator >= DT && steps < MAX_STEPS_PER_FRAME) {
        sim.tick(DT)
        this.consumeEvents(sim.drainEvents())
        this.accumulator -= DT
        steps++
      }
      if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0
    }

    view.render(elapsed)
    this.hud.update(sim, {
      pickedHero: this.pickedHero,
      selectedTower: this.selectedTower,
      unlocked: unlockedHeroes(this.save),
      speed: SPEEDS[this.speedIndex],
      paused: this.paused,
    })

    this.syncLayout()

    if (sim.state.phase === 'victory' || sim.state.phase === 'defeat') this.finishRun()
  }

  private consumeEvents(events: SimEvent[]): void {
    const view = this.view
    if (!view) return
    for (const event of events) {
      switch (event.type) {
        case 'kill': {
          const def = enemyDef(event.enemy)
          view.addSpark(event.x, event.y, def.color, def.boss ? 1.2 : 0.4, def.boss ? 0.6 : 0.28)
          break
        }
        case 'leak':
          view.addSpark(event.x, event.y, 0xff4d6d, 0.9, 0.5)
          this.hud.toast(`-${event.lives} ♥`, 'bad')
          break
        case 'waveStart':
          this.hud.toast(`Vague ${event.wave}`, 'info')
          break
        case 'waveClear':
          this.hud.toast(`Vague ${event.wave} nettoyée · +◈ ${event.reward}`, 'good')
          break
        case 'talentReady': {
          const tower = this.sim?.towerById(event.towerId)
          if (tower) {
            this.hud.toast(`${heroDef(tower.heroId).name} : talent disponible`, 'good')
            // Ouvre directement le choix : la tour est gelée jusque-là.
            this.selectedTowerId = event.towerId
            this.pickedHero = null
          }
          break
        }
        default:
          break
      }
    }
  }

  private layout(): void {
    const { width, height } = this.app.screen
    const insets = this.hud.measure()
    this.lastInsets = `${width}x${height}:${Object.values(insets).join(',')}`
    this.view?.layout(width, height, insets)

    // Les cartes sont en format paysage : en portrait, on le signale une fois.
    if (this.sim && !this.portraitHintShown && height > width && width < 640) {
      this.portraitHintShown = true
      this.hud.toast('Tourne ton téléphone pour une plus grande carte', 'info')
    }
  }

  /** Le HUD change de forme selon l'orientation : on recale la carte au besoin. */
  private syncLayout(): void {
    const { width, height } = this.app.screen
    const insets = this.hud.measure()
    const signature = `${width}x${height}:${Object.values(insets).join(',')}`
    if (signature !== this.lastInsets) this.layout()
  }

  /* --------------------------------------------------------------- entrées */

  private get selectedTower(): Tower | null {
    if (this.selectedTowerId === null) return null
    return this.sim?.towerById(this.selectedTowerId) ?? null
  }

  private onTap(x: number, y: number): void {
    const sim = this.sim
    const view = this.view
    if (!sim || !view || this.menu.visible) return
    const tile = view.screenToTile(x, y)

    const existing = sim.towerAt(tile)
    if (existing) {
      this.selectedTowerId = existing.id
      this.pickedHero = null
      view.setSelected(existing.id)
      view.setGhost(null, null)
      return
    }

    if (this.pickedHero) {
      const reason = sim.canBuild(this.pickedHero, tile)
      if (reason === 'ok') {
        const tower = sim.build(this.pickedHero, tile)
        if (tower) {
          this.selectedTowerId = null
          view.setSelected(null)
        }
      } else {
        this.hud.toast(BUILD_ERRORS[reason], 'bad')
      }
      return
    }

    this.selectedTowerId = null
    view.setSelected(null)
  }

  private onHover(x: number, y: number): void {
    const sim = this.sim
    const view = this.view
    if (!sim || !view) return
    if (!this.pickedHero) {
      view.setGhost(null, null)
      return
    }
    const tile = view.screenToTile(x, y)
    view.setGhost(this.pickedHero, tile, sim.canBuild(this.pickedHero, tile) === 'ok')
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.menu.visible && this.sim) this.resume()
      else if (this.selectedTowerId !== null || this.pickedHero) {
        this.selectedTowerId = null
        this.pickedHero = null
        this.view?.setSelected(null)
        this.view?.setGhost(null, null)
      } else this.openMenu()
      return
    }
    if (this.menu.visible) return

    if (event.key === ' ') {
      event.preventDefault()
      if (this.sim?.state.phase === 'building') this.sim.startNextWave()
      else this.togglePause()
      return
    }
    if (event.key === 'f') {
      this.cycleSpeed()
      return
    }
    const index = Number.parseInt(event.key, 10)
    if (Number.isFinite(index) && index >= 1 && index <= HEROES.length) {
      this.pickHero(HEROES[index - 1].id)
    }
  }

  /* --------------------------------------------------------------- actions */

  private pickHero(heroId: string | null): void {
    if (!heroId || !unlockedHeroes(this.save).has(heroId)) return
    this.pickedHero = this.pickedHero === heroId ? null : heroId
    this.selectedTowerId = null
    this.view?.setSelected(null)
    if (!this.pickedHero) this.view?.setGhost(null, null)
  }

  private trainSelected(): void {
    const tower = this.selectedTower
    if (!tower || !this.sim) return
    if (!this.sim.train(tower.id)) this.hud.toast('Entraînement impossible', 'bad')
  }

  private sellSelected(): void {
    const tower = this.selectedTower
    if (!tower || !this.sim) return
    this.sim.sell(tower.id)
    this.selectedTowerId = null
    this.view?.setSelected(null)
  }

  private cycleTargeting(): void {
    const tower = this.selectedTower
    if (!tower || !this.sim) return
    const next = TARGETING_MODES[(TARGETING_MODES.indexOf(tower.targeting) + 1) % TARGETING_MODES.length]
    this.sim.setTargeting(tower.id, next)
  }

  private pickTalent(talentId: string): void {
    const tower = this.selectedTower
    if (!tower || !this.sim) return
    this.sim.chooseTalent(tower.id, talentId)
  }

  private cycleSpeed(): void {
    this.speedIndex = (this.speedIndex + 1) % SPEEDS.length
    this.save = { ...this.save, settings: { ...this.save.settings, speed: SPEEDS[this.speedIndex] } }
    writeSave(this.save)
  }

  private togglePause(): void {
    this.paused = !this.paused
  }
}

const BUILD_ERRORS: Record<BuildError, string> = {
  ok: '',
  locked: 'Héros pas encore débloqué',
  occupied: 'Case déjà occupée',
  'not-buildable': 'Impossible de construire ici',
  'no-gold': 'Pas assez d’or',
  'run-over': 'La manche est terminée',
}
