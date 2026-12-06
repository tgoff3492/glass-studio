import math, random
from shapely.geometry import Polygon, Point, MultiPoint, LineString, box
from shapely.ops import voronoi_diagram, unary_union
from shapely import affinity

def arch_poly(xl,xr,ys,ybot,rf,n=40):
    span=xr-xl; r=span*rf; mid=(xl+xr)/2; cxL=xl+r; cxR=xr-r
    apy=ys-math.sqrt(r*r-(mid-cxR)**2)
    pts=[(xl,ybot),(xl,ys)]
    aL=math.atan2(apy-ys,mid-cxL); a0=-math.pi
    for i in range(1,n+1):
        a=a0+(aL-a0)*i/n; pts.append((cxL+r*math.cos(a),ys+r*math.sin(a)))
    aR=math.atan2(apy-ys,mid-cxR)
    for i in range(1,n+1):
        a=aR+(0-aR)*i/n; pts.append((cxR+r*math.cos(a),ys+r*math.sin(a)))
    pts.append((xr,ybot))
    return Polygon(pts)

def _pair(a,b):
    sb=str(b); return str(a)+('' if sb.startswith('-') else ' ')+sb

def path_of(geom,tol=0.4):
    out=[]
    for g in getattr(geom,'geoms',[geom]):
        if g.is_empty or g.geom_type!='Polygon': continue
        g=g.simplify(tol,preserve_topology=True)
        for ring in [g.exterior]+list(g.interiors):
            cs=[(round(x),round(y)) for x,y in list(ring.coords)[:-1]]
            ded=[]
            for p in cs:
                if not ded or ded[-1]!=p: ded.append(p)
            if len(ded)>1 and ded[0]==ded[-1]: ded.pop()
            if len(ded)<3: continue
            px,py=ded[0]; rel=[]
            for x,y in ded[1:]:
                rel.append(_pair(x-px,y-py)); px,py=x,y
            out.append('M'+_pair(*ded[0])+'l'+' '.join(rel).replace(' -','-')+'z')
    return ''.join(out)

def F(v):
    s=f"{v:.1f}"
    s=s.rstrip('0').rstrip('.') if '.' in s else s
    return '0' if s in ('-0','') else s

def line_d(pts):
    return 'M'+' '.join(f"{F(x)} {F(y)}" for x,y in pts[:1])+''.join(f"L{F(x)} {F(y)}" for x,y in pts[1:])

def curve_d(p0,c1,c2,p1):
    return f"M{F(p0[0])} {F(p0[1])}C{F(c1[0])} {F(c1[1])} {F(c2[0])} {F(c2[1])} {F(p1[0])} {F(p1[1])}"

def cells(region, spacing, rnd, jitter=0.38, minarea=2.5):
    if region.is_empty: return []
    minx,miny,maxx,maxy=region.bounds
    pts=[]; y=miny-spacing; row=0
    while y<maxy+spacing:
        x=minx-spacing+(spacing/2 if row%2 else 0)
        while x<maxx+spacing:
            pts.append((x+rnd.uniform(-jitter,jitter)*spacing,y+rnd.uniform(-jitter,jitter)*spacing)); x+=spacing
        y+=spacing*0.87; row+=1
    vd=voronoi_diagram(MultiPoint(pts),envelope=box(minx-80,miny-80,maxx+80,maxy+80))
    out=[]
    for c in vd.geoms:
        g=c.intersection(region)
        if g.is_empty: continue
        for gg in getattr(g,'geoms',[g]):
            if gg.geom_type=='Polygon' and gg.area>=minarea: out.append(gg)
    return out

def ellipse(cx,cy,rx,ry,rot=0,res=16):
    e=affinity.scale(Point(0,0).buffer(1,resolution=res),rx,ry)
    if rot: e=affinity.rotate(e,rot,origin=(0,0))
    return affinity.translate(e,cx,cy)

def poly(pts): return Polygon(pts).buffer(0)

def split_h(g,step,offset=0):
    """Cut a long strip into pieces, the way a glazier would cut a band."""
    minx,miny,maxx,maxy=g.bounds; out=[]; y=miny+offset
    while y<maxy:
        s=g.intersection(box(minx-1,y,maxx+1,y+step))
        for gg in getattr(s,'geoms',[s]):
            if gg.geom_type=='Polygon' and gg.area>1: out.append(gg)
        y+=step
    return out

def split_ang(g,cx,cy,n,a0=0):
    out=[]
    for k in range(n):
        a1=a0+2*math.pi*k/n; a2=a0+2*math.pi*(k+1)/n
        w=Polygon([(cx,cy)]+[(cx+500*math.cos(a1+(a2-a1)*t/6),cy+500*math.sin(a1+(a2-a1)*t/6)) for t in range(7)])
        s=g.intersection(w)
        for gg in getattr(s,'geoms',[s]):
            if gg.geom_type=='Polygon' and gg.area>1: out.append(gg)
    return out
