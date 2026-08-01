/**
 * Types partagés du cœur de jeu.
 * Toutes les distances sont exprimées en *tuiles*, les durées en *secondes*.
 */

export interface Vec2 {
  x: number
  y: number
}

export type DamageType = 'physical' | 'magic' | 'pure'

export type TargetingMode = 'first' | 'last' | 'strongest' | 'closest'

export const TARGETING_MODES: TargetingMode[] = ['first', 'last', 'strongest', 'closest']

export const TARGETING_LABELS: Record<TargetingMode, string> = {
  first: 'En tête',
  last: 'En queue',
  strongest: 'Plus résistant',
  closest: 'Plus proche',
}

/* ------------------------------------------------------------------ héros */

export type TalentEffect =
  | { kind: 'damageMult'; value: number }
  | { kind: 'attackSpeedMult'; value: number }
  | { kind: 'rangeAdd'; value: number }
  | { kind: 'critChance'; value: number }
  | { kind: 'critMult'; value: number }
  | { kind: 'armorPen'; value: number }
  | { kind: 'splashAdd'; value: number }
  | { kind: 'slow'; factor: number; duration: number }
  | { kind: 'chain'; targets: number }
  | { kind: 'execute'; threshold: number; bonusMult: number }
  | { kind: 'goldPerKill'; value: number }
  | { kind: 'antiAir' }

export interface Talent {
  id: string
  name: string
  desc: string
  effects: TalentEffect[]
}

/** Un palier de talents : le joueur choisit une option à ce niveau. */
export interface TalentTier {
  level: number
  options: [Talent, Talent]
}

export interface HeroDef {
  id: string
  name: string
  role: string
  blurb: string
  cost: number
  /** Coût de la montée de niveau manuelle (multiplié par le niveau courant). */
  levelCost: number
  damage: number
  damageType: DamageType
  /** Attaques par seconde. */
  attackSpeed: number
  range: number
  /** Vitesse du projectile en tuiles/s. 0 = touche instantanément (rayon). */
  projectileSpeed: number
  splashRadius: number
  armorPen: number
  critChance: number
  critMult: number
  targetsAir: boolean
  slow?: { factor: number; duration: number }
  /** Bonus permanents accordés aux autres tours à portée. */
  aura?: { range: number; attackSpeedMult: number; damageMult: number }
  /** Nombre de cibles supplémentaires touchées en ricochet. */
  chain: number
  /** Renommée requise pour débloquer le héros (0 = disponible d'entrée). */
  unlockRenown: number
  /** Gain de stats par niveau (additif). */
  perLevel: { damage: number; range: number; attackSpeed: number }
  talents: TalentTier[]
  color: number
  glyph: string
}

/* --------------------------------------------------------------- ennemis */

export interface EnemyDef {
  id: string
  name: string
  hp: number
  /** Tuiles par seconde. */
  speed: number
  /** Armure plate : réduit les dégâts physiques (100 / (100 + armure)). */
  armor: number
  /** Résistance magique, fraction 0..0.9. */
  magicResist: number
  shield: number
  regen: number
  bounty: number
  xp: number
  /** Vies perdues si l'ennemi atteint la sortie. */
  leak: number
  flying: boolean
  boss: boolean
  radius: number
  color: number
}

/* ------------------------------------------------------------------ carte */

export interface SpawnGroup {
  enemy: string
  count: number
  /** Secondes entre deux apparitions du groupe. */
  interval: number
  /** Secondes avant la première apparition du groupe. */
  delay: number
}

export interface WaveDef {
  groups: SpawnGroup[]
  rewardGold: number
  /** Multiplicateur de points de vie / boucliers appliqué à la vague. */
  hpMult: number
}

export interface MapDef {
  id: string
  name: string
  difficulty: string
  /**
   * Rangées de la carte, un caractère par tuile :
   *  `#` sol constructible · `.` chemin · `S` départ · `E` sortie · ` ` décor infranchissable
   */
  rows: string[]
  startGold: number
  lives: number
  waves: WaveDef[]
}

/* ------------------------------------------------- état de la simulation */

export interface Enemy {
  id: number
  defId: string
  hp: number
  maxHp: number
  shield: number
  maxShield: number
  pos: Vec2
  /** Index du prochain point de passage. */
  wpIndex: number
  /** Distance parcourue sur le chemin, en tuiles (sert au ciblage « en tête »). */
  progress: number
  slowFactor: number
  slowRemaining: number
  alive: boolean
  /** Rang d'apparition, pour départager les cibles de façon déterministe. */
  spawnOrder: number
}

export interface Tower {
  id: number
  heroId: string
  tile: Vec2
  level: number
  xp: number
  /** Secondes restantes avant la prochaine attaque. */
  cooldown: number
  talents: string[]
  /** Palier de talent débloqué mais non choisi (bloque la montée en niveau). */
  pendingTalentLevel: number | null
  targeting: TargetingMode
  kills: number
  damageDealt: number
  investedGold: number
}

/** Instantané des stats d'une attaque, transporté par le projectile. */
export interface HitPayload {
  /** Dégâts avant atténuation. */
  raw: number
  damageType: DamageType
  armorPen: number
  splashRadius: number
  chain: number
  crit: boolean
  goldPerKill: number
  towerId: number
  slow?: { factor: number; duration: number }
  execute?: { threshold: number; bonusMult: number }
}

export interface Projectile {
  id: number
  pos: Vec2
  /** Dernière position connue de la cible : le tir y termine sa course. */
  aim: Vec2
  targetId: number
  speed: number
  color: number
  payload: HitPayload
}

export type RunPhase = 'building' | 'wave' | 'victory' | 'defeat'

export interface GameState {
  time: number
  gold: number
  lives: number
  phase: RunPhase
  waveIndex: number
  /** Compte à rebours avant le déclenchement automatique de la vague suivante. */
  nextWaveIn: number
  enemies: Enemy[]
  towers: Tower[]
  projectiles: Projectile[]
  /** Total de PV infligés sur la manche, pour le bilan. */
  totalDamage: number
  leaks: number
  goldEarned: number
}

/* ------------------------------------------------------------- évènements */

export type SimEvent =
  | { type: 'hit'; x: number; y: number; amount: number; crit: boolean; damageType: DamageType }
  | { type: 'kill'; x: number; y: number; enemy: string; bounty: number }
  | { type: 'leak'; x: number; y: number; lives: number }
  | { type: 'levelUp'; towerId: number; level: number }
  | { type: 'talentReady'; towerId: number; level: number }
  | { type: 'waveStart'; wave: number }
  | { type: 'waveClear'; wave: number; reward: number }
  | { type: 'built'; towerId: number }
  | { type: 'sold'; towerId: number; refund: number }
  | { type: 'victory' }
  | { type: 'defeat' }
