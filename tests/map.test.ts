import { describe, expect, it } from 'vitest'
import { MAPS } from '../src/core/data/maps'
import { buildMap, isBuildable } from '../src/core/map'

describe('cartes', () => {
  for (const def of MAPS) {
    describe(def.name, () => {
      const map = buildMap(def)

      it('a un chemin continu du départ à la sortie', () => {
        expect(map.waypoints.length).toBeGreaterThan(10)
        for (let i = 1; i < map.waypoints.length; i++) {
          const a = map.waypoints[i - 1]
          const b = map.waypoints[i]
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(1, 6)
        }
      })

      it('démarre sur S et finit sur E', () => {
        const first = map.waypoints[0]
        const last = map.waypoints[map.waypoints.length - 1]
        expect(map.tiles[Math.floor(first.y)][Math.floor(first.x)]).toBe('spawn')
        expect(map.tiles[Math.floor(last.y)][Math.floor(last.x)]).toBe('exit')
      })

      it('expose des longueurs cumulées croissantes', () => {
        expect(map.cumulative).toHaveLength(map.waypoints.length)
        for (let i = 1; i < map.cumulative.length; i++) {
          expect(map.cumulative[i]).toBeGreaterThan(map.cumulative[i - 1])
        }
        expect(map.totalLength).toBeCloseTo(map.waypoints.length - 1, 6)
      })

      it('offre assez de tuiles constructibles', () => {
        let buildable = 0
        for (let y = 0; y < map.height; y++) {
          for (let x = 0; x < map.width; x++) {
            if (isBuildable(map, { x, y })) buildable++
          }
        }
        expect(buildable).toBeGreaterThan(30)
      })

      it('interdit de construire sur le chemin', () => {
        const onPath = map.waypoints[3]
        expect(isBuildable(map, { x: Math.floor(onPath.x), y: Math.floor(onPath.y) })).toBe(false)
      })

      it('a des vagues valides', () => {
        expect(def.waves.length).toBeGreaterThan(0)
        for (const wave of def.waves) {
          expect(wave.groups.length).toBeGreaterThan(0)
          expect(wave.hpMult).toBeGreaterThan(0)
          for (const group of wave.groups) {
            expect(group.count).toBeGreaterThan(0)
            expect(group.interval).toBeGreaterThan(0)
            expect(group.delay).toBeGreaterThanOrEqual(0)
          }
        }
      })
    })
  }

  it('refuse une carte sans chemin', () => {
    expect(() =>
      buildMap({
        id: 'broken',
        name: 'Cassée',
        difficulty: 'test',
        startGold: 0,
        lives: 1,
        rows: ['S#E'],
        waves: [],
      }),
    ).toThrow(/aucun chemin/)
  })
})
