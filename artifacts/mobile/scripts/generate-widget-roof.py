"""Rasterize the Group house's exact rounded SVG path for native widget images.
Run from the repository root with Python + Pillow; no design geometry is duplicated.
"""
import base64, io, json, math, re, subprocess
from pathlib import Path
from PIL import Image, ImageDraw
mobile = Path(__file__).resolve().parents[1]
source = mobile / 'lib/houseMonitorRoof.ts'
js = f"import({json.dumps(source.as_uri())}).then(x=>console.log(JSON.stringify(x)))"
g = json.loads(subprocess.check_output(['node', '--experimental-strip-types', '-e', js], text=True))
tokens = re.findall(r'[A-Za-z]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?', g['HOUSE_MONITOR_ROOF_PATH'])
points=[]; i=0; current=(0,0)
while i<len(tokens):
    op=tokens[i];i+=1
    if op in ('M','L'):
        current=tuple(map(float,tokens[i:i+2]));i+=2;points.append(current)
    elif op=='A':
        rx,ry,rotation,large,sweep,x,y=map(float,tokens[i:i+7]);i+=7
        x0,y0=current;dx=(x0-x)/2;dy=(y0-y)/2
        factor=math.sqrt(max(0,(rx*rx-dx*dx-dy*dy)/(dx*dx+dy*dy)))
        if bool(large)==bool(sweep):factor=-factor
        cx=(x0+x)/2+factor*dy;cy=(y0+y)/2-factor*dx
        start=math.atan2(y0-cy,x0-cx);end=math.atan2(y-cy,x-cx)
        delta=(end-start)%(2*math.pi)
        if not sweep:delta-=2*math.pi
        for step in range(1,65):
            angle=start+delta*step/64;points.append((cx+rx*math.cos(angle),cy+ry*math.sin(angle)))
        current=(x,y)
    elif op!='Z':raise ValueError(op)
a,b,c,d,e,f=map(float,re.findall(r'-?\d+(?:\.\d+)?',g['HOUSE_MONITOR_ROOF_TRANSFORM']))
scale=4;w=round(g['HOUSE_MONITOR_ROOF_WIDTH']*scale);h=round(g['HOUSE_MONITOR_ROOF_HEIGHT']*scale)
polygon=[((a*x+c*y+e)*scale,(b*x+d*y+f)*scale) for x,y in points]
result={}
Path('/tmp/sweetmate-widget-preview').mkdir(parents=True, exist_ok=True)
for name,color in [('white',(255,255,255,255)),('dark',(32,32,32,255))]:
    image=Image.new('RGBA',(w,h));ImageDraw.Draw(image).polygon(polygon,fill=color)
    buf=io.BytesIO();image.save(buf,format='PNG');result[name]=base64.b64encode(buf.getvalue()).decode()
    image.save('/tmp/sweetmate-widget-preview/roof-'+name+'.png')
(mobile/'lib/widgetRoofImages.ts').write_text('// Generated from houseMonitorRoof.ts by scripts/generate-widget-roof.py.\nexport const widgetRoofImages = '+json.dumps(result)+';\n')
