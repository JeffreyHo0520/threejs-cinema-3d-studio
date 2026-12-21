# Shader, Lighting & Deterministic Rendering Playbook

Hard-won technical guardrails distilled from real production runs on Windows + Intel/NVIDIA WebGL + Playwright + FFmpeg.

---

## 1. GLSL Black Hole Raymarching Guardrails
* **Seamless 3D Depth Occlusion**: Render the raymarched volume on a large `SphereGeometry` with `side: THREE.BackSide`, `transparent: true`, `depthWrite: false`, `depthTest: true`, `renderOrder: 1`. Because Three.js draws all opaque 3D geometry first, foreground 3D architecture automatically occludes the Black Hole via the hardware Z-buffer.
* **Exact General Relativity Bending**:
  ```glsl
  vec3 hVec = cross(pos, vel);
  float h2 = dot(hVec, hVec);
  vec3 acc = -1.5 * RS * h2 * pos / (r * r * r * r * r + 1e-4);
  ```
* **Prevent Thin-Disk Slicing Artifacts**: Always test equatorial plane crossing (`prevPos.y * pos.y <= 0.0`) and interpolate the exact crossing point `mix(prevPos, pos, abs(prevPos.y) / (abs(prevPos.y) + abs(pos.y) + 1e-5))`.
* **Keep Event Horizon Pitch-Black**: NEVER accumulate photon-ring glow or outer corona onto rays where `hitHorizon == 1.0`. Gate `photonRing` strictly to `if (hitHorizon < 0.5)` so the shadow stays pure `rgb(0,0,0)` behind foreground equatorial plasma.
* **Early Impact-Parameter Rejection (Big GPU Win)**:
  ```glsl
  float impactApprox = length(cross(ro, rd));
  if (impactApprox > R_OUT + 6.5) discard;
  ```
  Instantly skips ~45% of outer bounding-sphere pixels, dramatically boosting FPS on integrated GPUs.

## 2. Exposure & Bloom Discipline
* High HDR values (`> 5.0`) + low bloom threshold (`< 0.65`) will wash out dark cinematic voids into white blobs.
* Use:
  * Soft-knee compression inside emissive shaders: `col = col / (1.0 + col * 0.22);`
  * Half-resolution `UnrealBloomPass` (`width * 0.5, height * 0.5`) with **`threshold: 0.85–0.90`** and **`strength: 0.30–0.40`**.
  * Custom ACES Filmic tone mapping in the final `ShaderPass` (set `renderer.toneMapping = THREE.NoToneMapping` to avoid double tone-mapping).

## 3. Sculpted Dark Architecture & Camera Sightlines
* Pure black PBR surfaces (`#080808`) disappear on screen. Give dark Brutalist concrete/titanium a slate-obsidian base (`#252c3b`), procedural Canvas `bumpMap`/`roughnessMap` panel seams, a high-contrast `PMREMGenerator` environment map, and a gentle `cameraFillLight` tracking behind the lens.
* **Camera Sightline Protection**: When placing random floating debris/monoliths in Act III–IV, enforce a minimum radial exclusion zone around the camera's orbital arc (`baseRadius >= 20+`) so no random block slices across the lens during the finale title card.

## 4. Deterministic Rendering & Windows Pitfalls
* **Windows PowerShell `npm` block**: ExecutionPolicy often blocks `npm.ps1`. Always invoke `npm.cmd` in PowerShell scripts.
* **Windows FFmpeg Pipe Deadlock (CRITICAL)**: When piping frames to `ffmpeg` via `stdin=subprocess.PIPE`, **NEVER** set `stderr=subprocess.PIPE` without asynchronously draining it. Windows pipe buffers are only 4 KB and will deadlock FFmpeg around frame 25–30. Always redirect `stderr` to a log file (`open("_ffmpeg_render.log", "wb")`).
* **Fast Frame Capture via CDP**: `page.screenshot()` runs slow layout/font stability checks on every frame. Use a Playwright CDP session (`cdp = context.new_cdp_session(page)` → `cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93})`) for 3–5× faster capture that still includes CSS letterbox bars and crisp HTML typography.
* **Smart Resolution Scaling for Integrated GPUs**: Set `renderer.setPixelRatio(0.67)` (and `composer.setPixelRatio(0.67)`) in `RENDER_MODE` while keeping the browser viewport at `1920×1080`. WebGL renders 2.25× faster with silky bloom/film grain while HTML title cards and 2.39:1 letterbox mattes stay native razor-sharp 1080p.
* **Clean Process Exit**: Use `socketserver.ThreadingTCPServer` (`daemon_threads = True`), call `httpd.server_close()`, and exit cleanly with `os._exit(0)` so daemon HTTP threads never hang Python shutdown.
* **Zero Console 404s**: Add `<link rel="icon" href="data:," />` in `index.html`.

---

## 5. Stylized Anime & Pastel Diorama Guardrails (Ghibli / Shinkai / Monument Valley)
* **Avoid "Floating Egg" Clouds**: Never scale single faceted icosahedrons vertically into tall background clouds. Instead, build **multi-puff smooth cumulus clusters** (5 overlapping `SphereGeometry` puffs with `flatShading: false`, flat wide aspect `sy ≈ 0.35–0.52 * scale`) layered neatly along and below the horizon (`y <= -10`) so the twilight sky gradient stays open and majestic.
* **Balanced Makoto Shinkai Sun Exposure**: Keep the custom sky-dome sun halo restrained (`pow(sunDot, 7.0) * 0.28 + pow(sunDot, 42.0) * 0.36`, sun disk `* 1.15`) paired with `UnrealBloomPass(threshold: 0.90, strength: 0.26)` so sunlight glows warm apricot-gold without bleaching pastel stonework or sakura trees white.
* **Luminous Colored Shadows**: Never let anime scenes fall into muddy black shadows. Combine a warm directional sun (`#ffd6a5`) with a cool-mint/lavender rim light (`#8be0dc`) and a subtle shadow lift in the final cinema shader (`+ vec3(0.015, 0.012, 0.028)`).
* **Heroic Floating-Island Framing**: During Act III–IV crane-outs, avoid climbing so high (`heightY >> islandY`) that the camera looks flatly down at the grass and hides the floating cliff underside & waterfall. Sweep down to near eye-level or slightly low-angle so the **inverted cliff cone, plunging waterfall, and cloud sea** read clearly in silhouette.
* **Wind-Swept Anime Grass**: Render 4,000–5,000 tapered triangular blades via `InstancedMesh` with a Vertex Shader bending tip vertices quadratically (`vHeight * vHeight`) along traveling sine wind waves, tinting tips warm sunlit gold (`#f2db85`).

