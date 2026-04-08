#include "scenarios/scenarios.h"

namespace sim {

static std::vector<ScenarioConfig> buildScenarios() {
    std::vector<ScenarioConfig> scenarios;

    {
        ScenarioConfig s;
        s.id = "scenario-jammer-intrusion"; s.name = "Intrusion drone brouilleur";
        s.description = "Un drone brouilleur large bande s'approche de la zone protegee.";
        s.category = "jamming"; s.envType = "urban"; s.envTimeOfDay = "day"; s.envWeather = "clear";
        s.drones = {{/*type*/"jammer",1,2,true,JammingType::Broadband,false,true}, {"quadcopter",1,8,false,JammingType::Broadband,false,true}};
        s.birds = {{BirdSpecies::Pigeon, 3, BirdBehavior::SoloFlight, 0}};
        s.duration = 60;
        s.objectives = {"Detecter le drone brouilleur", "Identifier le type de brouillage", "Maintenir la detection sous brouillage"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-bird-confusion"; s.name = "Confusion oiseaux / drones biomimetiques";
        s.description = "Des drones biomimetiques se melent a un groupe d'oiseaux reels.";
        s.category = "confusion"; s.envType = "rural"; s.envTimeOfDay = "dawn"; s.envWeather = "clear";
        s.drones = {{"biomimetic",2,5,false,JammingType::Broadband,true,false}};
        s.birds = {{BirdSpecies::Pigeon,5,BirdBehavior::Flock,0},{BirdSpecies::Hawk,1,BirdBehavior::Circling,3},{BirdSpecies::Sparrow,4,BirdBehavior::Flock,1}};
        s.duration = 90;
        s.objectives = {"Distinguer biomimetiques des oiseaux reels", "Minimiser les faux positifs", "Evaluer le taux de confusion"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-mixed-swarm"; s.name = "Essaim mixte drones + oiseaux";
        s.description = "Un essaim de drones arrive en meme temps qu'un vol migratoire.";
        s.category = "mixed"; s.envType = "rural"; s.envTimeOfDay = "dusk"; s.envWeather = "wind";
        s.drones = {{"swarm",5,3,false,JammingType::Broadband,false,true},{"biomimetic",1,5,false,JammingType::Broadband,true,false}};
        s.birds = {{BirdSpecies::Starling,8,BirdBehavior::Flock,0},{BirdSpecies::Seagull,3,BirdBehavior::Migrating,2}};
        s.duration = 120;
        s.objectives = {"Separer drones des oiseaux", "Detecter tous les drones de l'essaim", "Identifier le biomimetique"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-silent-drone"; s.name = "Drone autonome sans RF";
        s.description = "Un drone autonome sans emission RF tente une intrusion discrete.";
        s.category = "stealth"; s.envType = "sensitive_zone"; s.envTimeOfDay = "night"; s.envWeather = "clear";
        s.drones = {{"autonomous",1,5,false,JammingType::Broadband,false,false}};
        s.birds = {{BirdSpecies::Hawk,1,BirdBehavior::SoloFlight,0}};
        s.duration = 60;
        s.objectives = {"Detecter le drone sans RF", "Comparer avec et sans capteur RF", "Evaluer le temps de detection"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-hostile-interception"; s.name = "Interception drone hostile";
        s.description = "Un drone rapide hostile est detecte, le systeme doit lancer une interception.";
        s.category = "interception"; s.envType = "industrial"; s.envTimeOfDay = "day"; s.envWeather = "clear";
        s.drones = {{"fast",1,2,false,JammingType::Broadband,false,true}};
        s.birds = {{BirdSpecies::Pigeon,2,BirdBehavior::SoloFlight,0}};
        s.duration = 45;
        s.objectives = {"Detecter et classifier rapidement", "Lancer l'interception", "Evaluer la probabilite de succes"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-jamming-detection"; s.name = "Brouillage perturbant la detection";
        s.description = "Plusieurs types de brouillage simultanes testent la robustesse.";
        s.category = "jamming"; s.envType = "urban"; s.envTimeOfDay = "day"; s.envWeather = "fog";
        s.drones = {{"jammer",1,0,true,JammingType::Broadband,false,true},{"jammer",1,5,true,JammingType::GPS,false,true},
                    {"quadcopter",2,8,false,JammingType::Broadband,false,true},{"micro",1,10,false,JammingType::Broadband,false,true}};
        s.birds = {};
        s.duration = 90;
        s.objectives = {"Maintenir la detection sous brouillage multiple", "Identifier les sources de brouillage", "Mesurer la degradation"};
        scenarios.push_back(s);
    }
    {
        ScenarioConfig s;
        s.id = "scenario-biomimetic-stealth"; s.name = "Drone biomimetique furtif";
        s.description = "Un drone biomimetique tente de se faire passer pour un oiseau.";
        s.category = "biomimetic"; s.envType = "rural"; s.envTimeOfDay = "day"; s.envWeather = "clear";
        s.drones = {{"biomimetic",1,10,false,JammingType::Broadband,true,false}};
        s.birds = {{BirdSpecies::Eagle,1,BirdBehavior::Circling,0},{BirdSpecies::Pigeon,6,BirdBehavior::Flock,2},{BirdSpecies::Seagull,2,BirdBehavior::SoloFlight,5}};
        s.duration = 120;
        s.objectives = {"Identifier le biomimetique parmi les oiseaux", "Analyser les differences de trajectoire", "Tester la classification avancee"};
        scenarios.push_back(s);
    }

    return scenarios;
}

const std::vector<ScenarioConfig>& getPredefinedScenarios() {
    static const auto scenarios = buildScenarios();
    return scenarios;
}

const ScenarioConfig* getScenarioById(const std::string& id) {
    for (const auto& s : getPredefinedScenarios()) {
        if (s.id == id) return &s;
    }
    return nullptr;
}

} // namespace sim
