# cel

Une appli web pour développer ses pellicules à la maison, en noir et blanc ou en couleur (C-41), bain par bain.

- **Prépa** : cuve, film, révélateur, température, et les millilitres à mélanger
- **Chrono** : une couleur par bain, une cuve en 3D qui montre le geste, des bips et une voix
- **Scan** : photo du négatif, cadre, redressement et inversion en noir et blanc ou en couleur, retouche, taches, export et planche-contact, sans rien envoyer
- **Partage** : une recette tient dans un lien ou un QR code, sans serveur
- **Carnet** : développements, recettes, âge des flacons
- **SOS** : test du fixateur et lecture d'un négatif raté

HTML, CSS et JavaScript, sans compilation ni dépendance à installer.

## Mettre en ligne avec GitHub Pages

1. Crée un dépôt public nommé `cel` et dépose tous ces fichiers à la racine.
2. Va dans **Settings > Pages**, choisis **Deploy from a branch**, puis `main` et `/ (root)`.
3. Après quelques minutes, la page est sur `https://TON-PSEUDO.github.io/cel/`.
4. Sur iPhone, ouvre l'appli dans Safari, puis **Partager > Sur l'écran d'accueil**.

## Essayer sur son ordinateur

```
python3 -m http.server
```

Puis ouvre `http://localhost:8000`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | page de présentation |
| `app.html` | l'appli |
| `tank3d.js` | la cuve en 3D |
| `scan.js` | l'onglet Scan |
| `qr.js` | qrcode-generator 1.4.4, licence MIT |
| `three.min.js` | Three.js r160, licence MIT |
| `sw.js`, `manifest.webmanifest`, `icon*` | installation et mode hors ligne |

Pour ajouter une cuve ou un film, modifie les listes `TANKS`, `CAT` (noir et blanc) et `CF`, `KITS` (couleur) dans `app.html`.
À chaque nouvelle version, change `V` dans `sw.js`.

## À savoir

- Le carnet reste dans le navigateur. Pense à l'exporter.
- Les temps viennent des notices Ilford, Kodak et Foma, des kits C-41 Adox, Tetenal, CineStill et Kodak, de la fiche produit du kit Bellini, ou de Digitaltruth quand l'appli le précise. Vérifie-les sur la notice ou sur digitaltruth.com avant un film important.
- L'ajustement de durée au-dessus de 20 °C est une estimation.
- Cel n'est liée à aucune des marques citées.
