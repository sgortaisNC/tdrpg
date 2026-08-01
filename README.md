# TDRPG — Tower Defense RPG

Un tower defense avec progression RPG, jouable **sur iPhone et sur Mac** à partir d’une
seule base de code : l’app est une PWA installable (plein écran, hors-ligne).

## Pourquoi cette stack

| Choix | Raison |
| --- | --- |
| **TypeScript + PixiJS 8** | Rendu WebGL/WebGPU très performant sur Safari iOS ; suffisant pour des dizaines d’ennemis, projectiles et effets à 60 fps. |
| **Vite** | Démarrage instantané, HMR, build optimisé. |
| **PWA** (`vite-plugin-pwa`) | Installable depuis Safari sur iPhone (*Partager → Sur l’écran d’accueil*) et sur Mac (*Fichier → Ajouter au Dock*). Fonctionne hors-ligne. |
| **Cœur de jeu en TS pur** | Aucune dépendance au rendu : la simulation est déterministe et testée en headless (Vitest). |
| **Interface en DOM** | HUD lisible, tactile, sans coût de rendu WebGL ; zones de touche larges et gestion des encoches iPhone (`safe-area-inset`). |

Alternatives écartées : Swift/SpriteKit (deux applications à maintenir, Xcode obligatoire),
Godot ou Unity (export iOS lourd, itération lente pour du 2D).
Le passage à l’App Store reste possible plus tard en emballant le même code avec **Capacitor**
(iOS + macOS), sans rien réécrire.

## Démarrer

```bash
npm install
npm run dev        # puis ouvrir l'URL réseau affichée sur l'iPhone
```

`npm run dev` écoute sur toutes les interfaces : sur l’iPhone, ouvre
`http://<ip-du-mac>:5173` (même Wi-Fi) pour jouer immédiatement.

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement (accessible sur le réseau local). |
| `npm run build` | Vérification des types puis build de production dans `dist/`. |
| `npm run preview` | Sert le build de production. |
| `npm test` | Suite de tests de la simulation (Vitest, sans navigateur). |
| `npm run smoke` | Contrôle dans un navigateur réel (Playwright) + captures d’écran. |
| `npm run icons` | Régénère les icônes PWA. |

### Installer sur iPhone / Mac

1. Déployer `dist/` sur n’importe quel hébergement statique **en HTTPS**
   (Netlify, Vercel, GitHub Pages, Cloudflare Pages…). Le `base` est relatif :
   un sous-dossier fonctionne aussi.
2. **iPhone** : ouvrir l’URL dans Safari → *Partager* → *Sur l’écran d’accueil*.
   L’app se lance en plein écran, sans barre d’adresse, et conserve sa sauvegarde.
3. **Mac** : Safari → *Fichier* → *Ajouter au Dock* (ou Chrome → *Installer*).

## Le jeu

**Boucle de manche.** Une carte, un chemin, des vagues. Pendant la phase de
préparation on place des héros sur les cases constructibles ; lancer la vague en
avance rapporte de l’or bonus. Un ennemi qui atteint la sortie coûte des vies.

**Couche RPG.**

- **Niveaux de tour** (1 → 10), gagnés de deux façons : l’XP obtenue en infligeant
  des dégâts, ou l’or dépensé en entraînement.
- **Talents** aux niveaux 3, 6 et 9 : deux voies exclusives à chaque palier
  (cadence, portée, critiques, pénétration d’armure, zone, ricochet, exécution…).
  La tour est gelée jusqu’au choix, ce qui force une décision.
- **Maîtrise** entre les manches : chaque héros accumule de l’XP permanente
  (10 niveaux, +3 % de dégâts par niveau).
- **Renommée** : débloque de nouveaux héros (Artificier à 40, Sentinelle à 90,
  Porte-Bannière à 160).

**Six héros** aux rôles distincts, dont un soutien à aura qui renforce les tours
voisines, et deux tours aveugles face aux ennemis volants — la couverture
antiaérienne est donc un vrai choix.

**Sept ennemis et deux boss** : armure (contre le physique), résistance magique,
boucliers, régénération, vitesse, vol.

**Deux cartes** : *Col de Pierregris* (15 vagues, accessible) et
*Marais d’Ombrelune* (20 vagues, exigeant — la maîtrise et les talents y sont
nécessaires).

### Contrôles

| Action | iPhone | Mac |
| --- | --- | --- |
| Choisir un héros | Toucher sa carte | Clic, ou touches `1`–`6` |
| Construire | Toucher une case au sol | Clic |
| Sélectionner une tour | Toucher la tour | Clic |
| Lancer la vague / pause | Bouton du bandeau | `Espace` |
| Vitesse ×1 / ×2 / ×3 | Bouton `×1` | `F` |
| Désélectionner, ouvrir le menu | Bouton `☰` | `Échap` |

## Structure

```
src/
  core/            simulation pure, aucun import de rendu
    data/          héros, ennemis, cartes et vagues (données)
    sim/           GameSim (boucle), combat, stats, pilote automatique
    meta/          progression persistante et sauvegarde locale
  render/          GameView : dessin Pixi de l'état
  ui/              HUD et menus (DOM)
  app/             App : boucle à pas fixe, entrées, liaison des couches
tests/             carte, combat, stats, simulation, méta, équilibrage
scripts/           génération d'icônes, contrôle navigateur
```

Voir [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) pour les détails : pas fixe,
déterminisme, calcul des dégâts, et comment ajouter un héros, un ennemi ou une carte.
