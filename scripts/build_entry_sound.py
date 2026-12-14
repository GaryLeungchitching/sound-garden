"""Synthesize the original 1.85 s stereo entrance cue; standard library only."""
from pathlib import Path
import math
import random
import struct
import wave

RATE = 48000
DURATION = 1.85
ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "assets" / "audio" / "garden-entry-v1.wav"


def envelope(t, start, length, attack=.008):
    age = t - start
    if age < 0 or age >= length:
        return 0.0
    return min(1.0, age / attack) * math.exp(-5.0 * age / length) * min(1.0, (length-age)/.025)


def main():
    count = round(RATE * DURATION)
    channels = [[0.0] * count for _ in range(2)]
    rng = random.Random(2160)
    notes = [(0.04,523.25,-.6),(.16,659.25,.6),(.30,783.99,-.35),(.46,1046.50,.4),
             (.66,1318.51,-.45),(.86,1567.98,.45),(1.12,2093.0,-.25),(1.25,2637.02,.3)]
    smooth = 0.0
    sweep_phase = 0.0
    for i in range(count):
        t = i / RATE
        left = right = 0.0
        for start, frequency, pan in notes:
            age = max(0.0,t-start)
            env = envelope(t,start,.46)
            # Fine harmonic glints give the arpeggio a crystalline digital timbre.
            signal = env * (.26*math.sin(2*math.pi*frequency*age)
                            + .065*math.sin(2*math.pi*frequency*2.003*age)
                            + .025*math.sin(2*math.pi*frequency*3.01*age))
            left += signal * math.sqrt((1-pan)/2)
            right += signal * math.sqrt((1+pan)/2)
        if .05 < t < 1.12:
            u = (t-.05)/1.07
            frequency = 180 * (18 ** u)
            sweep_phase += 2*math.pi*frequency/RATE
            rise = math.sin(math.pi*u)**1.25
            tone = .17*rise*math.sin(sweep_phase + (1-u)*1.6*math.sin(sweep_phase*.5))
            noise = rng.uniform(-1,1)
            smooth = smooth*.82 + noise*.18
            air = .105*rise*(noise-smooth)
            pan = -.65+1.3*u
            left += (tone+air)*math.sqrt((1-pan)/2)
            right += (tone-air*.55)*math.sqrt((1+pan)/2)
        # A gentle low confirmation pulse and an open major chord mark the reveal.
        impact = envelope(t,1.03,.50,.012)
        phase = 2*math.pi*(83*max(0,t-1.03)+25*(1-math.exp(-10*max(0,t-1.03))))
        pulse = .18*impact*math.sin(phase)
        chord = sum(.055*envelope(t,1.03,.74,.025)*math.sin(2*math.pi*f*max(0,t-1.03))
                    for f in (261.6256,391.9954,523.2511))
        left += pulse+chord
        right += pulse+chord
        channels[0][i], channels[1][i] = left,right
    # A small stereo echo tail; the last 90 ms always fade smoothly to silence.
    dry = [c[:] for c in channels]
    for delay, level in ((.11,.16),(.23,.085),(.37,.04)):
        offset = round(delay*RATE)
        for i in range(offset,count):
            channels[0][i] += dry[1][i-offset]*level
            channels[1][i] += dry[0][i-offset]*level
    peak = max(abs(v) for c in channels for v in c) or 1
    frames = bytearray()
    for i in range(count):
        t=i/RATE
        fade = min(1.0,t/.006,(DURATION-t)/.09)
        for c in channels:
            frames.extend(struct.pack("<h",round(c[i]/peak*.68*fade*32767)))
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    with wave.open(str(OUTPUT),"wb") as output:
        output.setnchannels(2)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(frames)
    print(f"Saved {OUTPUT.name}: {DURATION:.2f}s, {RATE}Hz, stereo PCM16")


if __name__ == "__main__":
    main()
