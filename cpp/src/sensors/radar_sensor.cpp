#include "sensors/radar_sensor.h"

namespace sim {

static const Vec3 SENSOR_ORIGIN = {0, 0, 3};

RadarConfig createDefaultRadarConfig() {
    RadarConfig c;
    c.enabled = true; c.range = 2000; c.noiseLevel = 0.2;
    c.maxRange = 3000; c.clutterLevel = 0.15; c.sweepRate = 2; c.minDetectableRCS = 0.001;
    return c;
}

RadarReading simulateRadar(const RadarConfig& config, const std::vector<DroneState>& drones,
    const std::vector<Disturbance>& disturbances, const EnvironmentConfig& env, double timestamp)
{
    RadarReading reading; reading.timestamp = timestamp;
    if (!config.enabled) return reading;

    double clutterFactor = config.clutterLevel;
    if (env.weather == WeatherCondition::Rain) clutterFactor += 0.3;
    if (env.weather == WeatherCondition::Fog) clutterFactor += 0.1;

    for (const auto& drone : drones) {
        double dist = distance3D(SENSOR_ORIGIN, drone.position);
        if (dist > config.maxRange) continue;
        double rcs = drone.config.radarCrossSection;
        if (rcs < config.minDetectableRCS) continue;
        double snr = (rcs * 1e6) / (std::pow(dist, 4) / 1e12);
        if (snr < 0.1) continue;

        double azimuth = azimuthBetween(SENSOR_ORIGIN, drone.position) * (180.0 / M_PI);
        double elevation = elevationBetween(SENSOR_ORIGIN, drone.position) * (180.0 / M_PI);
        double dx = drone.position.x - SENSOR_ORIGIN.x;
        double dy = drone.position.y - SENSOR_ORIGIN.y;
        double dz = drone.position.z - SENSOR_ORIGIN.z;
        double radialVelocity = (dx * drone.velocity.x + dy * drone.velocity.y + dz * drone.velocity.z) / dist;

        double confidence = clamp(snr * 0.3 * (1.0 - clutterFactor), 0, 1);
        confidence = clamp(confidence + gaussianNoise(0, 0.05), 0, 1);
        if (confidence < 0.1) continue;

        RadarContact contact;
        contact.range = dist + gaussianNoise(0, dist * 0.02);
        contact.azimuth = azimuth + gaussianNoise(0, 1);
        contact.elevation = elevation + gaussianNoise(0, 1);
        contact.velocity = radialVelocity + gaussianNoise(0, 0.5);
        contact.rcs = rcs + gaussianNoise(0, rcs * 0.1);
        contact.confidence = confidence; contact.isClutter = false;
        reading.contacts.push_back(contact);
    }

    int numClutter = static_cast<int>(clutterFactor * 10 * randomDouble());
    for (int i = 0; i < numClutter; ++i) {
        RadarContact c;
        c.range = randomDouble() * config.maxRange;
        c.azimuth = (randomDouble() - 0.5) * 360;
        c.elevation = (randomDouble() - 0.5) * 30;
        c.velocity = gaussianNoise(0, 2);
        c.rcs = randomDouble() * config.minDetectableRCS * 5;
        c.confidence = clamp(gaussianNoise(0.15, 0.1), 0.05, 0.3);
        c.isClutter = true;
        reading.contacts.push_back(c);
    }

    for (const auto& d : disturbances) {
        if (d.radarCrossSection < config.minDetectableRCS) continue;
        double dist = distance3D(SENSOR_ORIGIN, d.position);
        if (dist > config.maxRange) continue;
        double snr = (d.radarCrossSection * 1e6) / (std::pow(dist, 4) / 1e12);
        if (snr < 0.05) continue;
        if (randomDouble() < 0.3) {
            double az = azimuthBetween(SENSOR_ORIGIN, d.position) * (180.0 / M_PI);
            double el = elevationBetween(SENSOR_ORIGIN, d.position) * (180.0 / M_PI);
            double rv = velocityMagnitude(d.velocity) * (randomDouble() > 0.5 ? 1.0 : -1.0);
            RadarContact c;
            c.range = dist + gaussianNoise(0, dist * 0.03); c.azimuth = az + gaussianNoise(0, 2);
            c.elevation = el + gaussianNoise(0, 2); c.velocity = rv + gaussianNoise(0, 1);
            c.rcs = d.radarCrossSection + gaussianNoise(0, 0.01);
            c.confidence = clamp(gaussianNoise(0.3, 0.15), 0.05, 0.6); c.isClutter = false;
            reading.contacts.push_back(c);
        }
    }
    return reading;
}

} // namespace sim
