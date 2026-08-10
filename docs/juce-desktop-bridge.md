# Mutex Desktop Companion (JUCE) — Bridge Plan

Mutex in the browser is the control surface. The JUCE companion is a small native
app that owns the audio device layer: it captures the mic, runs low-latency DSP,
and publishes a virtual output device that Zoom / Meet / Discord / FaceTime pick
as their "microphone". The two talk over a **loopback WebSocket on 127.0.0.1**.

```text
 mic ──► JUCE capture ──► DSP (gain/NS/EQ/pitch) ──► virtual output device ──► Zoom/Meet
                │                                            ▲
                │  PCM frames + level/latency telemetry       │ synthesized voice frames
                ▼                                            │
        ws://127.0.0.1:8777  ◄────── control + audio ──────►  Mutex web app (browser)
```

## Why native is required
- Browsers cannot create a system audio device, so other apps can't select
  "Mutex" as a mic without a native driver (JUCE + BlackHole/CoreAudio on macOS,
  WASAPI/ASIO on Windows).
- Browser audio graphs run at 10-25 ms buffers with no priority guarantees.
  JUCE runs on the OS audio callback thread at 64-128 frame buffers (~1.5-3 ms).
- Global hotkeys, wake-lock, and device hot-plug handling are native concerns.

## Components
| Piece | Tech | Responsibility |
| --- | --- | --- |
| `MutexEngine` | JUCE `AudioIODeviceCallback` | capture, DSP chain, ring buffers |
| `MutexBridge` | JUCE `WebSocketServer` (or `uWebSockets`) | protocol below, one client at a time |
| `MutexRouter` | CoreAudio HAL plugin / WASAPI loopback | virtual "Mutex Microphone" device |
| `MutexTray` | JUCE component | device pickers, engine on/off, pairing token |

## Transport
- `ws://127.0.0.1:8777` — loopback only, never bound to `0.0.0.0`.
- First frame from the browser MUST be `hello` with the pairing token shown in
  the tray UI. Unauthenticated sockets are closed after 2 s.
- **Text frames** = JSON control messages. **Binary frames** = audio.
- Binary frame layout: `[u8 type][u8 channels][u16 seq][u32 sampleRate][u32 timestampMs][f32 pcm...]`
  where `type` `0x01` = mic→app, `0x02` = app→mic (synthesized playback).
- Audio is 48 kHz float32 mono, 10 ms frames (480 samples). Opus is optional and
  negotiated in `hello`; on loopback raw PCM is cheaper than encoding.

## Control protocol (JSON)

Client → engine:
```jsonc
{ "t": "hello", "token": "…", "protocol": 1, "wants": ["mic", "telemetry"] }
{ "t": "start", "inputDeviceId": "…", "outputDeviceId": "…", "bufferFrames": 128 }
{ "t": "stop" }
{ "t": "route", "target": "virtual" }            // "virtual" | "speakers" | "both"
{ "t": "mute", "on": true }                       // click-free ramped mute
{ "t": "tone", "seed": 918273, "lockTone": true, "stability": 0.55,
  "similarity": 0.85, "style": 0.2, "speakerBoost": true, "voiceId": "…" }
{ "t": "devices" }                                // request enumeration
{ "t": "ping", "sentAt": 1730000000000 }
```

Engine → client:
```jsonc
{ "t": "ready", "protocol": 1, "version": "1.0.0", "sampleRate": 48000 }
{ "t": "devices", "inputs": [{ "id": "…", "name": "…" }], "outputs": [ … ],
  "virtualPresent": true }
{ "t": "state", "running": true, "muted": false, "route": "virtual",
  "bufferFrames": 128, "seed": 918273, "lockTone": true }
{ "t": "telemetry", "inputRms": 0.12, "peak": 0.4, "xruns": 0,
  "captureLatencyMs": 3.1, "outputLatencyMs": 2.8, "roundTripMs": 7.4 }
{ "t": "pong", "sentAt": …, "engineAt": … }
{ "t": "error", "code": "device_lost" | "no_virtual_device" | "unauthorized",
  "message": "…" }
```

Rules: every command carries an optional `id`, and the engine echoes `{ "t":"ack",
"id": … }` so the web UI can show real success/failure instead of optimism.
`state` is the single source of truth — the browser renders from `state`, never
from local assumptions.

## Seed / tone settings
`tone` mirrors the Voice Studio knobs. The engine stores the seed and reuses it
for every render until the browser sends a new one, so "locked tone" behaves the
same natively as it does in the web app. Changing `seed` is the only thing that
alters timbre.

## Latency budget (target < 200 ms end to end)
| Stage | Target |
| --- | --- |
| Capture buffer (128 @ 48k) | 2.7 ms |
| DSP chain | < 2 ms |
| WebSocket loopback hop | < 1 ms |
| Cloud synthesis (streamed) | 90-140 ms |
| Virtual device output | 2.7 ms |

The existing in-app latency monitor keeps working: it swaps its HTTP ping for the
bridge `ping`/`pong` when a bridge session is connected, so thresholds, breach
logging, and escalation all apply unchanged.

## Web-app integration steps
1. Feature-detect the bridge: try the socket, fall back to browser-only mode.
2. Show a "Desktop engine: connected / not found" chip with the pairing field.
3. Route Mute, voice selection, and seed changes through `mute` / `tone`.
4. Feed `telemetry.roundTripMs` into the latency monitor instead of `pingLatency`.

## Build & ship
- JUCE 8, CMake, `juce_add_gui_app`; universal binary on macOS, x64+arm64 on Windows.
- macOS: notarized `.pkg` that also installs the HAL virtual device.
- Windows: signed installer; ASIO optional, WASAPI exclusive mode by default.
- Auto-update via a signed JSON manifest; the protocol `version` field gates
  features so an older engine degrades instead of breaking.

## Security
- Loopback bind only, pairing token per launch, token never leaves the machine.
- No audio is written to disk unless the user explicitly records.
- Consent + watermark decisions stay server-side in Mutex; the engine only
  renders what the app authorizes.
