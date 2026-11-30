#pragma once
#include <cmath>
#include <random>
#include <string>
#include <algorithm>

namespace sim {

// ==================== Vec2 / Vec3 ====================

struct Vec2 {
    double x = 0.0;
    double y = 0.0;
};

struct Vec3 {
    double x = 0.0;
    double y = 0.0;
    double z = 0.0;
};

// ==================== Math utilities ====================
// Migrated from: src/engine/utils.ts

inline double distance3D(const Vec3& a, const Vec3& b) {
    double dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return std::sqrt(dx*dx + dy*dy + dz*dz);
}

inline double distance2D(const Vec2& a, const Vec2& b) {
    double dx = a.x - b.x, dy = a.y - b.y;
    return std::sqrt(dx*dx + dy*dy);
}

inline Vec3 normalize3D(const Vec3& v) {
    double mag = std::sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
    if (mag == 0.0) return {0,0,0};
    return {v.x/mag, v.y/mag, v.z/mag};
}

inline Vec3 add3D(const Vec3& a, const Vec3& b) {
    return {a.x+b.x, a.y+b.y, a.z+b.z};
}

inline Vec3 scale3D(const Vec3& v, double s) {
    return {v.x*s, v.y*s, v.z*s};
}

inline double lerp(double a, double b, double t) {
    return a + (b - a) * t;
}

inline double clamp(double value, double lo, double hi) {
    return std::max(lo, std::min(hi, value));
}

inline double velocityMagnitude(const Vec3& v) {
    return std::sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
}

inline double azimuthBetween(const Vec3& from, const Vec3& to) {
    return std::atan2(to.x - from.x, to.y - from.y);
}

inline double elevationBetween(const Vec3& from, const Vec3& to) {
    double hDist = std::sqrt((to.x-from.x)*(to.x-from.x) + (to.y-from.y)*(to.y-from.y));
    return std::atan2(to.z - from.z, hDist);
}

inline double bearingDeg(const Vec3& from, const Vec3& to) {
    double rad = std::atan2(to.x - from.x, to.y - from.y);
    return std::fmod(rad * 180.0 / M_PI + 360.0, 360.0);
}

inline double atmosphericAttenuation(double dist, double visibility, const std::string& weather) {
    double base = std::exp(-dist / visibility);
    if (weather == "fog") base *= 0.4;
    else if (weather == "rain") base *= 0.6;
    else if (weather == "backlight") base *= 0.7;
    return clamp(base, 0.0, 1.0);
}

// ==================== Random ====================

// Thread-local RNG engine
inline std::mt19937& rng() {
    static thread_local std::mt19937 gen(std::random_device{}());
    return gen;
}

// Same seed, same simulation: used by the batch mode and by the CI run.
inline void seedRng(unsigned int seed) {
    rng().seed(seed);
}

inline double gaussianNoise(double mean = 0.0, double stddev = 1.0) {
    std::normal_distribution<double> d(mean, stddev);
    return d(rng());
}

inline double randomInRange(double lo, double hi) {
    std::uniform_real_distribution<double> d(lo, hi);
    return d(rng());
}

inline double randomDouble() {
    std::uniform_real_distribution<double> d(0.0, 1.0);
    return d(rng());
}

inline int randomInt(int lo, int hi) {
    std::uniform_int_distribution<int> d(lo, hi);
    return d(rng());
}

// ==================== ID generator ====================
// Migrated from: generateId() in utils.ts

inline std::string generateId() {
    static const char charset[] = "0123456789abcdefghijklmnopqrstuvwxyz";
    std::string result;
    result.reserve(7);
    for (int i = 0; i < 7; ++i)
        result += charset[randomInt(0, sizeof(charset) - 2)];
    return result;
}

} // namespace sim
