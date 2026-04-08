#include "environment/environment.h"

namespace sim {

EnvironmentConfig createEnvironment(EnvironmentType type, TimeOfDay timeOfDay, WeatherCondition weather) {
    EnvironmentConfig env;
    env.type = type;
    env.timeOfDay = timeOfDay;
    env.weather = weather;

    // Presets per environment type
    switch (type) {
        case EnvironmentType::Urban:
            env.ambientNoise = 0.6; env.visibility = 5000; env.temperature = 22; break;
        case EnvironmentType::Rural:
            env.ambientNoise = 0.2; env.visibility = 10000; env.temperature = 18; break;
        case EnvironmentType::Industrial:
            env.ambientNoise = 0.7; env.visibility = 4000; env.temperature = 25; break;
        case EnvironmentType::SensitiveZone:
            env.ambientNoise = 0.3; env.visibility = 8000; env.temperature = 20; break;
    }

    env.windSpeed = 2.0;

    switch (weather) {
        case WeatherCondition::Fog:  env.visibility *= 0.2; break;
        case WeatherCondition::Rain: env.visibility *= 0.5; env.ambientNoise += 0.2; env.windSpeed = 8; break;
        case WeatherCondition::Wind: env.windSpeed = 15; break;
        default: break;
    }

    if (timeOfDay == TimeOfDay::Night) {
        env.visibility *= 0.3;
        env.ambientNoise *= 0.6;
    } else if (timeOfDay == TimeOfDay::Dawn || timeOfDay == TimeOfDay::Dusk) {
        env.visibility *= 0.7;
    }

    env.ambientNoise = std::min(env.ambientNoise, 1.0);
    return env;
}

std::vector<Disturbance> generateDisturbances(const EnvironmentConfig& env, const SimulationTime& /*time*/, double areaSize) {
    std::vector<Disturbance> disturbances;
    int count = randomInt(2, 7);

    for (int i = 0; i < count; ++i) {
        Disturbance d;
        d.id = "dist-" + generateId();
        double typeRoll = randomDouble();

        if (typeRoll < 0.4) {
            d.type = DisturbanceType::Bird;
            d.position = {randomInRange(-areaSize/2, areaSize/2), randomInRange(-areaSize/2, areaSize/2), randomInRange(10, 300)};
            double birdSpeed = randomInRange(5, 15);
            double angle = randomInRange(0, M_PI * 2);
            d.velocity = {std::cos(angle) * birdSpeed, std::sin(angle) * birdSpeed, gaussianNoise(0, 1)};
            d.size = randomInRange(0.1, 0.8);
            d.thermalSignature = randomInRange(0.3, 0.6);
            d.acousticSignature = randomInRange(0.05, 0.15);
            d.radarCrossSection = randomInRange(0.001, 0.01);
        } else if (typeRoll < 0.6) {
            d.type = DisturbanceType::Airplane;
            d.position = {randomInRange(-areaSize, areaSize), randomInRange(-areaSize, areaSize), randomInRange(1000, 5000)};
            d.velocity = {randomInRange(-80, 80), randomInRange(-80, 80), 0};
            d.size = randomInRange(20, 60);
            d.thermalSignature = randomInRange(0.7, 1.0);
            d.acousticSignature = randomInRange(0.3, 0.7);
            d.radarCrossSection = randomInRange(5, 50);
        } else if (typeRoll < 0.8) {
            d.type = DisturbanceType::Vehicle;
            d.position = {randomInRange(-areaSize/2, areaSize/2), randomInRange(-areaSize/2, areaSize/2), 0};
            d.velocity = {randomInRange(-15, 15), randomInRange(-15, 15), 0};
            d.size = randomInRange(2, 6);
            d.thermalSignature = randomInRange(0.5, 0.9);
            d.acousticSignature = randomInRange(0.2, 0.5);
            d.radarCrossSection = randomInRange(1, 10);
        } else {
            d.type = randomDouble() > 0.5 ? DisturbanceType::Noise : DisturbanceType::Cloud;
            d.position = {randomInRange(-areaSize/2, areaSize/2), randomInRange(-areaSize/2, areaSize/2),
                          d.type == DisturbanceType::Cloud ? randomInRange(200, 800) : 0.0};
            d.velocity = {env.windSpeed * 0.5, 0, 0};
            d.size = randomInRange(5, 30);
            d.thermalSignature = d.type == DisturbanceType::Noise ? 0.0 : randomInRange(0.01, 0.05);
            d.acousticSignature = d.type == DisturbanceType::Noise ? randomInRange(0.3, 0.8) : 0.0;
            d.radarCrossSection = d.type == DisturbanceType::Cloud ? randomInRange(0.01, 0.1) : 0.0;
        }
        disturbances.push_back(d);
    }
    return disturbances;
}

std::vector<Disturbance> updateDisturbances(const std::vector<Disturbance>& disturbances, double dt, double areaSize) {
    std::vector<Disturbance> updated;
    updated.reserve(disturbances.size());
    for (auto d : disturbances) {
        d.position.x += d.velocity.x * dt;
        d.position.y += d.velocity.y * dt;
        d.position.z = std::max(0.0, d.position.z + d.velocity.z * dt);
        if (std::abs(d.position.x) > areaSize) d.position.x *= -0.8;
        if (std::abs(d.position.y) > areaSize) d.position.y *= -0.8;
        updated.push_back(d);
    }
    return updated;
}

} // namespace sim
