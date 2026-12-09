# -*- coding: utf-8 -*-
"""P0 返工流水线: 6 张重出 + 3 张小修
tavern / windmill_base 已合格, 不动。
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from process_p0 import remove_watermark, flood_cutout, clean_components, defringe, place

RAW = os.path.join(os.path.dirname(__file__), '_raw_p0')
OUT = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/buildings'

PLAN = [
    # 6 张重出
    ('06-26-46', 'manor_hall',   128, 160, 'anchor', {}),
    ('06-27-36', 'coffee_house', 128, 160, 'anchor', {}),
    ('06-28-19', 'dorm',         128, 160, 'anchor', {}),
    ('06-31-35', 'bakery',       128, 160, 'anchor', {}),
    ('06-32-22', 'smithy',       128, 160, 'anchor', {}),
    ('06-24-46', 'wheat_field',  128, 128, 'anchor', {}),
    # 3 张小修 (从 raw 重处理)
    ('06-03-19', 'windmill_blades', 128, 128, 'center', {'blades_holes': True}),
    ('06-04-12', 'mine',         128, 160, 'anchor', {'strong_defringe': True}),
    ('06-02-34', 'orchard',      128, 128, 'anchor', {'drop_grass': True}),
]


def remove_cold_white(bgr, alpha):
    """blades: 去除木框镂空内的冷调纯白残留 (暖调奶黄帆布保留)"""
    a = alpha.copy()
    op = bgr.astype(np.int32)
    r, g, b = op[:, :, 2], op[:, :, 1], op[:, :, 0]  # BGR
    mn = op.min(axis=2)
    cold = (mn >= 235) & ((r - b) < 10) & ((g - b) < 12)
    a[(a > 0) & cold] = 0
    return a


def drop_grass_patch(bgr, alpha):
    """orchard: 移除最大绿色连通域(方形草皮底板) + 触底的绿色组件"""
    a = alpha.copy()
    op = bgr.astype(np.int32)
    r, g, b = op[:, :, 2], op[:, :, 1], op[:, :, 0]
    green = (g > r + 15) & (g > b + 15) & (a > 0)
    n, labels, stats, cents = cv2.connectedComponentsWithStats(green.astype(np.uint8), 8)
    if n <= 1:
        return a
    areas = [(stats[i, 4], i) for i in range(1, n)]
    areas.sort(reverse=True)
    main = areas[0][1]
    h, w = a.shape
    ys, xs = np.where(a > 0)
    ybot = ys.max()
    drop = set()
    # 最大绿色组件
    drop.add(main)
    # 触底/近底的绿色组件
    for ar, i in areas:
        y0, y1 = stats[i, 1], stats[i, 1] + stats[i, 3]
        if y1 >= ybot - 8 and ar > 20:
            drop.add(i)
    for i in drop:
        a[labels == i] = 0
    return a


def final_speck_clean(path, min_area=16):
    im = np.array(Image.open(path).convert('RGBA'))
    alpha = im[:, :, 3]
    n, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), 8)
    removed = 0
    for i in range(1, n):
        if stats[i, 4] < min_area:
            alpha[labels == i] = 0
            removed += 1
    im[:, :, 3] = alpha
    Image.fromarray(im).save(path)
    return removed


def main():
    report = []
    for ts, name, tw, th, mode, opts in PLAN:
        f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
        im = Image.open(f).convert('RGB')
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        alpha = flood_cutout(bgr)
        alpha = clean_components(alpha)
        if opts.get('blades_holes'):
            alpha = remove_cold_white(bgr, alpha)
            alpha = clean_components(alpha)
        if opts.get('strong_defringe'):
            alpha = defringe(bgr, alpha, passes=4, near_white=225)
        else:
            alpha = defringe(bgr, alpha)
        if opts.get('drop_grass'):
            alpha = drop_grass_patch(bgr, alpha)
            alpha = clean_components(alpha)
            alpha = defringe(bgr, alpha, passes=2)
        canvas, geo = place(bgr, alpha, tw, th, mode)
        out_path = os.path.join(OUT, f'{name}.png')
        Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out_path)
        specks = final_speck_clean(out_path)
        px, py, nw, nh, scale = geo
        report.append(f'{name:16s} {tw}x{th} scale={scale:.3f} sprite={nw}x{nh} pos=({px},{py}) specks={specks}')
    print('\n'.join(report))
    print('\nREWORK DONE')


if __name__ == '__main__':
    main()
