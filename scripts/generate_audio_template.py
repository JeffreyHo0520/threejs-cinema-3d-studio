import math
import wave
import struct
import os
import numpy as np

SR = 48000
DURATION = 18.0
N = int(SR * DURATION)
T = np.linspace(0.0, DURATION, N, endpoint=False)


def soft_clip(x, drive=1.5):
    return np.tanh(x * drive) / np.tanh(drive)


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def simple_lowpass(sig, cutoff_hz, sr=SR):
    """Fast 1-pole vectorized IIR-like smoothing via FFT brickwall/butterworth rolloff."""
    freqs = np.fft.rfftfreq(len(sig), d=1.0 / sr)
    spec = np.fft.rfft(sig)
    # 2nd-order smooth Butterworth magnitude response
    H = 1.0 / np.sqrt(1.0 + (freqs / max(cutoff_hz, 1.0)) ** 4)
    return np.fft.irfft(spec * H, n=len(sig))


def simple_bandpass(sig, low_hz, high_hz, sr=SR):
    freqs = np.fft.rfftfreq(len(sig), d=1.0 / sr)
    spec = np.fft.rfft(sig)
    hp = 1.0 / np.sqrt(1.0 + (low_hz / np.maximum(freqs, 1e-3)) ** 4)
    lp = 1.0 / np.sqrt(1.0 + (freqs / max(high_hz, 1.0)) ** 4)
    return np.fft.irfft(spec * hp * lp, n=len(sig))


def organ_voice(freq, t, detune=0.0):
    """Rich cathedral pipe-organ additive waveform (Interstellar vibe)."""
    f = freq * (1.0 + detune)
    phase = 2.0 * np.pi * f * t
    # Fundamental + octave + fifth + 2nd octave + gentle upper reeds
    sig = (
        0.48 * np.sin(phase)
        + 0.28 * np.sin(2.0 * phase + 0.3)
        + 0.16 * np.sin(3.0 * phase + 0.7)
        + 0.12 * np.sin(4.0 * phase + 1.1)
        + 0.06 * np.sin(6.0 * phase + 0.4)
        + 0.03 * np.sin(8.0 * phase)
    )
    return sig


def add_metallic_boom(buf_l, buf_r, start_s, amp=0.5, pan=0.0, pitch_scale=1.0):
    """Inception-style deep architectural fold impact + metallic resonance."""
    idx0 = int(start_s * SR)
    dur = 2.6
    length = min(int(dur * SR), N - idx0)
    if length <= 0:
        return
    lt = np.linspace(0.0, length / SR, length, endpoint=False)
    # Pitch-dropping sub punch
    f_sub = (85.0 * np.exp(-lt * 5.5) + 34.0) * pitch_scale
    phase_sub = 2.0 * np.pi * np.cumsum(f_sub) / SR
    sub = np.sin(phase_sub) * np.exp(-lt * 2.2)

    # Metallic architectural overtones (inharmonic ratios)
    metal = (
        0.35 * np.sin(2.0 * np.pi * 147.0 * pitch_scale * lt) * np.exp(-lt * 3.0)
        + 0.25 * np.sin(2.0 * np.pi * 233.5 * pitch_scale * lt) * np.exp(-lt * 4.5)
        + 0.18 * np.sin(2.0 * np.pi * 415.0 * pitch_scale * lt) * np.exp(-lt * 6.5)
        + 0.12 * np.sin(2.0 * np.pi * 689.0 * pitch_scale * lt) * np.exp(-lt * 9.0)
    )
    # Short transient noise burst (stone/hydraulic click)
    rng = np.random.default_rng(int(start_s * 1000))
    noise = rng.standard_normal(length) * np.exp(-lt * 28.0) * 0.45
    impact = soft_clip((sub * 1.15 + metal * 0.65 + noise), drive=1.8) * amp

    # Panning (-1 left to +1 right)
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[idx0 : idx0 + length] += impact * gl
    buf_r[idx0 : idx0 + length] += impact * gr


def add_clock_tick(buf_l, buf_r, start_s, amp=0.14, pan=0.0, bright=1.0):
    """Crisp Interstellar gravitational clock tick."""
    idx0 = int(start_s * SR)
    dur = 0.22
    length = min(int(dur * SR), N - idx0)
    if length <= 0:
        return
    lt = np.linspace(0.0, length / SR, length, endpoint=False)
    tick = (
        0.55 * np.sin(2.0 * np.pi * (1480.0 * bright) * lt) * np.exp(-lt * 65.0)
        + 0.35 * np.sin(2.0 * np.pi * (2960.0 * bright) * lt) * np.exp(-lt * 95.0)
        + 0.25 * np.sin(2.0 * np.pi * (587.0) * lt) * np.exp(-lt * 40.0)
    ) * amp
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[idx0 : idx0 + length] += tick * gl
    buf_r[idx0 : idx0 + length] += tick * gr


def add_braaam(buf_l, buf_r, start_s, dur=4.5, amp=0.65):
    """Massive Hans Zimmer brass/sub horizon reveal swell."""
    idx0 = int(start_s * SR)
    length = min(int(dur * SR), N - idx0)
    if length <= 0:
        return
    lt = np.linspace(0.0, length / SR, length, endpoint=False)
    env = smoothstep(0.0, 0.28, lt) * np.exp(-np.maximum(lt - 0.6, 0.0) * 0.55)
    # Detuned sawtooth-like low brass stack on D1 (36.71 Hz) & D2 (73.42 Hz)
    sig_l = np.zeros(length)
    sig_r = np.zeros(length)
    for base_f in [36.71, 73.42, 110.0, 146.83]:
        for k in range(1, 9):
            w = 1.0 / (k ** 0.85)
            sig_l += w * np.sin(2.0 * np.pi * base_f * k * 0.997 * lt)
            sig_r += w * np.sin(2.0 * np.pi * base_f * k * 1.003 * lt)
    sig_l = simple_lowpass(soft_clip(sig_l * 0.16, drive=2.2), 620.0) * env * amp
    sig_r = simple_lowpass(soft_clip(sig_r * 0.16, drive=2.2), 620.0) * env * amp
    buf_l[idx0 : idx0 + length] += sig_l
    buf_r[idx0 : idx0 + length] += sig_r


def build_soundtrack(out_path):
    left = np.zeros(N, dtype=np.float64)
    right = np.zeros(N, dtype=np.float64)

    # 1. Continuous Deep Cosmic Sub-Drone (D1 + A1 + slow breathing LFO)
    lfo = 0.5 + 0.5 * np.sin(2.0 * np.pi * 0.14 * T)
    drone_env = smoothstep(0.0, 1.8, T) * (1.0 - smoothstep(16.2, 17.9, T))
    drone_l = (
        0.34 * np.sin(2.0 * np.pi * 36.71 * T)
        + 0.18 * np.sin(2.0 * np.pi * 73.42 * T + 0.3 * np.sin(0.5 * T))
        + 0.11 * np.sin(2.0 * np.pi * 110.0 * T)
    ) * (0.75 + 0.25 * lfo) * drone_env
    drone_r = (
        0.34 * np.sin(2.0 * np.pi * 36.85 * T + 0.4)
        + 0.18 * np.sin(2.0 * np.pi * 73.20 * T + 0.3 * np.cos(0.5 * T))
        + 0.11 * np.sin(2.0 * np.pi * 110.25 * T)
    ) * (0.75 + 0.25 * (1.0 - lfo)) * drone_env
    left += drone_l
    right += drone_r

    # 2. Cathedral Organ & Ethereal Strings Progression (D Minor Epic Arc)
    # Act I (0-4.5s): Dm mysterious | Act II (4.5-10s): Bb -> C -> A tension | Act III (10-16.5s): Huge D minor cathedral glory
    chords = [
        # (start, end, [freqs], gain)
        (0.0, 5.2, [73.42, 146.83, 220.0, 349.23], 0.20),          # Dm
        (4.2, 7.6, [58.27, 116.54, 174.61, 293.66, 440.0], 0.26),  # Bbmaj7
        (6.8, 10.3, [65.41, 130.81, 196.0, 293.66, 392.0], 0.32),  # Csus2 -> tension
        (9.8, 17.6, [73.42, 146.83, 220.0, 293.66, 349.23, 440.0, 587.33, 880.0], 0.42),  # Towering Dm9
    ]
    for s, e, freqs, g in chords:
        env = smoothstep(s, s + 1.1, T) * (1.0 - smoothstep(e - 1.3, e, T))
        cl = np.zeros(N)
        cr = np.zeros(N)
        for i, f in enumerate(freqs):
            w = 1.0 / math.sqrt(len(freqs))
            # Slightly higher shimmer on upper notes
            if f >= 500.0:
                w *= 0.45
            cl += w * organ_voice(f, T, detune=-0.0022 * (1 + (i % 3) * 0.4))
            cr += w * organ_voice(f, T, detune=+0.0022 * (1 + ((i + 1) % 3) * 0.4))
        left += cl * env * g
        right += cr * env * g

    # 3. Interstellar Pulsing Arpeggio (0.8s -> 15.5s, 16th-note pulse building intensity)
    arp_notes = [293.66, 440.0, 587.33, 440.0, 349.23, 440.0, 523.25, 440.0]  # D4 A4 D5 A4 F4 A4 C5 A4
    step = 0.25  # 4 notes/sec
    t_cur = 1.0
    step_idx = 0
    while t_cur < 15.6:
        idx0 = int(t_cur * SR)
        dur = 0.42
        length = min(int(dur * SR), N - idx0)
        if length > 0:
            lt = np.linspace(0.0, length / SR, length, endpoint=False)
            freq = arp_notes[step_idx % len(arp_notes)]
            # Intensity ramps up through Act II & peaks in Act III
            intensity = 0.045 + 0.095 * smoothstep(2.0, 10.5, t_cur) * (1.0 - 0.5 * smoothstep(13.5, 15.8, t_cur))
            note = (
                0.65 * np.sin(2.0 * np.pi * freq * lt)
                + 0.25 * np.sin(2.0 * np.pi * freq * 2.0 * lt)
                + 0.10 * np.sin(2.0 * np.pi * freq * 3.0 * lt)
            ) * smoothstep(0.0, 0.015, lt) * np.exp(-lt * 6.5) * intensity
            pan = 0.45 * math.sin(step_idx * 0.85)
            left[idx0 : idx0 + length] += note * math.sqrt(0.5 * (1.0 - pan))
            right[idx0 : idx0 + length] += note * math.sqrt(0.5 * (1.0 + pan))
        t_cur += step
        step_idx += 1

    # 4. Gravitational Clock Ticks (Act I & II: 0.5s -> 9.8s)
    for k in range(19):
        ts = 0.5 + k * 0.5
        if ts < 9.8:
            amp = 0.07 + 0.08 * smoothstep(0.5, 9.0, ts)
            pan = -0.35 if k % 2 == 0 else 0.35
            add_clock_tick(left, right, ts, amp=amp, pan=pan, bright=1.0 if k % 2 == 0 else 1.18)

    # 5. Synchronized Mirror Dimension Architectural Fold Booms
    fold_events = [
        (1.8, 0.32, -0.3, 0.95),
        (4.5, 0.50, 0.25, 0.88),
        (5.75, 0.46, -0.4, 1.05),
        (7.0, 0.52, 0.35, 0.92),
        (8.25, 0.56, -0.25, 1.12),
        (9.2, 0.48, 0.15, 1.20),
    ]
    for ts, amp, pan, pitch in fold_events:
        add_metallic_boom(left, right, ts, amp=amp, pan=pan, pitch_scale=pitch)

    # 6. Rising Tension Riser (7.0s -> 10.0s) into the Event Horizon Reveal
    riser_env = smoothstep(7.0, 9.95, T) * (1.0 - smoothstep(9.95, 10.15, T))
    riser_freq = 90.0 * np.exp(2.3 * np.clip((T - 7.0) / 3.0, 0.0, 1.0))
    riser_phase = 2.0 * np.pi * np.cumsum(riser_freq) / SR
    riser = (0.5 * np.sin(riser_phase) + 0.3 * np.sin(2.0 * riser_phase)) * riser_env * 0.24
    left += riser
    right += riser

    # 7. Event Horizon Reveal Impact (10.0s!)
    add_metallic_boom(left, right, 10.0, amp=0.72, pan=0.0, pitch_scale=0.72)
    add_braaam(left, right, 10.0, dur=5.8, amp=0.58)

    # 8. Swirling Relativistic Plasma Wind / Space Ambience
    rng = np.random.default_rng(42)
    wn_l = simple_bandpass(rng.standard_normal(N), 180.0, 1400.0)
    wn_r = simple_bandpass(rng.standard_normal(N), 210.0, 1550.0)
    wind_env = (0.04 + 0.14 * smoothstep(8.5, 11.2, T)) * (1.0 - smoothstep(16.0, 17.9, T))
    pan_lfo = 0.5 + 0.5 * np.sin(2.0 * np.pi * 0.22 * T)
    left += wn_l * wind_env * (0.6 + 0.4 * pan_lfo)
    right += wn_r * wind_env * (0.6 + 0.4 * (1.0 - pan_lfo))

    # 9. Simple Stereo Hall Reverb (multi-tap feedback-free impulse smear for lush space)
    taps = [(0.041, 0.24), (0.089, 0.19), (0.147, 0.14), (0.231, 0.10), (0.343, 0.07)]
    wet_l = np.zeros(N)
    wet_r = np.zeros(N)
    for d_sec, gain in taps:
        d = int(d_sec * SR)
        wet_l[d:] += right[:-d] * gain
        wet_r[d:] += left[:-d] * gain
    left = left + simple_lowpass(wet_l, 3200.0) * 0.72
    right = right + simple_lowpass(wet_r, 3200.0) * 0.72

    # Master fade-in / fade-out & soft limiting
    master_env = smoothstep(0.0, 0.35, T) * (1.0 - smoothstep(17.1, 17.95, T))
    left = soft_clip(left * master_env, drive=1.25)
    right = soft_clip(right * master_env, drive=1.25)

    peak = max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-6)
    target = 0.92
    left = left / peak * target
    right = right / peak * target

    # Interleave 16-bit PCM
    stereo = np.empty(N * 2, dtype=np.int16)
    stereo[0::2] = np.clip(left * 32767.0, -32768, 32767).astype(np.int16)
    stereo[1::2] = np.clip(right * 32767.0, -32768, 32767).astype(np.int16)

    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())
    print(f"Generated cinema soundtrack: {out_path} ({DURATION}s, {SR}Hz stereo)")


if __name__ == "__main__":
    out_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "soundtrack.wav")
    build_soundtrack(out_file)
