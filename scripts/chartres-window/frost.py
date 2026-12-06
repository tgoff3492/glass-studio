"""The grain of frosted glass: a 192 px tile of soft white specks that repeats without seams.
Writes frost.png (white, with the grain in its alpha)."""
import random
from PIL import Image, ImageFilter, ImageChops

N = 192
rnd = random.Random(7)

def layer(cell, blur, weight):
    """Noise at one scale, blurred with the tile wrapped round so its edges meet."""
    small = Image.new('L', (N // cell, N // cell))
    small.putdata([rnd.randrange(256) for _ in range((N // cell) ** 2)])
    tile = small.resize((N, N), Image.BICUBIC)
    big = Image.new('L', (N * 3, N * 3))
    for x in range(3):
        for y in range(3):
            big.paste(tile, (x * N, y * N))
    big = big.filter(ImageFilter.GaussianBlur(blur)).crop((N, N, 2 * N, 2 * N))
    return big.point(lambda v: int(v * weight))

grain = ImageChops.add(ImageChops.add(layer(1, 0.8, 0.5), layer(4, 2.5, 0.35)), layer(16, 6, 0.25))
lo, hi = grain.getextrema()
alpha = grain.point(lambda v: int(max(0, (v - lo) / (hi - lo) - 0.35) / 0.65 * 46))
out = Image.merge('LA', (Image.new('L', (N, N), 255), alpha))
out.save('frost.png', optimize=True)
print('frost.png', out.size, alpha.getextrema())
