# Architecture

## Principe : la simulation ne connaît pas le rendu

```
src/core   ─── logique pure (aucun import de pixi.js ni du DOM)
   ▲
   │ lit l'état, dessine
src/render ─── PixiJS
src/ui     ─── DOM (HUD, menus)
src/app    ─── boucle, entrées, colle entre les couches
```

Conséquences pratiques :

- la simulation tourne en Node sans navigateur → tests rapides et fiables ;
- un pilote automatique (`core/sim/autoplay.ts`) peut jouer des manches entières
  en quelques millisecondes, ce qui sert de garde-fou d’équilibrage ;
- changer le rendu (thème, sprites, 3D) n’impacte aucune règle de jeu.

## Boucle de jeu et pas fixe

`App.frame()` accumule le temps réel et exécute la simulation par pas fixes de
`1/60 s`, multipliés par la vitesse choisie (×1, ×2, ×3) :

```ts
this.accumulator += Math.min(elapsed, 0.25) * SPEEDS[this.speedIndex]
while (this.accumulator >= DT && steps < MAX_STEPS_PER_FRAME) {
  sim.tick(DT)
  ...
}
```

- Le pas est **fixe** : le jeu se comporte pareil à 60 Hz (iPhone standard) et à
  120 Hz (ProMotion) ou sur un écran externe.
- `MAX_STEPS_PER_FRAME` évite le « rattrapage » explosif au retour d’un onglet
  en arrière-plan ou d’un iPhone verrouillé (la pause s’active aussi sur
  `visibilitychange`).

## Déterminisme

Tout l’aléatoire passe par `core/rng.ts` (mulberry32) initialisé avec une graine.
À graine et actions identiques, une manche produit exactement le même résultat —
c’est ce que vérifie le test « déterminisme » et ce qui rend les tests
d’équilibrage stables. Aucun `Math.random()` dans `core/`.

## Carte et chemin

Une carte est décrite en texte (`core/data/maps.ts`) :

```
'##################'
'S...............##'   S = départ   E = sortie
'###############.##'   . = chemin   # = sol constructible
```

`buildMap()` transforme ces lignes en grille, puis calcule le chemin le plus
court de `S` à `E` par un BFS à voisinage fixe (donc déterministe). Les ennemis
suivent la liste de points de passage ; `progress` (distance parcourue) sert au
ciblage « en tête » / « en queue ».

Les ennemis volants suivent le même tracé mais ne peuvent être visés que par les
tours ayant `targetsAir`.

## Calcul des dégâts

1. **Dégâts bruts** = dégâts de la tour (base + niveaux + talents + maîtrise +
   auras), ×`critMult` si le coup est critique.
2. **Exécution** : si la cible est sous le seuil de PV du talent, ×(1 + bonus).
3. **Atténuation** (`core/sim/combat.ts`) :
   - physique : `dégâts × 100 / (100 + max(0, armure − pénétration))` ;
   - magique : `dégâts × (1 − résistance)`, résistance plafonnée à 90 % ;
   - pur : aucune réduction.
4. **Application** : le bouclier absorbe avant les PV et ne se régénère pas.
5. **Retombées** : les cibles secondaires (zone ou ricochet) reçoivent 70 % / 60 %.

L’XP de la tour est proportionnelle aux dégâts réellement encaissés
(`xp de l'ennemi × dégâts / (PV max + bouclier max)`), plus un bonus au kill :
toutes les tours qui ont participé progressent, pas seulement celle qui achève.

## Progression méta

`core/meta/progression.ts` (pur) calcule les récompenses de fin de manche ;
`core/meta/save.ts` persiste dans `localStorage` (`tdrpg.save.v1`) avec un
garde-fou de version et une lecture tolérante aux champs manquants — le mode
navigation privée ne fait pas planter le jeu, il perd simplement la sauvegarde.

## Ajouter du contenu

**Un héros** → une entrée dans `HEROES` (`core/data/heroes.ts`) : stats, coût,
`perLevel`, trois paliers de deux talents, couleur et glyphe. Rien d’autre à
toucher : la barre de construction, le panneau, la caserne et les tests de
cohérence s’adaptent automatiquement. Les effets de talent disponibles sont
listés dans le type `TalentEffect` (`core/types.ts`) ; un nouvel effet demande un
`case` dans `core/sim/stats.ts` (ou dans `GameSim.hit()` s’il agit au moment du
coup).

**Un ennemi** → une entrée dans `ENEMIES` (`core/data/enemies.ts`).

**Une carte** → une entrée dans `MAPS` : les lignes de texte et la liste des
vagues (`hpMult` sert de curseur de difficulté). Les tests de `tests/map.test.ts`
valident automatiquement la continuité du chemin, la présence de `S`/`E`, la
place constructible et la validité des vagues.

## Tests

| Fichier | Couvre |
| --- | --- |
| `tests/map.test.ts` | grilles, chemins, constructibilité, format des vagues |
| `tests/combat.test.ts` | armure, résistance magique, boucliers, kills |
| `tests/stats.test.ts` | niveaux, talents, auras, maîtrise, courbes de coût |
| `tests/sim.test.ts` | construction, vente, vagues, ciblage, talents, fin de manche, déterminisme |
| `tests/progression.test.ts` | maîtrise, déverrouillages, récompenses, sauvegarde immuable |
| `tests/balance.test.ts` | la carte 1 reste franchissable, la carte 2 reste exigeante |

`tests/balance.test.ts` fait jouer le pilote automatique : si un ajustement de
données casse la difficulté (carte 1 devenue infaisable, carte 2 devenue
triviale), le test échoue. C’est le filet de sécurité de l’équilibrage.

## Interface et ergonomie mobile

- Le HUD est en DOM au-dessus du canvas ; `Hud.measure()` renvoie la place qu’il
  occupe réellement et `GameView.layout()` cale la carte dans l’espace restant.
  La carte occupe donc toujours le maximum de surface.
- En paysage étroit (iPhone couché), la barre de héros devient une colonne à
  gauche : la hauteur, denrée rare, est rendue à la carte.
- Le panneau de tour flotte au-dessus de la carte (position absolue) : ouvrir un
  panneau ne redimensionne jamais le terrain.
- `env(safe-area-inset-*)` partout, `viewport-fit=cover`, `touch-action` et
  `user-select` désactivés pour éviter le zoom involontaire et la sélection de
  texte pendant le jeu.
