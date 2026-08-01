import type { MapDef, SpawnGroup, WaveDef } from '../types'

function g(enemy: string, count: number, interval = 0.8, delay = 0): SpawnGroup {
  return { enemy, count, interval, delay }
}

function wave(index: number, hpMult: number, groups: SpawnGroup[]): WaveDef {
  return { groups, rewardGold: 18 + index * 4, hpMult }
}

/* ------------------------------------------------------------------------- */

const PIERREGRIS_WAVES: WaveDef[] = [
  wave(1, 1, [g('grunt', 6, 0.9)]),
  wave(2, 1, [g('grunt', 9, 0.75)]),
  wave(3, 1.05, [g('runner', 7, 0.55)]),
  wave(4, 1.1, [g('grunt', 10, 0.7), g('runner', 4, 0.5, 6)]),
  wave(5, 1.15, [g('brute', 3, 2.2)]),
  wave(6, 1.2, [g('wisp', 7, 0.8)]),
  wave(7, 1.25, [g('grunt', 12, 0.5), g('runner', 6, 0.4, 5)]),
  wave(8, 1.3, [g('wyrm', 5, 1.1)]),
  wave(9, 1.4, [g('brute', 4, 2), g('grunt', 8, 0.6, 2)]),
  wave(10, 1.5, [g('wisp', 8, 0.7), g('wyrm', 5, 1.2, 4)]),
  wave(11, 1.6, [g('warded', 4, 1.6)]),
  wave(12, 1.7, [g('runner', 16, 0.32)]),
  wave(13, 1.85, [g('brute', 6, 1.6), g('wyrm', 6, 1, 3)]),
  wave(14, 2, [g('warded', 6, 1.3), g('grunt', 12, 0.45, 2)]),
  wave(15, 2.2, [g('warlord-boss', 1, 1), g('grunt', 12, 0.7, 4), g('wyrm', 4, 1.2, 12)]),
]

const OMBRELUNE_WAVES: WaveDef[] = [
  wave(1, 1.5, [g('grunt', 10, 0.65)]),
  wave(2, 1.6, [g('runner', 10, 0.45)]),
  wave(3, 1.7, [g('wisp', 8, 0.7)]),
  wave(4, 1.8, [g('brute', 4, 1.8), g('grunt', 8, 0.6, 3)]),
  wave(5, 1.9, [g('wyrm', 7, 0.9)]),
  wave(6, 2, [g('warded', 5, 1.4), g('runner', 10, 0.35, 4)]),
  wave(7, 2.15, [g('wisp', 10, 0.55), g('wyrm', 6, 1, 5)]),
  wave(8, 2.3, [g('brute', 7, 1.4)]),
  wave(9, 2.45, [g('grunt', 20, 0.3), g('warded', 4, 1.5, 6)]),
  wave(10, 2.6, [g('sky-tyrant', 1, 1), g('wyrm', 8, 0.9, 4)]),
  wave(11, 2.8, [g('runner', 24, 0.25)]),
  wave(12, 2.95, [g('warded', 8, 1.1), g('wisp', 10, 0.5, 4)]),
  wave(13, 3.1, [g('brute', 8, 1.2), g('wyrm', 8, 0.8, 4)]),
  wave(14, 3.3, [g('wisp', 16, 0.4), g('warded', 6, 1.2, 5)]),
  wave(15, 3.5, [g('brute', 10, 1), g('runner', 16, 0.3, 6)]),
  wave(16, 3.7, [g('wyrm', 14, 0.6)]),
  wave(17, 3.9, [g('warded', 10, 0.9), g('grunt', 20, 0.3, 4)]),
  wave(18, 4.1, [g('brute', 12, 0.9), g('wisp', 14, 0.45, 5)]),
  wave(19, 4.3, [g('warded', 12, 0.8), g('wyrm', 12, 0.6, 6)]),
  wave(20, 4.6, [
    g('warlord-boss', 1, 1),
    g('sky-tyrant', 1, 1, 10),
    g('brute', 10, 1, 6),
    g('runner', 20, 0.25, 20),
  ]),
]

/* ------------------------------------------------------------------------- */

export const MAPS: MapDef[] = [
  {
    id: 'pierregris',
    name: 'Col de Pierregris',
    difficulty: 'Recrue',
    startGold: 280,
    lives: 20,
    rows: [
      '##################',
      'S...............##',
      '###############.##',
      '###############.##',
      '##..............##',
      '##.###############',
      '##.###############',
      '##..............##',
      '###############.##',
      '###############..E',
      '##################',
    ],
    waves: PIERREGRIS_WAVES,
  },
  {
    id: 'ombrelune',
    name: 'Marais d’Ombrelune',
    difficulty: 'Vétéran',
    startGold: 360,
    lives: 15,
    rows: [
      '####################',
      'S..................#',
      '##################.#',
      '#..................#',
      '#.##################',
      '#.##################',
      '#..................#',
      '##################.#',
      '##################.#',
      'E..................#',
      '####################',
    ],
    waves: OMBRELUNE_WAVES,
  },
]

export const MAP_BY_ID: Record<string, MapDef> = Object.fromEntries(MAPS.map((m) => [m.id, m]))

export function mapDef(id: string): MapDef {
  const def = MAP_BY_ID[id]
  if (!def) throw new Error(`Carte inconnue : ${id}`)
  return def
}
