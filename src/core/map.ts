import type { MapDef, Vec2 } from './types'

export type TileKind = 'ground' | 'path' | 'spawn' | 'exit' | 'blocked'

export interface GameMap {
  def: MapDef
  width: number
  height: number
  tiles: TileKind[][]
  /** Centres des tuiles du chemin, du départ à la sortie. */
  waypoints: Vec2[]
  /** Longueur cumulée du chemin, en tuiles (waypoints.length entrées). */
  cumulative: number[]
  totalLength: number
}

const CHAR_TO_KIND: Record<string, TileKind> = {
  '#': 'ground',
  '.': 'path',
  S: 'spawn',
  E: 'exit',
  ' ': 'blocked',
}

function isWalkable(kind: TileKind): boolean {
  return kind === 'path' || kind === 'spawn' || kind === 'exit'
}

/** Voisinage en 4 directions, ordre fixe pour garantir un chemin déterministe. */
const NEIGHBOURS: Vec2[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
]

/**
 * Transforme une carte texte en grille exploitable et calcule le chemin le plus
 * court entre `S` et `E` (BFS sur les tuiles franchissables).
 */
export function buildMap(def: MapDef): GameMap {
  const height = def.rows.length
  if (height === 0) throw new Error(`Carte « ${def.id} » vide`)
  const width = Math.max(...def.rows.map((r) => r.length))

  const tiles: TileKind[][] = []
  let spawn: Vec2 | null = null
  let exit: Vec2 | null = null

  for (let y = 0; y < height; y++) {
    const row: TileKind[] = []
    for (let x = 0; x < width; x++) {
      const char = def.rows[y][x] ?? ' '
      const kind = CHAR_TO_KIND[char]
      if (!kind) throw new Error(`Caractère de tuile inconnu « ${char} » dans « ${def.id} »`)
      if (kind === 'spawn') spawn = { x, y }
      if (kind === 'exit') exit = { x, y }
      row.push(kind)
    }
    tiles.push(row)
  }

  if (!spawn) throw new Error(`Carte « ${def.id} » sans départ (S)`)
  if (!exit) throw new Error(`Carte « ${def.id} » sans sortie (E)`)

  const path = shortestPath(tiles, width, height, spawn, exit)
  if (!path) throw new Error(`Carte « ${def.id} » : aucun chemin de S vers E`)

  const waypoints = path.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 }))
  const cumulative: number[] = [0]
  for (let i = 1; i < waypoints.length; i++) {
    const dx = waypoints[i].x - waypoints[i - 1].x
    const dy = waypoints[i].y - waypoints[i - 1].y
    cumulative.push(cumulative[i - 1] + Math.hypot(dx, dy))
  }

  return {
    def,
    width,
    height,
    tiles,
    waypoints,
    cumulative,
    totalLength: cumulative[cumulative.length - 1],
  }
}

function shortestPath(
  tiles: TileKind[][],
  width: number,
  height: number,
  from: Vec2,
  to: Vec2,
): Vec2[] | null {
  const key = (x: number, y: number) => y * width + x
  const cameFrom = new Map<number, number>()
  const queue: Vec2[] = [from]
  const seen = new Set<number>([key(from.x, from.y)])

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current.x === to.x && current.y === to.y) {
      const out: Vec2[] = []
      let k: number | undefined = key(to.x, to.y)
      while (k !== undefined) {
        out.push({ x: k % width, y: Math.floor(k / width) })
        k = cameFrom.get(k)
      }
      return out.reverse()
    }
    for (const n of NEIGHBOURS) {
      const nx = current.x + n.x
      const ny = current.y + n.y
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      if (!isWalkable(tiles[ny][nx])) continue
      const nk = key(nx, ny)
      if (seen.has(nk)) continue
      seen.add(nk)
      cameFrom.set(nk, key(current.x, current.y))
      queue.push({ x: nx, y: ny })
    }
  }
  return null
}

export function isBuildable(map: GameMap, tile: Vec2): boolean {
  if (tile.x < 0 || tile.y < 0 || tile.x >= map.width || tile.y >= map.height) return false
  return map.tiles[tile.y][tile.x] === 'ground'
}
