# -*- coding: utf-8 -*-
"""SUP 补齐批次流水线: 22 肖像(128x128) + 2 奇观(128x160) + 卡背(196x312) + 4 图标(24x24)
白色保护: 固定范围 flood(tol=4) + 内部孔回填 + 温和 defringe(252)
水印策略: 精灵 bbox 与右下角水印盒相交才 inpaint (白底水印会被去背自然清除)
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_p1 import place_sprite

RAW = os.path.join(os.path.dirname(__file__), '_raw_sup')
BASE = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2'

PLAN = [
    # (ts, name, w, h, subdir)
    ('07-52-14', 'celeb_001', 128, 128, 'portraits'),
    ('07-52-27', 'celeb_002', 128, 128, 'portraits'),
    ('07-52-50', 'celeb_003', 128, 128, 'portraits'),
    ('07-53-08', 'celeb_004', 128, 128, 'portraits'),
    ('07-53-21', 'celeb_005', 128, 128, 'portraits'),
    ('07-53-51', 'celeb_006', 128, 128, 'portraits'),
    ('07-54-06', 'celeb_007', 128, 128, 'portraits'),
    ('07-54-23', 'celeb_008', 128, 128, 'portraits'),
    ('07-54-43', 'celeb_009', 128, 128, 'portraits'),
    ('07-54-59', 'celeb_010', 128, 128, 'portraits'),
    ('07-57-51', 'celeb_011', 128, 128, 'portraits'),
    ('07-58-07', 'celeb_012', 128, 128, 'portraits'),
    ('07-58-23', 'celeb_013', 128, 128, 'portraits'),
    ('07-58-49', 'celeb_014', 128, 128, 'portraits'),
    ('07-59-04', 'celeb_015', 128, 128, 'portraits'),
    ('07-59-17', 'celeb_016', 128, 128, 'portraits'),
    ('07-59-30', 'celeb_017', 128, 128, 'portraits'),
    ('07-59-43', 'celeb_018', 128, 128, 'portraits'),
    ('08-00-09', 'celeb_019', 128, 128, 'portraits'),
    ('08-00-21', 'celeb_020', 128, 128, 'portraits'),
    ('08-00-33', 'celeb_021', 128, 128, 'portraits'),
    ('08-00-46', 'celeb_022', 128, 128, 'portraits'),
    ('07-55-33', 'academy',      128, 160, 'buildings'),
    ('07-56-08', 'wonder_tower', 128, 160, 'buildings'),
    ('07-56-25', 'card_back',    196, 312, 'packs'),
    ('07-56-37', 'icon_rank',     24,  24, 'ui'),
    ('07-56-49', 'icon_job',      24,  24, 'ui'),
    ('07-57-25', 'icon_tea',      24,  24, 'ui'),
    ('07-57-37', 'icon_bgm',      24,  24, 'ui'),
]


def fixed_cutout(bgr, tol=4):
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


def gentle_defringe(bgr, alpha, near_white=252, passes=1):
    """只清边界上接近纯白的像素 (252+), 白发白须(通常<=250)保留"""
    a = alpha.copy()
    for _ in range(passes):
        er = cv2.erode(a, np.ones((3, 3), np.uint8))
        edge = (a == 255) & (er == 0)
        bright = bgr.min(axis=2) >= near_white
        a[edge & bright] = 0
    return a


def inpaint_box(bgr, box):
    x0, y0, x1, y1 = box
    mask = np.zeros(bgr.shape[:2], np.uint8)
    mask[y0:y1, x0:x1] = 255
    return cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)


def process(ts, name, tw, th, subdir, min_speck):
    f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
    im = Image.open(f).convert('RGB')
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    h, w = bgr.shape[:2]
    # 预切一次判断 bbox 是否伸入水印角
    pre = fixed_cutout(bgr)
    ys, xs = np.where(pre > 0)
    wm = [w - 135, h - 75, w, h]
    need_wm = len(xs) and (xs.max() >= wm[0] - 20 and ys.max() >= wm[1] - 20)
    if need_wm:
        bgr = inpaint_box(bgr, wm)
    alpha = fixed_cutout(bgr)
    alpha = refill_holes(alpha)
    alpha = gentle_defringe(bgr, alpha)
    n, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), 8)
    for i in range(1, n):
        if stats[i, 4] < min_speck:
            alpha[labels == i] = 0
    canvas = place_sprite(bgr, alpha, tw, th, 'anchor')
    out_dir = os.path.join(BASE, subdir)
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'{name}.png')
    Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out)
    cov = (canvas[:, :, 3] > 0).mean()
    return f'{name:14s} {tw}x{th} 覆盖率={cov:.0%} 水印inpaint={need_wm}'


if __name__ == '__main__':
    results = []
    for ts, name, tw, th, sub in PLAN:
        ms = 300 if sub == 'ui' else (2000 if tw > 100 else 1500)
        results.append(process(ts, name, tw, th, sub, ms))
    print('\n'.join(results))
    print('\nSUP DONE')
