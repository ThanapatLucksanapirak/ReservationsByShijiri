# Builds fonts/counter-figures-*.woff2 from Albert Sans static TTFs (w400.ttf, w500.ttf, w600.ttf in the cwd). pip install fonttools brotli
import sys
from fontTools.ttLib import TTFont
from fontTools import subset
out="/home/user/ReservationsByShijiri/docs/design/directions/counter/fonts/"
for w in (400,500,600):
    f=TTFont(f"w{w}.ttf")
    opts=subset.Options(); opts.flavor="woff2"; opts.layout_features=[]; opts.name_IDs=['*']
    s=subset.Subsetter(opts); s.populate(unicodes=range(0x30,0x3A)); s.subset(f)
    c=f.getBestCmap(); hm=f['hmtx']; gl=f['glyf']
    names=[c[ord(d)] for d in '0123456789']
    W=620
    for n in names:
        adv,lsb=hm[n]; g0=gl[n]; ink=g0.xMax-g0.xMin; dx=(W-ink)//2-g0.xMin
        g=gl[n]
        if g.numberOfContours>0:
            g.coordinates.translate((dx,0)); g.recalcBounds(gl)
        hm[n]=(W,g.xMin)
    f['hhea'].advanceWidthMax=max(f['hhea'].advanceWidthMax,W)
    for rec in f['name'].names:
        if rec.nameID in (1,4,16): rec.string="Counter Figures"
        if rec.nameID==6: rec.string="CounterFigures-"+str(w)
    f.flavor="woff2"; f.save(out+f"counter-figures-{w}.woff2"); print(w,W)
