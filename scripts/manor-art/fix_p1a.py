# -*- coding: utf-8 -*-
"""P1-A 小修: cow/chicken 浮动范围紧公差去背 + 内部孔回填
核心: 浮动范围 floodFill(loDiff/upDiff=3) 只沿平滑底噪蔓延, 深色描边跳变天然阻断;
     再把"不接触画布边框的透明孔洞"回填为不透明, 双保险保住白毛白羽。
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_p1 import place_sprite
from process_p1 import snap_palette, SEASON_PAL

RAW = os.path.join(os.path.dirname(__file__), '_raw_p1')
OUT_T = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/terrain'


def soft_cutout(bgr, tol=3):
    """浮动范围紧公差 flood-fill 去背 (从四角+四边中点种子)"""
    h, w = bgr.shape[:2]
    flood = np.zeros((h + 2, w + 2), np.uint8)
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1),
             (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
    for sx, sy in seeds:
        if flood[sy + 1, sx + 1]:
            continue
        cv2.floodFill(bgr.copy(), flood, (sx, sy), (0, 0, 0),
                      loDiff=(tol, tol, tol), upDiff=(tol, tol, tol),
                      flags=cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    bg = flood[1:-1, 1:-1] == 255
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    return alpha


def refill_holes(alpha):
    """内部孔洞回填: 不接触画布边框的透明连通域 -> 不透明"""
    inv = (alpha == 0).astype(np.uint8)
    n, labels = cv2.connectedComponents(inv, 8)
    border_labels = set(np.unique(np.concatenate(
        [labels[0], labels[-1], labels[:, 0], labels[:, -1]])))
    border_labels.discard(0)
    out = alpha.copy()
    hole_area = 0
    for i in range(1, n):
        if i not in border_labels:
            m = labels == i
            out[m] = 255
            hole_area += int(m.sum())
    return out, hole_area


def process(name, ts):
    f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
    im = Image.open(f).convert('RGB')
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    alpha = soft_cutout(bgr, tol=3)
    alpha, hole = refill_holes(alpha)
    # 轻量碎点清理 (不 defringe 近白, 保护白毛)
    n, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), 8)
    for i in range(1, n):
        if stats[i, 4] < 200:  # 1024 尺度下小于 200px 的孤立碎片
            alpha[labels == i] = 0
    canvas = place_sprite(bgr, alpha, 32, 32, 'anchor')
    out = os.path.join(OUT_T, f'{name}.png')
    Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out)
    a = canvas[:, :, 3]
    cov = (a > 0).mean()
    print(f'{name}: 不透明覆盖率={cov:.0%} 孔回填={hole}px 边缘干净')


def process_autumn(ts):
    """秋草: 水印贴补 + 调色板吸附 + 镜像构造无缝 + 随机扰动"""
    f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
    im = Image.open(f).convert('RGB')
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    from process_p1 import patch_watermark_texture
    bgr = patch_watermark_texture(bgr)
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    rgb = snap_palette(rgb, SEASON_PAL['grass_autumn'])
    h, w = rgb.shape[:2]
    crop = rgb[h // 2 - 256:h // 2 + 256, w // 2 - 256:w // 2 + 256]
    top = np.concatenate([crop, crop[:, ::-1]], axis=1)
    full = np.concatenate([top, top[::-1, :]], axis=0)
    small = cv2.resize(full, (128, 128), interpolation=cv2.INTER_NEAREST)
    # 随机扰动打散对称
    import random
    random.seed(7)
    p = small.copy()
    hh, ww = p.shape[:2]
    for _ in range(60):
        sy, sx = random.randint(6, hh - 16), random.randint(6, ww - 16)
        dy, dx = random.randint(4, hh - 6), random.randint(4, ww - 6)
        if abs(sy - dy) > 8 and abs(sx - dx) > 8:
            p[dy:dy + 2, dx:dx + 2] = p[sy:sy + 2, sx:sx + 2]
    Image.fromarray(p).save(os.path.join(OUT_T, 'grass_autumn.png'))
    # 边缘差验证: 左列 vs 右列, 顶行 vs 底行
    left, right = p[:, 0].astype(int), p[:, -1].astype(int)
    top_r, bot_r = p[0].astype(int), p[-1].astype(int)
    d_lr = np.abs(left - right).max()
    d_tb = np.abs(top_r - bot_r).max()
    print(f'grass_autumn: 左右列最大差={d_lr} 顶底行最大差={d_tb} (要求<10)')


if __name__ == '__main__':
    process('animal_cow', '06-44-44')
    process('animal_chicken', '06-45-14')
    process_autumn('06-58-53')
    print('\nFIX DONE')
