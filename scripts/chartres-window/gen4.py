"""The Chartres window, drawn in detail.
Based on the west front of Chartres Cathedral: three lancets of 1145-55 (Passion on the left, the life of
Christ in the middle, the Tree of Jesse on the right) under the west rose of about 1215 (Christ as judge in
the centre, rings of round openings punched through the stone). Simplified to fit a phone screen.
Writes data.json, which both the mock-up and the app read."""
import math, random, json
from geom import *

rnd=random.Random(1150)
PAL={
 'B0':'#1D4FB5','B1':'#2459C2','B2':'#1A45A3','B3':'#2E66CC','B4':'#163C93','B5':'#3B74D6',
 'R0':'#B0142F','R1':'#8E0F2A','R2':'#C42838',
 'Y0':'#E0A22E','Y1':'#C98A1E',
 'W0':'#ECE7D4','W1':'#DCD8C2','W2':'#F4EFDF',
 'G0':'#2E7D46','G1':'#3F9150','G2':'#1F6236',
 'M0':'#7D2D63','M1':'#93407A',
 'F0':'#EED3B6','P0':'#93B5DE','K0':'#6E4A2A',
}
BLUES=['B0','B1','B2','B3','B4','B5']
pieces=[]; paint=[]; dots=[]; groups={}; order=[]
CUR={'g':None,'clip':None}
def grp(gid,cx,cy,ring):
    if gid not in groups:
        groups[gid]={'id':gid,'cx':round(cx,1),'cy':round(cy,1),'ring':ring}; order.append(gid)
def add(gid,col,geom):
    if CUR['clip'] is not None: geom=geom.intersection(CUR['clip'])
    for g in getattr(geom,'geoms',[geom]):
        if g.is_empty or g.geom_type!='Polygon' or g.area<1.2: continue
        d=path_of(g,tol=0.25 if g.area<30 else 0.4)
        if d: pieces.append([gid,col,rnd.randrange(3),d,1 if g.area<22 else 0])
def addcells(gid,region,spacing,colfn,**kw):
    cs=[(colfn(c),c) for c in cells(region,spacing,rnd,**kw)]
    for col,c in sorted(cs,key=lambda t:t[0]): add(gid,col,c)
def P(d,w=0.9,op=0.75): paint.append([CUR['g'],d,round(w,2),op])
def dot(x,y,r,col='#F6F1E2',op=0.9): dots.append([CUR['g'],round(x,1),round(y,1),round(r,2),col,op])
def blue(_=None): return rnd.choice(BLUES)

def tf(pts,cx,cy,s,flip=False):
    return [(cx+(-x if flip else x)*s,cy+y*s) for x,y in pts]
def tpoly(pts,cx,cy,s,flip=False): return poly(tf(pts,cx,cy,s,flip))
def tcurve(a,b,c,d,cx,cy,s,flip=False):
    q=tf([a,b,c,d],cx,cy,s,flip); return curve_d(*q)

# ---------- figures ----------
def face_paint(cx,hy,s,beard=False,young=False,flip=False,w=None):
    k=-1 if flip else 1
    w=w or max(0.28,0.55*min(1,s))
    P(f"M{F(cx-2.0*s)} {F(hy-1.4*s)}q{F(0.9*s)}-{F(0.6*s)} {F(1.6*s)} 0M{F(cx+0.4*s)} {F(hy-1.4*s)}q{F(0.8*s)}-{F(0.6*s)} {F(1.6*s)} 0",w,0.85)   # brows
    P(f"M{F(cx-1.7*s)} {F(hy-0.4*s)}h{F(1.0*s)}M{F(cx+0.7*s)} {F(hy-0.4*s)}h{F(1.0*s)}",w*1.2,0.9)   # eyes
    P(f"M{F(cx+0.1*k*s)} {F(hy-0.7*s)}l{F(0.5*k*s)} {F(2.3*s)}l-{F(0.6*s)} {F(0.3*s)}",w,0.75)   # nose
    P(f"M{F(cx-0.9*s)} {F(hy+2.6*s)}h{F(1.8*s)}",w,0.8)   # mouth
    if beard:
        P(f"M{F(cx-3.0*s)} {F(hy+0.6*s)}q{F(0.4*s)} {F(3.6*s)} {F(3.0*s)} {F(4.6*s)}q{F(2.6*s)}-{F(1.0*s)} {F(3.0*s)}-{F(4.6*s)}M{F(cx-1.4*s)} {F(hy+3.4*s)}l{F(0.4*s)} {F(1.6*s)}M{F(cx+1.4*s)} {F(hy+3.4*s)}l-{F(0.4*s)} {F(1.6*s)}",w,0.7)
    P(f"M{F(cx-3.2*s)} {F(hy-1.0*s)}q{F(0.4*s)}-{F(3.4*s)} {F(3.2*s)}-{F(3.6*s)}q{F(2.8*s)} {F(0.2*s)} {F(3.2*s)} {F(3.6*s)}",w,0.7)   # hairline

def halo(gid,cx,hy,s,col='Y0',cross=False,headr=(3.4,4.1)):
    h=Point(cx,hy).buffer(6.3*s,resolution=18)
    head=ellipse(cx,hy,headr[0]*s,headr[1]*s)
    ring=h.difference(head.buffer(0.3*s))
    if cross:
        arms=unary_union([box(cx-1.3*s,hy-7*s,cx+1.3*s,hy-3*s),box(cx-7*s,hy-1.3*s,cx-3*s,hy+1.3*s),box(cx+3*s,hy-1.3*s,cx+7*s,hy+1.3*s)]).intersection(ring)
        add(gid,'R0',arms); ring=ring.difference(arms)
        for part in split_ang(ring,cx,hy,4,math.pi/4): add(gid,col,part)
    else:
        for part in split_ang(ring,cx,hy,3,-math.pi/2): add(gid,col,part)
    dot(cx,hy-5.6*s,0.45*s,'#F6E7B0',0.7)
    return head

def seated(gid,cx,cy,s,robe,mantle,kind='king',halocol='Y0',flip=False):
    """A figure seated face-on. kind: king (crown, arms out to the branches), christ (cruciform halo,
    blessing, holding a book), mary (veil, halo), judge (arms raised, showing the wounds)."""
    hy=cy-16.5*s
    if kind in ('christ','mary','judge','prophet'):
        head=halo(gid,cx,hy,s,halocol,cross=kind in('christ','judge'))
    else:
        head=ellipse(cx,hy,3.4*s,4.1*s)
    tun=[(-5,-12),(5,-12),(6,-3),(9.5,1),(8.8,4.5),(7,12),(-7,12),(-8.8,4.5),(-9.5,1),(-6,-3)]
    body=tpoly(tun,cx,cy,s,flip)
    mant=tpoly([(-5.4,-12.2),(-1.2,-12.2),(1.5,-5),(9.6,0.4),(9.2,4),(0,7),(-9,4),(-9.6,1),(-6.2,-3)],cx,cy,s,flip).intersection(body)
    if kind=='mary':
        veil=tpoly([(-4.6,-21.2),(4.6,-21.2),(5.8,-15),(6.2,-10),(3.5,-11.8),(-3.5,-11.8),(-6.2,-10),(-5.8,-15)],cx,cy,s,flip).difference(ellipse(cx,hy+0.6*s,2.9*s,3.5*s))
        add(gid,'B5' if mantle!='B5' else 'P0',veil)
    # arms
    if kind=='king' or kind=='prophet':
        for fl in (False,True):
            sl=tpoly([(-4.8,-11.5),(-8.5,-7),(-13,-6.2),(-13.2,-3.4),(-7.6,-3.4),(-4.2,-7.8)],cx,cy,s,fl)
            add(gid,mantle if fl else robe,sl.difference(body))
            add(gid,'F0',ellipse(*tf([(-14.4,-4.8)],cx,cy,s,fl)[0],1.7*s,1.5*s))
    elif kind in ('christ',):
        sl=tpoly([(4.8,-11.5),(8.6,-9),(10.4,-15),(8.6,-16.2),(6.8,-12),(4.4,-8)],cx,cy,s,flip)
        add(gid,robe,sl.difference(body)); add(gid,'F0',ellipse(*tf([(9.6,-17.2)],cx,cy,s,flip)[0],1.5*s,1.7*s))
        book=tpoly([(-8.6,-6),(-3.6,-6.8),(-3.2,-0.8),(-8.2,0)],cx,cy,s,flip)
        add(gid,'Y0',book); body=body.difference(book); mant=mant.difference(book)
        P(line_d(tf([(-7.6,-5.2),(-4.4,-5.7)],cx,cy,s,flip)),0.5,0.7); P(line_d(tf([(-6,-6.4),(-5.6,-0.6)],cx,cy,s,flip)),0.5,0.7)
    elif kind=='judge':
        for fl in (False,True):
            sl=tpoly([(-4.8,-11.5),(-9,-13),(-11.6,-19),(-9.6,-20.2),(-7,-15.4),(-4.2,-8)],cx,cy,s,fl)
            add(gid,mantle if fl else robe,sl.difference(body))
            hx,hy2=tf([(-11,-21.4)],cx,cy,s,fl)[0]
            add(gid,'F0',ellipse(hx,hy2,1.6*s,1.8*s)); dot(hx,hy2,0.45*s,'#8E0F2A',0.9)
    elif kind=='mary':
        sl=tpoly([(-4.8,-11.5),(-7.5,-6),(-3,-1.6),(-1.4,-3.4),(-4.6,-6.4)],cx,cy,s,flip)
        add(gid,mantle,sl.difference(body))
    add(gid,robe,body.difference(mant)); add(gid,mantle,mant)
    add(gid,'F0',head.difference(Point(0,0).buffer(0)) if kind!='mary' else ellipse(cx,hy+0.6*s,2.9*s,3.5*s))
    if kind=='king':
        crown=tpoly([(-3.9,-19.4),(-3.9,-23.2),(-2.5,-21.2),(-1.2,-24.4),(0,-21.4),(1.2,-24.4),(2.5,-21.2),(3.9,-23.2),(3.9,-19.4)],cx,cy,s,flip)
        add(gid,'Y0',crown)
        for x in (-2.2,0,2.2): dot(cx+x*s,cy-20.4*s,0.42*s,'#B0142F',0.9)
    for fl in (False,True):
        fx,fy=tf([(-3.2,13.2)],cx,cy,s,fl)[0]
        add(gid,'K0',ellipse(fx,fy,2.4*s,1.3*s))
    face_paint(cx,hy+(0.6*s if kind=='mary' else 0),s*(0.86 if kind=='mary' else 1),beard=kind in('king','christ','judge','prophet'))
    # the folds of the robe and mantle, in brown paint
    for a,b,c,d in [((-3,-10),(-1,-6),(0,-3),(3,1)),((5,-10),(5.4,-6),(6.4,-2),(8.4,1)),((-6,6),(-5.5,8.5),(-5,10.5),(-4.6,11.8)),((-2,6),(-2,8.5),(-1.8,10.5),(-1.6,11.8)),((2,6),(2,8.5),(2.2,10.5),(2.4,11.8)),((5.6,5.6),(5.4,8),(5.2,10),(5,11.8)),((-8,2.4),(-4,3.8),(0,4.4),(6,2.4))]:
        P(tcurve(a,b,c,d,cx,cy,s,flip),max(0.3,0.55*min(1,s)),0.6)

def standing(gid,cx,cy,s,robe,mantle,kind='prophet',flip=False,halocol='Y0'):
    """A standing figure. cy is the waist. kind: prophet (with a scroll), angel (wings), mary, christ."""
    hy=cy-14*s
    if kind=='angel':
        for fl in (False,True):
            w=tpoly([(-3,-10),(-9,-16),(-13,-17.5),(-12,-10),(-10,-2),(-6.5,4),(-4,-2)],cx,cy,s,fl)
            add(gid,'W1' if fl else 'G1',w)
            P(tcurve((-5,-8),(-8,-6),(-9.5,-2),(-7,2),cx,cy,s,fl),0.5,0.6); P(tcurve((-6,-11),(-9,-11),(-11,-9),(-11.5,-6),cx,cy,s,fl),0.5,0.6)
    head=halo(gid,cx,hy,s*0.92,halocol,cross=kind=='christ')
    body=tpoly([(-4.4,-9.8),(4.4,-9.8),(5.2,-2),(6.6,10),(7.6,19),(-7.6,19),(-6.6,10),(-5.2,-2)],cx,cy,s,flip)
    mant=tpoly([(-4.6,-10),(0.6,-10),(4,-1),(6.6,8),(-1,12),(-7,15),(-6.6,10),(-5.4,-2)],cx,cy,s,flip).intersection(body)
    if kind=='mary':
        veil=tpoly([(-4.2,-19),(4.2,-19),(5.2,-13),(5.6,-8.6),(-5.6,-8.6),(-5.2,-13)],cx,cy,s,flip).difference(ellipse(cx,hy+0.6*s,2.6*s,3.2*s))
        add(gid,'B5',veil)
    add(gid,robe,body.difference(mant)); add(gid,mantle,mant)
    add(gid,'F0',ellipse(cx,hy+(0.6*s if kind=='mary' else 0),(2.6 if kind=='mary' else 3.1)*s,(3.2 if kind=='mary' else 3.8)*s))
    # an arm across the chest and a hand
    hx,hy2=tf([(5.6,-3.6)],cx,cy,s,flip)[0]
    add(gid,'F0',ellipse(hx,hy2,1.4*s,1.3*s))
    if kind=='prophet':
        sc=tpoly([(5,-6),(7,-5),(-2,17),(-4.2,16)],cx,cy,s,flip)
        add(gid,'W2',sc)
        for t in (0.25,0.5,0.75):
            x1,y1=tf([(6-8*t,-5.5+22*t)],cx,cy,s,flip)[0]
            P(f"M{F(x1-1*s)} {F(y1-0.4*s)}l{F(2*s)} {F(0.8*s)}",0.45,0.7)
    for fl in (False,True):
        fx,fy=tf([(-2.6,20)],cx,cy,s,fl)[0]
        add(gid,'K0',ellipse(fx,fy,2.0*s,1.1*s))
    face_paint(cx,hy,s*0.86,beard=kind in('prophet','christ'),flip=flip)
    for a,b,c,d in [((-2.5,-7),(-2,0),(-2.4,8),(-3,18)),((1,-6),(1.6,2),(1.4,10),(1.8,18)),((4,0),(4.6,6),(5.4,12),(6,18)),((-5,12),(-2,13),(1,13.4),(5,12))]:
        P(tcurve(a,b,c,d,cx,cy,s,flip),max(0.28,0.5*min(1,s)),0.55)

def dove(gid,cx,cy,s,ang=0):
    b=affinity.rotate(unary_union([ellipse(0,0,4*s,1.8*s),Point(3.8*s,-1*s).buffer(1.5*s,resolution=8),Polygon([(-3.6*s,0),(-7*s,-1.8*s),(-7*s,1.8*s)])]),ang,origin=(0,0))
    b=affinity.translate(b,cx,cy); add(gid,'W2',b)
    w=affinity.translate(affinity.rotate(Polygon([(-1*s,-0.8*s),(2*s,-0.6*s),(-2*s,-5*s),(-4*s,-4.4*s)]),ang,origin=(0,0)),cx,cy)
    add(gid,'W1',w.difference(b)); 
    bx,by=affinity.rotate(Point(4.4*s,-1.4*s),ang,origin=(0,0)).coords[0]; dot(cx+bx,cy+by,0.35*s,'#2A1A10',0.9)

# ---------- medallion frames ----------
def pearl_ring(gid,shape,w=3.2,col='W0',n=None):
    """A band of white glass round a scene, painted with a row of pearls, as Chartres frames its scenes."""
    inner=shape.buffer(-w,join_style=2 if shape.area and shape.geom_type=='Polygon' and len(shape.exterior.coords)<8 else 1)
    band=shape.difference(inner)
    c=shape.centroid
    for part in split_ang(band,c.x,c.y,n or 8,rnd.uniform(0,1)): add(gid,col,part)
    # pearls along the middle of the band
    mid=shape.buffer(-w/2).exterior
    L=mid.length; k=int(L/3.4)
    for i in range(k):
        p=mid.interpolate(i*L/k); dots.append([CUR['g'],round(p.x,1),round(p.y,1),0.75,'#2A1A10',0.55])
    return inner

def ground_field(gid,region,spacing=12,red=0.05):
    addcells(gid,region,spacing,lambda c:'R0' if rnd.random()<red else blue())

def border(gid,L,w=11):
    """Lancet border: a band of small jewels with painted palmettes, then a white fillet."""
    inner=L.buffer(-w,join_style=2)
    band=L.difference(inner)
    cs=sorted(cells(band,9.5,rnd,jitter=0.25),key=lambda g:(g.centroid.y,g.centroid.x))
    seq=['R0','G0','R0','Y0','R1','B3']
    for i,c in enumerate(cs):
        add(gid,seq[i%len(seq)],c)
        if i%3==0:
            x,y=c.centroid.x,c.centroid.y
            P(f"M{F(x-2)} {F(y+2)}q2-5 4 0M{F(x)} {F(y+2)}v-3",0.5,0.6)
    fil_in=inner.buffer(-2.6,join_style=2)
    for part in split_h(inner.difference(fil_in),22,rnd.uniform(0,10)): add(gid,'W0',part)
    return fil_in

def rosette(gid,cx,cy,r):
    """The little four-petal fleurons that fill the blue between the scenes."""
    c=Point(cx,cy).buffer(r*0.32,resolution=8)
    for k in range(4):
        a=k*math.pi/2
        pe=ellipse(cx+math.cos(a)*r*0.62,cy+math.sin(a)*r*0.62,r*0.42,r*0.26,rot=math.degrees(a))
        add(gid,'R0' if k%2 else 'R2',pe.difference(c))
    add(gid,'Y0',c)
    return unary_union([c]+[ellipse(cx+math.cos(k*math.pi/2)*r*0.62,cy+math.sin(k*math.pi/2)*r*0.62,r*0.42,r*0.26,rot=k*90) for k in range(4)])

# ---------- scenes ----------
def scene_bg(gid,shape,col):
    addcells(gid,shape,11,lambda c:col if rnd.random()<0.85 else ('R1' if col=='R0' else 'B4'))

def scene(gid,shape,kind,cx,cy,r):
    taken=[]
    def T(geom): taken.append(geom); return geom
    s=r/26
    if kind=='annunciation':
        bg='R0'; inner=shape
        standing(gid,cx-r*0.38,cy+2*s,s*0.95,'W0','G0',kind='angel')
        standing(gid,cx+r*0.38,cy+2*s,s*0.95,'R1','B5',kind='mary',flip=True)
    elif kind=='nativity':
        bg='B1'
        bed=box(cx-r*0.72,cy+r*0.30,cx+r*0.72,cy+r*0.52); add(gid,'R2',bed)
        seated(gid,cx-r*0.05,cy+r*0.40,s*0.62,'W0','B5',kind='mary')
        crib=box(cx-r*0.42,cy-r*0.50,cx+r*0.42,cy-r*0.30); add(gid,'Y1',crib)
        add(gid,'W2',ellipse(cx,cy-r*0.58,r*0.30,r*0.11)); add(gid,'F0',Point(cx+r*0.27,cy-r*0.62).buffer(r*0.08))
        for xx in (-0.35,-0.12,0.12,0.35): P(line_d([(cx+r*xx,cy-r*0.49),(cx+r*xx,cy-r*0.31)]),0.5,0.6)
        add(gid,'Y0',Polygon([(cx+r*0.55+math.cos(k*math.pi/4)*(r*0.13 if k%2==0 else r*0.05),cy-r*0.78+math.sin(k*math.pi/4)*(r*0.13 if k%2==0 else r*0.05)) for k in range(8)]))
    elif kind=='enthroned':
        bg='R0'
        throne=box(cx-r*0.52,cy-r*0.18,cx+r*0.52,cy+r*0.62); add(gid,'Y1',throne.difference(box(cx-r*0.36,cy-r*0.5,cx+r*0.36,cy+r*0.5)))
        seated(gid,cx,cy+r*0.3,s*1.05,'W0','B5',kind='mary')
        seated(gid,cx,cy+r*0.02,s*0.46,'W2','Y0',kind='christ')
    elif kind=='magi':
        bg='B1'
        seated(gid,cx+r*0.35,cy+r*0.28,s*0.78,'W0','B5',kind='mary',flip=True)
        standing(gid,cx-r*0.36,cy+r*0.02,s*0.72,'G0','R1',kind='prophet')
        dot(cx-r*0.36,cy-r*0.5,r*0.05,'#E0A22E',1)
    elif kind=='entry':
        bg='R0'
        don=unary_union([ellipse(cx,cy+r*0.28,r*0.42,r*0.17),Polygon([(cx+r*0.30,cy+r*0.2),(cx+r*0.58,cy-r*0.05),(cx+r*0.66,cy+r*0.02),(cx+r*0.42,cy+r*0.34)])])
        add(gid,'W1',don)
        for xx in (-0.3,-0.12,0.15,0.3): add(gid,'W1',box(cx+r*xx-r*0.04,cy+r*0.38,cx+r*xx+r*0.04,cy+r*0.68))
        seated(gid,cx-r*0.05,cy+r*0.12,s*0.62,'W0','G0',kind='christ')
        tree=Point(cx-r*0.6,cy-r*0.45).buffer(r*0.2); add(gid,'G1',tree)
    elif kind=='supper':
        bg='B1'
        tab=box(cx-r*0.82,cy+r*0.06,cx+r*0.82,cy+r*0.30); add(gid,'W2',tab)
        for k,xx in enumerate((-0.52,0,0.52)):
            standing(gid,cx+r*xx,cy-r*0.02,s*0.55,['G0','W0','M0'][k],['R1','R0','Y0'][k],kind='christ' if xx==0 else 'prophet')
        add(gid,'Y0',ellipse(cx-r*0.3,cy+r*0.16,r*0.1,r*0.05)); add(gid,'Y0',ellipse(cx+r*0.3,cy+r*0.16,r*0.1,r*0.05))
    elif kind=='crucifixion':
        bg='B1'
        cross=unary_union([box(cx-r*0.07,cy-r*0.72,cx+r*0.07,cy+r*0.78),box(cx-r*0.48,cy-r*0.46,cx+r*0.48,cy-r*0.34)])
        add(gid,'G2',cross)
        add(gid,'F0',unary_union([ellipse(cx,cy-r*0.2,r*0.07,r*0.33),box(cx-r*0.44,cy-r*0.44,cx+r*0.44,cy-r*0.36)]))
        add(gid,'W2',box(cx-r*0.09,cy-r*0.02,cx+r*0.09,cy+r*0.12))
        halo(gid,cx,cy-r*0.55,s*0.55,'Y0',cross=True,headr=(3.0,3.6)); add(gid,'F0',ellipse(cx,cy-r*0.55,1.65*s,2.0*s))
        standing(gid,cx-r*0.62,cy+r*0.1,s*0.6,'R1','B5',kind='mary')
        standing(gid,cx+r*0.62,cy+r*0.1,s*0.6,'G0','R1',kind='prophet',flip=True)
    elif kind=='tomb':
        bg='R0'
        tomb=box(cx-r*0.7,cy+r*0.22,cx+r*0.7,cy+r*0.5); add(gid,'W1',tomb)
        for xx in (-0.45,-0.15,0.15,0.45): P(f"M{F(cx+r*xx)} {F(cy+r*0.28)}a{F(r*0.06)} {F(r*0.06)} 0 1 0 0.1 0",0.5,0.6)
        standing(gid,cx-r*0.36,cy-r*0.12,s*0.62,'W0','G1',kind='angel')
        standing(gid,cx+r*0.38,cy-r*0.12,s*0.62,'M0','B5',kind='mary',flip=True)
    return bg

BG={'annunciation':'R0','nativity':'B1','enthroned':'R0','magi':'B1','entry':'R0','supper':'B1','crucifixion':'B1','tomb':'R0','majesty':'R0'}
def medallion(gid,shape,kind,cx,cy,r):
    inner=pearl_ring(gid,shape)
    band=inner.difference(inner.buffer(-2.2))
    for part in split_ang(band,cx,cy,6,0.3): add(gid,'R1' if BG[kind]!='R0' else 'B4',part)
    core=inner.buffer(-2.2)
    scene_bg(gid,core,BG[kind])
    CUR['clip']=core
    if kind=='majesty':
        seated(gid,cx,cy+r*0.42,r/26*1.0,'W0','G0',kind='christ')
    else:
        scene(gid,core,kind,cx,cy,r)
    CUR['clip']=None

# ---------- the window ----------
STONE={}
outer=arch_poly(-146,146,-40,230,0.85)
LP=arch_poly(-124,-50,22,214,1.0)
LI=arch_poly(-38,38,0,214,1.0)
LJ=arch_poly(50,124,22,214,1.0)
RC=(0,-160)
centre=Point(*RC).buffer(18.5,resolution=28)
ringA=[Point(RC[0]+31.5*math.cos(a),RC[1]+31.5*math.sin(a)).buffer(6.6,resolution=14) for a in [k*math.pi/6-math.pi/2 for k in range(12)]]
ringB=[Point(RC[0]+50.5*math.cos(a),RC[1]+50.5*math.sin(a)).buffer(9.4,resolution=16) for a in [k*math.pi/6-math.pi/2 for k in range(12)]]
def quatre(cx,cy,r):
    return unary_union([Point(cx+math.cos(k*math.pi/2+math.pi/4)*r*0.48,cy+math.sin(k*math.pi/2+math.pi/4)*r*0.48).buffer(r*0.52,resolution=10) for k in range(4)])
ringQ=[quatre(RC[0]+40.5*math.cos(a),RC[1]+40.5*math.sin(a),4.6) for a in [k*math.pi/6-math.pi/2+math.pi/12 for k in range(12)]]
rose_open=unary_union([centre]+ringA+ringB+ringQ)
OPEN=unary_union([LP,LI,LJ,rose_open])

def begin(gid,cx,cy,ring):
    grp(gid,cx,cy,ring); CUR['g']=gid; return gid

def arch_halfwidth(xl,xr,ys,y):
    """Half the inside width of a pointed lancet (rf 1) at height y."""
    span=xr-xl; r=span; mid=(xl+xr)/2
    if y>=ys: return span/2
    dy=ys-y
    if dy>=r: return 0
    return max(0,(xl+r)-math.sqrt(r*r-dy*dy)-xl- (0)) and (mid-((xr-r)+math.sqrt(r*r-dy*dy)))*-1

# ===== Passion (left) =====
fP=None
g=begin('P-border',-87,90,3); fP=border(g,LP,8)
medsP=[(177,'supper'),(122,'crucifixion'),(67,'tomb'),(12,'majesty')]
circlesP=[Point(-87,y).buffer(25,resolution=28) for y,_ in medsP]
g=begin('P-ground',-87,90,0)
ground_field(g,fP.difference(unary_union([c.buffer(0.5) for c in circlesP])))
for y in (149.5,94.5,39.5):
    for x in (-111,-63):
        rosette(g,x,y,5.2)
rosette(g,-87,-22,6.2)
for (y,kind),c in zip(medsP,circlesP):
    g=begin(f'P-{kind}',-87,y,1)
    medallion(g,c.intersection(fP),kind,-87,y,25)

# ===== Life of Christ (middle) =====
g=begin('I-border',0,80,3); fI=border(g,LI,8)
medsI=[(180,'sq','annunciation'),(126,'c','nativity'),(72,'sq','magi'),(18,'c','entry'),(-34,'c','enthroned')]
shapesI=[]
for y,sh,kind in medsI:
    if sh=='sq': shapesI.append(box(-24,y-24,24,y+24))
    else: shapesI.append(Point(0,y).buffer(17.5 if y<0 else 26,resolution=28).intersection(fI))
g=begin('I-ground',0,80,0)
ground_field(g,fI.difference(unary_union([c.buffer(0.5) for c in shapesI])))
for y in (153,99,45):
    for x in (-23,23): rosette(g,x,y,4.6)
for (y,sh,kind),shp in zip(medsI,shapesI):
    g=begin(f'I-{kind}',0,y,1)
    medallion(g,shp,kind,0,y,24 if sh=='sq' else (26 if y>0 else 17.5))

# ===== Tree of Jesse (right) =====
JX=87
g=begin('J-border',JX,90,3); fJ=border(g,LJ,8)
rows=[(170,204),(136,170),(102,136),(68,102),(34,68)]
col_c=box(JX-15,34,JX+15,204)
g=begin('J-ground',JX,90,0)
side=fJ.intersection(box(-200,34,300,204)).difference(col_c)
# prophets' panels: red and blue in turn
for i,(y0,y1) in enumerate(rows):
    for sx,(xa,xb) in enumerate(((JX-27,JX-15),(JX+15,JX+27))):
        cell=fJ.intersection(box(xa-2,y0,xb+2,y1)).difference(col_c)
        col='R0' if (i+sx)%2==0 else 'B1'
        addcells(g,cell,9,lambda c,col=col: col if rnd.random()<0.88 else ('R1' if col=='R0' else 'B4'))
top=fJ.intersection(box(-200,-200,300,34))
addcells(g,top,11,lambda c:blue() if rnd.random()>0.06 else 'R0')
for y0,y1 in rows:
    addcells(g,col_c.intersection(box(0,y0,300,y1)),11,lambda c:blue() if rnd.random()>0.05 else 'R0')
# the prophets with their scrolls
for i,(y0,y1) in enumerate(rows):
    for sx,x in enumerate((JX-21,JX+21)):
        g=begin(f'J-prophet{i}{sx}',x,(y0+y1)/2,2)
        CUR['clip']=fJ.intersection(box(x-6.5,y0,x+6.5,y1))
        standing(g,x,(y0+y1)/2-1,0.48,['G0','M0','W0','Y1','G1'][(i+sx)%5],['R1','B5','G0','R0','W1'][(i*2+sx)%5],kind='prophet',flip=sx==0)
        CUR['clip']=None
        # a little painted arch over each prophet
        P(f"M{F(x-6)} {F(y0+8)}q6-7 12 0",0.6,0.55)
# the stem of the tree, rising from Jesse
g=begin('J-tree',JX,110,1)
stem=box(JX-2.2,40,JX+2.2,192)
add(g,'G0',stem)
for y0,y1 in rows[:-1]+[rows[-1]]:
    ym=y1-5
    for fl in (-1,1):
        br=LineString([(JX,ym),(JX+fl*6,ym-1),(JX+fl*11.5,ym-6),(JX+fl*12.5,ym-13),(JX+fl*10,ym-17),(JX+fl*7,ym-15)]).buffer(1.5,cap_style=2,join_style=1)
        add(g,'G1',br.intersection(col_c))
        # fleur-de-lys leaves in the corners
        lx,ly=JX+fl*11,ym-1
        for a in (-35,0,35):
            add(g,'W1' if a==0 else 'G0',ellipse(lx+fl*2*math.sin(math.radians(a)),ly-2.5*math.cos(math.radians(a))+1,1.2,2.8,rot=a).intersection(col_c))
# the kings, Mary and Christ, one above another
seq=[(136,170,'king','G0','R1'),(102,136,'king','R1','Y0'),(68,102,'king','W0','G0'),(34,68,'mary','R1','B5')]
for i,(y0,y1,kind,robe,mant) in enumerate(seq):
    g=begin(f'J-fig{i}',JX,(y0+y1)/2,2)
    CUR['clip']=col_c.intersection(box(0,y0,300,y1))
    seated(g,JX,y1-12.5,0.84,robe,mant,kind=kind)
    CUR['clip']=None
g=begin('J-christ',JX,10,2)
CUR['clip']=top
seated(g,JX,24,0.72,'W0','R0',kind='christ')
for (x,y,a) in ((JX-14,22,-60),(JX+14,22,240),(JX-16,6,-30),(JX+16,6,210),(JX-12,-8,10),(JX+12,-8,170),(JX,-17,90)):
    dove(g,x,y,0.85,a)
CUR['clip']=None
# Jesse asleep at the foot of the tree
g=begin('J-jesse',JX,187,2)
CUR['clip']=col_c.intersection(box(0,170,300,204))
add(g,'R2',box(JX-15,197,JX+15,204))
add(g,'Y1',box(JX-15,195,JX+15,197.5))
body=Polygon([(JX-9,186),(JX-4,184),(JX+6,186),(JX+14,190),(JX+14,195),(JX+2,195),(JX-8,193)])
add(g,'G0',body)
add(g,'M0',Polygon([(JX-4,184),(JX+3,185),(JX+9,195),(JX+1,195),(JX-6,190)]))
add(g,'W0',Polygon([(JX-15,186),(JX-9,183),(JX-8,193),(JX-15,193)]))
halo(g,JX-10.5,182,0.55,'Y0'); add(g,'F0',ellipse(JX-10.5,182,1.9,2.3))
face_paint(JX-10.5,182,0.5,beard=True)
add(g,'F0',ellipse(JX-13.5,186,1.3,1.1))
add(g,'K0',ellipse(JX+14.5,192,1.3,2))
for a,b,c,d in [((JX-2,187),(JX+2,189),(JX+6,191),(JX+10,193)),((JX-5,189),(JX-1,191),(JX+3,193),(JX+6,194.5))]:
    P(curve_d(a,b,c,d),0.5,0.6)
CUR['clip']=None

# ===== the rose =====
g=begin('R-centre',RC[0],RC[1],1)
scene_bg(g,centre,'R0')
CUR['clip']=centre
seated(g,RC[0],RC[1]+7.5,0.66,'W0','R1',kind='judge')
CUR['clip']=None
for k,c in enumerate(ringA):
    x,y=c.centroid.x,c.centroid.y
    g=begin(f'R-a{k}',x,y,2)
    addcells(g,c,5.5,lambda cc,k=k:'B1' if k%2 else 'R0')
    CUR['clip']=c
    if k%2==0:
        for fl in (-1,1): add(g,'W1',ellipse(x+fl*2.6,y+1,1.6,3.4,rot=fl*25))
        halo(g,x,y-0.6,0.42,'Y0'); add(g,'F0',ellipse(x,y-0.6,1.45,1.75))
        add(g,'W0',Polygon([(x-1.8,y+1.6),(x+1.8,y+1.6),(x+2.6,y+6.6),(x-2.6,y+6.6)]))
    else:
        add(g,'Y0',ellipse(x,y,3.0,2.2,rot=math.degrees(math.atan2(y-RC[1],x-RC[0]))))
        dot(x+0.9,y-0.4,0.4,'#2A1A10',0.9)
    CUR['clip']=None
for k,c in enumerate(ringB):
    x,y=c.centroid.x,c.centroid.y
    g=begin(f'R-b{k}',x,y,3)
    addcells(g,c,7,lambda cc,k=k:'R0' if k%2 else 'B1')
    CUR['clip']=c
    for j,dx in enumerate((-3.4,3.4)):
        add(g,['G0','W0','M0','Y1'][(k+j)%4],Polygon([(x+dx-3,y+1),(x+dx+3,y+1),(x+dx+3.8,y+9),(x+dx-3.8,y+9)]))
        halo(g,x+dx,y-2.4,0.5,'Y0'); add(g,'F0',ellipse(x+dx,y-2.4,1.7,2.05))
        dot(x+dx-0.6,y-2.7,0.25,'#2A1A10',0.9); dot(x+dx+0.6,y-2.7,0.25,'#2A1A10',0.9)
    CUR['clip']=None
for k,q in enumerate(ringQ):
    x,y=q.centroid.x,q.centroid.y
    g=begin(f'R-q{k}',x,y,3)
    add(g,'B3' if k%2 else 'R2',q.difference(Point(x,y).buffer(1.7)))
    add(g,'Y0',Point(x,y).buffer(1.7,resolution=8))

# ===== stone, iron and light =====
wall=outer
reveals=[L.buffer(7,join_style=2).intersection(outer) for L in (LP,LI,LJ)]
rose_disk=Point(*RC).buffer(63,resolution=40)
# ashlar joints, cut where the openings and their reveals are
cut=unary_union(reveals+[rose_disk.buffer(3)])
joints=[]
y=226; row=0
while y>-270:
    seg=LineString([(-150,y),(150,y)]).intersection(outer.buffer(-4)).difference(cut)
    for sg in getattr(seg,'geoms',[seg]):
        if sg.geom_type=='LineString' and sg.length>3: joints.append(line_d(list(sg.coords)))
    x=-150+(18 if row%2 else 0)
    while x<150:
        v=LineString([(x,y),(x,y-14)]).intersection(outer.buffer(-4)).difference(cut)
        for sg in getattr(v,'geoms',[v]):
            if sg.geom_type=='LineString' and sg.length>3: joints.append(line_d(list(sg.coords)))
        x+=36
    y-=14; row+=1
# plate tracery joints radiating in the rose
for k in range(12):
    a=k*math.pi/6-math.pi/2+math.pi/12
    seg=LineString([(RC[0]+20*math.cos(a),RC[1]+20*math.sin(a)),(RC[0]+63*math.cos(a),RC[1]+63*math.sin(a))]).difference(rose_open.buffer(2))
    for sg in getattr(seg,'geoms',[seg]):
        if sg.geom_type=='LineString' and sg.length>2: joints.append(line_d(list(sg.coords)))
colonnettes=[]
for x in (-44,44):
    colonnettes.append([path_of(box(x-2.6,26,x+2.6,212)), path_of(Polygon([(x-5,26),(x+5,26),(x+3.6,18),(x-3.6,18)])), path_of(box(x-4.4,206,x+4.4,214))])
bars=[]
for y in (149.5,94.5,39.5): bars.append(f"M-124 {y}H-50")
for y in (153,99,45,-9): bars.append(f"M-38 {y}H38")
for y in (34,68,102,136,170): bars.append(f"M50 {y}H124")
for x in (JX-15,JX+15): bars.append(f"M{x} 34V214")
data={
 'vb':[-160,-272,320,504],
 'pal':PAL,
 'groups':[groups[k] for k in order],
 'pieces':pieces,
 'paint':paint,
 'dots':dots,
 'outer':path_of(outer),
 'outerIn':path_of(outer.buffer(-4,join_style=2)),
 'reveals':[path_of(r) for r in reveals],
 'lancets':[path_of(L) for L in (LP,LI,LJ)],
 'rose':path_of(rose_open),
 'roseDisk':path_of(rose_disk),
 'open':path_of(OPEN),
 'joints':''.join(joints),
 'colonnettes':colonnettes,
 'hoods':[path_of(L.buffer(9,join_style=2).difference(L.buffer(7,join_style=2)).intersection(outer)) for L in (LP,LI,LJ)],
 'sill':path_of(box(-146,214,146,230)),
 'bars':''.join(bars),
 'panes':[path_of(c) for c in cells(outer.buffer(-3,join_style=2).difference(OPEN.buffer(1.5)),62,random.Random(5),jitter=0.3,minarea=20)],
}
json.dump(data,open('data.json','w'))
print(len(pieces),'pieces',len(paint),'paint',len(dots),'dots',len(groups),'groups', len(json.dumps(data)))
