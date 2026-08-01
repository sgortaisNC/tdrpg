/**
 * Contrôle de bon fonctionnement dans un vrai navigateur (Chromium/Playwright).
 *
 *   npm run build && npm run preview   # dans un terminal
 *   node scripts/smoke.mjs [dossier-captures]
 *
 * Vérifie que le jeu démarre, qu'on peut construire, lancer une vague et ouvrir
 * le panneau d'une tour — en desktop (Mac) et en iPhone paysage — sans erreur
 * console. Les captures d'écran sont écrites dans le dossier indiqué.
 */
import { existsSync, mkdirSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const shots = process.argv[2] ?? 'screenshots'
const url = process.env.SMOKE_URL ?? 'http://localhost:4173/'
mkdirSync(shots, { recursive: true })

// Certains environnements fournissent déjà un Chromium (CHROMIUM_PATH ou
// PLAYWRIGHT_BROWSERS_PATH) ; sinon Playwright utilise celui qu'il a installé.
const preinstalled = [process.env.CHROMIUM_PATH, '/opt/pw-browsers/chromium'].find(
  (p) => p && existsSync(p),
)

const errors = []
const browser = await chromium.launch({
  ...(preinstalled ? { executablePath: preinstalled } : {}),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
})

const targets = [
  ['mac', { viewport: { width: 1280, height: 800 } }],
  ['iphone-paysage', devices['iPhone 14 Pro landscape']],
  ['iphone-portrait', devices['iPhone 14 Pro']],
]

for (const [label, options] of targets) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`))

  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${shots}/${label}-menu.png` })

  await page.locator('.map-card').first().click()
  await page.waitForTimeout(500)

  // Construit sur quelques positions relatives de la carte.
  const canvas = await page.locator('canvas').boundingBox()
  for (const [rx, ry] of [
    [0.3, 0.3],
    [0.45, 0.3],
    [0.6, 0.3],
    [0.3, 0.62],
    [0.5, 0.62],
  ]) {
    await page.mouse.click(canvas.x + canvas.width * rx, canvas.y + canvas.height * ry)
    await page.waitForTimeout(100)
  }
  await page.screenshot({ path: `${shots}/${label}-construction.png` })

  await page.locator('.pill.primary').last().click()
  await page.locator('.pill', { hasText: '×' }).first().click()
  await page.waitForTimeout(6000)
  await page.screenshot({ path: `${shots}/${label}-vague.png` })

  await page.mouse.click(canvas.x + canvas.width * 0.45, canvas.y + canvas.height * 0.3)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${shots}/${label}-panneau.png` })

  const state = await page.evaluate(() => ({
    canvas: !!document.querySelector('canvas'),
    gold: document.querySelector('.stat.gold b')?.textContent,
    lives: document.querySelector('.stat.lives b')?.textContent,
    wave: document.querySelector('.stat.wave b')?.textContent,
    heroCards: document.querySelectorAll('.hero-card').length,
  }))
  console.log(label, JSON.stringify(state))
  if (!state.canvas) errors.push(`[${label}] canvas absent`)
  await context.close()
}

await browser.close()

if (errors.length > 0) {
  console.error('Erreurs détectées :')
  for (const error of errors) console.error(' -', error)
  process.exit(1)
}
console.log('Aucune erreur. Captures dans', shots)
