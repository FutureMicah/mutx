#pragma once
#include <JuceHeader.h>
#include <atomic>
#include <functional>
#include <vector>

/**
 * Owns the audio device layer: captures the mic at a small buffer, runs the DSP
 * chain, and plays back synthesized frames pushed from the web app.
 * Everything here runs on the OS audio callback thread — no allocation, no locks.
 */
class MutexEngine : public juce::AudioIODeviceCallback
{
public:
    struct Telemetry
    {
        float inputRms = 0.0f, peak = 0.0f;
        int   xruns = 0;
        double captureLatencyMs = 0.0, outputLatencyMs = 0.0;
    };

    MutexEngine();
    ~MutexEngine() override;

    juce::String start (const juce::String& inputDeviceId,
                        const juce::String& outputDeviceId,
                        int bufferFrames);
    void stop();
    bool isRunning() const noexcept { return running.load(); }

    void setMuted (bool shouldMute) noexcept { muted.store (shouldMute); }
    bool isMuted() const noexcept { return muted.load(); }

    /** "virtual" | "speakers" | "both" */
    void setRoute (const juce::String& r) { route = r; }
    juce::String getRoute() const { return route; }

    /** Frames synthesized in the cloud, pushed in from the bridge (48k mono f32). */
    void pushPlaybackFrames (const float* samples, int numSamples);

    /** Mic frames ready to ship to the browser; called from the audio thread. */
    std::function<void (const float*, int, double)> onCapturedFrames;

    Telemetry getTelemetry() const;
    juce::StringPairArray listInputs() const;
    juce::StringPairArray listOutputs() const;
    bool virtualDevicePresent() const;

    void audioDeviceIOCallbackWithContext (const float* const* input, int numInputChannels,
                                           float* const* output, int numOutputChannels,
                                           int numSamples,
                                           const juce::AudioIODeviceCallbackContext&) override;
    void audioDeviceAboutToStart (juce::AudioIODevice*) override;
    void audioDeviceStopped() override;

private:
    juce::AudioDeviceManager deviceManager;
    juce::dsp::ProcessorChain<juce::dsp::IIR::Filter<float>,      // low-shelf warmth
                              juce::dsp::IIR::Filter<float>,      // presence tilt
                              juce::dsp::Compressor<float>> chain;
    juce::AbstractFifo playbackFifo { 48000 * 4 };
    std::vector<float> playbackBuffer;
    juce::LinearSmoothedValue<float> muteGain { 1.0f };

    std::atomic<bool> running { false }, muted { false };
    std::atomic<int>  xruns { 0 };
    std::atomic<float> lastRms { 0.0f }, lastPeak { 0.0f };
    double sampleRate = 48000.0, captureLatencyMs = 0.0, outputLatencyMs = 0.0;
    juce::String route { "virtual" };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MutexEngine)
};
