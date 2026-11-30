#include "core/simulation_engine.h"
#include "scenarios/scenarios.h"
#include "metrics/metrics.h"
#include <iostream>
#include <iomanip>
#include <chrono>
#include <thread>
#include <string>
#include <sstream>

using namespace sim;

// ==================== Console display helpers ====================

static void clearScreen() {
    std::cout << "\033[2J\033[H";
}

static std::string padRight(const std::string& s, int width) {
    if (static_cast<int>(s.size()) >= width) return s.substr(0, width);
    return s + std::string(width - s.size(), ' ');
}

static std::string fmtPercent(double v) {
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(1) << (v * 100) << "%";
    return ss.str();
}

static std::string fmtDouble(double v, int prec = 1) {
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(prec) << v;
    return ss.str();
}

static void printHeader(const SimulationState& s) {
    int totalDrones = static_cast<int>(s.drones.size() + s.advanced.jammerDrones.size());
    int activeTracks = 0;
    for (const auto& t : s.tracks) if (t.isActive) activeTracks++;
    int birds = static_cast<int>(s.advanced.birds.size());
    bool jamming = !s.advanced.jammingEffects.empty();

    std::cout << "\033[1;36m========================================\033[0m\n";
    std::cout << "\033[1;37m   DRONE DETECTION SIMULATOR (C++)\033[0m\n";
    std::cout << "\033[1;36m========================================\033[0m\n";
    std::cout << " T+" << std::fixed << std::setprecision(1) << s.time.elapsed << "s"
              << "  |  Speed: " << s.speed << "x"
              << "  |  " << (s.running ? "\033[32mRUNNING\033[0m" : "\033[31mSTOPPED\033[0m") << "\n";
    std::cout << " Drones: " << totalDrones
              << "  |  Birds: " << birds
              << "  |  Tracks: " << activeTracks;
    if (jamming) std::cout << "  |  \033[1;31m[JAMMING ACTIVE]\033[0m";
    std::cout << "\n\n";
}

static void printMetrics(const SimulationState& s) {
    std::cout << "\033[1;33m--- Metriques de base ---\033[0m\n";
    std::cout << "  Detection rate:    " << fmtPercent(s.metrics.detectionRate) << "\n";
    std::cout << "  Faux positifs:     " << fmtPercent(s.metrics.falsePositiveRate) << "\n";
    std::cout << "  VP: " << s.metrics.truePositives
              << "  FP: " << s.metrics.falsePositives
              << "  FN: " << s.metrics.falseNegatives << "\n";
    std::cout << "  Err. localisation: " << fmtDouble(s.metrics.avgLocalizationError) << "m\n\n";
}

static void printAdvancedMetrics(const SimulationState& s) {
    const auto& am = s.advanced.advancedMetrics;
    std::cout << "\033[1;33m--- Metriques avancees ---\033[0m\n";
    std::cout << "  Confusion oiseau->drone:   " << fmtPercent(am.birdDroneConfusionRate) << "\n";
    std::cout << "  Confusion drone->oiseau:   " << fmtPercent(am.droneBirdConfusionRate) << "\n";
    std::cout << "  Detection biomimetiques:   " << fmtPercent(am.biomimeticDetectionRate) << "\n";
    std::cout << "  Detection brouilleurs:     " << fmtPercent(am.jammerDetectionRate) << "\n";
    std::cout << "  Impact brouillage moyen:   " << fmtPercent(am.avgJammingImpact) << "\n";
    std::cout << "  Robustesse sous brouillage:" << fmtPercent(am.robustnessUnderJamming) << "\n";
    std::cout << "  Detection drones silencieux:" << fmtPercent(am.silentDroneDetectionRate) << "\n";
    std::cout << "  Succes interception:       " << fmtPercent(am.interceptionSuccessRate) << "\n";
    std::cout << "  Classification accuracy:   " << fmtPercent(am.classificationAccuracy) << "\n\n";
}

static void printTracks(const SimulationState& s) {
    std::cout << "\033[1;33m--- Pistes actives ---\033[0m\n";
    int count = 0;
    for (const auto& t : s.tracks) {
        if (!t.isActive || count >= 5) continue;
        count++;
        double speed = velocityMagnitude(t.currentVelocity);
        double dist = distance3D({0,0,0}, t.currentPosition);
        std::string threatStr = threatLevelToString(t.threatLevel);
        std::string classStr = t.classification;

        // Classification result
        std::string clsStr = "";
        if (t.classificationResult) {
            clsStr = targetCategoryToString(t.classificationResult->bestCategory)
                     + " (" + fmtPercent(t.classificationResult->confidence) + ")";
        }

        std::string color = "\033[32m";
        if (t.threatLevel == ThreatLevel::Medium) color = "\033[33m";
        else if (t.threatLevel == ThreatLevel::High) color = "\033[31m";
        else if (t.threatLevel == ThreatLevel::Critical) color = "\033[1;31m";

        std::cout << "  " << color << padRight(t.id.substr(t.id.size() > 7 ? t.id.size() - 7 : 0), 8) << "\033[0m"
                  << " | D:" << padRight(fmtDouble(dist, 0) + "m", 7)
                  << " | Z:" << padRight(fmtDouble(t.currentPosition.z, 0) + "m", 6)
                  << " | V:" << padRight(fmtDouble(speed, 1) + "m/s", 9)
                  << " | " << color << padRight(threatStr, 8) << "\033[0m"
                  << " | " << padRight(clsStr, 30) << "\n";
    }
    if (count == 0) std::cout << "  (aucune piste active)\n";
    std::cout << "\n";
}

static void printEvents(const SimulationState& s) {
    std::cout << "\033[1;33m--- Derniers evenements ---\033[0m\n";
    int start = std::max(0, static_cast<int>(s.events.size()) - 5);
    for (int i = start; i < static_cast<int>(s.events.size()); ++i) {
        const auto& evt = s.events[i];
        std::string color = "\033[37m";
        if (evt.type == "alert" || evt.type == "jamming_detected") color = "\033[1;31m";
        else if (evt.type == "new_track") color = "\033[32m";
        else if (evt.type == "interception_start") color = "\033[1;34m";
        else if (evt.type == "interception_result") color = "\033[1;35m";
        else if (evt.type == "false_alarm") color = "\033[33m";

        std::cout << "  " << color << "[" << fmtDouble(evt.timestamp, 1) << "s] " << evt.message << "\033[0m\n";
    }
    std::cout << "\n";
}

static void printSensorStatus(const SimulationState& s) {
    std::cout << "\033[1;33m--- Capteurs ---\033[0m\n";
    auto status = [](bool enabled) { return enabled ? "\033[32mON \033[0m" : "\033[31mOFF\033[0m"; };
    std::cout << "  Camera:    " << status(s.sensors.camera.enabled)
              << "  | Thermal: " << status(s.sensors.thermal.enabled)
              << "  | Acoustic:" << status(s.sensors.acoustic.enabled) << "\n";
    std::cout << "  Radar:     " << status(s.sensors.radar.enabled)
              << "  | LiDAR:   " << status(s.sensors.lidar.enabled)
              << "  | RF:      " << status(s.sensors.rf.enabled) << "\n\n";
}

static void printJammingStatus(const SimulationState& s) {
    if (s.advanced.jammingEffects.empty()) return;
    std::cout << "\033[1;31m--- Brouillage actif ---\033[0m\n";
    for (const auto& e : s.advanced.jammingEffects) {
        std::cout << "  " << jammingTypeToString(e.jammingType)
                  << " -> " << e.affectedSensor
                  << " | degradation: " << fmtPercent(1.0 - e.degradationFactor) << "\n";
    }
    std::cout << "\n";
}

// ==================== Main ====================

static void printMenu() {
    std::cout << "\033[1;36m--- Commandes ---\033[0m\n";
    std::cout << "  [1] Demarrer/Pause    [2] Ajouter drone     [3] Ajouter brouilleur\n";
    std::cout << "  [4] Ajouter oiseaux   [5] Toggle capteur RF [6] Lancer scenario\n";
    std::cout << "  [7] Auto-engage ON/OFF [8] Exporter         [9] Reset  [0] Quitter\n";
    std::cout << "> ";
}

// Batch mode: run one scenario with a fixed time step and no display, then print a
// summary. With the same seed the output is identical from one run to the next.
static int runBatch(int scenarioIndex, double duration, unsigned int seed) {
    const auto& scenarios = getPredefinedScenarios();
    if (scenarioIndex < 1 || scenarioIndex > static_cast<int>(scenarios.size())) {
        std::cerr << "Scenario inconnu : " << scenarioIndex << " (1 a " << scenarios.size() << ")\n";
        return 2;
    }
    seedRng(seed);
    SimulationState state = activateScenario(createInitialState(), scenarios[scenarioIndex - 1]);
    const double dt = 0.05;
    const int steps = static_cast<int>(duration / dt);
    size_t maxDrones = 0;
    for (int i = 0; i < steps; ++i) {
        state = tick(state, dt);
        maxDrones = std::max(maxDrones, state.drones.size() + state.advanced.jammerDrones.size());
    }
    int activeTracks = 0;
    for (const auto& t : state.tracks) {
        if (t.isActive) ++activeTracks;
    }

    std::cout << std::fixed << std::setprecision(4);
    std::cout << "scenario=" << scenarios[scenarioIndex - 1].name << "\n";
    std::cout << "seed=" << seed << " duration=" << duration << "\n";
    std::cout << "drones_max=" << maxDrones << "\n";
    std::cout << "drones_end=" << state.drones.size() + state.advanced.jammerDrones.size() << "\n";
    std::cout << "birds_end=" << state.advanced.birds.size() << "\n";
    std::cout << "tracks_active=" << activeTracks << "\n";
    std::cout << "true_positives=" << state.metrics.truePositives << "\n";
    std::cout << "false_positives=" << state.metrics.falsePositives << "\n";
    std::cout << "false_negatives=" << state.metrics.falseNegatives << "\n";
    std::cout << "detection_rate=" << state.metrics.detectionRate << "\n";
    std::cout << "false_positive_rate=" << state.metrics.falsePositiveRate << "\n";
    return 0;
}

static void printUsage() {
    std::cout << "Usage:\n"
              << "  drone_sim                                  mode interactif\n"
              << "  drone_sim --scenario N [--duration S] [--seed X]\n"
              << "                                             mode batch, sans affichage\n"
              << "  drone_sim --list                           liste les scenarios\n";
}

int main(int argc, char** argv) {
    int scenarioIndex = 0;
    double duration = 60.0;
    unsigned int seed = 1;
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--help" || arg == "-h") {
            printUsage();
            return 0;
        }
        if (arg == "--list") {
            const auto& all = getPredefinedScenarios();
            for (size_t k = 0; k < all.size(); ++k) std::cout << (k + 1) << "  " << all[k].name << "\n";
            return 0;
        }
        if (i + 1 >= argc) {
            printUsage();
            return 2;
        }
        try {
            if (arg == "--scenario") scenarioIndex = std::stoi(argv[++i]);
            else if (arg == "--duration") duration = std::stod(argv[++i]);
            else if (arg == "--seed") seed = static_cast<unsigned int>(std::stoul(argv[++i]));
            else {
                printUsage();
                return 2;
            }
        } catch (const std::exception&) {
            printUsage();
            return 2;
        }
    }
    if (scenarioIndex != 0) return runBatch(scenarioIndex, duration, seed);

    std::cout << "\033[1;36m================================================\033[0m\n";
    std::cout << "\033[1;37m  DRONE DETECTION SIMULATOR - C++ Edition\033[0m\n";
    std::cout << "\033[1;36m================================================\033[0m\n\n";

    SimulationState state = createInitialState();

    // Show available scenarios
    std::cout << "Scenarios disponibles:\n";
    const auto& scenarios = getPredefinedScenarios();
    for (size_t i = 0; i < scenarios.size(); ++i) {
        std::cout << "  [" << (i + 1) << "] " << scenarios[i].name << " (" << scenarios[i].category << ")\n";
    }
    std::cout << "\n";

    bool running = true;
    auto lastTime = std::chrono::steady_clock::now();

    while (running) {
        // Tick simulation
        auto now = std::chrono::steady_clock::now();
        double dt = std::chrono::duration<double>(now - lastTime).count();
        lastTime = now;

        if (state.running) {
            state = tick(state, std::min(dt, 0.1));
        }

        // Display
        clearScreen();
        printHeader(state);
        printSensorStatus(state);
        printJammingStatus(state);
        printTracks(state);
        printMetrics(state);
        printAdvancedMetrics(state);
        printEvents(state);
        printMenu();

        // Non-blocking input check (simple approach: wait briefly then check)
        // For a real application, use select/poll or separate input thread
        std::string input;
        // Wait 100ms for the simulation tick rate
        std::this_thread::sleep_for(std::chrono::milliseconds(100));

        // Check if input available (simplified: use timeout-based approach)
        // In a real deployment, use ncurses or similar for non-blocking I/O
        // For now, we use a simple blocking read with the understanding that
        // the user types a command and presses Enter
        if (std::cin.rdbuf()->in_avail() > 0 || !state.running) {
            // Only block for input if simulation is not running
            if (!state.running) {
                std::getline(std::cin, input);
            } else {
                // Skip input when running (auto-tick)
                continue;
            }
        } else {
            continue;
        }

        if (input.empty()) continue;

        switch (input[0]) {
            case '0':
                running = false;
                break;
            case '1':
                state.running = !state.running;
                lastTime = std::chrono::steady_clock::now();
                break;
            case '2': {
                std::cout << "Type (1=micro 2=quad 3=fast 4=auto 5=swarm 6=jammer 7=biomimetic): ";
                std::string t; std::getline(std::cin, t);
                DroneType dt2 = DroneType::Quadcopter;
                if (t == "1") dt2 = DroneType::Micro;
                else if (t == "3") dt2 = DroneType::Fast;
                else if (t == "4") dt2 = DroneType::Autonomous;
                else if (t == "5") dt2 = DroneType::Swarm;
                else if (t == "6") dt2 = DroneType::Jammer;
                else if (t == "7") dt2 = DroneType::Biomimetic;
                state = spawnNewDrone(state, dt2);
                break;
            }
            case '3': {
                std::cout << "Jamming (1=broadband 2=intermittent 3=directional 4=gps 5=command_link): ";
                std::string t; std::getline(std::cin, t);
                JammingType jt = JammingType::Broadband;
                if (t == "2") jt = JammingType::Intermittent;
                else if (t == "3") jt = JammingType::Directional;
                else if (t == "4") jt = JammingType::GPS;
                else if (t == "5") jt = JammingType::CommandLink;
                state = sim::spawnJammerDrone(state, jt);
                break;
            }
            case '4':
                state = spawnBirdGroup(state, BirdSpecies::Pigeon, BirdBehavior::Flock, 5);
                break;
            case '5':
                state = toggleSensor(state, "rf");
                break;
            case '6': {
                std::cout << "Scenario (1-" << scenarios.size() << "): ";
                std::string t; std::getline(std::cin, t);
                int idx = std::stoi(t) - 1;
                if (idx >= 0 && idx < static_cast<int>(scenarios.size())) {
                    state = activateScenario(state, scenarios[idx]);
                    lastTime = std::chrono::steady_clock::now();
                }
                break;
            }
            case '7':
                state = toggleAutoEngage(state);
                break;
            case '8': {
                std::string json = exportResults(state.metrics, state.events, state.tracks);
                std::cout << json << "\n";
                std::cout << "Appuyez sur Entree..."; std::string dummy; std::getline(std::cin, dummy);
                break;
            }
            case '9':
                state = resetSimulation();
                break;
        }
    }

    std::cout << "\n\033[1;36mSimulation terminee.\033[0m\n";
    return 0;
}
