cmake_minimum_required(VERSION 3.22)
project(MutexEngine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)

# JUCE 8 — audio device layer, DSP and the tray GUI.
FetchContent_Declare(JUCE
  GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
  GIT_TAG        8.0.4)
FetchContent_MakeAvailable(JUCE)

# Header-only WebSocket server (loopback control + audio transport).
FetchContent_Declare(ixwebsocket
  GIT_REPOSITORY https://github.com/machinezone/IXWebSocket.git
  GIT_TAG        v11.4.5)
set(USE_TLS OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(ixwebsocket)

juce_add_gui_app(MutexEngine
  PRODUCT_NAME "Mutex Engine"
  COMPANY_NAME "Mutex"
  BUNDLE_ID    "app.mutex.engine"
  MICROPHONE_PERMISSION_ENABLED TRUE
  MICROPHONE_PERMISSION_TEXT "Mutex needs the microphone to capture and re-voice your speech.")

juce_generate_juce_header(MutexEngine)

target_sources(MutexEngine PRIVATE
  Source/Main.cpp
  Source/MutexEngine.cpp
  Source/MutexBridge.cpp
  Source/MutexTray.cpp)

target_compile_definitions(MutexEngine PRIVATE
  JUCE_WEB_BROWSER=0
  JUCE_USE_CURL=0
  JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:MutexEngine,JUCE_PRODUCT_NAME>"
  JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:MutexEngine,JUCE_VERSION>")

target_link_libraries(MutexEngine PRIVATE
  juce::juce_audio_utils
  juce::juce_audio_devices
  juce::juce_dsp
  ixwebsocket
  juce::juce_recommended_config_flags
  juce::juce_recommended_lto_flags)

if (APPLE)
  set_target_properties(MutexEngine PROPERTIES OSX_ARCHITECTURES "x86_64;arm64")
endif()
