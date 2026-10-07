# Mutex free local cloning engine

Free voice cloning on your own PC using F5-TTS. Nothing is sent to paid services.

1. Install Python 3.10+ (and an NVIDIA GPU driver if you have one — CPU works, just slower).
2. `pip install f5-tts fastapi uvicorn python-multipart soundfile`
3. `python server.py` (first run downloads the model, ~1.3 GB)
4. Open the Mutex dashboard → "Free local cloning" → it shows **Online**.

Leave the window open while you use it.
