"""
Studio-Grade V4 Sprite Sheet Processor (Python / Pillow reference implementation).
Performs:
  1. Grid cell slicing (e.g. 2x2, 3x3, 4x4)
  2. Exterior-connected flood-fill magenta (#FF00FF) chroma-keying + pure-magenta interior pocket cutout
  3. 2-pass magenta edge defringe & despill toward warm sepia outline (#3B2116)
  4. Small isolated dust-speckle removal
  5. Tight bounding-box crop + aspect-preserving crisp pixel-art downscale + 2px transparent padding
"""
import sys
import json
from collections import deque
from pathlib import Path
from PIL import Image


def is_magenta_bg(r: int, g: int, b: int) -> bool:
    min_rb = min(r, b)
    rb_diff = abs(r - b)
    dist_sq = (255 - r) ** 2 + g ** 2 + (255 - b) ** 2
    if dist_sq < 95 * 95:
        return True
    if min_rb >= 105 and (min_rb - g) >= 48 and rb_diff <= 68:
        return True
    return False


def is_pure_magenta(r: int, g: int, b: int) -> bool:
    return r >= 205 and b >= 205 and g <= 75 and abs(r - b) <= 45


def process_cell(cell_img: Image.Image, max_w: int, max_h: int, pad: int = 2, punch_holes: bool = True) -> Image.Image:
    rgba = cell_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    bg = [[False] * w for _ in range(h)]
    q = deque()

    # Seed from 2px outer border of cell
    for x in range(w):
        for y in (0, 1, h - 2, h - 1):
            if 0 <= y < h and not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_magenta_bg(r, g, b) or (x in (0, w - 1) or y in (0, h - 1)):
                    if is_magenta_bg(r, g, b):
                        visited[y][x] = True
                        bg[y][x] = True
                        q.append((x, y))

    for y in range(h):
        for x in (0, 1, w - 2, w - 1):
            if 0 <= x < w and not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_magenta_bg(r, g, b):
                    visited[y][x] = True
                    bg[y][x] = True
                    q.append((x, y))

    if punch_holes:
        for y in range(2, h - 2):
            for x in range(2, w - 2):
                if not visited[y][x]:
                    r, g, b, _ = px[x, y]
                    if is_pure_magenta(r, g, b):
                        visited[y][x] = True
                        bg[y][x] = True
                        q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_bg(r, g, b):
                    visited[ny][nx] = True
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Apply alpha=0 to bg
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # 2-pass defringe & despill on pixels adjacent to bg
    for _ in range(2):
        to_clear = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                adj_bg = False
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj_bg = True
                        break
                if adj_bg:
                    min_rb = min(r, b)
                    rb_diff = abs(r - b)
                    if (min_rb - g) >= 34 and rb_diff <= 80:
                        to_clear.append((x, y))
                    elif (min_rb - g) >= 14 and rb_diff <= 85:
                        # Despill toward warm sepia outline (#3B2116)
                        px[x, y] = (min(r, max(59, g + 26)), max(g, 33), min(b, max(22, g + 10)), 255)
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    # Tight bbox
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    inner_w = max(1, max_w - pad * 2)
    inner_h = max(1, max_h - pad * 2)
    scale = min(inner_w / cw, inner_h / ch)
    tw = max(1, round(cw * scale))
    th = max(1, round(ch * scale))
    resized = cropped.resize((tw, th), Image.Resampling.LANCZOS)

    # Crisp pixel-art alpha threshold
    rpx = resized.load()
    for y in range(th):
        for x in range(tw):
            r, g, b, a = rpx[x, y]
            if a < 115:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                min_rb = min(r, b)
                if (min_rb - g) >= 24 and abs(r - b) <= 70:
                    rpx[x, y] = (min(r, g + 24), g, min(b, g + 10), 255)
                else:
                    rpx[x, y] = (r, g, b, 255)

    out = Image.new("RGBA", (tw + pad * 2, th + pad * 2), (0, 0, 0, 0))
    out.paste(resized, (pad, pad))
    return out


def main():
    if len(sys.argv) < 2:
        print("Usage: python process_v4.py <jobs.json>")
        sys.exit(1)
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for job in jobs:
        img = Image.open(job["input"]).convert("RGBA")
        cols, rows = job["cols"], job["rows"]
        cw, ch = img.width // cols, img.height // rows
        out_dir = Path(job["outputDir"])
        out_dir.mkdir(parents=True, exist_ok=True)
        for item in job["items"]:
            c, r = item["col"], item["row"]
            cell = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            res = process_cell(cell, item["maxW"], item["maxH"], item.get("pad", 2), item.get("punchHoles", True))
            out_path = out_dir / item["file"]
            res.save(out_path)
            print(f"Saved {out_path} ({res.width}x{res.height})")


if __name__ == "__main__":
    main()
