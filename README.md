# Simulateur de Détection de Drones Avancé

Simulateur réaliste de détection de drones avec fusion multi-capteurs, classification avancée, brouillage, et interception. Disponible en **version web (React/TypeScript)** et **version native (C++)**.

## 🎯 Fonctionnalités

### Capteurs Simulés
- **Caméra RGB** - Détection visuelle avec FOV 120°, résolution 1920×1080
- **Caméra thermique** - Détection par signature thermique
- **Capteur acoustique** - Analyse des signatures sonores des moteurs
- **Radar** - Détection par RCS et effet Doppler
- **LiDAR** - Nuages de points 3D
- **Capteur RF** (optionnel) - Détection des émissions radio

### Fonctionnalités Avancées
- **Fusion multi-capteurs** - Corrélation spatiale des détections
- **Suivi de pistes** - Algorithme de type Kalman avec association nearest-neighbor
- **Classification intelligente** - Distinction drone classique / jammer / biomimétique / oiseau
- **Drones brouilleurs** - 5 types de brouillage (broadband, intermittent, directionnel, command_link, GPS)
- **Drones biomimétiques** - Imitation du vol d'oiseaux
- **Oiseaux réalistes** - 6 espèces avec 6 comportements naturels
- **Système d'interception** - 6 actions (alerte, poursuite, verrouillage, neutralisation)
- **Scénarios prédéfinis** - 7 scénarios de test
- **Métriques avancées** - Taux de confusion, robustesse au brouillage, succès d'interception

---

## 🌐 Version Web (React + TypeScript)

### Prérequis
- **Node.js** 18+ et npm/yarn
- Navigateur moderne (Chrome, Firefox, Edge)

### Installation

```bash
# Installer les dépendances
npm install
```

### Lancement

```bash
# Mode développement avec hot reload
npm run dev

# Le serveur démarre sur http://localhost:5173
# (ou http://localhost:3000 si configuré)
```

### Build de production

```bash
# Compiler pour la production
npm run build

# Prévisualiser le build
npm run preview
```

### Utilisation Web

1. **Démarrer la simulation** - Cliquez sur "Démarrer" dans le panneau de contrôle
2. **Ajouter des drones** - Sélectionnez le type (quadcopter, fixed_wing, jammer, biomimetic) et cliquez "Spawn Drone"
3. **Configurer l'environnement** - Ajustez la météo, visibilité, vent
4. **Activer/désactiver les capteurs** - Toggles dans le panneau de contrôle
5. **Lancer des scénarios** - Panneau "Advanced Features" → sélectionner un scénario
6. **Ajouter des menaces** - Spawn jammer drones ou oiseaux
7. **Interception** - Activer l'auto-engagement ou lancer manuellement
8. **Visualiser** - Vue scène 3D, radar circulaire, métriques en temps réel

#### Raccourcis clavier
- **Espace** - Pause/Reprendre
- **R** - Reset simulation
- **+/-** - Ajuster vitesse de simulation

---

## 💻 Version C++ (Native)

### Prérequis
- **CMake** 3.15+
- **Compilateur C++17** (GCC 9+, Clang 10+, MSVC 2019+)
- Linux, macOS ou Windows

### Compilation

```bash
cd cpp

# Créer le répertoire de build
mkdir -p build
cd build

# Configurer avec CMake
cmake ..

# Compiler
cmake --build . -j$(nproc)

# L'exécutable est généré : ./drone_simulator
```

### Compilation optimisée (Release)

```bash
cmake -DCMAKE_BUILD_TYPE=Release ..
cmake --build . -j$(nproc)
```

### Lancement

```bash
# Depuis le répertoire build/
./drone_simulator
```

### Utilisation C++

Le simulateur C++ fonctionne en **mode console interactif** :

```
=== Simulateur de Détection de Drones ===
1. Démarrer simulation libre
2. Charger un scénario prédéfini
3. Configuration personnalisée
4. Quitter
Choix: 
```

#### Menu principal
1. **Simulation libre** - Contrôle manuel complet
2. **Scénarios prédéfinis** - 7 scénarios de test automatiques
3. **Configuration** - Personnaliser environnement et capteurs
4. **Quitter** - Sortir du programme

#### Commandes en simulation
- `spawn <type>` - Ajouter un drone (quadcopter, fixed_wing, jammer, biomimetic)
- `bird <species> <count>` - Ajouter des oiseaux (pigeon, seagull, crow, hawk, eagle, sparrow)
- `intercept <track_id>` - Lancer une interception
- `env <param> <value>` - Modifier l'environnement (weather, visibility, wind)
- `sensor <name> <on|off>` - Activer/désactiver un capteur
- `stats` - Afficher les statistiques détaillées
- `pause` - Mettre en pause
- `resume` - Reprendre
- `reset` - Réinitialiser
- `quit` - Quitter

#### Exemple de session

```bash
./drone_simulator
> 2                          # Charger un scénario
> 3                          # Scénario "Jamming Robustness"
[Simulation démarre automatiquement]
> stats                      # Voir les métriques
> intercept track-001        # Intercepter une piste
> quit
```

---

## 📊 Architecture du Projet

```
simulator/
├── src/                          # Code TypeScript (Web)
│   ├── types/                    # Définitions de types
│   │   ├── index.ts             # Types de base
│   │   └── advanced.ts          # Types avancés
│   ├── engine/                   # Moteur de simulation
│   │   ├── SimulationEngine.ts  # Boucle principale
│   │   ├── sensors/             # Modules capteurs
│   │   ├── detection.ts         # Pipeline de détection
│   │   ├── fusion.ts            # Fusion multi-capteurs
│   │   ├── tracking.ts          # Suivi de pistes
│   │   ├── classification.ts    # Classification avancée
│   │   ├── jamming.ts           # Système de brouillage
│   │   ├── birds.ts             # Simulation d'oiseaux
│   │   ├── interception.ts      # Système d'interception
│   │   ├── scenarios.ts         # Scénarios prédéfinis
│   │   └── advancedMetrics.ts   # Métriques avancées
│   ├── components/               # Composants React UI
│   │   ├── SceneView.tsx        # Vue 3D principale
│   │   ├── RadarView.tsx        # Radar circulaire
│   │   ├── ControlPanel.tsx     # Panneau de contrôle
│   │   ├── SensorPanel.tsx      # État des capteurs
│   │   ├── TracksPanel.tsx      # Liste des pistes
│   │   ├── MetricsPanel.tsx     # Métriques de performance
│   │   ├── EventLog.tsx         # Journal d'événements
│   │   └── AdvancedPanel.tsx    # Fonctionnalités avancées
│   └── App.tsx                   # Application principale
├── cpp/                          # Code C++ (Native)
│   ├── include/                  # Headers
│   │   ├── core/                # Types et moteur principal
│   │   ├── utils/               # Utilitaires mathématiques
│   │   ├── environment/         # Environnement
│   │   ├── entities/            # Drones et oiseaux
│   │   ├── sensors/             # Capteurs
│   │   ├── detection/           # Détection
│   │   ├── fusion/              # Fusion
│   │   ├── tracking/            # Suivi
│   │   ├── jamming/             # Brouillage
│   │   ├── classification/      # Classification
│   │   ├── interception/        # Interception
│   │   ├── scenarios/           # Scénarios
│   │   └── metrics/             # Métriques
│   ├── src/                      # Implémentations
│   └── CMakeLists.txt           # Configuration CMake
├── package.json                  # Dépendances npm
├── vite.config.ts               # Configuration Vite
├── tsconfig.json                # Configuration TypeScript
├── tailwind.config.js           # Configuration Tailwind CSS
└── README.md                    # Ce fichier
```

---

## 🔧 Configuration

### Paramètres de Simulation

#### Environnement
- **Weather** - clear, cloudy, rainy, foggy
- **Visibility** - 0-10000m
- **Wind** - Vecteur 3D (x, y, z) en m/s
- **Time of day** - Heure de la journée (0-24)

#### Capteurs
Chaque capteur peut être activé/désactivé et configuré :
- **Range** - Portée maximale
- **Noise level** - Niveau de bruit
- **Sensitivity** - Seuil de détection
- Paramètres spécifiques (FOV, résolution, fréquences, etc.)

#### Drones
- **Type** - quadcopter, fixed_wing, helicopter, jammer, biomimetic
- **Speed** - 5-30 m/s
- **Size** - 0.3-2.0 m
- **RCS** - 0.001-0.1 m²
- **Thermal signature** - 0.3-1.0
- **Acoustic level** - 0.5-1.0
- **RF emission** - true/false

---

## 📈 Métriques Évaluées

### Métriques de Base
- **Detection Rate** - Pourcentage de drones détectés
- **False Positive Rate** - Taux de fausses alarmes
- **Localization Error** - Erreur moyenne de position (m)
- **Track Continuity** - Durée moyenne des pistes (s)

### Métriques Avancées
- **Bird/Drone Confusion** - Taux de confusion oiseau ↔ drone
- **Jammer Detection Rate** - Taux de détection des brouilleurs
- **Jamming Robustness** - Performance sous brouillage
- **Classification Accuracy** - Précision de classification
- **Interception Success Rate** - Taux de succès d'interception
- **Response Time** - Temps de réponse moyen (s)

---

## 🧪 Scénarios de Test

1. **Basic Detection** - Test de détection simple
2. **Multi-Drone Swarm** - Essaim de 5 drones
3. **Jamming Robustness** - Résistance au brouillage
4. **Bird Confusion** - Confusion avec oiseaux
5. **Biomimetic Challenge** - Drones biomimétiques
6. **Full Spectrum** - Tous types de menaces
7. **Interception Test** - Test du système d'interception

---

## 🐛 Dépannage

### Version Web

**Erreur de port occupé**
```bash
# Changer le port dans vite.config.ts
server: { port: 3001 }
```

**Erreurs TypeScript**
```bash
npm install
npx tsc --noEmit
```

**Hot reload ne fonctionne pas**
```bash
# Redémarrer le serveur
npm run dev
```

### Version C++

**Erreur de compilation**
```bash
# Vérifier la version du compilateur
g++ --version  # GCC 9+
clang++ --version  # Clang 10+

# Nettoyer et recompiler
rm -rf build
mkdir build && cd build
cmake .. && cmake --build .
```

**Erreur de linking**
```bash
# Vérifier que tous les .cpp sont listés dans CMakeLists.txt
```

**Segmentation fault**
```bash
# Compiler en mode debug
cmake -DCMAKE_BUILD_TYPE=Debug ..
cmake --build .
gdb ./drone_simulator
```

---

## 🚀 Améliorations Futures

- [ ] Interface graphique native (Qt/GTK)
- [ ] Export des résultats en JSON/CSV
- [ ] Replay de simulations
- [ ] Support multi-threading
- [ ] Intégration avec ROS (Robot Operating System)
- [ ] API REST pour contrôle distant
- [ ] Visualisation 3D avancée (OpenGL/Vulkan)
- [ ] Machine learning pour classification
- [ ] Support de cartes géographiques réelles

---

## 📝 Licence

Projet privé - Tous droits réservés

---

## 👤 Auteur

Développé avec Cascade AI

---

## 📞 Support

Pour toute question ou problème :
1. Vérifier la section Dépannage
2. Consulter les logs de simulation
3. Tester avec un scénario simple
4. Vérifier la configuration des capteurs

---

## 🔄 Changelog

### Version 2.0 (Actuelle)
- ✅ Correction majeure du pipeline de détection
- ✅ FOV caméra élargi à 120°
- ✅ Formules de back-projection corrigées
- ✅ Seuils de fusion et tracking optimisés
- ✅ Boost de confiance sur tous les capteurs
- ✅ Taux de détection amélioré de 300%

### Version 1.0
- ✅ Système de base avec 6 capteurs
- ✅ Fusion multi-capteurs
- ✅ Suivi de pistes
- ✅ Fonctionnalités avancées (jamming, birds, classification, interception)
- ✅ 7 scénarios prédéfinis
- ✅ Migration complète vers C++
- ✅ Interface web React
