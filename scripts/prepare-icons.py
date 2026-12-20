"""Cut the 4×4 illustration sheet into one alpha-matted WebP sprite."""
from pathlib import Path
from sys import argv

import cv2
import numpy as np
from PIL import Image, ImageOps


def gutters(counts):
    """Look for paper gutters near each quarter rather than cutting through ribbons."""
    n = len(counts)
    cuts = [0]
    for i in range(1, 4):
        center = n * i // 4
        xs = np.arange(center - n // 14, center + n // 14)
        cuts.append(int(xs[np.argmin(counts[xs] + np.abs(xs-center)*.04)]))
    return cuts + [n]


def cut(rgb):
    # Only remove paper connected to the outside; keep ivory and icing highlights.
    pale = np.min(rgb, axis=2) > 226
    _, labels = cv2.connectedComponents(pale.astype('uint8'))
    edge = np.unique(np.r_[labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    exterior = np.isin(labels, edge[edge > 0])
    mask = (~exterior).astype('uint8')
    _, ids, stats, _ = cv2.connectedComponentsWithStats(mask)
    keep = stats[:, cv2.CC_STAT_AREA] > mask.size*.0015
    keep[0] = False
    mask = keep[ids].astype('uint8')*255
    mask = cv2.GaussianBlur(mask, (3, 3), .56)
    rgba = Image.fromarray(np.dstack((rgb, mask)))
    return rgba.crop(rgba.getbbox())


root = Path('assets/illustrations')
source = ImageOps.exif_transpose(Image.open(argv[1])).convert('RGB')
data = np.array(source)
ink = np.min(data, axis=2) < 209
ys = gutters(ink.sum(axis=1))
size = 192
atlas = Image.new('RGBA', (4*size, 4*size))
for row in range(4):
    top, bottom = ys[row:row+2]
    xs = gutters(ink[top:bottom].sum(axis=0))
    print(row, top, bottom, xs)
    for col in range(4):
        tile = cut(data[top:bottom, xs[col]:xs[col+1]])
        tile.thumbnail((size-8, size-8), Image.Resampling.LANCZOS)
        atlas.paste(tile, (col*size+(size-tile.width)//2, row*size+(size-tile.height)//2))
root.mkdir(exist_ok=True, parents=True)
atlas.save(root/'keepsakes.webp', quality=89, method=6)
