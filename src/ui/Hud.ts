import { HERO_BY_ID, HEROES, MAX_TOWER_LEVEL, heroDef } from '../core/data/heroes'
import type { GameSim } from '../core/sim/GameSim'
import { xpToNextLevel } from '../core/sim/stats'
import { TARGETING_LABELS, TARGETING_MODES, type Tower } from '../core/types'
import { button, clear, el, seconds, short } from './dom'

export interface HudCallbacks {
  onPickHero: (heroId: string | null) => void
  onStartWave: () => void
  onCycleSpeed: () => void
  onTogglePause: () => void
  onOpenMenu: () => void
  onTrain: () => void
  onSell: () => void
  onCycleTargeting: () => void
  onPickTalent: (talentId: string) => void
}

export interface HudViewModel {
  pickedHero: string | null
  selectedTower: Tower | null
  unlocked: Set<string>
  speed: number
  paused: boolean
}

/**
 * Interface de jeu en DOM (au-dessus du canvas) : lisible, tactile,
 * et sans coût de rendu WebGL.
 */
export class Hud {
  readonly root = el('div', 'hud')

  private goldEl = el('b', '', '0')
  private livesEl = el('b', '', '0')
  private waveEl = el('b', '', '1/1')
  private waveBtn: HTMLButtonElement
  private speedBtn: HTMLButtonElement
  private pauseBtn: HTMLButtonElement
  private buildBar = el('div', 'buildbar')
  private panel = el('div', 'panel hidden')
  private toastLayer = el('div', 'toasts')
  private heroCards = new Map<string, HTMLButtonElement>()
  private panelSignature = ''

  private topBar = el('div', 'topbar')

  constructor(private cb: HudCallbacks) {
    const top = this.topBar
    top.append(
      button('icon-btn', '☰', cb.onOpenMenu),
      stat('◈', this.goldEl, 'gold'),
      stat('♥', this.livesEl, 'lives'),
      stat('⚑', this.waveEl, 'wave'),
      el('div', 'spacer'),
    )
    this.pauseBtn = button('pill', '‖', cb.onTogglePause)
    this.speedBtn = button('pill', '×1', cb.onCycleSpeed)
    this.waveBtn = button('pill primary', 'Vague suivante', cb.onStartWave)
    top.append(this.pauseBtn, this.speedBtn, this.waveBtn)

    const bottom = el('div', 'bottom')
    bottom.append(this.buildBar)

    // Le panneau est un enfant direct du HUD : il flotte au-dessus de la carte
    // quel que soit le placement de la barre de héros (bas ou colonne latérale).
    this.root.append(top, this.panel, bottom, this.toastLayer)
    this.buildHeroCards()
  }

  /* ------------------------------------------------------------- création */

  private buildHeroCards(): void {
    clear(this.buildBar)
    for (const hero of HEROES) {
      const card = el('button', 'hero-card')
      card.type = 'button'
      card.style.setProperty('--hero', `#${hero.color.toString(16).padStart(6, '0')}`)
      card.append(
        el('span', 'hero-glyph', hero.glyph),
        el('span', 'hero-name', hero.name.split(',')[0]),
        el('span', 'hero-cost', `◈ ${hero.cost}`),
      )
      card.addEventListener('click', (event) => {
        event.stopPropagation()
        card.blur()
        this.cb.onPickHero(hero.id)
      })
      this.heroCards.set(hero.id, card)
      this.buildBar.append(card)
    }
  }

  /* --------------------------------------------------------- mise à jour */

  update(sim: GameSim, vm: HudViewModel): void {
    const { state } = sim
    setText(this.goldEl, short(state.gold))
    setText(this.livesEl, String(state.lives))
    setText(this.waveEl, `${sim.waveNumber}/${sim.wavesTotal}`)

    const building = state.phase === 'building'
    setText(
      this.waveBtn,
      building ? `Vague ${sim.waveNumber} ▶ ${seconds(state.nextWaveIn)}` : 'Vague en cours',
    )
    this.waveBtn.disabled = !building
    setText(this.speedBtn, `×${vm.speed}`)
    setText(this.pauseBtn, vm.paused ? '▶' : '‖')

    for (const [heroId, card] of this.heroCards) {
      const hero = HERO_BY_ID[heroId]
      const locked = !vm.unlocked.has(heroId)
      card.classList.toggle('locked', locked)
      card.classList.toggle('picked', vm.pickedHero === heroId)
      card.classList.toggle('too-poor', !locked && state.gold < hero.cost)
      card.disabled = locked
    }

    this.renderPanel(sim, vm.selectedTower)
  }

  /* ---------------------------------------------------------- panneau tour */

  private renderPanel(sim: GameSim, tower: Tower | null): void {
    if (!tower) {
      this.panel.classList.add('hidden')
      this.panelSignature = ''
      return
    }
    this.panel.classList.remove('hidden')

    const stats = sim.statsOf(tower)
    const needed = xpToNextLevel(tower.level)
    const cost = sim.trainCostOf(tower)
    // Ne reconstruit le DOM que si quelque chose de structurel a changé.
    const signature = [
      tower.id,
      tower.level,
      tower.pendingTalentLevel,
      tower.talents.join(','),
      tower.targeting,
      cost,
      sim.state.gold >= cost,
    ].join('|')

    if (signature !== this.panelSignature) {
      this.panelSignature = signature
      this.rebuildPanel(sim, tower, cost)
    }

    const fill = this.panel.querySelector<HTMLElement>('.xp-fill')
    if (fill) {
      const ratio = needed === Infinity ? 1 : Math.min(1, tower.xp / needed)
      fill.style.width = `${Math.round(ratio * 100)}%`
    }
    const dps = this.panel.querySelector<HTMLElement>('[data-dps]')
    if (dps) setText(dps, short(stats.damage * stats.attackSpeed))
    const kills = this.panel.querySelector<HTMLElement>('[data-kills]')
    if (kills) setText(kills, String(tower.kills))
  }

  private rebuildPanel(sim: GameSim, tower: Tower, cost: number): void {
    const def = heroDef(tower.heroId)
    const stats = sim.statsOf(tower)
    clear(this.panel)

    const head = el('div', 'panel-head')
    head.style.setProperty('--hero', `#${def.color.toString(16).padStart(6, '0')}`)
    head.append(
      el('span', 'panel-glyph', def.glyph),
      el('span', 'panel-name', def.name),
      el('span', 'panel-level', `Niv. ${tower.level}/${MAX_TOWER_LEVEL}`),
    )

    const xp = el('div', 'xp')
    xp.append(el('div', 'xp-fill'))

    const grid = el('div', 'stat-grid')
    grid.append(
      statCell('Dégâts', short(stats.damage), def.damageType === 'magic' ? 'magique' : 'physique'),
      statCell('DPS', short(stats.damage * stats.attackSpeed), '', 'dps'),
      statCell('Cadence', `${stats.attackSpeed.toFixed(2)}/s`),
      statCell('Portée', stats.range.toFixed(1)),
      statCell('Kills', String(tower.kills), '', 'kills'),
      statCell(
        'Extra',
        stats.splashRadius > 0
          ? `zone ${stats.splashRadius.toFixed(1)}`
          : stats.chain > 0
            ? `chaîne ${stats.chain}`
            : stats.slow
              ? `ralenti ${Math.round((1 - stats.slow.factor) * 100)} %`
              : stats.auraRange > 0
                ? `aura ${stats.auraRange.toFixed(1)}`
                : '—',
      ),
    )

    const actions = el('div', 'panel-actions')
    const trainable = tower.pendingTalentLevel === null && tower.level < MAX_TOWER_LEVEL
    const trainBtn = button(
      'pill primary wide',
      trainable ? `Entraîner ◈ ${cost}` : 'Niveau max',
      this.cb.onTrain,
    )
    trainBtn.disabled = !trainable || sim.state.gold < cost
    const targetBtn = button(
      'pill wide',
      `Cible : ${TARGETING_LABELS[tower.targeting]}`,
      this.cb.onCycleTargeting,
    )
    targetBtn.title = TARGETING_MODES.map((m) => TARGETING_LABELS[m]).join(' · ')
    actions.append(
      trainBtn,
      targetBtn,
      button('pill danger', `Vendre ◈ ${Math.floor(tower.investedGold * 0.7)}`, this.cb.onSell),
    )

    this.panel.append(head, xp, grid, actions)

    if (tower.pendingTalentLevel !== null) {
      const tier = def.talents.find((t) => t.level === tower.pendingTalentLevel)
      if (tier) {
        const wrap = el('div', 'talents')
        wrap.append(el('div', 'talents-title', `Talent de niveau ${tier.level} — choisis une voie`))
        const row = el('div', 'talent-row')
        for (const option of tier.options) {
          const card = el('button', 'talent-card')
          card.type = 'button'
          card.append(el('b', '', option.name), el('span', '', option.desc))
          card.addEventListener('click', (event) => {
            event.stopPropagation()
            card.blur()
            this.cb.onPickTalent(option.id)
          })
          row.append(card)
        }
        wrap.append(row)
        this.panel.append(wrap)
      }
    }

    if (tower.talents.length > 0) {
      const chips = el('div', 'talent-chips')
      for (const id of tower.talents) {
        const talent = def.talents.flatMap((t) => t.options).find((o) => o.id === id)
        if (talent) chips.append(el('span', 'chip', talent.name))
      }
      this.panel.append(chips)
    }
  }

  /**
   * Place réellement occupée par le HUD, pour que la carte se cale exactement
   * dans l'espace restant. Le panneau flotte au-dessus et n'entre pas en compte.
   */
  measure(): { top: number; bottom: number; left: number; right: number } {
    const top = Math.round(this.topBar.getBoundingClientRect().height) + 6
    const bar = this.buildBar.getBoundingClientRect()
    this.root.style.setProperty('--buildbar-h', `${Math.round(bar.height)}px`)

    // En paysage étroit, la barre de héros devient une colonne à gauche.
    if (getComputedStyle(this.buildBar).flexDirection === 'column') {
      return { top, bottom: 12, left: Math.round(bar.width) + 16, right: 10 }
    }
    const safeBottom = Number.parseFloat(
      getComputedStyle(this.root).getPropertyValue('--safe-b') || '0',
    )
    return {
      top,
      bottom: Math.round(bar.height + (Number.isFinite(safeBottom) ? safeBottom : 0)) + 18,
      left: 8,
      right: 8,
    }
  }

  /* ---------------------------------------------------------------- toasts */

  toast(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    // Un message identique déjà affiché est rafraîchi plutôt qu'empilé.
    const last = this.toastLayer.lastElementChild
    if (last instanceof HTMLElement && last.textContent === text && !last.classList.contains('out')) {
      last.classList.remove('out')
      return
    }
    const node = el('div', `toast ${kind}`, text)
    this.toastLayer.append(node)
    setTimeout(() => node.classList.add('out'), 1500)
    setTimeout(() => node.remove(), 2100)
  }
}

function stat(icon: string, valueEl: HTMLElement, kind: string): HTMLElement {
  const wrap = el('div', `stat ${kind}`)
  wrap.append(el('span', 'ico', icon), valueEl)
  return wrap
}

function statCell(label: string, value: string, hint = '', dataKey?: string): HTMLElement {
  const cell = el('div', 'stat-cell')
  const valueEl = el('b', '', value)
  if (dataKey) valueEl.dataset[dataKey] = ''
  cell.append(el('span', 'stat-label', label), valueEl)
  if (hint) cell.append(el('span', 'stat-hint', hint))
  return cell
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text
}
