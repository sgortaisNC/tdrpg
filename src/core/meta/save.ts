import { emptySave, type SaveData } from './progression'

const STORAGE_KEY = 'tdrpg.save.v1'

/**
 * Sauvegarde locale (localStorage) : la progression méta survit à la fermeture
 * de l'app, y compris installée sur l'écran d'accueil iOS.
 */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptySave()
    const parsed = JSON.parse(raw) as Partial<SaveData>
    if (parsed.version !== 1) return emptySave()
    const base = emptySave()
    return {
      ...base,
      ...parsed,
      version: 1,
      mastery: parsed.mastery ?? base.mastery,
      maps: parsed.maps ?? base.maps,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    }
  } catch {
    return emptySave()
  }
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save))
  } catch {
    // Mode navigation privée ou quota atteint : la partie reste jouable.
  }
}

export function resetSave(): SaveData {
  const fresh = emptySave()
  writeSave(fresh)
  return fresh
}
