# -*- coding: utf-8 -*-
"""P0 建筑资产后处理流水线
输入: works/manor/_raw_p0/ 原始 1024 图
输出: public/assets/manor/v2/buildings/*.png (PNG-32 透明底, 锚点对齐)
步骤: 水印inpaint -> flood去背 -> 连通域清理 -> defringe -> NEAREST缩放 -> 落盘
"""
import cv2
import numpy as np
from PIL import Image
import glob
import os

RAW = os.path.join(os.path.dirname(__file__), '_raw_p0')
OUT = r'C:/Users/29459/Desktop/VIBE/public/assets/manor/v2/buildings'

# (raw时间戳, 目标名, 目标w, 目标h, 特殊模式)
PLAN = [
    ('06-02-03', 'manor_hall',      128, 160, 'anchor'),
    ('06-02-34', 'orchard',         128, 128, 'anchor'),
    ('06-02-56', 'windmill_base',   128, 160, 'anchor'),
    ('06-03-19', 'windmill_blades', 128, 128, 'center'),
    ('06-03-41', 'bakery',          128, 160, 'anchor'),
    ('06-03-54', 'coffee_house',    128, 160, 'anchor'),
    ('06-04-12', 'mine',            128, 160, 'anchor'),
    ('06-04-47', 'smithy',          128, 160, 'anchor'),
    ('06-05-11', 'tavern',          128, 160, 'anchor'),
    ('06-05-26', 'dorm',            128, 160, 'anchor'),
    ('06-08-22', 'wheat_field',     128, 128, 'anchor'),
]

# 视觉定位出的水印盒 (文件名 -> [x0,y0,x1,y1])
WM_BOX = {
    'manor_hall':      [885, 1460, 1024, 1536],
    'windmill_base':   [890, 1470, 1024, 1536],
    'windmill_blades': [895, 950, 1024, 1035],
    'bakery':          [895, 1465, 1024, 1525],
    'coffee_house':    [890, 1460, 1024, 1536],
    'mine':            [890, 1460, 1024, 1536],
    'dorm':            [890, 1465, 1024, 1536],
    'wheat_field':     [890, 950, 1024, 1000],
}


def remove_watermark(bgr, name):
    if name not in WM_BOX:
        return bgr
    x0, y0, x1, y1 = WM_BOX[name]
    mask = np.zeros(bgr.shape[:2], np.uint8)
    mask[y0:y1, x0:x1] = 255
    return cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)


def flood_cutout(bgr, tol=40):
    """全局色差阈值 + 边界连通性去背（比浮动范围 floodFill 安全，不会爬进主体）"""
    h, w = bgr.shape[:2]
    border = np.concatenate([bgr[0], bgr[-1], bgr[:, 0], bgr[:, -1]]).astype(np.int32)
    seed = np.median(border, axis=0)
    dist = np.abs(bgr.astype(np.int32) - seed).max(axis=2)
    bgish = (dist <= tol).astype(np.uint8)
    n, labels = cv2.connectedComponents(bgish, 8)
    border_labels = set(np.unique(np.concatenate(
        [labels[0], labels[-1], labels[:, 0], labels[:, -1]])))
    border_labels.discard(0)
    bg = np.isin(labels, list(border_labels))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    return alpha


def clean_components(alpha, min_area=1200, keep_near=60):
    """只保留大组件 + 紧邻主组件的小组件"""
    n, labels, stats, cents = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), 8)
    if n <= 1:
        return alpha
    areas = [(stats[i, 4], i) for i in range(1, n)]
    areas.sort(reverse=True)
    main = areas[0][1]
    mx0, my0, mw, mh = stats[main, 0], stats[main, 1], stats[main, 2], stats[main, 3]
    keep = set([main])
    for a, i in areas[1:]:
        x0, y0, w2, h2 = stats[i, 0], stats[i, 1], stats[i, 2], stats[i, 3]
        near = not (x0 > mx0 + mw + keep_near or x0 + w2 < mx0 - keep_near or
                    y0 > my0 + mh + keep_near or y0 + h2 < my0 - keep_near)
        if a >= min_area or near:
            keep.add(i)
    out = np.zeros_like(alpha)
    for i in keep:
        out[labels == i] = 255
    return out


def defringe(bgr, alpha, passes=2, near_white=218):
    """边界近白像素清透明 (去白边)"""
    a = alpha.copy()
    for _ in range(passes):
        er = cv2.erode(a, np.ones((3, 3), np.uint8))
        edge = (a == 255) & (er == 0)  # 边界像素
        bright = bgr.min(axis=2) >= near_white
        a[edge & bright] = 0
    return a


def place(bgr, alpha, tw, th, mode):
    """NEAREST 缩放 + 锚点放置"""
    ys, xs = np.where(alpha > 0)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    sprite = bgr[y0:y1, x0:x1]
    smask = alpha[y0:y1, x0:x1]
    sh, sw = sprite.shape[:2]
    if mode == 'center':
        # 叶片: 中心对齐 (64,64), 不放大超框
        scale = min(tw / sw, th / sh, 1.0 * min(tw, th) / max(sw, sh))
    else:
        scale = min((tw - 4) / sw, (th - 2) / sh)
    nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
    sprite_s = cv2.resize(sprite, (nw, nh), interpolation=cv2.INTER_NEAREST)
    mask_s = cv2.resize(smask, (nw, nh), interpolation=cv2.INTER_NEAREST)
    canvas = np.zeros((th, tw, 4), np.uint8)
    if mode == 'center':
        cx = (tw - tw // 2)  # 旋转中心 = 画布中心
        px = tw // 2 - nw // 2
        py = th // 2 - nh // 2
    else:
        px = (tw - nw) // 2          # 水平居中
        py = th - 2 - nh             # 底部贴边留 2px
    canvas[py:py + nh, px:px + nw, :3] = sprite_s
    canvas[py:py + nh, px:px + nw, 3] = mask_s
    return canvas, (px, py, nw, nh, scale)


def main():
    os.makedirs(OUT, exist_ok=True)
    report = []
    for ts, name, tw, th, mode in PLAN:
        f = glob.glob(os.path.join(RAW, f'*{ts}*.png'))[0]
        im = Image.open(f).convert('RGB')
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        bgr = remove_watermark(bgr, name)
        alpha = flood_cutout(bgr)
        alpha = clean_components(alpha)
        alpha = defringe(bgr, alpha)
        canvas, geo = place(bgr, alpha, tw, th, mode)
        out_path = os.path.join(OUT, f'{name}.png')
        # PNG-32 (RGBA) 透明底
        Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGRA2RGBA)).save(out_path)
        px, py, nw, nh, scale = geo
        report.append(f'{name:16s} {tw}x{th}  scale={scale:.3f} sprite={nw}x{nh} pos=({px},{py})')
    print('\n'.join(report))
    print('\nDONE ->', OUT)


if __name__ == '__main__':
    main()
