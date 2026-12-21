# 🎬 Three.js Cinema 3D Studio (Antigravity Global Skill)

A reusable AI Agent Skill for building **Hollywood Film VFX & Stylized Anime 1080p 3D videos purely through code** — combining **Three.js**, **custom GLSL shaders**, **procedural PBR & pastel modeling**, **4-Act camera choreography**, **pure-Python procedural soundtrack synthesis**, and **deterministic Playwright/CDP + FFmpeg MP4 rendering** with mandatory visual contact-sheet self-review.

---

## Dual-Track Showcase (100% Pure Code)

### Track A — Film VFX: *Event Horizon × Mirror Dimension* (*Interstellar* × *Doctor Strange*)
![Event Horizon × Mirror Dimension Preview](./examples/event-horizon-mirror/preview_contact_sheet.jpg)
* Real-time GLSL Schwarzschild geodesic raymarched Black Hole + 16 articulated folding Brutalist gates + 570 folding monoliths/mirror shards + Hans Zimmer-style procedural organ/sub-bass score.

### Track B — Stylized Animation: *Skyward Monument* (*Ghibli / Makoto Shinkai* × *Monument Valley*)
![Skyward Monument Anime Preview](./examples/skyward-monument/preview_contact_sheet.jpg)
* Makoto Shinkai twilight sky dome + 4,500 wind-swept grass blades (Vertex Shader) + 375 painterly sunset cloud puffs + kinetic Monument Valley pastel sanctuary & waterfall + Joe Hisaishi-style felt piano/strings/celesta score.

---

## Install or Update on Another Computer (Global Skill)

### First-Time Install
**Windows (PowerShell):**
```powershell
git clone https://github.com/JeffreyHo0520/threejs-cinema-3d-studio.git "$env:USERPROFILE\.gemini\config\skills\threejs-cinema-3d-studio"
```
**macOS / Linux:**
```bash
git clone https://github.com/JeffreyHo0520/threejs-cinema-3d-studio.git ~/.gemini/config/skills/threejs-cinema-3d-studio
```

### Pull Latest Updates (if already installed)
**Windows (PowerShell):**
```powershell
git -C "$env:USERPROFILE\.gemini\config\skills\threejs-cinema-3d-studio" pull
```
**macOS / Linux:**
```bash
git -C ~/.gemini/config/skills/threejs-cinema-3d-studio pull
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
├── SKILL.md                                 # Main Antigravity Skill runbook
├── README.md                                # Overview, dual-track previews & install guide
├── scripts/
│   ├── render_video.py                      # Deterministic CDP + FFmpeg 1080p & contact-sheet renderer
│   ├── generate_audio_template.py           # Sci-fi / orchestral cinema score synthesizer
│   └── generate_audio_anime_template.py     # Ghibli / Shinkai felt-piano & celesta synthesizer
├── references/
│   ├── cinematic-archetypes.md              # 5 Film VFX + 5 Animation Industry scene blueprints & fusions
│   └── shader-and-perf-guide.md             # GLSL raymarching, anime shading, bloom/exposure & Windows fixes
└── examples/
    ├── event-horizon-mirror/                # Film VFX golden reference (Black Hole × Mirror Dimension)
    └── skyward-monument/                    # Stylized Anime golden reference (Ghibli Floating Island × Monument Valley)
```

## Example Prompts to Trigger This Skill
* **電影寫實特效向**：「用 Three.js 純寫程式做一段 18 秒電影級 3D 影片，結合星際效應黑洞與奇異博士鏡像空間，加上配樂並輸出 1080p MP4。」
* **動畫風格美術向**：「用 Three.js 純寫程式做一段 18 秒動畫級 3D 影片，結合吉卜力／新海誠夕陽浮空島與紀念碑谷粉彩機關聖殿，加上久石讓風格鋼琴配樂並輸出 1080p MP4。」
