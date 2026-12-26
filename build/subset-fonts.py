"""Trims the two OFL fonts to the characters the page can show.

    python build/subset-fonts.py <Anybody[wdth,wght].ttf> <AtkinsonHyperlegibleNext[wght].ttf>

Needs fonttools and brotli. Sources in docs/creditos.md.
"""
import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
TEXTS = [ROOT / 'src/content/recipe.ts', ROOT / 'src/content/ui.ts']
# The whole Catalan and Spanish alphabets, so that a small text edit does not need new files.
ALPHABET = 'ÀÁÇÈÉÍÏÑÒÓÚÜàáçèéíïñòóúü·¡¿ªº«»“”‘’–—…°½¼×'

chars = {c for path in TEXTS for c in path.read_text('utf-8')} | set(ALPHABET) | {chr(c) for c in range(0x20, 0x7F)} | {'\u00a0'}
chars -= set('\r\n\t')

for source, name, features in [
    (sys.argv[1], 'anybody.woff2', ['kern', 'liga', 'ccmp', 'locl', 'mark']),
    (sys.argv[2], 'atkinson-next.woff2', ['kern', 'liga', 'ccmp', 'locl', 'mark', 'tnum']),
]:
    options = subset.Options(flavor='woff2', layout_features=features, hinting=False, notdef_outline=True)
    # The licence travels inside the file.
    options.name_IDs = [0, 1, 2, 5, 13, 14]
    font = subset.load_font(source, options)
    missing = sorted(c for c in chars if ord(c) not in font.getBestCmap())
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[ord(c) for c in chars])
    subsetter.subset(font)
    target = ROOT / 'public/fonts' / name
    subset.save_font(font, target, options)
    print(name, target.stat().st_size, 'bytes; not in the font:', missing)
