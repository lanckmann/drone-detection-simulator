cmake_minimum_required(VERSION 3.16)
project(DroneDetectionSimulator VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

# Collect all source files
file(GLOB_RECURSE SOURCES "src/*.cpp")
file(GLOB_RECURSE HEADERS "include/*.h")

# Main executable
add_executable(drone_sim ${SOURCES} ${HEADERS})
target_include_directories(drone_sim PRIVATE ${CMAKE_SOURCE_DIR}/include)

# Compiler warnings
if(MSVC)
    target_compile_options(drone_sim PRIVATE /W4)
else()
    target_compile_options(drone_sim PRIVATE -Wall -Wextra -Wpedantic -O2)
endif()
