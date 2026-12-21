---
name: threejs-cinema-3d-studio
description: >-
  Use this skill when the user wants to create a cinematic film-grade or stylized animation-grade 3D video
  purely through code using Three.js, custom GLSL shaders (raymarching, gravitational lensing, anime sky domes,
  wind-swept grass, NPR/pastel materials), procedural 3D modeling/architecture, programmatic 4-Act camera
  choreography, procedurally synthesized soundtracks (sci-fi orchestral or Hisaishi-style anime piano/strings),
  and deterministic frame-by-frame 1080p MP4 rendering with visual contact-sheet self-review.
---

# Three.js Cinema 3D Studio

End-to-end production pipeline for turning **100% pure code** (Three.js + GLSL Shaders + Python procedural audio + Playwright/CDP + FFmpeg) into Hollywood-grade 1080p MP4 cinema shorts — with zero external 3D models, textures, or stock audio required.

## When to Use

* The user asks to build a 3D animated film, sci-fi trailer, VFX shot, or cinematic title sequence purely with Three.js / WebGL / GLSL code and export it as an MP4 video.
* The user wants to showcase or benchmark pure-code 3D modeling, procedural architecture, or raymarched shaders in film-industry scenarios.
* The user asks for combinations of **film VFX** or **animation-industry** archetypes (e.g., *Interstellar* Black Hole + *Inception/Doctor Strange* Mirror Dimension, *Ghibli/Makoto Shinkai* Floating Island + *Monument Valley* Pastel Sanctuary, *Spider-Verse* Cel-Shaded NPR, *Blade Runner* Cyberpunk Rain, *Dune* Eclipse, *Laika* Origami Pop-Up).

## Core Architecture & Assets

* **Film & Animation Archetype Catalog**: [references/cinematic-archetypes.md](./references/cinematic-archetypes.md)
* **Shader, Lighting & GPU Performance Playbook**: [references/shader-and-perf-guide.md](./references/shader-and-perf-guide.md)
* **Deterministic 1080p Renderer**: [scripts/render_video.py](./scripts/render_video.py)
* **Procedural Soundtrack Generators**:
  * Sci-Fi / Film Orchestral (`D minor` sub-bass, pipe organ, metallic impacts): [scripts/generate_audio_template.py](./scripts/generate_audio_template.py)
  * Anime / Whimsical (`G major` felt piano, warm strings, celesta chimes, sky breeze): [scripts/generate_audio_anime_template.py](./scripts/generate_audio_anime_template.py)
* **Golden Reference Scenes**:
  * **Film VFX Track (Event Horizon × Mirror Dimension)**: [examples/event-horizon-mirror/main.js](./examples/event-horizon-mirror/main.js)
  * **Stylized Anime Track (Skyward Monument — Ghibli/Shinkai × Monument Valley)**: [examples/skyward-monument/main.js](./examples/skyward-monument/main.js)

---

## Step-by-Step Workflow

### Phase 1: Concept & 4-Act Choreography Design
1. If the user has not chosen a scene yet, propose 3–5 tailored film-industry concepts from [references/cinematic-archetypes.md](./references/cinematic-archetypes.md) (or fuse 2 concepts for maximum visual drama).
2. Commit to a tight **4-Act cinematic arc** (default **18 seconds**, 24 fps = 432 frames, or 30 fps if requested):
   * **Act I (0–25%)**: Atmospheric establishing shot / tight sculptural framing.
   * **Act II (25–55%)**: Kinetic transformation (procedural folding, speed ramp, camera roll/weave).
   * **Act III (55–83%)**: Hero reveal (wide scale, telephoto FOV compression, foreground parallax framing).
   * **Act IV (83–100%)**: Finale beat, clean high-contrast title card, smooth fade-to-black.

### Phase 2: Project Scaffold & Offline Three.js Setup
1. Create a clean project folder inside the user's workspace (respecting any user-requested folder name).
2. Install `three` locally so rendering never flakes on external CDNs:
   * **Windows PowerShell**: use `npm.cmd init -y; npm.cmd install three` (avoids `npm.ps1` ExecutionPolicy blocks).
   * **macOS / Linux**: use `npm init -y && npm install three`.
3. Verify `node_modules/three/build/three.module.js` exists, and configure `<script type="importmap">` in `index.html` mapping `"three"` and `"three/addons/"`. Include `<link rel="icon" href="data:," />` to prevent 404 console errors.

### Phase 3: Build the Deterministic Three.js Scene (`index.html` + `main.js`)
Follow every rule in [references/shader-and-perf-guide.md](./references/shader-and-perf-guide.md) and the golden reference [examples/event-horizon-mirror/main.js](./examples/event-horizon-mirror/main.js):
1. **Deterministic Time Contract (Mandatory)**:
   * Detect headless render mode via `const RENDER_MODE = new URLSearchParams(window.location.search).get('render') === '1'`.
   * In `RENDER_MODE`: hide interactive HUD, lock viewport to `1920×1080`, disable `requestAnimationFrame` auto-playback, and expose:
     * `window.setTime(seconds)` — deterministically updates all geometry, shaders, lights, camera, post-processing, and HTML overlays, then calls `composer.render()`.
     * `window.getDuration()` — returns total seconds.
     * `window.isReady()` — returns `true` once initialized.
   * In normal browser mode: provide a sleek glass HUD with Play/Pause, timeline scrubber, Auto Cinema / Free Orbit camera toggle, 2.39:1 Cinemascope toggle, and built-in `MediaRecorder` WebM export.
2. **Procedural Material & Lighting Fidelity**:
   * Generate PBR `map`, `bumpMap`, and `roughnessMap` via offscreen HTML5 `<canvas>` (avoid flat untextured boxes).
   * Bake a virtual studio `PMREMGenerator` environment map matching the scene's hero light palette (e.g., fiery amber + cool steel indigo).
   * Use `InstancedMesh` for 300–1,000+ animated architectural elements and seeded Mulberry32 PRNG for 100% reproducible layouts.
3. **Post-Processing Balance**:
   * `EffectComposer` → `RenderPass` → `UnrealBloomPass` (half-res, high threshold `~0.85`, restrained strength `~0.30–0.40` so dark shadows stay crisp) → custom `CinematicFinishShader` (ACES Filmic tone mapping, subtle 9-tap horizontal anamorphic streak, radial chromatic aberration, vignette, deterministic film grain, and fade-in/out).

### Phase 4: Synthesize Synchronized Cinema Audio
1. Pick the matching procedural audio template and adapt it to your 4-Act timestamps:
   * Epic sci-fi / noir / thriller → [scripts/generate_audio_template.py](./scripts/generate_audio_template.py)
   * Stylized anime / whimsical / diorama → [scripts/generate_audio_anime_template.py](./scripts/generate_audio_anime_template.py)
2. Align musical cues (chords, rhythmic pulse, mechanical booms or crystalline chimes, Act III reveal swell, and finale fade-out) to the exact Act I–IV timestamps.
3. Run `python generate_audio.py` to output 48kHz stereo `.wav`.

### Phase 5: Mandatory Contact-Sheet Visual Self-Review Loop
**Never jump straight into rendering 400+ frames without visual verification.**
1. Copy [scripts/render_video.py](./scripts/render_video.py) into the project folder.
2. Run preview mode first:
   ```bash
   python -u render_video.py --preview
   ```
   This captures 8 evenly spaced story beats and compiles `contact_sheet_preview.jpg` (4×2 grid).
3. **Inspect `contact_sheet_preview.jpg` directly** with `read_file` and audit against this checklist:
   * Are Act I architectural textures clearly sculpted (not crushed to pure black)?
   * Are bright shaders / blooms well-exposed (pitch-black regions stay black, no whiteout blobs)?
   * Are foreground monoliths/debris clear of the camera lens sightline during Act III & IV?
   * Is typography high-contrast and readable over the final frames?
   * Are browser console errors strictly zero?
4. Fix any visual defects and re-run `--preview` until all 8 beats look cinema-ready.

### Phase 6: Deterministic 1080p MP4 Render & Final Verification
1. Launch full deterministic rendering (uses Chrome DevTools Protocol `Page.captureScreenshot` + file-backed FFmpeg `stderr` to avoid Windows pipe deadlocks):
   ```bash
   python -u render_video.py --fps 24 --duration 18 --out "<output_name>_1080p.mp4"
   ```
2. Verify the finished MP4 with `ffprobe` (confirm `1920x1080`, `h264`, `aac 48kHz stereo`, exact duration) and extract `final_video_contact_sheet.jpg` directly from the MP4 to inspect the final encoded video.
3. Remove temporary `_preview_frames` folders and deliver clickable links to the final MP4, contact sheet, and interactive `index.html`.
