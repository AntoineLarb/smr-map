# SMRMap : page web des cartes

Une page web statique, sans serveur cartographique, qui reprend les couches du
projet QGIS `SMR for EU.qgz`. Elle a un panneau de couches à cocher, comme dans
QGIS :

- **Implementation scenarios** : Restrictive, Realistic, Optimistic no water,
  Optimistic (fichiers `feasibility_*`, `open` = optimistic). Un scénario à la
  fois : cocher un scénario règle toutes les contraintes sur ses hypothèses
  (Tableau 1 de l'article, champ `preset` de chaque scénario dans
  `config.js`). Tant que le scénario reste coché, sa propre couche montre le
  résultat et les contraintes affichent seulement ses réglages, sans couleur
  ni dessin. La case à côté de **Constraints** passe en mode manuel : les
  contraintes sont dessinées avec leurs couleurs (ou combinées avec Show
  remaining land) et le scénario se décoche. Modifier une contrainte pendant
  un scénario passe aussi en mode manuel, avec Show remaining land, à partir
  des valeurs du scénario. Décocher le scénario décoche aussi ses contraintes ;
- **Constraints** : une ligne par contrainte. Quand une contrainte existe en
  plusieurs sensibilités (SEVESO 100 m à 5 km, zone d'exclusion 100 m à 5 km,
  pente 15/20/30 %, inondation 1/3/5 m, aéroport 3/5/10 km), des boutons
  permettent de choisir la variante affichée, une à la fois. Chaque contrainte
  a sa couleur, partagée par ses variantes ;
- **Water cooling** : lit la carte de distance à l'eau (`Distance_water`,
  exportée sous `water_distance`) et affiche les terrains dont la source d'eau
  la plus proche est à moins de la distance choisie (500 m / 1 / 3 / 3,5 / 6 km),
  indépendamment de la zone d'exclusion. Au-delà de 10 km, la carte de
  distance doit valoir 65535 (ou « pas de données »), jamais 0 : 0 veut dire
  « eau ici » ;
- **Show remaining land** (en tête de Constraints) : au lieu d'afficher les
  contraintes une par une, la carte part de toute la terre des 27 pays
  (`data/land.geojson`) et retire chaque contrainte cochée, avec la variante
  choisie. Chaque contrainte indique son rôle dans `config.js` : `"combine":
  "remove"` (pixels colorés = exclus) ou `"keep"` (pixels colorés =
  acceptables : Exclusion area, Water cooling). Le calcul se fait dans le
  navigateur à partir des tuiles (~100 m au zoom maximal, plus grossier en
  vue d'ensemble) : c'est un outil d'exploration, pas un calcul de surface ;
- **Show remaining demand** (en tête de Industrial demand) : les couches de
  demande cochées ne s'affichent que sur la surface restante (la demande
  qu'un SMR implanté là pourrait desservir). Si un scénario est coché, c'est
  sa couche qui sert à découper (elle n'est alors plus dessinée) ; sinon, ce
  sont les contraintes cochées. Un clic hors de la surface restante
  l'indique ;
- **Industrial demand** : Total power for cogeneration, avec le choix de la
  température maximale (300, 500 ou 800 °C) et du rayon (2, 5 ou 10 km), et
  Only process heat (trois bandes de température), avec le choix du rayon, en
  MWth. Total power additionne l'électricité, convertie en
  puissance thermique, et toute la chaleur jusqu'à la température choisie. Tous
  les choix d'une même couche ont la même rampe de couleurs : une même couleur
  correspond aux mêmes MWth. Un
  clic sur la carte affiche la valeur au point ;
- **Industry** : les 4 122 installations (clic sur un point = fiche) ;
- **Base map** : fond de carte OpenStreetMap (OpenFreeMap, gratuit, sans clé).

Les noms, l'ordre et les couleurs sont ceux du projet QGIS. Une couche placée
plus haut dans la liste est dessinée au-dessus. Une couche cochée affiche sa légende et
un curseur d'opacité. Le lien de la page retient les couches cochées et la vue.

**Emprise des données** : les rasters sont découpés dans le navigateur aux 27
pays de la couche Industry (UE27 sans Malte, plus la Norvège ; toute l'île de
Chypre), avec une bande de 15 km en mer pour ne pas couper les anneaux de
10 km le long des côtes. Hors de cette emprise (Royaume-Uni, Suisse, Balkans,
Turquie…), rien n'est affiché et le clic ne renvoie pas de valeur. Les
frontières viennent de Natural Earth au 1:10M (précision de quelques centaines
de mètres). Le masque est `data/mask.geojson`, produit par
`tools/make_mask.py` ; `mask: ""` dans `config.js` désactive le découpage.
Les tuiles exportées ne sont pas modifiées.

**Données et références (bouton « Data and references » en haut à droite)** : une fenêtre présente d'abord le jeu de données
Zenodo, puis décrit les données de chaque couche, avec des appels de référence numérotés et
une liste de références comme dans un article. Tout est dans `sources` de
`config.js` : dans les textes, `{clc}` cite la référence `clc` et `{a,b}` en
cite plusieurs ; la numérotation suit l'ordre de première citation. `{paper}`
est l'article : son texte est `paper.cite` et son lien `paper.url`. À la
publication, il suffit de changer ces deux champs.

**Export PNG** : le bouton sous le zoom télécharge la vue en image, avec le
titre, la légende des couches affichées, les crédits et la date. Les textes
longs passent à la ligne : la légende n'est jamais coupée.

**Lien vers l'article** : dans `config.js`, renseigner
`paper: { url: "https://doi.org/…", label: "Read the article" }`. Tant que
`url` est vide, le bouton n'apparaît pas.

**Valeur au clic (Industrial demand)** : les tuiles sont des images. La valeur
est relue à partir de la couleur du pixel cliqué dans la tuile la plus fine
(z10), en inversant la rampe de couleurs QGIS recopiée dans `config.js`, puis
arrondie à 5 MWth près (`ROUND_TO` dans `assets/app.js`). La lecture elle-même
est précise à environ 1 à 2 MWth pour les couches de chaleur et 5 à 7 MWth
pour Total power. Au-delà du maximum de la légende, la page affiche ce
maximum arrondi. Si tu changes une rampe dans QGIS,
réexporte la couche et recopie la nouvelle légende dans `config.js`, sinon les
valeurs lues seront fausses.

```
smr-atlas/
├── index.html            la page
├── config.js             titre, couches, ordre, couleurs, couches cochées au départ
├── assets/               code de la page + MapLibre GL JS et PMTiles (copies locales)
├── data/
│   ├── industry.geojson  installations (depuis EU_CO2_2023_updated.gpkg)
│   ├── countries.geojson contours de pays, de secours si le fond de carte ne charge pas
│   └── mask.geojson      emprise des données : les rasters sont découpés à ces contours
├── tiles/                <id>.pmtiles, un fichier par raster, produits par le script QGIS
└── tools/
    ├── export_tiles_qgis.py   export des rasters depuis QGIS
    ├── atlas_tiles.py         conversion MBTiles -> PMTiles (appelé par le script)
    ├── pmtiles/               convertisseur PMTiles (Protomaps, BSD-3), inclus
    ├── make_demand_tiles.py   tuiles Industrial demand, sans QGIS
    ├── make_industry_data.py  régénère data/industry.geojson depuis le GeoPackage
    ├── make_mask.py           régénère data/mask.geojson (liste des pays gardés)
    └── serve.py               serveur local de prévisualisation
```

## 1. Générer les tuiles des rasters (QGIS)

1. Placer ce dossier **à côté de `SMR for EU.qgz`**, sous le nom `smr-atlas`
   (sinon, renseigner `SITE_DIR` en tête du script).
2. Ouvrir le projet dans QGIS, puis *Extensions > Console Python* et l'icône
   *Afficher l'éditeur*.
3. Ouvrir `tools/export_tiles_qgis.py`. **Premier essai sur une seule couche** :
   `ONLY = ["feasibility_realistic"]`. Cliquer sur *Exécuter le script*.
4. QGIS reste figé pendant le calcul, c'est normal. Le bilan s'affiche ensuite
   dans la console. Vérifier le résultat en local (étape 2), puis remettre
   `ONLY = []` pour exporter les 17 couches.

Pour chaque couche, le script :

1. crée des aperçus `.ovr` à côté du GeoTIFF s'il n'en a pas, sans quoi le
   rendu de l'Europe entière aux petits zooms est très lent ;
2. affiche la couche **seule**, avec son style QGIS, et la découpe en tuiles
   z3 à z10 (environ 100 m par pixel à 50° N) ;
3. écrit le fichier `tiles/<id>.pmtiles`.

À la fin, la visibilité, l'opacité et les modes de fusion sont restaurés. Le
projet n'est pas enregistré. Une couche en erreur n'arrête pas les suivantes,
et avec `SKIP_EXISTING = True` on peut relancer le script sans refaire ce qui
est déjà exporté.

La carte de distance à l'eau est rendue en gris calibré de 0 à 10 000 m
(dictionnaire `GRAY` du script), avec la valeur « sans donnée » du fichier
activée : la page relit la distance à partir du gris (précision ~40 m).

Les couches de contraintes sont rendues avec une seule classe colorée
(dictionnaire `STYLE` du script : valeur affichée et couleur), quel que soit
leur style dans QGIS. Les nouvelles couches de sensibilité, en niveaux de gris
dans le projet, reçoivent ainsi la couleur de leur contrainte. Si tu changes
une couleur, change-la aux deux endroits : `STYLE` et `config.js`.

Les tuiles sont rendues opaques : l'opacité se règle sur la page (valeur par
défaut dans `config.js`). Si tu modifies un style dans QGIS, supprime le
`.pmtiles` de la couche, relance l'export **et** mets à jour sa légende dans
`config.js`.

**Industrial demand** : les tuiles Total power, et les rayons 2 et 5 km de Only
process heat, sont calculés sans QGIS à partir de `results_base` et
`results_no_elec`, avec les couleurs de `config.js` (Python avec numpy, Pillow
et GDAL, par exemple Anaconda) :

```
python tools/make_demand_tiles.py                     # les fichiers manquants
python tools/make_demand_tiles.py thermal_cogen_5km   # refait ce fichier
```

## 2. Prévisualiser en local

```
cd smr-atlas
python tools/serve.py
```
puis ouvrir <http://localhost:8000>. Ne pas utiliser `python -m http.server` :
il ne gère pas les requêtes HTTP Range dont les `.pmtiles` ont besoin.
Une couche dont le `.pmtiles` manque apparaît grisée (« Not published yet »).

## 3. Mise en ligne : GitHub Pages + bucket OVH

La page est servie par GitHub Pages depuis le dépôt `AntoineLarb/smr-map`
(branche `main`, dossier racine) : <https://antoinelarb.github.io/smr-map/>.
Les tuiles ne sont pas dans le dépôt (trop lourdes : 1,7 Go, plus de 100 Mo
pour certains fichiers). Elles sont dans le bucket S3 OVH `smr-map` (région
RBX), lisibles par tous, sous `tiles/`. `config.js` pointe dessus :
`tilesBaseUrl: "https://smr-map.s3.rbx.io.cloud.ovh.net/tiles/"`.
Pour prévisualiser avec les tuiles locales, remettre temporairement
`tilesBaseUrl: "tiles/"`.

Mettre à jour la page : `git commit` puis `git push` (en ligne en une minute).

Envoyer ou remplacer une tuile (AWS CLI, profil `ovh` dont la configuration
contient `endpoint_url = https://s3.rbx.io.cloud.ovh.net`) :
```
aws --profile ovh s3 cp tiles/thermal_cogen_10km.pmtiles s3://smr-map/tiles/ --acl public-read
```
Le `--acl public-read` est indispensable : OVH ne gère pas les bucket
policies, chaque fichier doit être public. Règle CORS du bucket
(`aws --profile ovh s3api put-bucket-cors --bucket smr-map --cors-configuration file://cors.json`) :
```json
{"CORSRules": [{
  "AllowedOrigins": ["https://antoinelarb.github.io", "http://localhost:8000"],
  "AllowedMethods": ["GET", "HEAD"],
  "AllowedHeaders": ["range", "if-match"],
  "ExposeHeaders": ["etag", "content-length", "content-range"],
  "MaxAgeSeconds": 3000
}]}
```

## 4. Réglages dans `config.js`

- `title`, `footer` : titre de la page et texte du bas du panneau ;
- `paper` : lien vers l'article (masqué tant que `url` est vide) ;
- `defaultLayers` : couches cochées à l'ouverture ;
- `groups` : titres des groupes, `collapsed: true` pour replier un groupe ;
- `rasters` : ordre dans le panneau, nom affiché (`title`), opacité, légende.

## Données des installations

`data/industry.geojson` vient de `EU_CO2_2023_updated.gpkg`. `heat_MW` et
`elec_MW` y sont des puissances moyennes annuelles (énergie annuelle / 8 760 h).
Douze installations norvégiennes ont des valeurs infinies ou vides pour la
chaleur et l'électricité dans le GeoPackage. Elles sont publiées avec ces
champs vides (« Not available » sur la carte). Pour régénérer le fichier après
une mise à jour du GeoPackage (Python standard, sans QGIS) :

```
python tools/make_industry_data.py "chemin/vers/EU_CO2_2023_updated.gpkg"
```

## Option : copies GeoTIFF pour un dépôt Zenodo

Avec `EXPORT_COG = True`, le script écrit aussi `zenodo/<id>.tif`, des copies
compressées au format Cloud Optimized GeoTIFF.

## Composants tiers

- MapLibre GL JS 5.24.0 (BSD-3) ;
- PMTiles JS 4.4.1 et Python 3.8.1 (BSD-3) ;
- fond de carte OpenFreeMap (données © contributeurs OpenStreetMap) ;
- contours Natural Earth (domaine public) ;
- police Archivo (Google Fonts, OFL).
