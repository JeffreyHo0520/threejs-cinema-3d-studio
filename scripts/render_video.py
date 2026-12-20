import argparse
import base64
import functools
import http.server
import os
import socketserver
import subprocess
import threading
import time
from playwright.sync_api import sync_playwright


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_server(directory):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = ThreadedServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def launch_browser(p):
    args = [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--enable-unsafe-swiftshader",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
    ]
    try:
        return p.chromium.launch(headless=True, channel="chrome", args=args)
    except Exception as e:
        print(f"[warn] channel='chrome' failed ({e}), falling back to bundled chromium...", flush=True)
        return p.chromium.launch(headless=True, args=args)


def run_preview(page, context, project_dir, duration):
    # 8 evenly distributed story beats (avoiding pure black 0s and end fade)
    beats = [round(duration * frac, 2) for frac in [0.07, 0.21, 0.34, 0.48, 0.59, 0.70, 0.82, 0.91]]
    tmp_dir = os.path.join(project_dir, "_preview_frames")
    os.makedirs(tmp_dir, exist_ok=True)
    frame_paths = []
    cdp = context.new_cdp_session(page)

    for idx, t in enumerate(beats):
        page.evaluate("t => window.setTime(t)", t)
        shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 94})
        fp = os.path.join(tmp_dir, f"beat_{idx:02d}_{t:05.2f}s.jpg")
        with open(fp, "wb") as f:
            f.write(base64.b64decode(shot["data"]))
        frame_paths.append((t, fp))
        print(f"Captured preview beat {idx + 1}/{len(beats)} at t={t:.2f}s", flush=True)

    sheet_path = os.path.join(project_dir, "contact_sheet_preview.jpg")
    inputs = []
    filters = []
    for i, (t, fp) in enumerate(frame_paths):
        inputs.extend(["-i", fp])
        filters.append(
            f"[{i}:v]scale=640:360,drawtext=text='t={t:.2f}s':fontcolor=white:fontsize=22:"
            f"box=1:boxcolor=black@0.65:boxborderw=6:x=14:y=14[v{i}]"
        )
    stack = "".join(f"[v{i}]" for i in range(len(frame_paths)))
    layout = "0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0"
    fc = ";".join(filters) + f";{stack}xstack=inputs=8:layout={layout}[out]"

    cmd = ["ffmpeg", "-y", *inputs, "-filter_complex", fc, "-map", "[out]", "-frames:v", "1", "-update", "1", "-q:v", "2", sheet_path]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        filters_simple = [f"[{i}:v]scale=640:360[v{i}]" for i in range(len(frame_paths))]
        fc2 = ";".join(filters_simple) + f";{stack}xstack=inputs=8:layout={layout}[out]"
        cmd2 = ["ffmpeg", "-y", *inputs, "-filter_complex", fc2, "-map", "[out]", "-frames:v", "1", "-update", "1", "-q:v", "2", sheet_path]
        subprocess.run(cmd2, check=True)
    print(f"Saved contact sheet: {sheet_path}", flush=True)


def run_full_render(page, context, project_dir, out_mp4, fps, duration, audio_path):
    total_frames = int(round(duration * fps))
    has_audio = bool(audio_path) and os.path.exists(audio_path)

    ffmpeg_cmd = [
        "ffmpeg", "-y",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-framerate", str(fps),
        "-i", "pipe:0",
    ]
    if has_audio:
        ffmpeg_cmd.extend(["-i", audio_path])

    ffmpeg_cmd.extend([
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "16",
        "-pix_fmt", "yuv420p",
    ])
    if has_audio:
        ffmpeg_cmd.extend(["-c:a", "aac", "-b:a", "256k", "-shortest"])

    ffmpeg_cmd.extend(["-movflags", "+faststart", out_mp4])

    # File-backed stderr prevents Windows 4KB pipe buffer deadlock!
    ffmpeg_log_path = os.path.join(project_dir, "_ffmpeg_render.log")
    ffmpeg_log = open(ffmpeg_log_path, "wb")
    proc = subprocess.Popen(
        ffmpeg_cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=ffmpeg_log,
    )

    cdp = context.new_cdp_session(page)
    t0 = time.time()
    for frame in range(total_frames):
        t = frame / fps
        page.evaluate("t => window.setTime(t)", t)
        shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93})
        proc.stdin.write(base64.b64decode(shot["data"]))

        if (frame + 1) % fps == 0 or frame == total_frames - 1:
            elapsed = time.time() - t0
            fps_eff = (frame + 1) / max(elapsed, 1e-3)
            eta = (total_frames - frame - 1) / max(fps_eff, 1e-3)
            print(
                f"Frame {frame + 1:4d}/{total_frames} (t={t:5.2f}s) | "
                f"{fps_eff:.2f} fps | ETA {eta:.1f}s",
                flush=True,
            )

    proc.stdin.close()
    ret = proc.wait()
    ffmpeg_log.close()
    if ret != 0:
        with open(ffmpeg_log_path, "r", encoding="utf-8", errors="ignore") as f:
            print("FFmpeg error:\n", f.read(), flush=True)
        os._exit(ret)
    try:
        os.remove(ffmpeg_log_path)
    except OSError:
        pass
    print(f"Render complete: {out_mp4} ({os.path.getsize(out_mp4) / (1024 * 1024):.2f} MB)", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Deterministic Three.js Cinema 1080p Renderer")
    parser.add_argument("--project-dir", default=os.getcwd(), help="Directory containing index.html")
    parser.add_argument("--entry", default="index.html", help="HTML entry file")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--duration", type=float, default=None, help="Override window.getDuration()")
    parser.add_argument("--audio", default=None, help="Optional WAV/MP3 path (defaults to <project-dir>/soundtrack.wav)")
    parser.add_argument("--out", default=None, help="Output MP4 path")
    parser.add_argument("--preview", action="store_true", help="Render 8-beat contact sheet only")
    args = parser.parse_args()

    project_dir = os.path.abspath(args.project_dir)
    audio_path = args.audio or os.path.join(project_dir, "soundtrack.wav")
    out_mp4 = args.out or os.path.join(project_dir, "cinema_output_1080p.mp4")

    httpd, port = start_server(project_dir)
    url = f"http://127.0.0.1:{port}/{args.entry}?render=1"
    errors = []

    try:
        with sync_playwright() as p:
            browser = launch_browser(p)
            context = browser.new_context(
                viewport={"width": args.width, "height": args.height},
                device_scale_factor=1,
            )
            page = context.new_page()

            def on_page_err(err):
                msg = f"PAGEERROR: {err}"
                errors.append(msg)
                print(msg, flush=True)

            def on_console(m):
                if m.type == "error":
                    msg = f"CONSOLE error: {m.text}"
                    errors.append(msg)
                    print(msg, flush=True)

            page.on("pageerror", on_page_err)
            page.on("console", on_console)

            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_function("() => window.isReady && window.isReady()", timeout=45000)

            gl_info = page.evaluate("""() => {
                const c = document.querySelector('canvas');
                const gl = c.getContext('webgl2') || c.getContext('webgl');
                if (!gl) return 'NO_WEBGL';
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            }""")
            print(f"WebGL Renderer: {gl_info}", flush=True)

            duration = args.duration or float(page.evaluate("() => window.getDuration ? window.getDuration() : 18.0"))

            if args.preview:
                run_preview(page, context, project_dir, duration)
            else:
                run_full_render(page, context, project_dir, out_mp4, args.fps, duration, audio_path)

            browser.close()
    finally:
        httpd.server_close()

    if errors:
        print("\n--- BROWSER ERRORS ---", flush=True)
        for e in errors:
            print(e, flush=True)
        os._exit(1)
    os._exit(0)


if __name__ == "__main__":
    main()
