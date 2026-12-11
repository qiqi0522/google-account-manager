"""Generate a code-native geometric application icon using only Python's standard library."""

import math
from pathlib import Path
import struct
import zlib

SIZE = 512
OUTPUT = Path(__file__).resolve().parents[1] / "src-tauri" / "icons"


def rounded(x, y, left, top, right, bottom, radius):
    """Return whether a pixel center is inside a rounded rectangle."""
    near_x = max(left + radius, min(x, right - radius))
    near_y = max(top + radius, min(y, bottom - radius))
    return math.hypot(x - near_x, y - near_y) <= radius


def make_png():
    """Encode a lime vault icon with transparent rounded corners as an RGBA PNG."""
    rows = bytearray()
    for y in range(SIZE):
        rows.append(0)
        for x in range(SIZE):
            color = (0, 0, 0, 0)
            if rounded(x, y, 12, 12, 500, 500, 116):
                ratio = (x + y) / (SIZE * 2)
                color = (int(222 - 34 * ratio), int(247 - 17 * ratio), int(164 - 70 * ratio), 255)
            shackle = (y <= 240 and 61 <= math.hypot(x - 256, y - 213) <= 80)
            body = rounded(x, y, 153, 228, 359, 378, 40)
            if shackle or body:
                color = (53, 65, 36, 255)
            if math.hypot(x - 256, y - 291) <= 16 or (248 <= x <= 264 and 292 <= y <= 330):
                color = (210, 240, 145, 255)
            rows.extend(color)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True)
    png = make_png()
    (OUTPUT / "icon.png").write_bytes(png)
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", 0, 0, 0, 0, 1, 32, len(png), 22)
    (OUTPUT / "icon.ico").write_bytes(header + entry + png)
