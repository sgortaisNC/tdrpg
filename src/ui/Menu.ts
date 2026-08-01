import { HEROES } from '../core/data/heroes'
import { MAPS } from '../core/data/maps'
import {
  MASTERY_DAMAGE_PER_LEVEL,
  MAX_MASTERY,
  masteryProgress,
  nextUnlock,
  type RunReward,
  type SaveData,
} from '../core/meta/progression'
import { button, clear, el, short } from './dom'

export interface MenuCallbacks {
  onPlay: (mapId: string) => void
  onResume: () => void
  onReset: () => void
}

/** Écrans hors-jeu : accueil, caserne (progression méta) et bilan de manche. */
export class Menu {
  readonly root = el('div', 'screen hidden')

  private content = el('div', 'screen-content')
  private canResume = false

  constructor(private cb: MenuCallbacks) {
    this.root.append(this.content)
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden')
  }

  hide(): void {
    this.root.classList.add('hidden')
  }

  /* ------------------------------------------------------------- accueil */

  showHome(save: SaveData, canResume: boolean): void {
    this.canResume = canResume
    clear(this.content)
    this.root.classList.remove('hidden')

    const header = el('div', 'hero-header')
    header.append(
      el('h1', 'title', 'TDRPG'),
      el('p', 'subtitle', 'Tower defense & montée en puissance'),
    )
    const renown = el('div', 'renown')
    renown.append(el('span', '', 'Renommée'), el('b', '', short(save.renown)))
    const unlock = nextUnlock(save)
    if (unlock) {
      const hero = HEROES.find((h) => h.id === unlock.hero)!
      renown.append(el('span', 'hint', `${hero.name} à ${unlock.renown}`))
    }
    header.append(renown)
    this.content.append(header)

    if (this.canResume) {
      const resume = el('div', 'row')
      resume.append(button('pill primary wide', 'Reprendre la manche', this.cb.onResume))
      this.content.append(resume)
    }

    this.content.append(el('h2', 'section', 'Campagne'))
    const maps = el('div', 'card-grid')
    for (const map of MAPS) {
      const progress = save.maps[map.id]
      const card = el('button', 'map-card')
      card.type = 'button'
      card.append(
        el('b', '', map.name),
        el('span', 'muted', `${map.difficulty} · ${map.waves.length} vagues`),
        el(
          'span',
          progress?.cleared ? 'badge done' : 'badge',
          progress?.cleared
            ? 'Terminée'
            : progress
              ? `Record : vague ${progress.bestWave}`
              : 'Nouveau',
        ),
      )
      card.addEventListener('click', () => {
        card.blur()
        this.cb.onPlay(map.id)
      })
      maps.append(card)
    }
    this.content.append(maps)

    this.content.append(el('h2', 'section', 'Caserne'))
    this.content.append(this.barracks(save))

    const footer = el('div', 'row footer')
    footer.append(
      button('pill danger', 'Réinitialiser la progression', () => {
        if (confirm('Effacer toute la progression ?')) this.cb.onReset()
      }),
    )
    this.content.append(footer)
  }

  private barracks(save: SaveData): HTMLElement {
    const list = el('div', 'card-grid')
    for (const hero of HEROES) {
      const xp = save.mastery[hero.id]?.xp ?? 0
      const { level, into, needed } = masteryProgress(xp)
      const locked = hero.unlockRenown > save.renown
      const card = el('div', `mastery-card${locked ? ' locked' : ''}`)
      card.style.setProperty('--hero', `#${hero.color.toString(16).padStart(6, '0')}`)
      card.append(
        el('span', 'hero-glyph', hero.glyph),
        el('b', '', hero.name),
        el('span', 'muted', hero.role),
        el('span', 'blurb', hero.blurb),
      )
      if (locked) {
        card.append(el('span', 'badge', `Débloqué à ${hero.unlockRenown} de renommée`))
      } else {
        card.append(
          el(
            'span',
            'badge done',
            `Maîtrise ${level}/${MAX_MASTERY} · +${Math.round((level - 1) * MASTERY_DAMAGE_PER_LEVEL * 100)} % dégâts`,
          ),
        )
        const bar = el('div', 'xp')
        const fill = el('div', 'xp-fill')
        fill.style.width = `${level >= MAX_MASTERY ? 100 : Math.round((into / needed) * 100)}%`
        bar.append(fill)
        card.append(bar)
      }
      list.append(card)
    }
    return list
  }

  /* --------------------------------------------------------------- bilan */

  showResult(
    mapName: string,
    reward: RunReward,
    save: SaveData,
    onReplay: () => void,
    onHome: () => void,
  ): void {
    clear(this.content)
    this.root.classList.remove('hidden')

    const header = el('div', 'hero-header')
    header.append(
      el('h1', reward.victory ? 'title win' : 'title lose', reward.victory ? 'Victoire' : 'Défaite'),
      el(
        'p',
        'subtitle',
        `${mapName} — ${reward.wavesCleared} vague${reward.wavesCleared > 1 ? 's' : ''} franchie${
          reward.wavesCleared > 1 ? 's' : ''
        }`,
      ),
    )
    this.content.append(header)

    const summary = el('div', 'card-grid')
    const renownCard = el('div', 'mastery-card')
    renownCard.append(el('b', '', `+${reward.renown} renommée`), el('span', 'muted', `Total : ${save.renown}`))
    summary.append(renownCard)

    for (const [heroId, xp] of Object.entries(reward.masteryXp)) {
      const hero = HEROES.find((h) => h.id === heroId)
      if (!hero) continue
      const { level, into, needed } = masteryProgress(save.mastery[heroId]?.xp ?? 0)
      const card = el('div', 'mastery-card')
      card.style.setProperty('--hero', `#${hero.color.toString(16).padStart(6, '0')}`)
      card.append(
        el('span', 'hero-glyph', hero.glyph),
        el('b', '', hero.name),
        el('span', 'muted', `+${xp} XP de maîtrise · niveau ${level}`),
      )
      const bar = el('div', 'xp')
      const fill = el('div', 'xp-fill')
      fill.style.width = `${level >= MAX_MASTERY ? 100 : Math.round((into / needed) * 100)}%`
      bar.append(fill)
      card.append(bar)
      summary.append(card)
    }
    this.content.append(summary)

    const unlock = nextUnlock(save)
    if (unlock) {
      const hero = HEROES.find((h) => h.id === unlock.hero)!
      this.content.append(
        el('p', 'muted center', `Prochain héros : ${hero.name} à ${unlock.renown} de renommée.`),
      )
    }

    const row = el('div', 'row')
    row.append(
      button('pill primary wide', 'Rejouer', onReplay),
      button('pill wide', 'Menu principal', onHome),
    )
    this.content.append(row)
  }
}
