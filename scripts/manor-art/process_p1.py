# -*- coding: utf-8 -*-
"""P1-A 后处理流水线
草皮: 水印贴补 + 调色板吸附 + NEAREST 128 满铺
精灵: 去背 + defringe + 锚定 (fence 特殊满边)
小人: 条图切帧 + 精确拼装 4x4 网格
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_p0 import flood_cutout, clean_components, defringe

RAW = os.path.join(os.path.dirname(__file__), '_raw_p1')
OUT_T = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/terrain'
OUT_W = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/workers'

# ---------- 草皮 ----------
GRASS = [
    ('06-41-49', 'grass_spring', [(0x79,0xbe,0x55),(0x8ed062,),(0x6cb049,),(0x56943a,),(0xfff078,),(0xff8a93,),(0xffffff,)]),
]
SEASON_PAL = {
    'grass_spring': ['#79be55', '#8ed062', '#6cb049', '#56943a', '#fff078', '#ff8a93', '#ffffff'],
    'grass_summer': ['#69b348', '#7ec656', '#5ca33d', '#48862e', '#ffd54f', '#ff7043', '#ffffff'],
    'grass_autumn': ['#c99742', '#dca951', '#b78436', '#946728', '#ffe082', '#e65100', '#ffffff'],
    'grass_winter': ['#cde0e8', '#e2f0f5', '#b9d1dc', '#98b4c2', '#ffffff', '#81d4fa'],
}
GRASS_FILES = [('06-41-49', 'grass_spring'), ('06-42-11', 'grass_summer'),
               ('06-42-24', 'grass_autumn'), ('06-42-46', 'grass_winter')]


def hex2rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], np.int32)


def patch_watermark_texture(bgr, box=(140, 80)):
    """草皮水印: 用左侧邻近纹理块贴补 (保持纹理统计特征)"""
    h, w = bgr.shape[:2]
    x0, y0 = w - box[0], h - box[1]
    src = bgr[y0:y0+box[1], x0-170:x0-170+box[0]].copy()
    bgr[y0:y0+box[1], x0:x0+box[0]] = src
    return bgr


def snap_palette(rgb, pal_hex, max_dist=70):
    """软吸附: 距离调色板某色 < max_dist 的像素吸附过去"""
    pal = np.stack([hex2rgb(h) for h in pal_hex])  # (n,3)
    pix = rgb.reshape(-1, 3).astype(np.int32)
    d = np.abs(pix[:, None, :] - pal[None, :, :]).sum(axis=2)  # (N,n) L1
    idx = d.argmin(axis=1)
    mind = d.min(axis=1)
    out = pix.copy()
    m = mind < max_dist
    out[m] = pal[idx[m]]
    return out.reshape(rgb.shape).astype(np.uint8)


def process_grass():
    for ts, name in GRASS_FILES:
        f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
        im = Image.open(f).convert('RGB')
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        bgr = patch_watermark_texture(bgr)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        rgb = snap_palette(rgb, SEASON_PAL[name])
        small = cv2.resize(rgb, (128, 128), interpolation=cv2.INTER_NEAREST)
        Image.fromarray(small).save(os.path.join(OUT_T, f'{name}.png'))
        print(f'{name}.png 128x128 满铺 OK')


# ---------- 精灵 ----------
# (ts, name, w, h, mode)  mode: anchor / fence_h / fence_v
SPRITES = [
    ('06-43-15', 'tree_pine_tall',  32, 64, 'anchor'),
    ('06-43-27', 'tree_pine_small', 32, 48, 'anchor'),
    ('06-48-43', 'bush_berry',      32, 32, 'anchor'),
    ('06-43-54', 'sunflower',       32, 32, 'anchor'),
    ('06-44-18', 'shipping_bin',    32, 32, 'anchor'),
    ('06-44-44', 'animal_cow',      32, 32, 'anchor'),
    ('06-45-02', 'animal_sheep',    32, 32, 'anchor'),
    ('06-45-14', 'animal_chicken',  32, 32, 'anchor'),
    ('06-45-27', 'fence_h',         32, 32, 'fence_h'),
    ('06-45-44', 'fence_v',         32, 32, 'fence_v'),
]
WM_SPRITES = {'animal_cow': [880, 940, 1024, 1024]}


def inpaint_box(bgr, box):
    x0, y0, x1, y1 = box
    mask = np.zeros(bgr.shape[:2], np.uint8)
    mask[y0:y1, x0:x1] = 255
    return cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)


def place_sprite(bgr, alpha, tw, th, mode):
    ys, xs = np.where(alpha > 0)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    sprite = bgr[y0:y1, x0:x1]
    smask = alpha[y0:y1, x0:x1]
    sh, sw = sprite.shape[:2]
    if mode == 'fence_h':
        scale = tw / sw          # 横向满宽
    elif mode == 'fence_v':
        scale = th / sh          # 纵向满高
    else:
        scale = min((tw - 2) / sw, (th - 2) / sh)
    nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
    if mode == 'fence_h':
        nw = tw
    if mode == 'fence_v':
        nh = th
    sprite_s = cv2.resize(sprite, (nw, nh), interpolation=cv2.INTER_NEAREST)
    mask_s = cv2.resize(smask, (nw, nh), interpolation=cv2.INTER_NEAREST)
    canvas = np.zeros((th, tw, 4), np.uint8)
    if mode == 'fence_h':
        px, py = 0, th - 2 - nh
    elif mode == 'fence_v':
        px, py = (tw - nw) // 2, 0
    else:
        px, py = (tw - nw) // 2, th - 2 - nh
    canvas[py:py + nh, px:px + nw, :3] = sprite_s
    canvas[py:py + nh, px:px + nw, 3] = mask_s
    return canvas


def process_sprites():
    for ts, name, tw, th, mode in SPRITES:
        f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
        im = Image.open(f).convert('RGB')
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        if name in WM_SPRITES:
            bgr = inpaint_box(bgr, WM_SPRITES[name])
        alpha = flood_cutout(bgr)
        alpha = clean_components(alpha)
        alpha = defringe(bgr, alpha)
        canvas = place_sprite(bgr, alpha, tw, th, mode)
        out = os.path.join(OUT_T, f'{name}.png')
        Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out)
        # 碎点清理
        arr = np.array(Image.open(out).convert('RGBA'))
        a = arr[:, :, 3]
        n, labels, stats, _ = cv2.connectedComponentsWithStats((a > 0).astype(np.uint8), 8)
        for i in range(1, n):
            if stats[i, 4] < 6:
                a[labels == i] = 0
        arr[:, :, 3] = a
        Image.fromarray(arr).save(out)
        print(f'{name}.png {tw}x{th} {mode} OK')


# ---------- 小人 ----------
WORKERS = [('06-46-14', 'farmer'), ('06-46-27', 'smith'),
           ('06-46-51', 'scholar'), ('06-47-09', 'noble')]
WM_WORKERS = {'smith': [1400, 940, 1536, 1024], 'noble': [1400, 940, 1536, 1024]}


def split_frames(bgr, alpha):
    """按 x 轴投影切分 4 帧, 返回 [(bbox, sprite, mask)]"""
    proj = (alpha > 0).sum(axis=0)  # 每列不透明像素数
    cols = proj > 0
    # 找连续段
    segs = []
    inseg = False
    for x in range(len(cols)):
        if cols[x] and not inseg:
            start = x; inseg = True
        elif not cols[x] and inseg:
            segs.append((start, x)); inseg = False
    if inseg:
        segs.append((start, len(cols)))
    # 合并近邻段 (同一帧内可能有小空洞列)
    merged = []
    for s, e in segs:
        if merged and s - merged[-1][1] < 30:
            merged[-1] = (merged[-1][0], e)
        else:
            merged.append((s, e))
    frames = []
    for s, e in merged:
        sub_a = alpha[:, s:e]
        ys, xs = np.where(sub_a > 0)
        y0, y1 = ys.min(), ys.max() + 1
        frames.append((s, y0, e, y1))
    return frames


def process_workers():
    sheet = np.zeros((128, 128, 4), np.uint8)
    for row, (ts, wname) in enumerate(WORKERS):
        f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
        im = Image.open(f).convert('RGB')
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        if wname in WM_WORKERS:
            bgr = inpaint_box(bgr, WM_WORKERS[wname])
        alpha = flood_cutout(bgr)
        alpha = clean_components(alpha, min_area=600, keep_near=40)
        frames = split_frames(bgr, alpha)
        info = []
        for col, (x0, y0, x1, y1) in enumerate(frames[:4]):
            sprite = bgr[y0:y1, x0:x1]
            smask = alpha[y0:y1, x0:x1]
            sh, sw = sprite.shape[:2]
            scale = min(28 / sw, 30 / sh)
            nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
            ss = cv2.resize(sprite, (nw, nh), interpolation=cv2.INTER_NEAREST)
            ms = cv2.resize(smask, (nw, nh), interpolation=cv2.INTER_NEAREST)
            cell = np.zeros((32, 32, 4), np.uint8)
            px, py = (32 - nw) // 2, 32 - 2 - nh
            cell[py:py + nh, px:px + nw, :3] = ss
            cell[py:py + nh, px:px + nw, 3] = ms
            oy, ox = row * 32, col * 32
            sheet[oy:oy + 32, ox:ox + 32] = cell
            info.append(f'r{row+1}c{col+1}={nw}x{nh}@({ox},{oy})')
        print(f'{wname}: {len(frames)}帧 ->', ' '.join(info))
    out = os.path.join(OUT_W, 'worker_sheet.png')
    Image.fromarray(cv2.cvtColor(sheet, cv2.COLOR_BGRA2RGBA)).save(out)
    print('worker_sheet.png 128x128 4x4 OK')


if __name__ == '__main__':
    os.makedirs(OUT_T, exist_ok=True)
    os.makedirs(OUT_W, exist_ok=True)
    process_grass()
    process_sprites()
    process_workers()
    print('\nP1-A DONE')
