# Simulateur de détection de drones

Un banc d'essai logiciel pour une chaîne de détection de drones : des capteurs simulés observent une zone, leurs détections sont fusionnées, suivies dans le temps, classées, puis éventuellement suivies d'une interception. On y fait entrer des drones, des oiseaux et des brouilleurs, et on regarde ce que la chaîne en conclut.

Le projet existe en deux versions qui partagent la même architecture : une application web (React et TypeScript) avec vue de scène, vue radar et tableaux de mesures, et un programme console en C++17.

C'est un simulateur pédagogique. Les modèles de capteurs sont volontairement simples et n'ont pas été calés sur du matériel réel : il sert à comprendre comment les étages s'enchaînent et où ils se trompent, pas à prédire les performances d'un système.

## La chaîne

```
drones, oiseaux, brouilleurs
        |
  6 capteurs simulés      caméra, thermique, acoustique, radar, lidar, RF
        |
  détection par capteur   une position estimée et une confiance par contact
        |
  fusion                  regroupe les contacts qui désignent le même objet
        |
  suivi                   pistes, lissage alpha-bêta de la position et de la vitesse
        |
  classification          drone, oiseau, drone biomimétique, brouilleur
        |
  interception            poursuite, verrouillage, drone défenseur, neutralisation électronique
```

Les mesures sont calculées par rapport à la vérité du simulateur : taux de détection, fausses alarmes, erreur de localisation, résultats par capteur.

## Version web

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev      # http://localhost:3000
```

Dans le panneau de gauche : ajouter des drones un par un, changer l'environnement (lieu, heure, météo), activer ou couper chaque capteur, ou lancer l'un des sept scénarios. Le journal d'événements s'exporte en JSON.

## Version C++

Il faut CMake 3.16 ou plus récent et un compilateur C++17.

```bash
cmake -S cpp -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
./build/drone_sim                    # mode interactif, menu au clavier
```

Le mode batch joue un scénario sans affichage, à pas de temps fixe, et imprime un résumé :

```bash
./build/drone_sim --list
./build/drone_sim --scenario 6 --duration 30 --seed 7
```

```
scenario=Brouillage perturbant la detection
seed=7 duration=30.0000
drones_max=5
tracks_active=11
detection_rate=0.9945
false_positive_rate=0.1427
...
```

Avec la même graine, la sortie est identique d'une exécution à l'autre.

## Scénarios

| N° | Scénario | Ce qu'il met à l'épreuve |
|---|---|---|
| 1 | Intrusion d'un drone brouilleur | détecter malgré le brouillage du radar et de la RF |
| 2 | Oiseaux et drones biomimétiques | distinguer un drone qui imite un oiseau |
| 3 | Essaim mixte | suivre plusieurs cibles au milieu d'une volée |
| 4 | Drone autonome sans émission RF | détecter sans le capteur RF |
| 5 | Interception d'un drone rapide | enchaîner détection, suivi et interception |
| 6 | Brouillage multiple | tenir avec deux brouilleurs actifs |
| 7 | Drone biomimétique furtif | classer une cible à faible signature |

Chaque scénario fait entrer ses drones et ses oiseaux à des instants précis.

## Tests

```bash
npm test
```

Tout le hasard du moteur passe par un générateur à graine (`src/engine/random.ts`), ce qui rend une simulation rejouable à l'identique et donc testable. Les 49 tests couvrent :

- la reproductibilité : même graine, même simulation ;
- les scénarios : chacun fait entrer tous ses drones à l'heure prévue et tourne 30 s sans valeur invalide ;
- la fusion : une caméra se rattache au contact radar de même direction, pas à un autre ;
- la caméra : un drone à gauche est vu à gauche, direction retrouvée à 4° près ;
- le suivi : sur une scène sans oiseaux, deux drones donnent deux pistes.

L'intégration continue lance ces tests, construit l'application web, compile le C++ avec `-Werror`, joue les sept scénarios en mode batch et vérifie le déterminisme.

## Défauts corrigés en écrivant les tests

Ces trois défauts existaient dans le code d'origine ; chacun a maintenant un test qui échoue si on le réintroduit.

1. **Les scénarios ne faisaient entrer aucun drone.** La file des entrées différées était construite mais jamais lue. Six scénarios sur sept n'affichaient que des oiseaux.
2. **La caméra voyait à droite les drones situés à gauche.** La projection prenait la valeur absolue de l'azimut. L'élévation était aussi relue avec un facteur 0,56.
3. **Un même drone produisait plusieurs pistes.** La fusion comparait des positions en trois dimensions, alors que la caméra, le thermique et l'acoustique ne mesurent pas la distance et la devinent mal. Elle rattache maintenant ces capteurs par ce qu'ils mesurent bien (direction, décalage latéral, relèvement). Sur 8 graines et 16 drones, le total passe de 22 à 18 pistes pour des quadricoptères et de 33 à 19 pour des drones rapides.

## Limites connues

- La version C++ a reçu les corrections 1 et 2, pas la 3 : sa fusion compare encore des positions, et elle produit nettement plus de pistes que de cibles.
- Il reste des pistes en double dans la version web quand le radar manque une cible pendant quelques pas.
- Le suivi est un filtre alpha-bêta à association au plus proche voisin. Il n'y a ni filtre de Kalman ni confirmation de piste.
- Les oiseaux et avions de passage générés par l'environnement sont pistés comme le reste ; c'est la classification qui les écarte. Le compteur de pistes de l'interface les inclut.
- Les tests portent sur le moteur. L'interface React n'a pas de tests automatisés.

## Organisation

```
src/engine/            moteur de simulation (TypeScript)
  sensors/             un fichier par capteur
  detection.ts         contacts -> détections
  fusion.ts            regroupement entre capteurs
  tracking.ts          pistes
  classification.ts    type de cible
  interception.ts      contre-mesures
  scenarios.ts         les sept scénarios
  __tests__/           tests
src/components/        interface React
cpp/                   version console, même découpage
```

## Licence

MIT. Voir [LICENSE](LICENSE).
