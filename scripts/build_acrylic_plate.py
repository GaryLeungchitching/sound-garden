"""Create editable, outlined front-panel artwork from local campus geometry.

This is layout artwork, not a confirmed mechanical cutting drawing.
"""
import base64
from collections import defaultdict
import io
import json
import math
from pathlib import Path
import shutil
import sys
from xml.sax.saxutils import escape
import zipfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT/'tmp'/'plate_pydeps'))
import fitz
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from PIL import Image

BASE = ROOT/'亚克力地图排版草图'
ASSEMBLY = '--assembly' in sys.argv
OUT = BASE/'装配效果参考版_v2' if ASSEMBLY else BASE
OUT.mkdir(exist_ok=True)
if ASSEMBLY and not (OUT/'清华官方标识来源.pdf').exists():
    shutil.copy2(BASE/'清华官方标识来源.pdf',OUT/'清华官方标识来源.pdf')
W,H = 320,240
FONTS = {
    False: TTFont('C:/Windows/Fonts/msyh.ttc',fontNumber=0),
    True: TTFont('C:/Windows/Fonts/msyhbd.ttc',fontNumber=0)
}
GEO = json.loads((ROOT/'assets/tsinghua-campus-geodata.json').read_text(encoding='utf-8'))
FEATURES=GEO['features']
WEST,EAST,NORTH,SOUTH = 116.3074,116.3325,40.0062,39.9968
MX,MY,MW,MH = 18,55,284,134
COS=math.cos(math.radians(40))
SCALE=min(MW/((EAST-WEST)*COS),MH/(NORTH-SOUTH))
DX=(MW-(EAST-WEST)*COS*SCALE)/2
DY=(MH-(NORTH-SOUTH)*SCALE)/2

def project(lon,lat):
    return [MX+DX+(lon-WEST)*COS*SCALE, MY+DY+(NORTH-lat)*SCALE]

POINTS=[
    {'id':'west-gate','name':'西门','geo':[116.3093191,39.9986019]},
    {'id':'old-gate','name':'二校门','geo':[116.3182903,39.9997127]},
    {'id':'new-civil','name':'新土木馆','geo':[116.32349,40.00274]}
]
for p in POINTS:p['center']=project(*p['geo'])
POINTS.append({'id':'sow','name':'开始播种','center':[160,207]})

def text(s,x,y,size,fill,anchor='start',bold=False):
    font=FONTS[bold]; glyphs=font.getGlyphSet(); cmap=font.getBestCmap()
    upem=font['head'].unitsPerEm
    advance=sum(font['hmtx'].metrics[cmap[ord(c)]][0] for c in s)
    start=x-advance*size/upem*({'start':0,'middle':.5,'end':1}[anchor])
    pieces=[];at=0
    for c in s:
        glyph=cmap[ord(c)]; pen=SVGPathPen(glyphs)
        glyphs[glyph].draw(pen)
        pieces.append(f'<path d="{pen.getCommands()}" transform="translate({at} 0)"/>')
        at+=font['hmtx'].metrics[glyph][0]
    return f'<g aria-label="{escape(s)}" fill="{fill}" transform="translate({start:.4f} {y:.4f}) scale({size/upem:.7f} {-size/upem:.7f})">'+''.join(pieces)+'</g>'

def nativepath(coords,closed=False):
    return 'M'+'L'.join(f'{x:.3f},{y:.3f}' for x,y in coords)+('Z' if closed else '')

def mask_path(image):
    # Trace the supplied official raster only; no invented seal lettering.
    gray=image.convert('L'); bw=gray.point(lambda p:255 if p<185 else 0)
    bbox=bw.getbbox(); bw=bw.crop(bbox); pix=bw.load(); w,h=bw.size
    edges=defaultdict(list)
    def inside(x,y):return 0<=x<w and 0<=y<h and pix[x,y]!=0
    for y in range(h):
        for x in range(w):
            if not inside(x,y):continue
            if not inside(x,y-1):edges[(x,y)].append((x+1,y))
            if not inside(x+1,y):edges[(x+1,y)].append((x+1,y+1))
            if not inside(x,y+1):edges[(x+1,y+1)].append((x,y+1))
            if not inside(x-1,y):edges[(x,y+1)].append((x,y))
    loops=[]
    while edges:
        start=next(iter(edges)); current=start; points=[start]
        while True:
            nxt=edges[current].pop()
            if not edges[current]:del edges[current]
            current=nxt
            if current==start:break
            points.append(current)
        if len(points)<4:continue
        keep=[]
        for i,p in enumerate(points):
            a,b=points[i-1],points[(i+1)%len(points)]
            if (p[0]-a[0])*(b[1]-p[1]) != (p[1]-a[1])*(b[0]-p[0]):keep.append(p)
        loops.append(nativepath(keep,True))
    return ''.join(loops),w,h

seal,sw,sh=mask_path(Image.open(BASE/'Image81.jpg'))
school,nw,nh=mask_path(Image.open(BASE/'Image82.jpg'))

def official_mark(ink):
    return (f'<g id="official-mark" fill="{ink}" fill-rule="evenodd">'
            f'<path d="{seal}" transform="translate(16 16) scale({22/sw} {22/sh})"/>'
            f'<path d="{school}" transform="translate(44 17) scale({48/nw} {48/nw})"/>'
            '</g>'+text('TSINGHUA UNIVERSITY',44,39,2.9,ink))

def area(coords):
    return abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(coords,coords[1:])))/2

def simplify(points, tolerance=.9):
    if len(points)<3:return points
    a,b=points[0],points[-1]; vx,vy=b[0]-a[0],b[1]-a[1]
    length=math.hypot(vx,vy)
    distances=[abs(vy*p[0]-vx*p[1]+b[0]*a[1]-b[1]*a[0])/length if length else math.dist(p,a) for p in points]
    index=max(range(len(points)),key=distances.__getitem__)
    if distances[index]<=tolerance:return [a,b]
    return simplify(points[:index+1],tolerance)[:-1]+simplify(points[index:],tolerance)

def clip_segment(a,b):
    dx,dy=b[0]-a[0],b[1]-a[1];lo,hi=0.,1.
    for p,q in [(-dx,a[0]-MX),(dx,MX+MW-a[0]),(-dy,a[1]-MY),(dy,MY+MH-a[1])]:
        if not p:
            if q<0:return None
            continue
        t=q/p
        if p<0:lo=max(lo,t)
        else:hi=min(hi,t)
        if lo>hi:return None
    return [[a[0]+lo*dx,a[1]+lo*dy],[a[0]+hi*dx,a[1]+hi*dy]]

def campus_map(ink,mono):
    if ASSEMBLY:return assembly_map(ink,mono)
    # Only four backbone roads; deliberately omit all buildings and minor ways.
    paths=[]
    for f in FEATURES:
        t=f['tags']
        if not t.get('highway') or t.get('name') not in ('清华路','学堂路','新民路','至善路'):continue
        points=simplify([project(*p) for p in f['coordinates']])
        for a,b in zip(points,points[1:]):
            segment=clip_segment(a,b)
            if not segment or math.dist(*segment)<.1:continue
            paths.append(f'<path d="{nativepath(segment)}" fill="none" stroke="{ink}" stroke-width=".7"/>')
    labels=[]
    for s,x,y in [('清华路',94,177),('学堂路',192,126),('新民路',223,90),('至善路',245,65)]:
        labels.append(text(s,x,y,3.2,ink,'middle'))
    return '<g id="simplified-main-roads" stroke-linejoin="round" stroke-linecap="round">'+''.join(paths)+''.join(labels)+'</g>'

def clipped_line(points):
    paths=[]
    for a,b in zip(points,points[1:]):
        seg=clip_segment(a,b)
        if seg and math.dist(*seg)>.08:paths.append(nativepath(seg))
    return ''.join(paths)

def landmark_icons(ink,bg):
    """Small schematic landmark elevations, not additional geographic pins."""
    items=[]
    for p in POINTS[:3]:
        x,y=p['center']; y-=23
        items.append(f'<rect x="{x-13}" y="{y-11}" width="26" height="14" rx="1.5" fill="{bg}"/>')
        if p['id']=='old-gate':
            # Central arch, paired pillars, two small side arches, stepped cornice.
            d='M-12 0H12M-10 0V-6H-5V-12H5V-6H10V0 M-6-12H6M-7-10H7 M-4 0V-6C-4-11 4-11 4-6V0 M-9 0V-3C-9-5-6-5-6-3V0 M6 0V-3C6-5 9-5 9-3V0 M-5 0V-10M5 0V-10 M-3-12V-13H3V-12'
        elif p['id']=='west-gate':
            d='M-11 0H11M-10 0V-7H-6V-11H6V-7H10V0 M-6 0V-11 M6 0V-11 M-4 0V-6H4V0 M-6-8H6 M-2-9H2'
        else:
            d='M-11 0H11M-10 0V-11H5V0 M5-7H11V0 M-11-11H6 M-8-9H3M-8-6H3M-8-3H3 M-7-9V0M-3-9V0M1-9V0 M7-5H9M7-3H9'
        items.append(f'<path d="{d}" transform="translate({x} {y})" fill="none" stroke="{ink}" stroke-width=".32" stroke-linejoin="round" stroke-linecap="round"/>')
    return '<g id="three-landmark-schematic-icons">'+''.join(items)+'</g>'

def assembly_map(ink,mono):
    """Medium-detail campus plan resembling the approved assembly rendering."""
    roads_color='#96bee7' if not mono else '#000000'
    fine_color='#638bb4' if not mono else '#000000'
    lake_color='#82afd3' if not mono else '#000000'
    water=[];buildings=[];minor=[];major=[]
    main={'清华路','学堂路','新民路','至善路','近春路','熙春路','明德路'}
    for f in FEATURES:
        t=f['tags']; raw=f['coordinates'];points=[project(*p) for p in raw]
        if not any(MX-5<x<MX+MW+5 and MY-5<y<MY+MH+5 for x,y in points):continue
        closed=raw[0]==raw[-1]
        fully_inside=all(MX+1<x<MX+MW-1 and MY+1<y<MY+MH-1 for x,y in points)
        if t.get('natural')=='water' and closed and fully_inside and area(points)>5:
            d=nativepath(simplify(points,.25),True)
            water.append(f'<path d="{d}" fill="{("none" if mono else "#213c59")}" stroke="{lake_color}" stroke-width=".27"/>')
        if t.get('building') and closed and fully_inside and (area(points)>=24 or f['id']==1178099039):
            d=nativepath(simplify(points,.18),True)
            special=f['id']==1178099039
            buildings.append(f'<path d="{d}" fill="none" stroke="{roads_color if special else fine_color}" stroke-width="{.45 if special else .25}"/>')
        kind=t.get('highway')
        if kind in ('motorway','motorway_link','trunk','platform','construction','steps'):continue
        length=sum(math.dist(a,b) for a,b in zip(points,points[1:]))
        if kind and t.get('name') in main:
            d=clipped_line(simplify(points,.38))
            major.append(f'<path d="{d}" stroke="{roads_color}" stroke-width=".7"/>')
        elif kind in ('residential','unclassified','pedestrian','service','cycleway') and length>=14:
            d=clipped_line(simplify(points,.35))
            minor.append(f'<path d="{d}" stroke="{fine_color}" stroke-width=".25"/>')
    output='<g id="campus-water">'+''.join(water)+'</g>'
    output+='<g id="major-building-outlines">'+''.join(buildings)+'</g>'
    output+='<g id="campus-road-network" fill="none" stroke-linecap="round" stroke-linejoin="round">'+''.join(minor)+''.join(major)+'</g>'
    bg='#ffffff' if mono else '#172b49'
    for s,x,y in [('清华路',94,177),('学堂路',184,137),('新民路',225,79),('至善路',251,62)]:
        output+=f'<rect x="{x-6.8}" y="{y-3}" width="13.6" height="4.2" rx=".7" fill="{bg}"/>'
        output+=text(s,x,y,2.65,roads_color,'middle')
    return output+landmark_icons(roads_color,bg)

def markers(ink,bg):
    items=[]
    for p in POINTS:
        x,y=p['center']; sow=p['id']=='sow';r=8.5 if sow else 7.5
        items.append(f'<circle id="point-{p["id"]}" cx="{x:.3f}" cy="{y:.3f}" r="{r+2}" fill="{bg}"/>')
        items.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{r}" fill="{bg}" stroke="{ink}" stroke-width=".45"/>')
        items.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="1.2" fill="{ink}"/>')
        if sow:
            items.append(text(p['name'],x,231,6.8,ink,'middle',True))
            items.append(f'<path d="M20 212H126M194 212H300" stroke="{ink}" stroke-width=".25" opacity=".5"/>')
        else:
            if ASSEMBLY:
                width=len(p['name'])*6.3+6
                items.append(f'<rect x="{x-width/2:.3f}" y="{y+11:.3f}" width="{width}" height="10.5" rx="2.1" fill="{bg}" stroke="{ink}" stroke-width=".3"/>')
                items.append(text(p['name'],x,y+18.7,6.0,ink,'middle',True))
                continue
            # Solid patches keep map lines from running through the large labels.
            width=len(p['name'])*6.5+4
            items.append(f'<rect x="{x+11:.3f}" y="{y-5.2:.3f}" width="{width}" height="9.2" rx="1" fill="{bg}"/>')
            items.append(text(p['name'],x+13,y+2.2,6.2,ink,bold=True))
    return ''.join(items)

def make_svg(mode):
    mono=mode=='mono';guide=mode=='guide'
    ink='#000000' if mono else '#ffffff'
    bg='#ffffff' if mono else ('#172b49' if ASSEMBLY else '#10253c')
    parts=[f'<svg xmlns="http://www.w3.org/2000/svg" width="320mm" height="240mm" viewBox="0 0 320 240">',
      '<title>清华声音花园亚克力顶板排版草图 320×240mm</title>',
      '<desc>正像。地图依据本地OSM几何，文字已转曲。校徽校名由官方PDF图像二值转描。孔径未定，图案圆圈不是切割线。</desc>',
      '<defs><clipPath id="map-clip"><rect x="18" y="55" width="284" height="134" rx="2"/></clipPath></defs>',
      f'<rect id="background" width="320" height="240" fill="{bg}"/>',
      official_mark(ink),
      f'<path d="M16 47H304" stroke="{ink}" stroke-width=".3" opacity=".7"/>',
      f'<path d="M292 17V34M288.5 22L292 17L295.5 22" fill="none" stroke="{ink}" stroke-width=".4"/>',
      text('N',292,14,3.3,ink,'middle',True),
      campus_map(ink,mono),markers(ink,bg),
      text('© OpenStreetMap contributors · ODbL',16,236,1.7,ink)]
    if ASSEMBLY:
        parts.insert(5,f'<rect id="decorative-border-NOT-CUT" x="5.5" y="5.5" width="309" height="229" rx="3" fill="none" stroke="{("#000000" if mono else "#638bb4")}" stroke-width=".25"/>')
    if guide:
        parts.append('<g id="layout-guides-NOT-CUT" stroke="#ffb75e" stroke-width=".25" fill="none">')
        for p in POINTS:
            x,y=p['center']
            parts += [f'<path d="M{x-11} {y}H{x+11}M{x} {y-11}V{y+11}"/>',
                      f'<circle cx="{x}" cy="{y}" r="10" stroke-dasharray="1 .7"/>']
        parts.append('</g>')
        parts.append(text('定位草图 / 孔径待实物确认 / 非切割文件',304,43,2.6,'#ffb75e','end'))
    parts.append('</svg>')
    return ''.join(parts)

names={'color':'01_正面印刷排版_深蓝底_320x240mm','mono':'02_单色雕刻图样_正像_非切割','guide':'03_按钮中心定位_孔径待定_非切割'}
pdf=fitz.open()
for mode,name in names.items():
    svg=make_svg(mode)
    assert '<text' not in svg and 'font-family' not in svg
    svgpath=OUT/(name+'.svg');svgpath.write_text(svg,encoding='utf-8')
    src=fitz.open(stream=svg.encode(),filetype='svg')
    one=fitz.open(stream=src.convert_to_pdf(),filetype='pdf')
    assert abs(one[0].rect.width-320/25.4*72)<.2
    pdf.insert_pdf(one)
    if mode=='color':
        one[0].get_pixmap(dpi=150,alpha=False).save(OUT/'正面排版预览.png')
        one[0].get_pixmap(dpi=300,alpha=False).save(OUT/'01_正面印刷排版_300dpi.png')
pdf.set_metadata({'title':'清华声音花园亚克力顶板排版草图','author':'Sound Garden project','subject':'正面排版、单色图样、中心定位；孔径未确认'})
pdf.save(OUT/'亚克力顶板_厂家排版草图_三页.pdf',garbage=4,deflate=True)

coords={p['name']:{'x_mm_from_left':round(p['center'][0],2),'y_mm_from_top':round(p['center'][1],2),'hole_diameter_mm':None} for p in POINTS}
(OUT/'按钮中心坐标.json').write_text(json.dumps(coords,ensure_ascii=False,indent=2),encoding='utf-8')
rows=['位置,X距左边(mm),Y距上边(mm),孔径(mm)']
rows += [f'{name},{v["x_mm_from_left"]},{v["y_mm_from_top"]},待确认' for name,v in coords.items()]
(OUT/'按钮中心坐标.csv').write_text('\n'.join(rows),encoding='utf-8-sig')

notes='''清华声音花园 - 亚克力顶板排版草图

一、版式与尺寸
本稿为正面正读图，暂按320×240mm制作，1:1的SVG/PDF用于厂家排版与询价。
图案按北向上、等比例地理投影简化，西门、二校门、新土木馆来自现有网页的WGS84点位。
上方为清华官方校徽和标准中文校名；下方为“开始播种”。
本稿只涉及顶板，不包含四块侧板展开图、板厚补偿或粘接结构尺寸。

二、文件用途
01 SVG/PNG：深蓝底白色图案，适合UV彩印排版预览；具体白墨打底与印刷顺序由厂家确认。
02 SVG：黑白单色雕刻图样。黑色代表待雕刻/印刷区域，白色为背景，不代表切穿材料。
03 SVG：按钮中心定位示意，橙色十字和虚线为辅助标记，不能作为印刷内容或切割线。
三页PDF依次为以上三版，页面尺寸均为320×240mm，打印时选实际尺寸/100%，勿适应纸张。
CSV/JSON：四个中心坐标，以板左上角为(0,0)，向右X增加、向下Y增加。

三、请厂家确认后再加工
1. 这是排版草图，不是已确认的机械切割图；装饰圆圈不等于按钮孔径。
2. 按钮圆帽和模块背面固定支架须实测；孔径、公差、USB走线口和外轮廓由厂家与实物确认。
3. 激光雕刻通过去除/改变表面形成单色效果，不会打印深蓝底色；深蓝底效果须选对应板材或采用UV彩印。
4. 文件是正像；若做背面UV打印/背雕，由厂家按工艺镜像。不要直接将正像背印。
5. 所有普通文字均已转曲；校徽与中文校名字形来自官方PDF的原始图片，经二值转描为路径，保留来源文件供厂家对照。细节极小，雕刻前建议做局部样。
6. 极简地图只保留清华路、学堂路、新民路、至善路四条主干道路的简化单线与三个地点，不画建筑、水系、支路；适用于交互台面，不作为导航图。

四、来源
校园道路/建筑：本项目 assets/tsinghua-campus-geodata.json。
地图数据 © OpenStreetMap contributors，ODbL-1.0；https://www.openstreetmap.org/copyright
官方标识PDF：https://www.tsinghua.edu.cn/__local/7/C1/9D/EDEBE103A9F77575927C44D5BD7_7BBDBA09_AD58A.pdf （第15页）
校徽与标准字参考：https://vi.tsinghua.edu.cn/gk/xxbz/xh.htm

按钮中心坐标（mm，孔径均待实物确认）：
'''+''.join(f'{k}: X={v["x_mm_from_left"]}, Y={v["y_mm_from_top"]}\n' for k,v in coords.items())
if ASSEMBLY:
    notes=notes.replace('极简地图只保留清华路、学堂路、新民路、至善路四条主干道路的简化单线与三个地点，不画建筑、水系、支路；适用于交互台面，不作为导航图。',
        '本版参照装配效果图，保留主要建筑轮廓、道路街区与少量水系；三个地标附有示意性立面小图，地点标签放在按钮下方。装饰边框和点位圆圈均不是切割线。')
(OUT/'给厂家的说明.txt').write_text(notes,encoding='utf-8-sig')

deliver=[n+'.svg' for n in names.values()]+['亚克力顶板_厂家排版草图_三页.pdf','正面排版预览.png','01_正面印刷排版_300dpi.png','按钮中心坐标.csv','按钮中心坐标.json','给厂家的说明.txt','清华官方标识来源.pdf']
with zipfile.ZipFile(OUT/'清华声音花园_厂家排版草图包.zip','w',zipfile.ZIP_DEFLATED) as z:
    for n in deliver:z.write(OUT/n,n)
print(json.dumps({'output':str(OUT),'centers':coords,'pages':len(pdf)},ensure_ascii=False,indent=2))
