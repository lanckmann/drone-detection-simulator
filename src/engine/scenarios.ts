import { ScenarioConfig } from '../types/advanced';

export const PREDEFINED_SCENARIOS: ScenarioConfig[] = [
  {
    id: 'scenario-jammer-intrusion',
    name: 'Intrusion drone brouilleur',
    description: 'Un drone brouilleur large bande s\'approche de la zone protégée, perturbant les capteurs radar et RF.',
    category: 'jamming',
    environment: { type: 'urban', timeOfDay: 'day', weather: 'clear' },
    drones: [
      { type: 'jammer', count: 1, delay: 2, isJammer: true, jammingType: 'broadband', hasRF: true },
      { type: 'quadcopter', count: 1, delay: 8, hasRF: true },
    ],
    birds: [
      { species: 'pigeon', count: 3, behavior: 'solo_flight', delay: 0 },
    ],
    duration: 60,
    objectives: [
      'Détecter le drone brouilleur malgré les perturbations',
      'Identifier le type de brouillage',
      'Maintenir la détection du quadcopter sous brouillage',
    ],
  },
  {
    id: 'scenario-bird-confusion',
    name: 'Confusion oiseaux / drones biomimétiques',
    description: 'Des drones biomimétiques se mêlent à un groupe d\'oiseaux réels pour tester la classification.',
    category: 'confusion',
    environment: { type: 'rural', timeOfDay: 'dawn', weather: 'clear' },
    drones: [
      { type: 'biomimetic', count: 2, delay: 5, isBiomimetic: true, hasRF: false },
    ],
    birds: [
      { species: 'pigeon', count: 5, behavior: 'flock', delay: 0 },
      { species: 'hawk', count: 1, behavior: 'circling', delay: 3 },
      { species: 'sparrow', count: 4, behavior: 'flock', delay: 1 },
    ],
    duration: 90,
    objectives: [
      'Distinguer les drones biomimétiques des oiseaux réels',
      'Minimiser les faux positifs sur les oiseaux',
      'Évaluer le taux de confusion drone/oiseau',
    ],
  },
  {
    id: 'scenario-mixed-swarm',
    name: 'Essaim mixte drones + oiseaux',
    description: 'Un essaim de drones arrive en même temps qu\'un vol migratoire d\'oiseaux.',
    category: 'mixed',
    environment: { type: 'rural', timeOfDay: 'dusk', weather: 'wind' },
    drones: [
      { type: 'swarm', count: 5, delay: 3, hasRF: true },
      { type: 'biomimetic', count: 1, delay: 5, isBiomimetic: true, hasRF: false },
    ],
    birds: [
      { species: 'starling', count: 8, behavior: 'flock', delay: 0 },
      { species: 'seagull', count: 3, behavior: 'migrating', delay: 2 },
    ],
    duration: 120,
    objectives: [
      'Séparer les cibles drones des oiseaux dans un contexte dense',
      'Détecter tous les drones de l\'essaim',
      'Identifier le drone biomimétique caché parmi les oiseaux',
    ],
  },
  {
    id: 'scenario-silent-drone',
    name: 'Drone autonome sans RF',
    description: 'Un drone autonome sans émission RF tente une intrusion discrète.',
    category: 'stealth',
    environment: { type: 'sensitive_zone', timeOfDay: 'night', weather: 'clear' },
    drones: [
      { type: 'autonomous', count: 1, delay: 5, hasRF: false },
    ],
    birds: [
      { species: 'hawk', count: 1, behavior: 'solo_flight', delay: 0 },
    ],
    duration: 60,
    objectives: [
      'Détecter le drone sans RF avec les capteurs optiques et acoustiques',
      'Comparer les performances avec et sans capteur RF',
      'Évaluer le temps de détection d\'un drone silencieux',
    ],
  },
  {
    id: 'scenario-hostile-interception',
    name: 'Interception drone hostile',
    description: 'Un drone rapide hostile est détecté, le système doit lancer une procédure d\'interception.',
    category: 'interception',
    environment: { type: 'industrial', timeOfDay: 'day', weather: 'clear' },
    drones: [
      { type: 'fast', count: 1, delay: 2, hasRF: true },
    ],
    birds: [
      { species: 'pigeon', count: 2, behavior: 'solo_flight', delay: 0 },
    ],
    duration: 45,
    objectives: [
      'Détecter et classifier rapidement le drone hostile',
      'Lancer l\'interception dans un délai minimal',
      'Évaluer la probabilité de succès de l\'interception',
    ],
  },
  {
    id: 'scenario-jamming-detection',
    name: 'Brouillage perturbant la détection',
    description: 'Plusieurs types de brouillage simultanés testent la robustesse du système.',
    category: 'jamming',
    environment: { type: 'urban', timeOfDay: 'day', weather: 'fog' },
    drones: [
      { type: 'jammer', count: 1, delay: 0, isJammer: true, jammingType: 'broadband', hasRF: true },
      { type: 'jammer', count: 1, delay: 5, isJammer: true, jammingType: 'gps', hasRF: true },
      { type: 'quadcopter', count: 2, delay: 8, hasRF: true },
      { type: 'micro', count: 1, delay: 10, hasRF: true },
    ],
    birds: [],
    duration: 90,
    objectives: [
      'Maintenir la détection sous brouillage multiple',
      'Identifier et localiser les sources de brouillage',
      'Mesurer la dégradation de performance par capteur',
    ],
  },
  {
    id: 'scenario-biomimetic-stealth',
    name: 'Drone biomimétique furtif',
    description: 'Un drone biomimétique silencieux RF tente de se faire passer pour un oiseau parmi un vol réel.',
    category: 'biomimetic',
    environment: { type: 'rural', timeOfDay: 'day', weather: 'clear' },
    drones: [
      { type: 'biomimetic', count: 1, delay: 10, isBiomimetic: true, hasRF: false },
    ],
    birds: [
      { species: 'eagle', count: 1, behavior: 'circling', delay: 0 },
      { species: 'pigeon', count: 6, behavior: 'flock', delay: 2 },
      { species: 'seagull', count: 2, behavior: 'solo_flight', delay: 5 },
    ],
    duration: 120,
    objectives: [
      'Identifier le drone biomimétique parmi les oiseaux',
      'Analyser les différences de trajectoire subtiles',
      'Tester la classification avancée multi-critères',
    ],
  },
];

export function getScenarioById(id: string): ScenarioConfig | undefined {
  return PREDEFINED_SCENARIOS.find(s => s.id === id);
}

export function getScenariosByCategory(category: string): ScenarioConfig[] {
  return PREDEFINED_SCENARIOS.filter(s => s.category === category);
}
