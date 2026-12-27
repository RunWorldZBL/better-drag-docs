"""Refresh the small offline inputs. Normal builds use only Node and the vendored results."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import urlopen

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

REV = 'd50d12f162efc7bde4ce60f64b03949c56c9f317'
BASE = 'https://raw.githubusercontent.com/google/fonts/' + REV + '/ofl/'
CACHE = Path('.local/type-input')
OUT = Path('vendor/fonts')
CACHE.mkdir(exist_ok=True, parents=True)
OUT.mkdir(exist_ok=True, parents=True)
SOURCES = {
    'SC': ('NotoSansSC[wght]', 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'),
    'TC': ('NotoSansTC[wght]', '864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f'),
    'JP': ('NotoSansJP[wght]', 'c2f3b4d463500a2ddcd3849cded1fceeb9fd6d1c32e6cbecd568453ba50fc68f'),
    'KR': ('NotoSansKR[wght]', '194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252'),
    'display': ('SpaceGrotesk[wght]', 'acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72'),
    'sans': ('Manrope[wght]', '3ae11c49db0455a3cc33e37d380f20fdb8c7f8b41dc07625c177e3d87a9d6ae6'),
    'math': ('NotoSansMath-Regular', '3f495fe933c06786e4d5f6d86b8ee70b6753a68ee3b9d87528726de0f6e2c47d'),
    'symbols': ('NotoSans[wdth,wght]', 'bfb7bb691513f12e734dc346c03a03f784912432d7e3fa8e56efcf906fe86b3d'),
}
REGIONS = {'zh-CN':'SC', 'zh-TW':'TC', 'ja':'JP', 'ko':'KR'}
CORPUS = json.loads(subprocess.check_output(['node','tools/font-text.mjs']))
COVERAGE = {}

def cached(file, remote):
    target = CACHE / file
    if not target.exists():
        with urlopen(BASE + remote, timeout=120) as request:
            target.write_bytes(request.read())
    return target.read_bytes()

def source(key):
    if key == 'mono':
        base = Path('node_modules/@fontsource/ibm-plex-mono')
        (OUT / 'ibmplexmono-OFL.txt').write_bytes((base / 'LICENSE').read_bytes())
        return (base / 'files/ibm-plex-mono-latin-400-normal.woff2').read_bytes()
    name, digest = SOURCES[key]
    directory = name.split('[')[0].split('-')[0].lower()
    raw = cached(directory+'.ttf', directory+'/'+quote(name+'.ttf'))
    if sha256(raw).hexdigest() != digest:
        raise ValueError('Unexpected upstream file for '+key)
    if key in ('SC', 'math', 'symbols', 'display', 'sans'):
        notice = cached(directory+'-OFL.txt', directory+'/OFL.txt')
        (OUT / (directory+'-OFL.txt')).write_bytes(notice.replace(b'\r\n', b'\n'))
    return raw

def make(key, text, file, family, weight=None):
    font = TTFont(BytesIO(source(key)), recalcTimestamp=False)
    available = font.getBestCmap()
    missing = sorted(set(text) - set(map(chr,available)))
    if missing:
        raise ValueError(f'{file}: no glyphs for {missing}')
    opts = subset.Options()
    opts.hinting = False
    opts.layout_features = ['kern','liga','clig','calt','ccmp','mark','mkmk']
    opts.name_IDs = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]
    sub = subset.Subsetter(options=opts)
    sub.populate(text=text)
    sub.subset(font)
    if weight and 'fvar' in font:
        axes = {a.axisTag: weight if a.axisTag == 'wght' else a.defaultValue for a in font['fvar'].axes}
        instantiateVariableFont(font, axes, inplace=True)
    # Give every modified font its own name, including the monospace derivative.
    names = font['name']
    for n in [1,2,3,4,6,16,17,25]:
        names.removeNames(nameID=n)
    for n,v in {1:family,2:'Regular',3:'BD 1.0 '+family,4:family,6:family.replace(' ','')}.items():
        names.setName(v,n,3,1,0x409)
    font.flavor = 'woff2' if file.endswith('.woff2') else None
    font.save(OUT / file)
    COVERAGE[file] = ''.join(sorted(set(text)))
    print(file, len(COVERAGE[file]), (OUT/file).stat().st_size, flush=True)

ascii_text = ''.join(map(chr,range(32,127)))
latin = ascii_text + ' «°±²·¹»¿ÀÁÂÄÉÍÓÖ×ÚÜßàáâãäçèéêíîñóôõö÷úûüœ–—’…›←↑→↓−'
make('sans', latin, 'sans.woff2', 'BD Sans')
make('display', latin, 'display.woff2', 'BD Display')
make('mono', ascii_text + '·°×…', 'mono.woff2', 'BD Mono')
make('sans', ''.join(map(chr,range(0x410,0x450)))+'Ёё', 'cyrillic.woff2', 'BD Cyrillic')
make('math','Δθℝℤ∈∶⊆●∞≠≤≥∀∧¬','math.woff2','BD Math')
make('symbols','⁻₁₋ₙ\u202f','indices.woff2','BD Indices',450)
for loc,reg in REGIONS.items():
    make(reg,CORPUS[loc]['all'],reg+'.woff2','BD '+reg)
for loc,chars in CORPUS.items():
    make(REGIONS.get(loc,'sans' if loc=='ru' else 'display'),chars['native'],loc+'-native.ttf','BetterDrag-'+loc.replace('-',''),700)
(OUT/'coverage.json').write_text(json.dumps(COVERAGE,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
