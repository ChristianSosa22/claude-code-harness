"""Reads {"voice", "cache", "lines": [text]} from stdin and writes one WAV per line to the folder in argv[1]."""

import json
import subprocess
import sys
import wave
from pathlib import Path

from piper import PiperVoice

job = json.load(sys.stdin)
voices = Path(job["cache"]) / "voices"
voices.mkdir(parents=True, exist_ok=True)
model = voices / f"{job['voice']}.onnx"
if not model.exists():
    subprocess.run(
        [sys.executable, "-m", "piper.download_voices", job["voice"], "--data-dir", str(voices)],
        check=True,
        stdout=sys.stderr,
    )
voice = PiperVoice.load(str(model))
for index, text in enumerate(job["lines"]):
    with wave.open(str(Path(sys.argv[1]) / f"{index:03}.wav"), "wb") as out:
        voice.synthesize_wav(text, out)
