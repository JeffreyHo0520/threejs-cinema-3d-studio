import math
import os
import wave
import numpy as np

SR = 48000
DURATION = 18.0
N = int(SR * DURATION)
T = np.linspace(0.0, DURATION, N, endpoint=False)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def soft_clip(x, drive=1.25):
    return np.tanh(x * drive) / np.tanh(drive)


def simple_lowpass(sig, cutoff_hz):
    freqs = np.fft.rfftfreq(len(sig), d=1.0 / SR)
    spec = np.fft.rfft(sig)
    H = 1.0 / np.sqrt(1.0 + (freqs / max(cutoff_hz, 1.0)) ** 4)
    return np.fft.irfft(spec * H, n=len(sig))


def simple_bandpass(sig, low_hz, high_hz):
    freqs = np.fft.rfftfreq(len(sig), d=1.0 / SR)
    spec = np.fft.rfft(sig)
    hp = 1.0 / np.sqrt(1.0 + (low_hz / np.maximum(freqs, 1e-3)) ** 4)
    lp = 1.0 / np.sqrt(1.0 + (freqs / max(high_hz, 1.0)) ** 4)
    return np.fft.irfft(spec * hp * lp, n=len(sig))


def add_felt_piano(buf_l, buf_r, start_s, freq, dur=2.6, amp=0.22, pan=0.0):
    """Warm Ghibli / Makoto Shinkai felt-piano note with soft hammer attack."""
    idx0 = int(start_s * SR)
    length = min(int(dur * SR), N - idx0)
    if length <= 0:
        return
    lt = np.linspace(0.0, length / SR, length, endpoint=False)
    env = smoothstep(0.0, 0.018, lt) * np.exp(-lt * (1.35 + freq / 900.0))
    # Warm harmonic decay (higher partials fade faster like a felt-damped grand piano)
    sig = (
        0.62 * np.sin(2.0 * np.pi * freq * lt)
        + 0.24 * np.sin(2.0 * np.pi * freq * 2.0 * lt) * np.exp(-lt * 1.4)
        + 0.10 * np.sin(2.0 * np.pi * freq * 3.0 * lt) * np.exp(-lt * 2.8)
        + 0.04 * np.sin(2.0 * np.pi * freq * 4.0 * lt) * np.exp(-lt * 4.5)
    ) * env * amp
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[idx0 : idx0 + length] += sig * gl
    buf_r[idx0 : idx0 + length] += sig * gr


def add_celesta_chime(buf_l, buf_r, start_s, freq, amp=0.14, pan=0.0):
    """Sparkling Monument Valley / anime celesta bell."""
    idx0 = int(start_s * SR)
    dur = 2.4
    length = min(int(dur * SR), N - idx0)
    if length <= 0:
        return
    lt = np.linspace(0.0, length / SR, length, endpoint=False)
    env = smoothstep(0.0, 0.006, lt) * np.exp(-lt * 2.1)
    sig = (
        0.65 * np.sin(2.0 * np.pi * freq * lt)
        + 0.25 * np.sin(2.0 * np.pi * freq * 2.0 * lt) * np.exp(-lt * 2.2)
        + 0.14 * np.sin(2.0 * np.pi * freq * 3.98 * lt) * np.exp(-lt * 5.0)
    ) * env * amp
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[idx0 : idx0 + length] += sig * gl
    buf_r[idx0 : idx0 + length] += sig * gr


def string_pad(freq, t, detune=0.0):
    f = freq * (1.0 + detune)
    vib = 1.0 + 0.0028 * np.sin(2.0 * np.pi * 4.8 * t)
    ph = 2.0 * np.pi * np.cumsum(f * vib) / SR
    return (
        0.55 * np.sin(ph)
        + 0.26 * np.sin(2.0 * ph + 0.4)
        + 0.14 * np.sin(3.0 * ph + 0.9)
        + 0.06 * np.sin(4.0 * ph + 1.2)
    )


def build_soundtrack(out_path):
    left = np.zeros(N, dtype=np.float64)
    right = np.zeros(N, dtype=np.float64)

    # 1. Lush Ghibli / Joe Hisaishi Warm String Ensemble Progression (G Major / Lydian Sky)
    # Gmaj9 (0-4.5s) -> Em9 (4.2-8.5s) -> Cmaj9 (8.0-12.5s) -> Dadd9 -> Gmaj9 (12.0-17.8s)
    chords = [
        (0.0, 5.2, [98.0, 196.0, 293.66, 369.99, 440.0], 0.14),          # Gmaj9
        (4.0, 8.8, [82.41, 164.81, 246.94, 329.63, 392.0, 493.88], 0.18),# Em9
        (7.8, 12.6, [65.41, 130.81, 196.0, 293.66, 329.63, 493.88], 0.25),# Cmaj9 (swelling!)
        (11.6, 17.8, [98.0, 196.0, 293.66, 369.99, 440.0, 587.33, 739.99], 0.30), # Soaring Gmaj9 vista!
    ]
    for s, e, freqs, g in chords:
        env = smoothstep(s, s + 1.4, T) * (1.0 - smoothstep(e - 1.5, e, T))
        cl = np.zeros(N)
        cr = np.zeros(N)
        for i, f in enumerate(freqs):
            w = 1.0 / math.sqrt(len(freqs))
            if f > 550.0:
                w *= 0.55
            cl += w * string_pad(f, T, detune=-0.0024 * (1 + (i % 3) * 0.3))
            cr += w * string_pad(f, T, detune=+0.0024 * (1 + ((i + 1) % 3) * 0.3))
        left += simple_lowpass(cl, 2400.0) * env * g
        right += simple_lowpass(cr, 2400.0) * env * g

    # 2. Flowing Felt Piano Melody & Arpeggio (Joe Hisaishi nostalgic 3/4 waltz-like sky pulse)
    # Notes in G Major Pentatonic / Maj7 (G3=196, A3=220, B3=246.94, D4=293.66, E4=329.63, F#4=369.99, G4=392, A4=440, B4=493.88, D5=587.33, E5=659.25, F#5=739.99, G5=783.99)
    arp_bars = [
        # Bar 1 (0.4 - 4.4s): Gmaj9 gentle awakening
        (0.4, 196.0, -0.3), (0.9, 293.66, -0.1), (1.4, 369.99, 0.1), (1.9, 440.0, 0.25),
        (2.4, 493.88, 0.15), (2.9, 440.0, 0.0), (3.4, 369.99, -0.15), (3.9, 293.66, -0.25),
        # Bar 2 (4.4 - 8.4s): Em9 Monument Valley puzzle unlocking
        (4.4, 164.81, -0.3), (4.9, 246.94, -0.1), (5.4, 329.63, 0.15), (5.9, 392.0, 0.3),
        (6.4, 493.88, 0.2), (6.9, 587.33, 0.35), (7.4, 493.88, 0.1), (7.9, 392.0, -0.1),
        # Bar 3 (8.4 - 12.4s): Cmaj9 soaring lift-off
        (8.4, 130.81, -0.35), (8.9, 261.63, -0.15), (9.4, 329.63, 0.1), (9.9, 493.88, 0.3),
        (10.4, 587.33, 0.2), (10.9, 659.25, 0.35), (11.4, 739.99, 0.25), (11.9, 587.33, 0.0),
        # Bar 4 (12.4 - 16.5s): Gmaj9 grand floating island vista & poetic resolve
        (12.4, 196.0, -0.3), (12.9, 293.66, -0.1), (13.4, 493.88, 0.15), (13.9, 783.99, 0.35),
        (14.5, 739.99, 0.2), (15.1, 587.33, 0.0), (15.7, 493.88, -0.15), (16.3, 392.0, 0.0),
    ]
    for ts, freq, pan in arp_bars:
        amp = 0.18 + 0.07 * smoothstep(2.0, 11.0, ts) * (1.0 - 0.35 * smoothstep(14.5, 17.0, ts))
        add_felt_piano(left, right, ts, freq, dur=3.0, amp=amp, pan=pan)

    # Expressive high piano lyrical melody line
    melody = [
        (1.4, 587.33, 0.17), (2.4, 659.25, 0.18), (3.4, 739.99, 0.19),
        (5.4, 783.99, 0.21), (6.4, 739.99, 0.20), (7.4, 587.33, 0.19),
        (9.4, 659.25, 0.23), (10.2, 783.99, 0.25), (11.2, 880.0, 0.26), (12.4, 987.77, 0.27),
        (13.9, 880.0, 0.22), (15.1, 783.99, 0.18),
    ]
    for ts, freq, amp in melody:
        add_felt_piano(left, right, ts, freq, dur=3.2, amp=amp, pan=0.18)

    # 3. Monument Valley Crystalline Chimes Synced to Sanctuary Mechanical Motions!
    chimes = [
        (3.6, 1174.66, -0.35), (3.85, 1479.98, 0.35),        # Dial wheel unlocks
        (5.4, 987.77, -0.3), (5.65, 1318.51, 0.3), (5.9, 1567.98, 0.0), # Tier 2 rises & rotates
        (8.2, 1174.66, -0.25), (8.45, 1479.98, 0.25), (8.7, 1975.53, 0.0), # Spire & crown unfold
        (10.2, 1567.98, -0.4), (10.45, 1975.53, 0.4), (10.7, 2349.32, 0.0), # Cloud-sea crane reveal!
        (14.5, 1567.98, 0.0),                                 # Title card gentle shimmer
    ]
    for ts, freq, pan in chimes:
        add_celesta_chime(left, right, ts, freq, amp=0.11, pan=pan)

    # 4. Warm Evening Sky Breeze & Distant Waterfall Ambience
    rng = np.random.default_rng(2026)
    wind_l = simple_bandpass(rng.standard_normal(N), 240.0, 1350.0)
    wind_r = simple_bandpass(rng.standard_normal(N), 280.0, 1500.0)
    wind_env = (0.045 + 0.04 * np.sin(2.0 * np.pi * 0.16 * T)) * smoothstep(0.0, 1.5, T) * (1.0 - smoothstep(16.2, 17.9, T))
    left += wind_l * wind_env
    right += wind_r * wind_env

    # 5. Dreamy Concert Hall Stereo Reverb
    taps = [(0.047, 0.26), (0.098, 0.20), (0.165, 0.15), (0.255, 0.10), (0.375, 0.07)]
    wet_l = np.zeros(N)
    wet_r = np.zeros(N)
    for d_s, g in taps:
        d = int(d_s * SR)
        wet_l[d:] += right[:-d] * g
        wet_r[d:] += left[:-d] * g
    left = left + simple_lowpass(wet_l, 3600.0) * 0.78
    right = right + simple_lowpass(wet_r, 3600.0) * 0.78

    # Master envelope & normalization
    master_env = smoothstep(0.0, 0.45, T) * (1.0 - smoothstep(17.0, 17.95, T))
    left = soft_clip(left * master_env, drive=1.15)
    right = soft_clip(right * master_env, drive=1.15)

    peak = max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-6)
    left = left / peak * 0.90
    right = right / peak * 0.90

    stereo = np.empty(N * 2, dtype=np.int16)
    stereo[0::2] = np.clip(left * 32767.0, -32768, 32767).astype(np.int16)
    stereo[1::2] = np.clip(right * 32767.0, -32768, 32767).astype(np.int16)

    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())
    print(f"Generated anime soundtrack: {out_path} ({DURATION}s, {SR}Hz stereo)")


if __name__ == "__main__":
    out_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "soundtrack_anime.wav")
    build_soundtrack(out_file)
