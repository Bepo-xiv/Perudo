# Perudo : le gobelet

Une application web pour téléphone qui remplace le gobelet et les dés du Perudo.
Chaque joueur l'ouvre sur son propre téléphone et on joue autour de la table comme
avec de vrais gobelets.

**Adresse :** https://bepo-xiv.github.io/perudo/

## Fonctionnement

- **Dés** : faces 2 à 6 en points, la 6e face (le « 1 ») porte un symbole.
- **Lancer** : secouez le téléphone, ou touchez le bouton doré, qui
  affiche le nombre de dés. Les dés arrivent du coin
  en bas à droite et se répartissent au hasard sur le tapis.
  Sur iPhone, le premier appui sur ce bouton demande l'accès aux capteurs de mouvement.
- **Annuler** (flèche) : remet les dés tels qu'ils étaient avant le dernier lancer
  (en cas de secousse involontaire).
- **− / +** : de 0 à 10 dés (5 au départ).
- **Palifico** : un badge s'affiche quand il ne reste qu'un dé.
- **Réglages** (roue dentée) : 12 couleurs de dés, 12 symboles pour la face spéciale
  (poisson, trèfle, soleil, tête de mort, pentacle, erlenmeyer, horloge,
  bateau, œil, aimant, symbole nucléaire, couronne), vibration, secousse.
- Les réglages et le dernier lancer restent enregistrés sur le téléphone.
- L'appli fonctionne **hors ligne** après la première ouverture.
- Le tirage utilise le générateur aléatoire cryptographique du navigateur.

## Installer sur le téléphone

- **iPhone (Safari)** : bouton Partager, puis « Sur l'écran d'accueil ».
- **Android (Chrome)** : menu ⋮, puis « Installer l'application ».

## Structure

```
app/                  l'application (servie telle quelle, sans compilation)
  index.html
  style.css
  app.js              logique : dés, lancer, secousse, réglages, symboles
  dice3d.js           rendu 3D des dés (WebGL2)
  motion.js           trajets des dés, calculés ensemble pour qu'ils ne se superposent pas
  dice/               modèle, gravures et lumière des dés, produits par Blender
  sw.js               service worker (hors ligne)
  manifest.webmanifest
  icons/
blender/              scripts Blender qui produisent app/dice/ et app/icons/
.github/workflows/pages.yml   déploiement automatique sur GitHub Pages
```

## Ajouter un symbole

Dans `app/app.js`, ajoutez une entrée à l'objet `LOGOS` : un dessin SVG dans
un carré de 100 × 100. `currentColor` prend la couleur des points, et les classes
`cut` (remplissage) et `cut-s` (contour) prennent la couleur du dé, pour évider.

Pour que le symbole soit gravé sur les dés en 3D, refaites ensuite les gravures
(Python 3.13, `pip install bpy pillow scipy`, et Playwright pour Node) :

```sh
cd blender
node masks.js travail/masks
python dice.py travail ../app/dice
```

L'icône de l'application se refait de la même façon : `python icon.py travail ../app/icons`.

Sans la gravure, les dés portant le nouveau symbole s'affichent en version simplifiée.

## Tester en local

```sh
cd app && python3 -m http.server 8000
```

puis ouvrez http://localhost:8000.

## Déploiement

Le workflow `.github/workflows/pages.yml` publie le dossier `app/` à chaque push sur `main`.
Prérequis, à faire une fois :

1. Rendre le dépôt public (Settings → General → Danger Zone → Change visibility).
2. Settings → Pages → Source : **GitHub Actions**.
