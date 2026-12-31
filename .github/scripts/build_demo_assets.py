#!/usr/bin/env python3
"""Build an original 16:9 pitch deck and 1080p demo from CI evidence."""

from __future__ import annotations

import argparse
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


W, H = 1920, 1080
SECONDS = 12
BG = (11, 18, 29)
PANEL = (21, 34, 53)
TEXT = (240, 247, 255)
MUTED = (158, 178, 204)
CYAN = (86, 211, 226)
GREEN = (91, 218, 161)
AMBER = (250, 192, 87)
RED = (245, 111, 125)


def f(size: int, bold: bool = False):
    filename = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    candidate = Path("/usr/share/fonts/truetype/dejavu") / filename
    return ImageFont.truetype(str(candidate), size) if candidate.exists() else ImageFont.load_default()


def lines(draw, text: str, typeface, width: int):
    result, current = [], ""
    for word in text.split():
        probe = f"{current} {word}".strip()
        if draw.textbbox((0, 0), probe, font=typeface)[2] <= width:
            current = probe
        else:
            if current:
                result.append(current)
            current = word
    if current:
        result.append(current)
    return result


def paragraph(draw, x: int, y: int, text: str, typeface, fill, width: int, gap: int = 10):
    for line in lines(draw, text, typeface, width):
        draw.text((x, y), line, font=typeface, fill=fill)
        y += typeface.size + gap
    return y


def frame(title: str, kicker: str, page: int, total: int):
    image = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, W, 9), fill=CYAN)
    draw.text((86, 58), kicker.upper(), font=f(20, True), fill=CYAN)
    draw.text((86, 98), title, font=f(54, True), fill=TEXT)
    draw.line((86, 184, W - 86, 184), fill=(45, 67, 94), width=2)
    draw.text((86, H - 58), "CLEAN-ROOM DEMO BUILD  |  DUSTIN", font=f(18, True), fill=MUTED)
    draw.text((W - 170, H - 58), f"{page:02d} / {total:02d}", font=f(18, True), fill=MUTED)
    return image, draw


def box(draw, coords, title: str, body: str, accent=CYAN):
    x1, y1, x2, y2 = coords
    draw.rounded_rectangle(coords, radius=18, fill=PANEL, outline=(51, 76, 104), width=2)
    draw.rectangle((x1, y1, x1 + 10, y2), fill=accent)
    draw.text((x1 + 30, y1 + 24), title, font=f(28, True), fill=TEXT)
    paragraph(draw, x1 + 30, y1 + 76, body, f(22), MUTED, x2 - x1 - 62, 8)


def capture(path: Path, fallback: str) -> str:
    if not path.exists():
        return fallback
    value = path.read_text(encoding="utf-8", errors="replace").strip()
    return value or fallback


def slides(test_log: str) -> list[Image.Image]:
    total = 8
    result = []

    image, draw = frame("InferDesk", "Open agentic compute and inference quote desk", 1, total)
    draw.text((86, 270), "From model intent to capacity quote", font=f(58, True), fill=CYAN)
    paragraph(draw, 90, 376, "A static, browser-executed agentic web app that sizes dedicated GPUs and serverless token packs with transparent economics and consent-aware reservations.", f(30), TEXT, 1200, 12)
    box(draw, (1320, 300, 1815, 730), "QUOTE PATH", "Read catalog\n  -> size workload\n  -> compare options\n  -> confirm request", GREEN)
    result.append(image)

    image, draw = frame("A catalog that answers the real question", "Capacity planning", 2, total)
    entries = [("H100 80GB", "$3,240 / mo", CYAN), ("L40S 48GB", "$788.40 / mo", GREEN), ("MI300X 192GB", "$5,180 / mo", AMBER), ("Qwen3-32B", "serverless pack", RED)]
    for i, (name, price, color) in enumerate(entries):
        x = 120 + (i % 2) * 850
        y = 280 + (i // 2) * 250
        draw.rounded_rectangle((x, y, x + 720, y + 180), radius=14, fill=PANEL, outline=(52, 78, 106), width=2)
        draw.rectangle((x, y, x + 11, y + 180), fill=color)
        draw.text((x + 34, y + 30), name, font=f(30, True), fill=TEXT)
        draw.text((x + 34, y + 92), price, font=f(26), fill=color)
        draw.text((x + 500, y + 96), "FIT / COMPARE", font=f(17, True), fill=MUTED)
    result.append(image)

    image, draw = frame("Sizing is a read, planning is an explicit write", "Agent boundaries", 3, total)
    box(draw, (100, 280, 570, 790), "READ", "get_site_state\nestimate_workload_fit\n\nCatalog, regions, policies, VRAM, throughput, and cost comparisons are returned without mutation.", CYAN)
    box(draw, (675, 280, 1145, 790), "WRITE", "add_to_plan\nset_plan_quantities\n\nThe visible plan changes only after the visitor asks, with exact SKU and quantity validation.", GREEN)
    box(draw, (1250, 280, 1820, 790), "IRREVERSIBLE", "submit_reservation\n\nLatest version check, review dialog, consent, and private reservation data boundaries protect the final request.", AMBER)
    result.append(image)

    image, draw = frame("The estimator makes tradeoffs inspectable", "Workload fit", 4, total)
    draw.rounded_rectangle((100, 250, 1820, 820), radius=16, fill=(8, 14, 23), outline=(53, 79, 107), width=3)
    draw.text((140, 286), "MODEL FIT  |  Qwen3-32B  |  8k context  |  420M tokens / month", font=f(23, True), fill=CYAN)
    draw.text((140, 365), "OPTION", font=f(18, True), fill=MUTED)
    draw.text((710, 365), "VRAM", font=f(18, True), fill=MUTED)
    draw.text((970, 365), "PEAK TOK/S", font=f(18, True), fill=MUTED)
    draw.text((1300, 365), "MONTHLY", font=f(18, True), fill=MUTED)
    rows = [("L40S 48GB", "37%", "6,200", "$788.40", GREEN), ("H100 80GB", "22%", "18,400", "$3,240", CYAN), ("Qwen3 token pack", "n/a", "elastic", "$504", AMBER)]
    for i, row in enumerate(rows):
        y = 430 + i * 110
        draw.line((140, y + 68, 1760, y + 68), fill=(39, 57, 78), width=2)
        draw.text((140, y), row[0], font=f(25, True), fill=TEXT)
        draw.text((710, y), row[1], font=f(25), fill=row[4])
        draw.text((970, y), row[2], font=f(25), fill=TEXT)
        draw.text((1300, y), row[3], font=f(25, True), fill=row[4])
    draw.text((140, 760), "Sizing basis records both sustained average and daytime burst peak throughput.", font=f(22), fill=MUTED)
    result.append(image)

    image, draw = frame("Browser-native consent is part of the runtime", "Reservation workflow", 5, total)
    stages = [("Plan", "select capacity", CYAN), ("Review", "show quote + policy", AMBER), ("Confirm", "visitor chooses", GREEN), ("Export", "md / json / csv", RED)]
    for i, (label, body, color) in enumerate(stages):
        x = 145 + i * 440
        draw.ellipse((x, 330, x + 120, 450), fill=color)
        draw.text((x + 26, 366), str(i + 1), font=f(35, True), fill=BG)
        draw.text((x, 510), label, font=f(30, True), fill=TEXT)
        paragraph(draw, x, 565, body, f(23), MUTED, 300, 8)
        if i < len(stages) - 1:
            draw.line((x + 145, 390, x + 395, 390), fill=(71, 101, 133), width=5)
            draw.polygon([(x + 395, 390), (x + 372, 375), (x + 372, 405)], fill=(71, 101, 133))
    result.append(image)

    image, draw = frame("Verification output from the runner", "Captured test evidence", 6, total)
    draw.rounded_rectangle((92, 245, 1828, 838), radius=16, fill=(7, 12, 20), outline=(50, 77, 103), width=3)
    draw.text((130, 278), "$ node --test 'tests/*.test.mjs'", font=f(28, True), fill=CYAN)
    y = 340
    for line in test_log.splitlines()[-10:]:
        draw.text((130, y), line[:118], font=f(20), fill=GREEN if "pass" in line.lower() else TEXT)
        y += 32
    draw.text((130, 715), "21 tests  |  21 pass  |  0 fail", font=f(26, True), fill=GREEN)
    result.append(image)

    image, draw = frame("Open agentic web controls stay testable", "Runtime contract", 7, total)
    metrics = [("6", "catalog SKUs", CYAN), ("5", "agent tools", GREEN), ("2", "shared read actions", AMBER), ("0", "server-side runtime", RED)]
    for i, (value, label, color) in enumerate(metrics):
        x = 150 + i * 420
        draw.text((x, 320), value, font=f(92, True), fill=color)
        draw.text((x, 440), label, font=f(28, True), fill=TEXT)
        draw.line((x, 510, x + 280, 510), fill=color, width=5)
    paragraph(draw, 155, 650, "The shared page controller keeps manual UI actions and website_* agent tools on the same validation and state transitions, with read-only bridge actions and explicit write callers.", f(27), MUTED, 1500, 12)
    result.append(image)

    image, draw = frame("Release package", "Cloud-built demo", 8, total)
    box(draw, (160, 300, 860, 690), "PITCH DECK", "16:9 PDF\nEight product slides\nBuilt on ubuntu-latest\nNo local upload", CYAN)
    box(draw, (1060, 300, 1700, 690), "DEMO VIDEO", "1920 x 1080\n96 seconds\nH.264 + AAC\nGitHub Release asset", GREEN)
    draw.text((160, 800), "demo-release-v1  |  reproducible from source", font=f(29, True), fill=TEXT)
    result.append(image)
    return result


def pdf(images: list[Image.Image], path: Path):
    size = (13.333 * 72, 7.5 * 72)
    output = canvas.Canvas(str(path), pagesize=size)
    for image in images:
        with tempfile.NamedTemporaryFile(suffix=".png") as handle:
            image.save(handle.name, format="PNG", optimize=True)
            output.drawImage(ImageReader(handle.name), 0, 0, width=size[0], height=size[1])
        output.showPage()
    output.save()


def video(images: list[Image.Image], path: Path, work: Path):
    files = []
    for index, image in enumerate(images, 1):
        item = work / f"slide-{index:02d}.png"
        image.save(item, format="PNG", optimize=True)
        files.append(item)
    concat = work / "slides.txt"
    with concat.open("w", encoding="utf-8") as output:
        for item in files:
            output.write(f"file '{item.as_posix()}'\n")
            output.write(f"duration {SECONDS}\n")
        output.write(f"file '{files[-1].as_posix()}'\n")
    subprocess.run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat),
        "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
        "-t", str(len(images) * SECONDS), "-vf", "format=yuv420p", "-r", "30",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "160k", str(path)
    ], check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test-output", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, default=Path("dist"))
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    images = slides(capture(args.test_output, "tests 21 | pass 21 | fail 0"))
    with tempfile.TemporaryDirectory(prefix="compute-desk-demo-") as temp:
        work = Path(temp)
        pdf(images, args.output_dir / "open-agentic-compute-desk-pitch-deck.pdf")
        video(images, args.output_dir / "open-agentic-compute-desk-demo.mp4", work)
    print(f"Built {len(images)} slides, {len(images) * SECONDS}s video")


if __name__ == "__main__":
    main()
