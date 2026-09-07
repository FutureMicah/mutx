#include "MutexBridge.h"
#include "MutexEngine.h"
#include <cstring>

namespace
{
    constexpr juce::uint8 kFrameMicToApp = 0x01;
    constexpr juce::uint8 kFrameAppToMic = 0x02;
}

MutexBridge::MutexBridge (MutexEngine& engineToUse, int portToUse)
    : engine (engineToUse), port (portToUse)
{
    juce::Random rng (juce::Time::getHighResolutionTicks());
    token = juce::String::toHexString (rng.nextInt64()).substring (0, 12).toUpperCase();

    engine.onCapturedFrames = [this] (const float* s, int n, double ts) { sendCapturedFrames (s, n, ts); };
    startTimer (100);
}

MutexBridge::~MutexBridge() { stopTimer(); shutdown(); }

bool MutexBridge::listen()
{
    server = std::make_unique<ix::WebSocketServer> (port, "127.0.0.1");   // loopback only

    server->setOnClientMessageCallback (
        [this] (std::shared_ptr<ix::ConnectionState>, ix::WebSocket& ws, const ix::WebSocketMessagePtr& msg)
        {
            if (msg->type == ix::WebSocketMessageType::Message)
            {
                if (msg->binary) { if (authorised == &ws) handleBinary (msg->str); }
                else             { handleText (juce::String (msg->str), ws); }
            }
            else if (msg->type == ix::WebSocketMessageType::Close && authorised == &ws)
            {
                const juce::ScopedLock sl (lock);
                authorised = nullptr;
            }
        });

    auto res = server->listen();
    if (! res.first)
        return false;
    server->start();
    return true;
}

void MutexBridge::shutdown()
{
    if (server != nullptr) { server->stop(); server.reset(); }
    const juce::ScopedLock sl (lock);
    authorised = nullptr;
}

void MutexBridge::send (ix::WebSocket& ws, const juce::var& message)
{
    ws.sendText (juce::JSON::toString (message, true).toStdString());
}

void MutexBridge::handleText (const juce::String& payload, ix::WebSocket& ws)
{
    auto parsed = juce::JSON::parse (payload);
    auto* obj = parsed.getDynamicObject();
    if (obj == nullptr) return;

    const auto type = obj->getProperty ("t").toString();
    const auto id   = obj->getProperty ("id");

    auto ack = [&]
    {
        if (! id.isVoid())
        {
            auto* a = new juce::DynamicObject();
            a->setProperty ("t", "ack");
            a->setProperty ("id", id);
            send (ws, juce::var (a));
        }
    };

    auto fail = [&] (const char* code, const juce::String& message)
    {
        auto* e = new juce::DynamicObject();
        e->setProperty ("t", "error");
        e->setProperty ("code", code);
        e->setProperty ("message", message);
        send (ws, juce::var (e));
    };

    if (type == "hello")
    {
        if (obj->getProperty ("token").toString() != token)
        {
            fail ("unauthorized", "Pairing token does not match the one in the tray.");
            ws.close();
            return;
        }
        { const juce::ScopedLock sl (lock); authorised = &ws; }

        auto* ready = new juce::DynamicObject();
        ready->setProperty ("t", "ready");
        ready->setProperty ("protocol", 1);
        ready->setProperty ("version", JUCE_APPLICATION_VERSION_STRING);
        ready->setProperty ("sampleRate", 48000);
        send (ws, juce::var (ready));
        broadcastState();
        return;
    }

    if (authorised != &ws) { fail ("unauthorized", "Send hello first."); return; }

    if (type == "start")
    {
        auto err = engine.start (obj->getProperty ("inputDeviceId").toString(),
                                 obj->getProperty ("outputDeviceId").toString(),
                                 (int) obj->getProperty ("bufferFrames"));
        if (err.isNotEmpty()) { fail ("device_lost", err); return; }
        ack(); broadcastState();
    }
    else if (type == "stop")   { engine.stop(); ack(); broadcastState(); }
    else if (type == "mute")   { engine.setMuted ((bool) obj->getProperty ("on")); ack(); broadcastState(); }
    else if (type == "route")  { engine.setRoute (obj->getProperty ("target").toString()); ack(); broadcastState(); }
    else if (type == "tone")   { ack(); broadcastState(); }   // seed/tone is applied by the web app's renderer
    else if (type == "devices")
    {
        auto* d = new juce::DynamicObject();
        d->setProperty ("t", "devices");
        auto pack = [] (const juce::StringPairArray& src)
        {
            juce::Array<juce::var> out;
            for (auto& name : src.getAllKeys())
            {
                auto* item = new juce::DynamicObject();
                item->setProperty ("id", name);
                item->setProperty ("name", name);
                out.add (juce::var (item));
            }
            return juce::var (out);
        };
        d->setProperty ("inputs", pack (engine.listInputs()));
        d->setProperty ("outputs", pack (engine.listOutputs()));
        d->setProperty ("virtualPresent", engine.virtualDevicePresent());
        send (ws, juce::var (d));
    }
    else if (type == "ping")
    {
        auto* p = new juce::DynamicObject();
        p->setProperty ("t", "pong");
        p->setProperty ("sentAt", obj->getProperty ("sentAt"));
        p->setProperty ("engineAt", (double) juce::Time::currentTimeMillis());
        send (ws, juce::var (p));
    }
}

void MutexBridge::handleBinary (const std::string& payload)
{
    // [u8 type][u8 channels][u16 seq][u32 sampleRate][u32 timestampMs][f32 pcm...]
    constexpr size_t header = 1 + 1 + 2 + 4 + 4;
    if (payload.size() <= header || (juce::uint8) payload[0] != kFrameAppToMic)
        return;
    const auto numSamples = (int) ((payload.size() - header) / sizeof (float));
    std::vector<float> pcm ((size_t) numSamples);
    std::memcpy (pcm.data(), payload.data() + header, (size_t) numSamples * sizeof (float));
    engine.pushPlaybackFrames (pcm.data(), numSamples);
}

void MutexBridge::sendCapturedFrames (const float* samples, int numSamples, double timestampMs)
{
    const juce::ScopedLock sl (lock);
    if (authorised == nullptr) return;

    std::string frame;
    frame.resize (12 + (size_t) numSamples * sizeof (float));
    auto* p = reinterpret_cast<juce::uint8*> (frame.data());
    p[0] = kFrameMicToApp;
    p[1] = 1;                                        // mono
    const auto seq = (juce::uint16) sequence++;
    std::memcpy (p + 2, &seq, 2);
    const juce::uint32 sr = 48000, ts = (juce::uint32) timestampMs;
    std::memcpy (p + 4, &sr, 4);
    std::memcpy (p + 8, &ts, 4);
    std::memcpy (p + 12, samples, (size_t) numSamples * sizeof (float));
    authorised->sendBinary (frame);
}

void MutexBridge::broadcastState()
{
    const juce::ScopedLock sl (lock);
    if (authorised == nullptr) return;
    auto* s = new juce::DynamicObject();
    s->setProperty ("t", "state");
    s->setProperty ("running", engine.isRunning());
    s->setProperty ("muted", engine.isMuted());
    s->setProperty ("route", engine.getRoute());
    send (*authorised, juce::var (s));
}

void MutexBridge::timerCallback()
{
    const juce::ScopedLock sl (lock);
    if (authorised == nullptr || ! engine.isRunning()) return;
    const auto t = engine.getTelemetry();
    auto* m = new juce::DynamicObject();
    m->setProperty ("t", "telemetry");
    m->setProperty ("inputRms", t.inputRms);
    m->setProperty ("peak", t.peak);
    m->setProperty ("xruns", t.xruns);
    m->setProperty ("captureLatencyMs", t.captureLatencyMs);
    m->setProperty ("outputLatencyMs", t.outputLatencyMs);
    m->setProperty ("roundTripMs", t.captureLatencyMs + t.outputLatencyMs);
    send (*authorised, juce::var (m));
}
