from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
im = Image.new('RGB', (2000, 1500), '#f3f6fb')
d = ImageDraw.Draw(im)
navy, muted, blue, gold, dark = '#173251', '#536a81', '#286fae', '#dc702a', '#334250'
def font(n, bold=False):
    return ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc' if bold else 'C:/Windows/Fonts/msyh.ttc', n)
def t(x, y, s, n=28, c=navy, bold=False):
    d.text((x, y), s, font=font(n, bold), fill=c)
def box(coords, fill, outline='#c9d7e5', radius=15, width=2):
    d.rounded_rectangle(coords, radius=radius, fill=fill, outline=outline, width=width)
def line(points, color, width=6):
    d.line(points, fill=color, width=width, joint='curve')
def dot(x,y,color):
    d.ellipse((x-7,y-7,x+7,y+7), fill=color)

t(65,35,'声音花园｜整体接线示意',52,bold=True)
t(68,105,'四个 COM／NO／NC 机械按钮 + ESP32 + 电脑 + 麦克风',27,c=muted)
box((45,165,1955,1280),'white',radius=24)
t(84,190,'① 电脑和麦克风',32,bold=True)
box((180,260,550,380),'#e9f1f9')
t(300,279,'麦克风',33,bold=True);t(225,332,'已购，直接连接电脑',23,c=muted)
box((1000,260,1400,380),'#e9f1f9')
t(1128,279,'展示电脑',33,bold=True);t(1067,332,'运行网页及桥接程序',23,c=muted)
line([(550,320),(1000,320)],blue,7);t(650,276,'麦克风连接线',24,c=blue,bold=True)
t(84,416,'② 四个按钮与 ESP32',32,bold=True)
box((1320,473,1840,1118),'#173e4c','#0b2d38',20,3)
t(1450,500,'ESP32 开发板',36,c='white',bold=True)
t(1420,555,'DFR0654-F 预焊排母版',24,c='#cce3e6')
t(1450,611,'USB-C 连接电脑',24,c='#cce3e6')
line([(1200,380),(1200,400),(1510,400),(1510,473)],blue,7)
t(1550,407,'USB 数据线（已购买）',24,c=blue,bold=True)
box((75,560,260,1090),'#e8edf3','#97a8ba',16,2)
t(95,588,'公共地',25,bold=True);t(89,625,'五位分线',23,bold=True);t(93,660,'内部相通',21,c=muted)
rows=[('西门',735,'GPIO 21'),('二校门',810,'GPIO 22'),('新土木馆',885,'GPIO 25'),('开始播种',960,'GPIO 26')]
for name,y,pin in rows:
    box((355,y-29,655,y+29),'#eaf0f7','#bccadb',8)
    t(375,y-22,name,26,bold=True); t(540,y-20,'NO',21,c=gold,bold=True)
    line([(260,y),(355,y)],dark,6);t(280,y-27,'C',21,c=dark,bold=True)
    line([(655,y),(1320,y)],gold,6)
    t(1380,y-20,pin,25,c='#ffd4ae',bold=True)
line([(260,1050),(1320,1050)],dark,6);t(1380,1030,'GND',26,c='white',bold=True)
t(690,676,'4 根信号线：每个按钮 NO 接一个 GPIO',24,c=gold,bold=True)
t(455,1083,'4 根地线进入端子，第 5 根地线连接 ESP32 GND',24,c=dark,bold=True)
t(100,1171,'每个按钮的 NC 脚不接并绝缘。图示为逻辑接线，非开发板实物针脚位置。',25,c=muted)
box((45,1305,1955,1440),'#e9f1f9','#d4dfeb',16)
t(78,1326,'线束：4 根 NO 信号线 + 4 根 C 地线 + 1 根公共地线；USB 数据线已购买。',26,bold=True)
t(78,1375,'麦克风端口以实物为准；信号灯接法待确定，不在图中假设。',24,c=muted)
im.save(ROOT / '声音花园_设备整体接线图.png')
