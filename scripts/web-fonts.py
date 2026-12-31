# /// script
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Regenerate Web subsets with uv run scripts/web-fonts.py."""

import json
from itertools import groupby
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
fonts = root / "assets/fonts"
source = fonts / "NotoSansSC-Variable.woff2"


def unicode_range(points):
    ranges = []
    for _, group in groupby(enumerate(sorted(points)), lambda pair: pair[1] - pair[0]):
        values = [point for _, point in group]
        start, end = values[0], values[-1]
        ranges.append(f"U+{start:X}" if start == end else f"U+{start:X}-{end:X}")
    return ",".join(ranges)


def write_subset(name, points):
    output = fonts / f"NotoSansSC-{name}.woff2"
    subset.main([str(source), f"--output-file={output}", "--flavor=woff2",
                 "--unicodes=" + ",".join(f"{point:X}" for point in sorted(points))])
    with TTFont(output) as font:
        assert set(font.getBestCmap()) == points
        assert "fvar" in font


with TTFont(source) as font:
    available = set(font.getBestCmap())

menu = available & (set(range(128)) | set(map(ord, "原神杀新建对局继续域网联机记录图鉴规则设置关于帮助返回主菜单")))
game = set()
for directory in ("apps/web/src", "packages/data/src", "packages/content/src", "docs/user"):
    for path in (root / directory).rglob("*"):
        if path.suffix in {".ts", ".tsx", ".json", ".md"}:
            game.update(map(ord, path.read_text(encoding="utf-8")))
game = (game & available) - menu
write_subset("Menu", menu)
write_subset("Game", game)
ranges = {"menu": unicode_range(menu), "game": unicode_range(game),
          "remaining": unicode_range(available - menu - game)}
(fonts / "ranges.json").write_text(
    json.dumps(ranges, indent=2) + "\n", encoding="utf-8", newline="\n"
)
