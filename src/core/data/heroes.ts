import type { HeroDef, TalentTier } from '../types'

/** Niveau maximum d'une tour sur une manche. */
export const MAX_TOWER_LEVEL = 10

/** Paliers auxquels le joueur choisit un talent. */
export const TALENT_LEVELS = [3, 6, 9]

function tiers(...all: TalentTier[]): TalentTier[] {
  return all
}

export const HEROES: HeroDef[] = [
  {
    id: 'archer',
    name: 'Sylve, Archère',
    role: 'Tireuse d’élite',
    blurb: 'Peu coûteuse, très rapide, touche le sol comme les airs.',
    cost: 60,
    levelCost: 34,
    damage: 9,
    damageType: 'physical',
    attackSpeed: 1.6,
    range: 3.2,
    projectileSpeed: 14,
    splashRadius: 0,
    armorPen: 0,
    critChance: 0.05,
    critMult: 1.8,
    targetsAir: true,
    chain: 0,
    unlockRenown: 0,
    perLevel: { damage: 1.5, range: 0.08, attackSpeed: 0.07 },
    color: 0x7fd67f,
    glyph: '➶',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'archer-volley',
            name: 'Volée nourrie',
            desc: '+25 % de cadence de tir.',
            effects: [{ kind: 'attackSpeedMult', value: 0.25 }],
          },
          {
            id: 'archer-eagle',
            name: 'Œil d’aigle',
            desc: '+1,2 tuile de portée.',
            effects: [{ kind: 'rangeAdd', value: 1.2 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'archer-crit',
            name: 'Point faible',
            desc: '+20 % de coup critique, ×2,4 aux critiques.',
            effects: [
              { kind: 'critChance', value: 0.2 },
              { kind: 'critMult', value: 0.6 },
            ],
          },
          {
            id: 'archer-barbed',
            name: 'Pointes barbelées',
            desc: 'Ignore 12 points d’armure.',
            effects: [{ kind: 'armorPen', value: 12 }],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'archer-hunt',
            name: 'Chasse ouverte',
            desc: '+45 % de dégâts.',
            effects: [{ kind: 'damageMult', value: 0.45 }],
          },
          {
            id: 'archer-bounty',
            name: 'Prime de chasse',
            desc: '+4 or par ennemi tué.',
            effects: [{ kind: 'goldPerKill', value: 4 }],
          },
        ],
      },
    ),
  },
  {
    id: 'frost',
    name: 'Ivar, Mage de Givre',
    role: 'Contrôle',
    blurb: 'Dégâts magiques en zone et ralentissement durable.',
    cost: 90,
    levelCost: 46,
    damage: 7,
    damageType: 'magic',
    attackSpeed: 0.9,
    range: 3,
    projectileSpeed: 9,
    splashRadius: 0.7,
    armorPen: 0,
    critChance: 0,
    critMult: 1.5,
    targetsAir: true,
    chain: 0,
    unlockRenown: 0,
    slow: { factor: 0.55, duration: 1.2 },
    perLevel: { damage: 1.2, range: 0.07, attackSpeed: 0.04 },
    color: 0x7fc4ff,
    glyph: '❄',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'frost-deep',
            name: 'Gel profond',
            desc: 'Ralentissement porté à 65 % pendant 1,8 s.',
            effects: [{ kind: 'slow', factor: 0.35, duration: 1.8 }],
          },
          {
            id: 'frost-blast',
            name: 'Éclat de glace',
            desc: '+0,7 tuile de rayon d’explosion.',
            effects: [{ kind: 'splashAdd', value: 0.7 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'frost-shatter',
            name: 'Fracas',
            desc: '+55 % de dégâts.',
            effects: [{ kind: 'damageMult', value: 0.55 }],
          },
          {
            id: 'frost-blizzard',
            name: 'Blizzard',
            desc: '+35 % de cadence, +0,8 tuile de portée.',
            effects: [
              { kind: 'attackSpeedMult', value: 0.35 },
              { kind: 'rangeAdd', value: 0.8 },
            ],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'frost-absolute',
            name: 'Zéro absolu',
            desc: 'Ralentissement à 75 % pendant 2,4 s.',
            effects: [{ kind: 'slow', factor: 0.25, duration: 2.4 }],
          },
          {
            id: 'frost-execute',
            name: 'Statue de givre',
            desc: '×2,2 dégâts sous 30 % de vie.',
            effects: [{ kind: 'execute', threshold: 0.3, bonusMult: 1.2 }],
          },
        ],
      },
    ),
  },
  {
    id: 'ballista',
    name: 'Baliste Naine',
    role: 'Perce-armure',
    blurb: 'Très longue portée, dégâts massifs, aveugle face aux airs.',
    cost: 140,
    levelCost: 72,
    damage: 46,
    damageType: 'physical',
    attackSpeed: 0.4,
    range: 5.5,
    projectileSpeed: 20,
    splashRadius: 0,
    armorPen: 8,
    critChance: 0.08,
    critMult: 2,
    targetsAir: false,
    chain: 0,
    unlockRenown: 0,
    perLevel: { damage: 7.5, range: 0.12, attackSpeed: 0.018 },
    color: 0xd8a24a,
    glyph: '➹',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'ballista-siege',
            name: 'Carreaux de siège',
            desc: 'Ignore 20 points d’armure supplémentaires.',
            effects: [{ kind: 'armorPen', value: 20 }],
          },
          {
            id: 'ballista-crank',
            name: 'Treuil renforcé',
            desc: '+35 % de cadence de tir.',
            effects: [{ kind: 'attackSpeedMult', value: 0.35 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'ballista-flak',
            name: 'Affût antiaérien',
            desc: 'Peut viser les ennemis volants.',
            effects: [{ kind: 'antiAir' }],
          },
          {
            id: 'ballista-shrapnel',
            name: 'Éclats',
            desc: '+1 tuile de rayon d’explosion.',
            effects: [{ kind: 'splashAdd', value: 1 }],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'ballista-headshot',
            name: 'Tir décisif',
            desc: '+25 % de critique, ×2,8 aux critiques.',
            effects: [
              { kind: 'critChance', value: 0.25 },
              { kind: 'critMult', value: 0.8 },
            ],
          },
          {
            id: 'ballista-behemoth',
            name: 'Brise-colosse',
            desc: '+60 % de dégâts.',
            effects: [{ kind: 'damageMult', value: 0.6 }],
          },
        ],
      },
    ),
  },
  {
    id: 'bomber',
    name: 'Artificier Gobelin',
    role: 'Dégâts de zone',
    blurb: 'Bombes lourdes contre les groupes serrés. Ne vise que le sol.',
    cost: 110,
    levelCost: 58,
    damage: 16,
    damageType: 'physical',
    attackSpeed: 0.7,
    range: 3.4,
    projectileSpeed: 9,
    splashRadius: 1.1,
    armorPen: 0,
    critChance: 0,
    critMult: 1.5,
    targetsAir: false,
    chain: 0,
    unlockRenown: 40,
    perLevel: { damage: 2.6, range: 0.07, attackSpeed: 0.03 },
    color: 0xff9f5a,
    glyph: '✹',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'bomber-bigger',
            name: 'Charge doublée',
            desc: '+0,8 tuile de rayon d’explosion.',
            effects: [{ kind: 'splashAdd', value: 0.8 }],
          },
          {
            id: 'bomber-napalm',
            name: 'Poix brûlante',
            desc: '+40 % de dégâts.',
            effects: [{ kind: 'damageMult', value: 0.4 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'bomber-fuse',
            name: 'Mèche courte',
            desc: '+40 % de cadence de tir.',
            effects: [{ kind: 'attackSpeedMult', value: 0.4 }],
          },
          {
            id: 'bomber-shock',
            name: 'Onde de choc',
            desc: 'Ralentit de 35 % pendant 1 s.',
            effects: [{ kind: 'slow', factor: 0.65, duration: 1 }],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'bomber-salvage',
            name: 'Récupération',
            desc: '+6 or par ennemi tué.',
            effects: [{ kind: 'goldPerKill', value: 6 }],
          },
          {
            id: 'bomber-demolition',
            name: 'Démolition',
            desc: 'Ignore 25 d’armure, +25 % de dégâts.',
            effects: [
              { kind: 'armorPen', value: 25 },
              { kind: 'damageMult', value: 0.25 },
            ],
          },
        ],
      },
    ),
  },
  {
    id: 'arcanist',
    name: 'Sentinelle Arcanique',
    role: 'Chaîne magique',
    blurb: 'Rayon instantané qui ricoche entre les ennemis proches.',
    cost: 130,
    levelCost: 66,
    damage: 13,
    damageType: 'magic',
    attackSpeed: 1,
    range: 3.6,
    projectileSpeed: 0,
    splashRadius: 0,
    armorPen: 0,
    critChance: 0,
    critMult: 1.5,
    targetsAir: true,
    chain: 1,
    unlockRenown: 90,
    perLevel: { damage: 2.2, range: 0.08, attackSpeed: 0.05 },
    color: 0xc79bff,
    glyph: '⚡',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'arcanist-fork',
            name: 'Fourche',
            desc: '+1 cible en ricochet.',
            effects: [{ kind: 'chain', targets: 1 }],
          },
          {
            id: 'arcanist-focus',
            name: 'Focalisation',
            desc: '+45 % de dégâts.',
            effects: [{ kind: 'damageMult', value: 0.45 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'arcanist-overload',
            name: 'Surcharge',
            desc: '+45 % de cadence de tir.',
            effects: [{ kind: 'attackSpeedMult', value: 0.45 }],
          },
          {
            id: 'arcanist-reach',
            name: 'Résonance',
            desc: '+1,5 tuile de portée, +1 cible en ricochet.',
            effects: [
              { kind: 'rangeAdd', value: 1.5 },
              { kind: 'chain', targets: 1 },
            ],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'arcanist-storm',
            name: 'Tempête',
            desc: '+2 cibles en ricochet, +20 % de dégâts.',
            effects: [
              { kind: 'chain', targets: 2 },
              { kind: 'damageMult', value: 0.2 },
            ],
          },
          {
            id: 'arcanist-purge',
            name: 'Purge',
            desc: '×2,4 dégâts sous 35 % de vie.',
            effects: [{ kind: 'execute', threshold: 0.35, bonusMult: 1.4 }],
          },
        ],
      },
    ),
  },
  {
    id: 'warlord',
    name: 'Porte-Bannière',
    role: 'Soutien',
    blurb: 'Attaque faiblement mais galvanise toutes les tours autour de lui.',
    cost: 100,
    levelCost: 52,
    damage: 6,
    damageType: 'physical',
    attackSpeed: 1,
    range: 2.4,
    projectileSpeed: 12,
    splashRadius: 0,
    armorPen: 0,
    critChance: 0,
    critMult: 1.5,
    targetsAir: true,
    chain: 0,
    unlockRenown: 160,
    aura: { range: 2.6, attackSpeedMult: 0.15, damageMult: 0.08 },
    perLevel: { damage: 0.8, range: 0.05, attackSpeed: 0.03 },
    color: 0xffd76e,
    glyph: '⚑',
    talents: tiers(
      {
        level: 3,
        options: [
          {
            id: 'warlord-drums',
            name: 'Tambours',
            desc: 'Aura : cadence +25 % au total.',
            effects: [{ kind: 'attackSpeedMult', value: 0.1 }],
          },
          {
            id: 'warlord-oath',
            name: 'Serment',
            desc: '+2 or par ennemi tué par la garnison.',
            effects: [{ kind: 'goldPerKill', value: 2 }],
          },
        ],
      },
      {
        level: 6,
        options: [
          {
            id: 'warlord-standard',
            name: 'Grande bannière',
            desc: '+1,4 tuile de portée d’aura et d’attaque.',
            effects: [{ kind: 'rangeAdd', value: 1.4 }],
          },
          {
            id: 'warlord-fury',
            name: 'Furie',
            desc: '+70 % de dégâts personnels.',
            effects: [{ kind: 'damageMult', value: 0.7 }],
          },
        ],
      },
      {
        level: 9,
        options: [
          {
            id: 'warlord-legend',
            name: 'Légende vivante',
            desc: 'Aura : dégâts +8 % au total, cadence +10 %.',
            effects: [
              { kind: 'damageMult', value: 0.1 },
              { kind: 'attackSpeedMult', value: 0.1 },
            ],
          },
          {
            id: 'warlord-executioner',
            name: 'Bourreau',
            desc: '×2 dégâts sous 25 % de vie.',
            effects: [{ kind: 'execute', threshold: 0.25, bonusMult: 1 }],
          },
        ],
      },
    ),
  },
]

export const HERO_BY_ID: Record<string, HeroDef> = Object.fromEntries(
  HEROES.map((h) => [h.id, h]),
)

export function heroDef(id: string): HeroDef {
  const def = HERO_BY_ID[id]
  if (!def) throw new Error(`Héros inconnu : ${id}`)
  return def
}

/** Talents indexés par identifiant, tous héros confondus. */
export const TALENT_BY_ID = Object.fromEntries(
  HEROES.flatMap((h) => h.talents.flatMap((t) => t.options.map((o) => [o.id, o] as const))),
)

/**
 * Aura effective d'un héros : les talents « aura » du Porte-Bannière renforcent
 * les valeurs de base plutôt que ses propres tirs.
 */
export const AURA_TALENT_IDS = new Set(['warlord-drums', 'warlord-legend'])
