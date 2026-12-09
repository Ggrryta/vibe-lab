# -*- coding: utf-8 -*-
"""P2 流水线: 4 卡包(160x220) + 9 图标(24x24)
去背: 固定范围 flood(tol=4) + 内部孔回填 (防白米饭/奶油包装纸被误抠)
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_p1 import place_sprite

RAW = os.path.join(os.path.dirname(__file__), '_raw_p2')
OUT_P = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/packs'
OUT_U = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/ui'

PACKS = [
    ('07-06-12', 'pack_market'),
    ('07-06-35', 'pack_headhunt'),
    ('07-06-54', 'pack_crossover'),
    ('07-07-17', 'pack_legend'),
]
ICONS = [
    ('07-11-56', 'icon_gold'),
    ('07-07-56', 'icon_food'),
    ('07-08-08', 'icon_rep'),
    ('07-08-21', 'icon_pop'),
    ('07-08-33', 'icon_combo'),
    ('07-11-42', 'icon_gacha'),
    ('07-09-22', 'icon_build'),
    ('07-09-33', 'icon_codex'),
    ('07-09-45', 'icon_trophy'),
]
WM_BOX = {  # 右下角水印盒 (仅水印图)
    'pack_headhunt':  [890, 1460, 1024, 1536],
    'pack_crossover': [890, 1460, 1024, 1536],
    'pack_legend':    [890, 1460, 1024, 1536],
}


def inpaint_box(bgr, box):
    x0, y0, x1, y1 = box
    mask = np.zeros(bgr.shape[:2], np.uint8)
    mask[y0:y1, x0:x1] = 255
    return cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)


def fixed_cutout(bgr, tol=4):
    """固定范围 flood: 只吃与种子色差<=tol 的像素, 渐变坡第一格卡死"""
    h, w = bgr.shape[:2]
    flood = np.zeros((h + 2, w + 2), np.uint8)
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1),
             (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
    for sx, sy in seeds:
        if flood[sy + 1, sx + 1]:
            continue
        cv2.floodFill(bgr.copy(), flood, (sx, sy), (0, 0, 0),
                      loDiff=(tol,) * 3, upDiff=(tol,) * 3,
                      flags=cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8))
    bg = flood[1:-1, 1:-1] == 255
    return np.where(bg, 0, 255).astype(np.uint8)


def refill_holes(alpha):
    inv = (alpha == 0).astype(np.uint8)
    n, labels = cv2.connectedComponents(inv, 8)
    bl = set(np.unique(np.concatenate(
        [labels[0], labels[-1], labels[:, 0], labels[:, -1]])))
    bl.discard(0)
    out = alpha.copy()
    for i in range(1, n):
        if i not in bl:
            out[labels == i] = 255
    return out


def gentle_defringe(bgr, alpha, near_white=250, passes=1):
    a = alpha.copy()
    for _ in range(passes):
        er = cv2.erode(a, np.ones((3, 3), np.uint8))
        edge = (a == 255) & (er == 0)
        bright = bgr.min(axis=2) >= near_white
        a[edge & bright] = 0
    return a


def process(ts, name, tw, th, out_dir, min_speck):
    f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
    im = Image.open(f).convert('RGB')
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    if name in WM_BOX:
        bgr = inpaint_box(bgr, WM_BOX[name])
    alpha = fixed_cutout(bgr, tol=4)
    alpha = refill_holes(alpha)
    alpha = gentle_defringe(bgr, alpha)
    n, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), 8)
    for i in range(1, n):
        if stats[i, 4] < min_speck:
            alpha[labels == i] = 0
    canvas = place_sprite(bgr, alpha, tw, th, 'anchor')
    out = os.path.join(out_dir, f'{name}.png')
    Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out)
    cov = (canvas[:, :, 3] > 0).mean()
    print(f'{name:16s} {tw}x{th} 覆盖率={cov:.0%}')


if __name__ == '__main__':
    os.makedirs(OUT_P, exist_ok=True)
    os.makedirs(OUT_U, exist_ok=True)
    for ts, name in PACKS:
        process(ts, name, 160, 220, OUT_P, min_speck=2000)
    for ts, name in ICONS:
        process(ts, name, 24, 24, OUT_U, min_speck=300)
    print('\nP2 DONE')
