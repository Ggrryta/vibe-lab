# -*- coding: utf-8 -*-
"""P4 建筑 2 帧表 (像素外科) + worker 步态加强
wheat_field_sheet: 麦穗层按 dx(y) 剪切左/右倾 (pivot 在底部, 非麦像素 100% 不动)
smithy_sheet: 火焰层左帧增亮+火星, 右帧降暗+收缩
worker_sheet: 第2/3列腿部区域中缝分开±2px + 上身±1px 摇摆 (第1/4列不动)
"""
import cv2
import numpy as np
from PIL import Image
import os

BASE = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2'


def make_wheat_sheet(amp=3):
    im = np.array(Image.open(f'{BASE}/buildings/wheat_field.png').convert('RGBA'))
    h, w = im.shape[:2]
    rgb = im[:, :, :3].astype(int)
    al = im[:, :, 3]
    wheat = (rgb[:, :, 0] > 180) & (rgb[:, :, 1] > 120) & (rgb[:, :, 2] < 120) & \
            (rgb[:, :, 1] < rgb[:, :, 0]) & (al > 0)
    # 保护稻草人(左上)与麦筐(右下): 它们是金黄色, 会被误判为麦穗; 也不允许麦穗写入
    protected = np.zeros((h, w), bool)
    protected[:52, :46] = True     # 稻草人 + 4px 缓冲
    protected[96:, 88:] = True     # 麦筐 + 4px 缓冲
    wheat &= ~protected
    y_top, y_bot = 5, 126
    frames = []
    for direction in [+1, -1]:  # 左倾=向左移(-), 右倾=向右移(+)
        canvas = im.copy()
        # 1) 清空麦穗层
        canvas[wheat] = (0, 0, 0, 0)
        # 2) 按行剪切回贴 (禁止写入保护区)
        for y in range(h):
            m = wheat[y]
            if not m.any():
                continue
            xs = np.where(m)[0]
            t = (y_bot - y) / max(1, (y_bot - y_top))
            dx = int(round(amp * t * direction))
            if dx == 0:
                canvas[y, xs] = im[y, xs]
            else:
                dest = xs + dx
                inb = (dest >= 0) & (dest < w)
                destc = np.clip(dest, 0, w - 1)
                allowed = inb & (~protected[y, destc])
                canvas[y, dest[allowed]] = im[y, xs[allowed]]
        frames.append(canvas)
    sheet = np.concatenate(frames, axis=1)
    Image.fromarray(sheet).save(f'{BASE}/buildings/wheat_field_sheet.png')
    # 验证: 稻草人/麦筐保护区域两帧完全一致
    prot_equal = np.array_equal(frames[0][protected], frames[1][protected])
    print(f'wheat_field_sheet 256x128  稻草人/麦筐区域两帧一致={prot_equal}')


def make_smithy_sheet():
    im = np.array(Image.open(f'{BASE}/buildings/smithy.png').convert('RGBA'))
    h, w = im.shape[:2]
    rgb = im[:, :, :3].astype(int)
    al = im[:, :, 3]
    fire = (rgb[:, :, 0] > 200) & (rgb[:, :, 1] > 70) & (rgb[:, :, 1] < 190) & \
           (rgb[:, :, 2] < 110) & (al > 0)
    ys, xs = np.where(fire)
    fy0, fy1 = ys.min(), ys.max()
    # 左帧: 火光旺盛
    L = im.copy()
    px = L[fire].astype(np.int32)
    px[:, 0] = np.minimum(255, px[:, 0] * 1.08)      # R
    px[:, 1] = np.minimum(255, px[:, 1] * 1.45)      # G -> 更黄
    px[:, 2] = np.minimum(255, px[:, 2] * 1.9 + 25)  # B
    L[fire] = px.astype(np.uint8)
    # 火星 3 颗
    for mx, my in [(58, fy0 - 8), (72, fy0 - 12), (85, fy0 - 6)]:
        if 0 <= mx < w and 0 <= my < h:
            L[my, mx] = (255, 224, 120, 255)
            if my + 1 < h and L[my + 1, mx, 3] == 0:
                L[my + 1, mx] = (200, 140, 60, 255)
    # 右帧: 火光柔和
    R = im.copy()
    px = R[fire].astype(np.int32)
    px[:, 0] = px[:, 0] * 0.72
    px[:, 1] = px[:, 1] * 0.5
    px[:, 2] = px[:, 2] * 0.45
    R[fire] = px.astype(np.uint8)
    # 火焰顶部收缩: 火焰最上 3 行清除
    top_rows = np.zeros((h, w), bool)
    top_rows[fy0:fy0 + 3] = fire[fy0:fy0 + 3]
    R[top_rows] = (0, 0, 0, 0)
    sheet = np.concatenate([L, R], axis=1)
    Image.fromarray(sheet).save(f'{BASE}/buildings/smithy_sheet.png')
    non_fire_equal = np.array_equal(L[~fire], R[~fire])
    print(f'smithy_sheet 256x160  非火区域两帧一致={non_fire_equal}')


def widen_gait():
    path = f'{BASE}/workers/worker_sheet.png'
    im = np.array(Image.open(path).convert('RGBA'))
    out = im.copy()
    for r in range(4):
        for c in [1, 2]:  # 第2/3列
            cell = im[r * 32:(r + 1) * 32, c * 32:(c + 1) * 32].copy()
            a = cell[:, :, 3]
            rows_op = np.where(a.any(axis=1))[0]
            if not len(rows_op):
                continue
            ybot = rows_op.max()
            y0 = max(0, ybot - 6)
            region = cell[y0:ybot + 1]
            ra = region[:, :, 3]
            xs_op = np.where(ra.any(axis=0))[0]
            if not len(xs_op):
                continue
            split = (xs_op.min() + xs_op.max()) // 2
            W = region.shape[1]
            new_region = np.zeros_like(region)
            # 左半 -2px
            if split > 2:
                new_region[:, :split - 2] = region[:, 2:split]
            # 右半 +2px
            if split + 3 < W and W - 2 > split + 1:
                new_region[:, split + 3:W] = region[:, split + 1:W - 2]
            elif split + 1 < W:
                new_region[:, split + 3:W] = region[:, split + 1:W]
            # 中缝: 保留原中缝列 (腿缝)
            new_region[:, split] = region[:, split]
            cell[y0:ybot + 1] = new_region
            # 上身 ±1px 摇摆 (col2 向左, col3 向右)
            upper = cell[:y0]
            shift = -1 if c == 1 else 1
            rolled = np.roll(upper, shift, axis=1)
            if shift == -1:
                rolled[:, -1] = 0
            else:
                rolled[:, 0] = 0
            cell[:y0] = rolled
            out[r * 32:(r + 1) * 32, c * 32:(c + 1) * 32] = cell
    Image.fromarray(out).save(path)
    # 验证第1/4列不变
    same14 = np.array_equal(im[:, 0:32], out[:, 0:32]) and \
             np.array_equal(im[:, 96:128], out[:, 96:128])
    print(f'worker_sheet 步态加强完成, 第1/4列未变={same14}')


if __name__ == '__main__':
    make_wheat_sheet()
    make_smithy_sheet()
    widen_gait()
    print('\nP4 SURGERY DONE')
