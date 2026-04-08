#include "entities/bird.h"

namespace sim {

static const std::map<BirdSpecies, BirdConfig> BIRD_PROFILES = {
    {BirdSpecies::Sparrow,  {BirdSpecies::Sparrow,  0.15, 8,  0.30, 0.05, 0.0005, BirdBehavior::SoloFlight, ""}},
    {BirdSpecies::Pigeon,   {BirdSpecies::Pigeon,   0.30, 12, 0.35, 0.08, 0.001,  BirdBehavior::SoloFlight, ""}},
    {BirdSpecies::Seagull,  {BirdSpecies::Seagull,  0.50, 14, 0.38, 0.12, 0.002,  BirdBehavior::SoloFlight, ""}},
    {BirdSpecies::Hawk,     {BirdSpecies::Hawk,     0.60, 18, 0.40, 0.04, 0.003,  BirdBehavior::SoloFlight, ""}},
    {BirdSpecies::Eagle,    {BirdSpecies::Eagle,    1.00, 20, 0.45, 0.03, 0.005,  BirdBehavior::SoloFlight, ""}},
    {BirdSpecies::Starling, {BirdSpecies::Starling, 0.18, 10, 0.28, 0.06, 0.0008, BirdBehavior::SoloFlight, ""}},
};

std::vector<BirdState> spawnBirds(BirdSpecies species, BirdBehavior behavior, int count, double areaSize) {
    auto it = BIRD_PROFILES.find(species);
    if (it == BIRD_PROFILES.end()) return {};
    BirdConfig profile = it->second;
    profile.behavior = behavior;

    std::vector<BirdState> birds;
    std::string flockId = (behavior == BirdBehavior::Flock) ? "flock-" + generateId() : "";

    double flockAngle = randomInRange(0, M_PI * 2);
    double flockDist = randomInRange(areaSize * 0.3, areaSize * 0.7);
    Vec3 flockCenter = {std::cos(flockAngle) * flockDist, std::sin(flockAngle) * flockDist, randomInRange(20, 250)};
    double flockHeading = randomInRange(0, M_PI * 2);
    Vec3 flockVel = {std::cos(flockHeading) * profile.speed, std::sin(flockHeading) * profile.speed, gaussianNoise(0, 0.5)};

    for (int i = 0; i < count; ++i) {
        BirdState bs;
        bs.id = "bird-" + generateId();
        bs.config = profile;
        bs.config.flockId = flockId;

        if (behavior == BirdBehavior::Flock) {
            bs.position = {flockCenter.x + gaussianNoise(0, 15), flockCenter.y + gaussianNoise(0, 15), flockCenter.z + gaussianNoise(0, 5)};
            bs.velocity = {flockVel.x + gaussianNoise(0, 1), flockVel.y + gaussianNoise(0, 1), flockVel.z + gaussianNoise(0, 0.3)};
        } else if (behavior == BirdBehavior::Migrating) {
            double edge = randomDouble() > 0.5 ? -1.0 : 1.0;
            bs.position = {edge * areaSize * 0.9, randomInRange(-areaSize * 0.5, areaSize * 0.5), randomInRange(100, 400)};
            bs.velocity = {-edge * profile.speed * 0.8, gaussianNoise(0, 2), gaussianNoise(0, 0.2)};
        } else {
            double angle = randomInRange(0, M_PI * 2);
            double dist = randomInRange(100, areaSize * 0.6);
            bs.position = {std::cos(angle) * dist, std::sin(angle) * dist, randomInRange(10, 200)};
            double vAngle = randomInRange(0, M_PI * 2);
            bs.velocity = {std::cos(vAngle) * profile.speed, std::sin(vAngle) * profile.speed, gaussianNoise(0, 0.5)};
        }

        bs.heading = std::atan2(bs.velocity.y, bs.velocity.x);
        bs.wingFlapPhase = randomInRange(0, M_PI * 2);
        bs.trajectory.push_back(bs.position);
        bs.spawnTime = 0;
        birds.push_back(bs);
    }
    return birds;
}

BirdState updateBird(const BirdState& bird, const SimulationTime& time, double windSpeed) {
    double dt = time.delta;
    BirdState b = bird;
    Vec3 newVel = b.velocity;
    Vec3 newPos = b.position;

    b.wingFlapPhase = std::fmod(b.wingFlapPhase + dt * b.config.speed * 2.0, M_PI * 2);

    switch (b.config.behavior) {
        case BirdBehavior::SoloFlight:
            if (randomDouble() < 0.03) {
                double turn = gaussianNoise(0, M_PI / 6);
                double c = std::cos(turn), s = std::sin(turn);
                newVel.x = b.velocity.x * c - b.velocity.y * s;
                newVel.y = b.velocity.x * s + b.velocity.y * c;
            }
            newVel.z += gaussianNoise(0, 0.2);
            break;
        case BirdBehavior::Flock:
            newVel.x += gaussianNoise(0, 0.5);
            newVel.y += gaussianNoise(0, 0.5);
            newVel.z += gaussianNoise(0, 0.2);
            break;
        case BirdBehavior::Hovering:
            newVel.x = gaussianNoise(0, 0.3);
            newVel.y = gaussianNoise(0, 0.3);
            newVel.z = gaussianNoise(0, 0.2);
            break;
        case BirdBehavior::Diving:
            if (randomDouble() < 0.02 && b.position.z > 30) newVel.z = -b.config.speed * 0.8;
            else if (b.position.z < 20) newVel.z = b.config.speed * 0.4;
            break;
        case BirdBehavior::Circling: {
            double radius = 100.0;
            double angularSpeed = b.config.speed / radius;
            double t = time.elapsed;
            newVel.x = -std::sin(angularSpeed * t) * b.config.speed;
            newVel.y = std::cos(angularSpeed * t) * b.config.speed;
            newVel.z = gaussianNoise(0, 0.1);
            break;
        }
        case BirdBehavior::Migrating:
            newVel.x += gaussianNoise(0, 0.1);
            newVel.y += gaussianNoise(0, 0.1);
            newVel.z += gaussianNoise(0, 0.05);
            break;
    }

    newVel.x += windSpeed * 0.15 * gaussianNoise(0, 0.3);
    newPos.x += newVel.x * dt;
    newPos.y += newVel.y * dt;
    newPos.z = clamp(newPos.z + newVel.z * dt, 2.0, 500.0);

    b.position = newPos;
    b.velocity = newVel;
    b.heading = std::atan2(newVel.y, newVel.x);
    b.trajectory.push_back(newPos);
    if (b.trajectory.size() > 100) b.trajectory.erase(b.trajectory.begin());

    return b;
}

bool isBirdInBounds(const BirdState& bird, double areaSize) {
    return std::abs(bird.position.x) < areaSize &&
           std::abs(bird.position.y) < areaSize &&
           bird.position.z > 0;
}

} // namespace sim
