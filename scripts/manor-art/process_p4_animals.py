# -*- coding: utf-8 -*-
"""P4 动物 4 帧表: 128x32, 每格 32x32, 底部 2px, 无地面阴影
切帧: x 轴投影连通段 -> 4 帧 -> 固定范围 flood 去背 + 孔回填 -> 入格
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_sup import fixed_cutout, refill_holes, gentle_defringe

RAW = os.path.join(os.path.dirname(__file__), '_raw_p4')
OUT = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/terrain'

ANIMALS = [
    ('10-19-36', 'animal_cow_sheet'),
    ('10-19-52', 'animal_sheep_sheet'),
    ('10-20-05', 'animal_chicken_sheet'),
]


def split_frames(alpha, min_gap=25):
    proj = (alpha > 0).sum(axis=0)
    cols = proj > 0
    segs = []
    inseg = False
    for x in range(len(cols)):
        if cols[x] and not inseg:
            start = x; inseg = True
        elif not cols[x] and inseg:
            segs.append((start, x)); inseg = False
    if inseg:
        segs.append((start, len(cols)))
    merged = []
    for s, e in segs:
        if merged and s - merged[-1][1] < min_gap:
            merged[-1] = (merged[-1][0], e)
        else:
            merged.append((s, e))
    return merged


def remove_ground_shadow(alpha, bgr):
    """去掉底部贴地的暗色阴影横条: 若最底 2 行有连续宽暗条且与主体相连, 清除"""
    # 阴影特征: 宽而扁、颜色暗、饱和度低. 保守起见: 底部 3 行中, 与上方主体颜色差异大的暗像素
    h, w = bgr.shape[:2]
    ys, xs = np.where(alpha > 0)
    if not len(ys):
        return alpha
    ybot = ys.max()
    # 检查底部 2 行内容宽度 vs 主体宽度
    body_w = np.ptp(xs) + 1
    bot_band = alpha[max(0, ybot - 1):ybot + 1]
    bot_xs = np.where(bot_band.any(axis=0))[0]
    band_w = (np.ptp(bot_xs) + 1) if len(bot_xs) else 0
    if band_w > body_w * 1.35 and len(bot_xs) > 8:
        # 扁宽条疑似阴影: 清除底部 3 行
        alpha[max(0, ybot - 2):ybot + 1] = 0
    return alpha


def process(ts, name):
    f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
    im = Image.open(f).convert('RGB')
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    alpha = fixed_cutout(bgr, tol=4)
    alpha = refill_holes(alpha)
    alpha = gentle_defringe(bgr, alpha, near_white=252)
    alpha = remove_ground_shadow(alpha, bgr)
    frames = split_frames(alpha)
    print(f'{name}: 检测到 {len(frames)} 帧')
    sheet = np.zeros((32, 128, 4), np.uint8)
    for col in range(min(4, len(frames))):
        x0, x1 = frames[col]
        sub_a = alpha[:, x0:x1]
        ys, xs = np.where(sub_a > 0)
        yy0, yy1 = ys.min(), ys.max() + 1
        sprite = bgr[yy0:yy1, x0:x1]
        smask = sub_a[yy0:yy1]
        sh, sw = sprite.shape[:2]
        scale = min(28 / sw, 30 / sh)
        nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
        ss = cv2.resize(sprite, (nw, nh), interpolation=cv2.INTER_NEAREST)
        ms = cv2.resize(smask, (nw, nh), interpolation=cv2.INTER_NEAREST)
        px, py = col * 32 + (32 - nw) // 2, 32 - 2 - nh
        sheet[py:py + nh, px:px + nw, :3] = ss
        sheet[py:py + nh, px:px + nw, 3] = ms
        print(f'  帧{col + 1}: 原始{sw}x{sh} -> {nw}x{nh} @({px},{py})')
    out = os.path.join(OUT, f'{name}.png')
    Image.fromarray(cv2.cvtColor(sheet, cv2.COLOR_BGRA2RGBA)).save(out)


if __name__ == '__main__':
    for ts, name in ANIMALS:
        process(ts, name)
    print('\nANIMALS DONE')
