from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
im = Image.new('RGB', (1800, 1400), '#f3f6fa')
d = ImageDraw.Draw(im)
navy, muted, blue, orange = '#172d4d', '#53677f', '#2869a6', '#dc712d'
def font(size, bold=False):
    return ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc' if bold else 'C:/Windows/Fonts/msyh.ttc', size)
def text(x, y, s, size=28, color=navy, bold=False):
    d.text((x, y), s, font=font(size, bold), fill=color)
def line(points, color=muted, width=3):
    d.line(points, fill=color, width=width, joint='curve')
def arrow(a, b, color=blue, width=3):
    import math
    line([a,b],color,width)
    dx,dy=b[0]-a[0],b[1]-a[1]; length=math.hypot(dx,dy); ux,uy=dx/length,dy/length; x,y=b
    d.polygon([(x,y),(x-13*ux-6*uy,y-13*uy+6*ux),(x-13*ux+6*uy,y-13*uy-6*ux)],fill=color)
def card(box):
    d.rounded_rectangle(box,radius=20,fill='white',outline='#d4dfeb',width=2)
text(58,30,'声音花园｜盒体后侧板与 USB 走线',47,bold=True)
text(62,101,'示意：底部开放的盒体，在后侧板下缘留 U 形线口',25,color=muted)
card((45,159,1755,800))
text(80,184,'① 后侧板正视图',34,bold=True)
text(82,236,'从盒子外侧看；缺口位置仅作示意，需按实物确认',24,color=muted)
line([(190,327),(190,293)],width=2);line([(1610,327),(1610,293)],width=2);line([(190,303),(1610,303)],width=2)
arrow((250,303),(190,303),muted,2);arrow((1550,303),(1610,303),muted,2)
text(800,267,'约 320 mm',24,color=muted,bold=True)
x1,x2,y1,y2,nl,nr,nt=190,1610,355,570,856,944,512
points=[(x1,y1),(x2,y1),(x2,y2),(nr,y2),(nr,nt),(nl,nt),(nl,y2),(x1,y2)]
d.polygon(points,fill='#233958',outline='#142740',width=3)
text(290,420,'不透光 PVC 后侧板',32,color='#f7f9fc',bold=True)
text(290,468,'板厚暂按 5 mm',23,color='#d5deeb')
arrow((1190,635),(950,530),orange,3);text(1190,615,'U 形线口',26,color=orange,bold=True);text(1190,652,'从侧板下边缘向上开',22,color=muted)
line([(nl,580),(nl,635)],width=2);line([(nr,580),(nr,635)],width=2);line([(nl,623),(nr,623)],width=2)
arrow((890,623),(nl,623),muted,2);arrow((910,623),(nr,623),muted,2)
text(820,650,'宽约 20 mm',24,color=muted,bold=True)
line([(970,nt),(995,nt)],color='#e2eaf4',width=2);line([(970,y2),(995,y2)],color='#e2eaf4',width=2);line([(986,nt),(986,y2)],color='#e2eaf4',width=2)
text(1006,528,'高约 12–15 mm',23,color='#e2eaf4',bold=True)
line([(140,y1),(170,y1)],width=2);line([(140,y2),(170,y2)],width=2);line([(153,y1),(153,y2)],width=2)
text(56,447,'约 45',22,color=muted);text(75,477,'mm',22,color=muted)
text(83,741,'尺寸为询价参考；位置、线材、开发板和弯折空间须按实物确认。',23,color=muted)
card((45,827,1755,1280));text(80,852,'② 这条线连接什么',34,bold=True)
for box in [(110,980,525,1130),(665,980,1115,1130),(1260,980,1680,1130)]:
    d.rounded_rectangle(box,radius=15,fill='#edf3fa',outline='#b7c9db',width=2)
text(195,1007,'展示电脑',34,bold=True);text(161,1058,'运行网页与桥接程序',22,color=muted)
text(738,1007,'USB 数据线',34,bold=True);text(727,1058,'供电 + 串口数据',24,color=muted)
text(1360,1007,'ESP32',34,bold=True);text(1325,1058,'连接盒内四个按钮',23,color=muted)
arrow((525,1048),(661,1048),blue,5);arrow((661,1063),(525,1063),blue,5)
arrow((1115,1048),(1256,1048),blue,5);arrow((1256,1063),(1115,1063),blue,5)
text(110,1167,'线身经后侧缺口走出；麦克风直接连接电脑，花灯独立供电。',25)
text(110,1210,'USB 插头在盒内连接 ESP32；出线口不是按钮或麦克风接口。',24,color=muted)
text(62,1320,'单位：mm  |  示意图非切割图  |  出线口须结合实物装配确认',23,color=muted)
im.save(ROOT / '声音花园_盒体后侧板_USB走线细节图.png')
