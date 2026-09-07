#pragma once
#include <JuceHeader.h>
#include <ixwebsocket/IXWebSocketServer.h>
#include <memory>

class MutexEngine;

/**
 * Loopback WebSocket server implementing docs/juce-desktop-bridge.md:
 * text frames = JSON control, binary frames = audio.
 * Binds 127.0.0.1 only, one authenticated client at a time.
 */
class MutexBridge : private juce::Timer
{
public:
    MutexBridge (MutexEngine& engineToUse, int portToUse = 8777);
    ~MutexBridge() override;

    bool listen();
    void shutdown();

    juce::String getPairingToken() const { return token; }
    bool hasClient() const { return authorised != nullptr; }

    /** Called from the audio thread — ships mic frames as binary type 0x01. */
    void sendCapturedFrames (const float* samples, int numSamples, double timestampMs);

private:
    void handleText (const juce::String& payload, ix::WebSocket& ws);
    void handleBinary (const std::string& payload);
    void send (ix::WebSocket& ws, const juce::var& message);
    void broadcastState();
    void timerCallback() override;   // telemetry @ 10 Hz

    MutexEngine& engine;
    int port;
    juce::String token;
    std::unique_ptr<ix::WebSocketServer> server;
    ix::WebSocket* authorised = nullptr;
    juce::uint16 sequence = 0;
    juce::CriticalSection lock;
};
