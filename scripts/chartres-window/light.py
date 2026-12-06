"""Light coming through the window: shafts of coloured light and pools of colour on the frosted glass.
All in the window's own units (viewBox -160 -272 320 504), so the app and the mock-up place them the same way."""
import json
# shafts: x of the top edge (at y 120, hidden behind the window) and the bottom edge (at y 760)
SHAFTS=[
 # lancet,  top x0,x1,   bottom x0,x1, colour, opacity
 ('P', -118,-56,  -96, 40,  '#5C86FF', 0.30),
 ('P', -104,-90,  -40,  -4, '#FF5A6E', 0.20),
 ('I',  -34, 34,   10, 170, '#FFD27A', 0.32),
 ('I',   -8, 10,   70, 104, '#FFFFFF', 0.22),
 ('J',   56,118,  150, 300, '#6A92FF', 0.28),
 ('J',   80, 96,  200, 236, '#FF6A7A', 0.18),
 ('R',  -40, 40,   60, 250, '#B9A7FF', 0.12),
]
POOLS=[  # cx, cy, rx, ry, colour, opacity
 (-60, 650, 120, 46, '#4F7BFF', 0.22),
 ( 60, 690, 110, 40, '#FF4E66', 0.16),
 (150, 640,  90, 36, '#FFC45E', 0.18),
 (-150,700,  80, 30, '#58A06A', 0.12),
]
def shafts():
    """Each shaft is three layered beams, wide to narrow, so its edges fade softly."""
    out=[]
    for i,(l,a,b,c,d,col,op) in enumerate(SHAFTS):
        top=120 if l!='R' else -150
        for f in (1.0,0.62,0.28):
            ma,mb=(a+b)/2,(c+d)/2; ha,hb=(b-a)/2*f,(d-c)/2*f
            out.append({'d':f"M{round(ma-ha,1)} {top}L{round(ma+ha,1)} {top}L{round(mb+hb,1)} 760L{round(mb-hb,1)} 760Z",'c':col,'o':round(op*0.42,3)})
    return out
json.dump({'shafts':shafts(),'pools':[dict(cx=a,cy=b,rx=c,ry=d,c=e,o=f) for a,b,c,d,e,f in POOLS]},open('light.json','w'),indent=1)
