# Hollywood Procedural 3D Cinema Archetypes

Pure-code Three.js + GLSL excels at **structured geometry, mathematical animation, volumetric shaders, atmospheric lighting, and choreographed camera motion** (while avoiding organic photorealistic human faces). Below are 5 proven film-industry archetypes and how to fuse them.

---

## 1. Cyberpunk Rain Noir Flythrough (*Blade Runner 2049*)
* **Visuals**: Towering procedural Brutalist/cyberpunk megastructure canyon (`InstancedMesh` skyscraper grid + emissive window matrices), thick exponential neon fog (`FogExp2`), wet reflective asphalt road, flying spinner light trails, slanted rain streaks.
* **Tech Showcase**: Instancing at scale (1,000+ buildings), `CatmullRomCurve3` drone flythrough, dual-tone teal/orange volumetric atmosphere.
* **Audio Cue**: Vangelis-style slow analog brass synth pad + steady rain hiss + distant low-pass thunder/spinner pass-bys.

## 2. Gargantua Black Hole & Relativistic Lensing (*Interstellar*)
* **Visuals**: Pitch-black Schwarzschild event horizon shadow, razor-thin golden photon ring, gravitational lensing wrapping the far side of the accretion disk over and under the sphere, Keplerian differential spinning plasma filaments, relativistic Doppler beaming, and Einstein-lensed background stars.
* **Tech Showcase**: Real-time GLSL geodesic raymarching (`acc = -1.5 * RS * h^2 * pos / r^5`) on a `BackSide` bounding sphere seamlessly depth-integrated with 3D Three.js geometry.
* **Audio Cue**: Deep D-minor sub-bass cosmic drone + cathedral pipe organ swell + gravitational clock ticking.

## 3. Mirror Dimension Folding Architecture (*Inception* / *Doctor Strange*)
* **Visuals**: Monumental Brutalist obsidian-and-mirror corridor where articulated portal gates, floating pillars, and reflective glass louvers unlock in a staggered mathematical wave, pivoting 90° orthogonally into a rotating geometric Mandala.
* **Tech Showcase**: Hierarchical pivot articulation + `InstancedMesh` staggered orthogonal folding (`easeInOutQuart`, `easeOutBack`) + continuous 360° camera barrel roll with zero "up/down" orientation.
* **Audio Cue**: Deep metallic stone-grinding resonances, rhythmic hydraulic lock impacts, rising Shepard tension sweep.

## 4. Sci-Fi Holographic Title Sequence (*TRON: Legacy* / *007* / *Iron Man* HUD)
* **Visuals**: Pitch-black studio void with glowing wireframe topography, point-cloud scans, sweeping laser scanlines (`ShaderMaterial`), floating telemetry nodes, and sleek wide-tracked title cards.
* **Tech Showcase**: Custom scanline shaders, additive glowing data filaments, macro rack-focus transitions, chromatic dispersion.
* **Audio Cue**: Minimalist pulsing arpeggiator synth, subtle digital data clicks, crisp sub-bass risers.

## 5. Alien Dune Monolith & Solar Eclipse Time-Lapse (*Dune*)
* **Visuals**: Infinite procedural Perlin/Simplex noise sand dunes with wind ripples, colossal obsidian brutalist megastructures/floating obelisks (megalophobia scale), swirling golden dust storms, and a time-lapse planetary eclipse sweeping dramatic long shadows and god-rays across the desert.
* **Tech Showcase**: Vertex-displaced procedural terrain shaders, dynamic directional sun choreography, volumetric light shafts, ultra-wide low-angle camera trucking.
* **Audio Cue**: Deep throat-singing/sub-harmonic drone, sweeping desert wind noise, colossal horn swells.

---

## Winning Hybrid Recipe: #2 + #3 (*Event Horizon × Mirror Dimension*)
* **Act I (0–4.5s)**: Push down dark Brutalist Mirror Cathedral; golden light pierces the center aperture from the distant Black Hole.
* **Act II (4.5–10.0s)**: 16 articulated gates unfold 90° outward + 360° camera barrel roll as metallic reflections turn from cool steel-blue to molten gold.
* **Act III (10.0–15.0s)**: Burst out of the final altar gate into an orbital hero sweep framing the full raymarched Gargantua Black Hole, flanked by floating Breach-zone monoliths and expanding gyroscopic Tesseract rings.
* **Act IV (15.0–18.0s)**: Slow telephoto push (`FOV 43°`) with razor-sharp wide-tracked title card centered across the pitch-black Event Horizon void, fading smoothly to black.
