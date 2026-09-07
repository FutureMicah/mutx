#include "MutexEngine.h"

MutexEngine::MutexEngine()
{
    playbackBuffer.assign ((size_t) playbackFifo.getTotalSize(), 0.0f);
    muteGain.reset (48000.0, 0.01);   // 10 ms ramp — click-free mute
}

MutexEngine::~MutexEngine() { stop(); }

juce::String MutexEngine::start (const juce::String& inputDeviceId,
                                 const juce::String& outputDeviceId,
                                 int bufferFrames)
{
    juce::AudioDeviceManager::AudioDeviceSetup setup;
    setup.inputDeviceName  = inputDeviceId;
    setup.outputDeviceName = outputDeviceId;
    setup.sampleRate       = 48000.0;
    setup.bufferSize       = juce::jlimit (64, 512, bufferFrames);
    setup.useDefaultInputChannels  = true;
    setup.useDefaultOutputChannels = true;

    auto err = deviceManager.initialise (1, 2, nullptr, true, {}, &setup);
    if (err.isNotEmpty())
        return err;

    deviceManager.addAudioCallback (this);
    running.store (true);
    return {};
}

void MutexEngine::stop()
{
    if (! running.exchange (false))
        return;
    deviceManager.removeAudioCallback (this);
    deviceManager.closeAudioDevice();
}

void MutexEngine::pushPlaybackFrames (const float* samples, int numSamples)
{
    const auto scope = playbackFifo.write (numSamples);
    auto copy = [&] (int start, int size, int offset)
    {
        for (int i = 0; i < size; ++i)
            playbackBuffer[(size_t) (start + i)] = samples[offset + i];
    };
    copy (scope.startIndex1, scope.blockSize1, 0);
    copy (scope.startIndex2, scope.blockSize2, scope.blockSize1);
}

void MutexEngine::audioDeviceAboutToStart (juce::AudioIODevice* device)
{
    sampleRate = device->getCurrentSampleRate();
    const auto block = (juce::uint32) device->getCurrentBufferSizeSamples();

    juce::dsp::ProcessSpec spec { sampleRate, block, 1 };
    chain.prepare (spec);
    chain.get<0>().coefficients = juce::dsp::IIR::Coefficients<float>::makeLowShelf (sampleRate, 180.0f, 0.7f, 1.15f);
    chain.get<1>().coefficients = juce::dsp::IIR::Coefficients<float>::makePeakFilter (sampleRate, 2500.0f, 0.9f, 1.25f);
    auto& comp = chain.get<2>();
    comp.setThreshold (-18.0f);
    comp.setRatio (2.5f);
    comp.setAttack (5.0f);
    comp.setRelease (120.0f);

    muteGain.reset (sampleRate, 0.01);
    captureLatencyMs = 1000.0 * device->getInputLatencyInSamples()  / sampleRate;
    outputLatencyMs  = 1000.0 * device->getOutputLatencyInSamples() / sampleRate;
    xruns.store (0);
}

void MutexEngine::audioDeviceStopped() { running.store (false); }

void MutexEngine::audioDeviceIOCallbackWithContext (const float* const* input, int numInputChannels,
                                                    float* const* output, int numOutputChannels,
                                                    int numSamples,
                                                    const juce::AudioIODeviceCallbackContext&)
{
    // ── capture path: DSP, telemetry, then hand the frames to the bridge ──
    if (numInputChannels > 0 && input[0] != nullptr)
    {
        juce::AudioBuffer<float> mono (const_cast<float**> (input), 1, numSamples);
        juce::dsp::AudioBlock<float> block (mono);
        juce::dsp::ProcessContextReplacing<float> ctx (block);
        chain.process (ctx);

        const auto rms  = mono.getRMSLevel (0, 0, numSamples);
        const auto peak = mono.getMagnitude (0, numSamples);
        lastRms.store (rms);
        lastPeak.store (peak);
        if (peak >= 0.999f) xruns.fetch_add (1);

        if (onCapturedFrames != nullptr)
            onCapturedFrames (mono.getReadPointer (0), numSamples, juce::Time::getMillisecondCounterHiRes());
    }

    // ── playback path: synthesized frames from the web app ──
    muteGain.setTargetValue (muted.load() ? 0.0f : 1.0f);

    const auto scope = playbackFifo.read (numSamples);
    const auto available = scope.blockSize1 + scope.blockSize2;

    for (int ch = 0; ch < numOutputChannels; ++ch)
        if (output[ch] != nullptr)
            juce::FloatVectorOperations::clear (output[ch], numSamples);

    for (int i = 0; i < available; ++i)
    {
        const int index = i < scope.blockSize1 ? scope.startIndex1 + i
                                              : scope.startIndex2 + (i - scope.blockSize1);
        const float sample = playbackBuffer[(size_t) index] * muteGain.getNextValue();
        for (int ch = 0; ch < numOutputChannels; ++ch)
            if (output[ch] != nullptr)
                output[ch][i] = sample;
    }
    if (available < numSamples)
        xruns.fetch_add (available == 0 ? 0 : 1);   // underrun while streaming
}

MutexEngine::Telemetry MutexEngine::getTelemetry() const
{
    Telemetry t;
    t.inputRms = lastRms.load();
    t.peak = lastPeak.load();
    t.xruns = xruns.load();
    t.captureLatencyMs = captureLatencyMs;
    t.outputLatencyMs = outputLatencyMs;
    return t;
}

static juce::StringPairArray collect (const juce::AudioDeviceManager& mgr, bool inputs)
{
    juce::StringPairArray result;
    for (auto* type : mgr.getAvailableDeviceTypes())
    {
        type->scanForDevices();
        for (auto& name : type->getDeviceNames (inputs))
            result.set (name, name);
    }
    return result;
}

juce::StringPairArray MutexEngine::listInputs()  const { return collect (deviceManager, true); }
juce::StringPairArray MutexEngine::listOutputs() const { return collect (deviceManager, false); }

bool MutexEngine::virtualDevicePresent() const
{
    for (auto& name : listOutputs().getAllKeys())
    {
        auto lower = name.toLowerCase();
        if (lower.contains ("blackhole") || lower.contains ("cable") || lower.contains ("voicemeeter") || lower.contains ("mutex"))
            return true;
    }
    return false;
}
