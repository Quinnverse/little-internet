# Turns a still photo into a Y4M clip Chromium's fake camera can play. Test-only; nothing here ships.
#   python3 scripts/lib/hand-y4m.py input.jpg out.y4m
import sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
W, H = 640, 480
scale = min(W / im.width, H / im.height)
im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
canvas = Image.new('RGB', (W, H), (235, 235, 235))
canvas.paste(im, ((W - im.width) // 2, (H - im.height) // 2))
y, cb, cr = canvas.convert('YCbCr').split()
cb = cb.resize((W // 2, H // 2), Image.BILINEAR)
cr = cr.resize((W // 2, H // 2), Image.BILINEAR)
with open(dst, 'wb') as f:
    f.write(b'YUV4MPEG2 W%d H%d F30:1 Ip A1:1 C420jpeg\n' % (W, H))
    for _ in range(90):
        f.write(b'FRAME\n')
        f.write(y.tobytes()); f.write(cb.tobytes()); f.write(cr.tobytes())
print(f'{dst}: 3 s of 640x480')
