"""Generate short, original, locally synthesized Dikkat Dedektifi UI sounds."""
from math import sin, pi, exp
from pathlib import Path
import random
import struct
import wave

OUT = Path(__file__).resolve().parents[2] / "public/dikkat-dedektifi/audio"
RATE = 22050
EVENTS = {
    "menu-click": ([660], .12, "soft"), "game-start": ([392, 523, 659], .48, "chime"),
    "countdown": ([587], .16, "soft"), "round-start": ([523, 659], .30, "chime"),
    "answer-correct": ([523, 659, 784], .42, "chime"), "answer-wrong": ([392, 330], .28, "soft"),
    "target-correct": ([740, 988], .22, "chime"), "target-wrong": ([330], .16, "soft"),
    "streak": ([659, 784, 988], .36, "chime"), "last-five": ([880], .14, "soft"),
    "timeout": ([440, 349], .38, "soft"), "life-lost": ([392, 311], .32, "soft"),
    "level-up": ([523, 659, 784, 1047], .55, "chime"), "badge": ([659, 784, 988, 1175], .62, "chime"),
    "game-complete": ([392, 523, 659, 784], .75, "chime"), "new-record": ([523, 659, 784, 1047, 1318], .9, "chime"),
}

def write(name, freqs, duration, style):
    count = round(RATE * duration)
    samples = []
    for i in range(count):
        t = i / RATE
        step = min(len(freqs)-1, int(t / duration * len(freqs)))
        local = t - step * duration / len(freqs)
        env = min(1, local / .012) * exp(-local * (7 if style == "soft" else 4.2))
        value = sum(sin(2*pi*f*t) * (1 if j == 0 else .56) for j, f in enumerate(freqs))
        if style == "chime": value += .24*sin(2*pi*freqs[step]*2.01*t)
        sample = max(-1, min(1, value * env * .22))
        samples.append(struct.pack("<h", int(sample * 32767)))
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(b"".join(samples))

OUT.mkdir(parents=True, exist_ok=True)
for name, (frequencies, duration, style) in EVENTS.items(): write(name, frequencies, duration, style)
# Quiet two-second, non-melodic air texture for optional ambient playback.
random.seed(7)
duration = 2
with wave.open(str(OUT / "background-ambience.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
    for i in range(RATE * duration):
        t = i / RATE
        sample = .035 * (sin(2*pi*130.81*t) + .65*sin(2*pi*196*t) + .35*sin(2*pi*261.63*t))
        w.writeframesraw(struct.pack("<h", int(sample * 32767)))
