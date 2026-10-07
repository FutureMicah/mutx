"""Mutex free local cloning engine (F5-TTS, zero-shot — no training, no API cost).

Run:  pip install f5-tts fastapi uvicorn python-multipart
      python server.py
Listens on http://127.0.0.1:7861 (only your own PC can reach it).
"""
import io, os, uuid, json, tempfile
import soundfile as sf
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from f5_tts.api import F5TTS

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "voices")
os.makedirs(DATA, exist_ok=True)
app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
                   allow_private_network=True)
tts = F5TTS()

def meta_path(vid): return os.path.join(DATA, f"{vid}.json")

@app.get("/health")
def health():
    return {"ok": True, "engine": "f5-tts", "voices": len([f for f in os.listdir(DATA) if f.endswith(".json")])}

@app.get("/voices")
def voices():
    out = []
    for f in os.listdir(DATA):
        if f.endswith(".json"):
            out.append(json.load(open(os.path.join(DATA, f))))
    return out

@app.post("/clone")
async def clone(name: str = Form(...), transcript: str = Form(""), file: UploadFile = File(...)):
    raw = await file.read()
    try:
        audio, sr = sf.read(io.BytesIO(raw))
    except Exception:
        raise HTTPException(400, "Send a WAV file")
    dur = len(audio) / sr
    if dur < 20:
        raise HTTPException(400, f"Sample is {dur:.0f}s — at least 20 seconds needed")
    vid = uuid.uuid4().hex[:10]
    # F5 works best with a ~12s reference clip
    clip = audio[: int(sr * 12)]
    sf.write(os.path.join(DATA, f"{vid}.wav"), clip, sr)
    m = {"id": vid, "name": name, "transcript": transcript, "seconds": round(dur, 1)}
    json.dump(m, open(meta_path(vid), "w"))
    return m

@app.post("/speak")
async def speak(voice_id: str = Form(...), text: str = Form(...), speed: float = Form(1.0)):
    if not os.path.exists(meta_path(voice_id)):
        raise HTTPException(404, "Voice not found")
    m = json.load(open(meta_path(voice_id)))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as t:
        out = t.name
    tts.infer(ref_file=os.path.join(DATA, f"{voice_id}.wav"), ref_text=m["transcript"],
              gen_text=text, file_wave=out, speed=speed, remove_silence=True)
    data = open(out, "rb").read(); os.remove(out)
    return Response(data, media_type="audio/wav")

@app.delete("/voices/{voice_id}")
def delete(voice_id: str):
    for ext in (".json", ".wav"):
        p = os.path.join(DATA, voice_id + ext)
        if os.path.exists(p): os.remove(p)
    return {"ok": True}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=7861)
