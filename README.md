# 🎬 Three.js Cinema 3D Studio (Antigravity Global Skill)

![Event Horizon × Mirror Dimension Preview](./examples/event-horizon-mirror/preview_contact_sheet.jpg)

A reusable AI Agent Skill for building **Hollywood-grade 1080p 3D cinema videos purely through code** — combining **Three.js**, **custom GLSL raymarching/shaders**, **procedural PBR modeling**, **4-Act camera choreography**, **pure-Python procedural cinema soundtrack synthesis**, and **deterministic Playwright/CDP + FFmpeg MP4 rendering** with mandatory visual contact-sheet self-review.

## What This Skill Produces
* **Interactive Real-Time 3D Cinema App (`index.html` + `main.js`)** with Play/Pause, timeline scrubbing, Auto Cinema vs. Free Orbit camera, 2.39:1 Cinemascope toggle, and browser WebM recorder.
* **Custom GLSL Shaders & Procedural Worlds** (e.g., Schwarzschild geodesic Black Hole raymarching, folding *Inception/Doctor Strange* Mirror Dimension architecture, Cyberpunk rain canyons, *Dune* eclipse monoliths).
* **Synchronized Procedural Stereo Soundtrack (`soundtrack.wav`)** generated 100% in Python + NumPy (deep sub-bass drones, cathedral organ swells, metallic architectural impacts, horizon reveal drops).
* **Frame-Accurate 1080p Cinema MP4** rendered deterministically via headless Chrome WebGL (CDP) + FFmpeg (`libx264 CRF 16` + `AAC 256k`), verified via an 8-beat visual contact sheet.

---

## Install on Another Computer (Global Skill)

### Windows (PowerShell)
```powershell
git clone https://github.com/JeffreyHo0520/threejs-cinema-3d-studio.git "$env:USERPROFILE\.gemini\config\skills\threejs-cinema-3d-studio"
```

### macOS / Linux
```bash
git clone https://github.com/JeffreyHo0520/threejs-cinema-3d-studio.git ~/.gemini/config/skills/threejs-cinema-3d-studio
```

### Prerequisites on the Target Machine
* **Node.js** (for installing `three` locally)
* **Python 3.10+** with `playwright` and `numpy` (`pip install playwright numpy`)
* **Google Chrome** (or Playwright Chromium via `playwright install chromium`)
* **FFmpeg** available on `PATH`

---

## Directory Layout
```text
threejs-cinema-3d-studio/
├── SKILL.md                             # Main Antigravity Skill runbook
├── README.md                            # Installation & overview
├── scripts/
│   ├── render_video.py                  # Deterministic CDP + FFmpeg 1080p & contact-sheet renderer
│   └── generate_audio_template.py       # Pure-Python procedural cinema score synthesizer
├── references/
│   ├── cinematic-archetypes.md          # 5 Hollywood procedural 3D scene blueprints & fusion recipes
│   └── shader-and-perf-guide.md         # GLSL raymarching, bloom/exposure tuning & Windows/GPU fixes
└── examples/
    └── event-horizon-mirror/            # Golden reference: Interstellar Black Hole × Mirror Dimension
        ├── index.html
        ├── main.js
        └── package.json
```

## Example Prompt to Trigger This Skill
> 「用 Three.js 純寫程式做一段 18 秒的電影級 3D 影片，結合星際效應黑洞與奇異博士鏡像空間，加上配樂並輸出成 1080p MP4。」
