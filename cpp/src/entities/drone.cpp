#include "entities/drone.h"

namespace sim {

const std::map<DroneType, DroneConfig> DRONE_PROFILES = {
    {DroneType::Micro, {DroneType::Micro, 8, 30, 0.15, 0.2, 0.001, 0.15, FlightBehavior::Hover, true, 0.3}},
    {DroneType::Quadcopter, {DroneType::Quadcopter, 15, 100, 0.4, 0.5, 0.01, 0.5, FlightBehavior::Linear, true, 0.6}},
    {DroneType::Fast, {DroneType::Fast, 40, 150, 0.6, 0.7, 0.02, 0.8, FlightBehavior::Linear, true, 0.7}},
    {DroneType::Autonomous, {DroneType::Autonomous, 12, 80, 0.35, 0.4, 0.008, 0.6, FlightBehavior::Patrol, false, 0.0}},
    {DroneType::Swarm, {DroneType::Swarm, 10, 60, 0.2, 0.3, 0.005, 0.2, FlightBehavior::Erratic, true, 0.4}},
    {DroneType::Jammer, {DroneType::Jammer, 12, 120, 0.55, 0.5, 0.015, 0.7, FlightBehavior::Hover, true, 0.95}},
    {DroneType::Biomimetic, {DroneType::Biomimetic, 10, 80, 0.25, 0.08, 0.003, 0.4, FlightBehavior::BirdMimic, false, 0.0}},
};

std::vector<DroneState> spawnDrone(DroneType type, double time, double areaSize) {
    auto it = DRONE_PROFILES.find(type);
    if (it == DRONE_PROFILES.end()) return {};
    DroneConfig baseConfig = it->second;

    std::vector<DroneState> drones;
    int count = (type == DroneType::Swarm) ? randomInt(3, 6) : 1;

    for (int i = 0; i < count; ++i) {
        double angle = randomInRange(0, M_PI * 2);
        double dist = randomInRange(areaSize * 0.6, areaSize * 0.9);
        Vec3 position = {std::cos(angle) * dist, std::sin(angle) * dist, baseConfig.altitude + gaussianNoise(0, 10)};

        Vec3 toCenter = {-position.x * 0.7 + gaussianNoise(0, 50), -position.y * 0.7 + gaussianNoise(0, 50), 0};
        double mag = std::sqrt(toCenter.x * toCenter.x + toCenter.y * toCenter.y);
        Vec3 velocity = {(toCenter.x / mag) * baseConfig.speed, (toCenter.y / mag) * baseConfig.speed, gaussianNoise(0, 0.5)};

        DroneState ds;
        ds.id = "drone-" + generateId();
        ds.config = baseConfig;
        ds.position = position;
        ds.velocity = velocity;
        ds.heading = std::atan2(velocity.y, velocity.x);
        ds.isDetected = false;
        ds.trajectory.push_back(position);
        ds.spawnTime = time;
        drones.push_back(ds);
    }
    return drones;
}

DroneState updateDrone(const DroneState& drone, const SimulationTime& time, double windSpeed) {
    double dt = time.delta;
    DroneState d = drone;
    Vec3 newVel = d.velocity;
    Vec3 newPos = d.position;

    switch (d.config.flightBehavior) {
        case FlightBehavior::Hover:
            newVel.x = gaussianNoise(0, 0.5);
            newVel.y = gaussianNoise(0, 0.5);
            newVel.z = gaussianNoise(0, 0.2);
            break;
        case FlightBehavior::Circular: {
            double radius = 200.0;
            double angularSpeed = d.config.speed / radius;
            double t = time.elapsed;
            newPos.x = std::cos(angularSpeed * t) * radius;
            newPos.y = std::sin(angularSpeed * t) * radius;
            newVel.x = -std::sin(angularSpeed * t) * d.config.speed;
            newVel.y = std::cos(angularSpeed * t) * d.config.speed;
            break;
        }
        case FlightBehavior::Erratic:
            if (randomDouble() < 0.05) {
                double angle = randomInRange(0, M_PI * 2);
                newVel.x = std::cos(angle) * d.config.speed;
                newVel.y = std::sin(angle) * d.config.speed;
                newVel.z = gaussianNoise(0, 2);
            }
            break;
        case FlightBehavior::Evasive:
            if (randomDouble() < 0.03) {
                double turnAngle = randomInRange(-M_PI / 2, M_PI / 2);
                double c = std::cos(turnAngle), s = std::sin(turnAngle);
                newVel.x = d.velocity.x * c - d.velocity.y * s;
                newVel.y = d.velocity.x * s + d.velocity.y * c;
                newVel.z += gaussianNoise(0, 3);
            }
            break;
        case FlightBehavior::Patrol: {
            double t = time.elapsed;
            int wpIdx = static_cast<int>(t / 10.0) % 4;
            Vec3 waypoints[4] = {{300,300,d.config.altitude},{-300,300,d.config.altitude},{-300,-300,d.config.altitude},{300,-300,d.config.altitude}};
            Vec3 target = waypoints[wpIdx];
            double dx = target.x - d.position.x, dy = target.y - d.position.y, dz = target.z - d.position.z;
            double dist = std::sqrt(dx*dx + dy*dy + dz*dz);
            if (dist > 5) {
                newVel.x = (dx / dist) * d.config.speed;
                newVel.y = (dy / dist) * d.config.speed;
                newVel.z = (dz / dist) * 2;
            }
            break;
        }
        case FlightBehavior::BirdMimic: {
            double flapEffect = std::sin(time.elapsed * 4.0) * 0.5;
            newVel.z += flapEffect + gaussianNoise(0, 0.3);
            if (randomDouble() < 0.04) {
                double turnAngle = randomInRange(-M_PI / 4, M_PI / 4);
                double c = std::cos(turnAngle), s = std::sin(turnAngle);
                newVel.x = d.velocity.x * c - d.velocity.y * s;
                newVel.y = d.velocity.x * s + d.velocity.y * c;
            }
            if (randomDouble() < 0.02) newVel.z *= 0.1;
            break;
        }
        case FlightBehavior::Flock:
            newVel.x += gaussianNoise(0, 0.8);
            newVel.y += gaussianNoise(0, 0.8);
            newVel.z += gaussianNoise(0, 0.3);
            break;
        case FlightBehavior::Linear:
        default:
            newVel.x += gaussianNoise(0, 0.3);
            newVel.y += gaussianNoise(0, 0.3);
            break;
    }

    newVel.x += windSpeed * 0.1 * gaussianNoise(0, 0.2);

    if (d.config.flightBehavior != FlightBehavior::Circular) {
        newPos.x += newVel.x * dt;
        newPos.y += newVel.y * dt;
        newPos.z = clamp(newPos.z + newVel.z * dt, 5.0, 500.0);
    }

    d.position = newPos;
    d.velocity = newVel;
    d.heading = std::atan2(newVel.y, newVel.x);
    d.trajectory.push_back(newPos);
    if (d.trajectory.size() > 200) d.trajectory.erase(d.trajectory.begin());

    return d;
}

bool isDroneInBounds(const DroneState& drone, double areaSize) {
    return std::abs(drone.position.x) < areaSize &&
           std::abs(drone.position.y) < areaSize &&
           drone.position.z > 0;
}

} // namespace sim
