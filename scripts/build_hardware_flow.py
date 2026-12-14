"""Render a planning diagram; does not change the web app or hardware firmware."""
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '硬件方案_亚克力版'
OUT.mkdir(exist_ok=True)
FONT = 'C:/Windows/Fonts/msyh.ttc'
im = Image.new('RGB', (2200, 1740), '#f5f8fc')
d = ImageDraw.Draw(im)
navy, muted, blue, teal, amber = '#132c4b', '#53677e', '#2165bc', '#087d7b', '#b06d12'

def text(x, y, s, size=26, color=navy):
    d.text((x, y), s, font=ImageFont.truetype(FONT, size), fill=color)

def lines_center(rect, lines, size=26, color=navy):
    x1, y1, x2, y2 = rect
    font = ImageFont.truetype(FONT, size)
    total = len(lines) * (size + 13) - 13
    y = y1 + (y2-y1-total)/2 - 4
    for line in lines:
        width = d.textlength(line, font=font)
        d.text(((x1+x2-width)/2, y), line, font=font, fill=color)
        y += size+13

def box(rect, lines, border=blue, fill='#ffffff', size=26):
    d.rounded_rectangle(rect, radius=18, fill=fill, outline=border, width=3)
    lines_center(rect, lines, size)

def arrow(points, color=blue, width=5):
    d.line(points, fill=color, width=width, joint='curve')
    x, y = points[-1]
    px, py = points[-2]
    vx, vy = x-px, y-py
    length = max(1, (vx*vx+vy*vy)**.5)
    ux, uy = vx/length, vy/length
    d.polygon([(x,y),(x-ux*17-uy*8,y-uy*17+ux*8),(x-ux*17+uy*8,y-uy*17-ux*8)],fill=color)

text(70, 42, '声音花园｜设备连接与完整操作流程', 54)
text(72, 118, '拟定方案：USB连接、本机运行；花灯为独立单色常亮。硬件桥接与按键联动尚需开发。', 27, muted)
d.rounded_rectangle((55,185,1090,1620),radius=24,fill='white',outline='#d8e2ef',width=2)
d.rounded_rectangle((1120,185,2145,1620),radius=24,fill='white',outline='#d8e2ef',width=2)
text(88, 210, 'A  各部分如何连接', 34)
text(1155, 210, 'B  从开机到种下一朵花', 34)

box((100,285,480,390), ['四个实体按钮','西门 / 二校门 / 新土木馆 / 播种'], size=23)
box((635,285,1040,390), ['盒内 ESP32 开发板','读取输入电平，生成按钮命令'], size=25)
arrow([(480,337),(635,337)])
text(490,283,'导线',22,blue)
text(103,405,'按钮模块：V接3.3V，G接GND，S各接一路输入',23,muted)
box((100,475,480,575), ['USB麦克风','采集声音，直接连接电脑'], border=teal, size=25)

d.rounded_rectangle((85,650,1060,1210),radius=22,fill='#eef5ff',outline='#b4cbea',width=2)
text(110,668,'同一台电脑：本地连接程序 ＋ 浏览器网页',27)
box((635,735,1040,840), ['本地连接程序（Python，拟增加）','读取USB串口 → 转发给网页'], size=23)
arrow([(837,390),(837,735)])
box((100,735,480,840), ['网页录音功能','收到音频流，录制五秒'], border=teal, size=25)
arrow([(290,575),(290,735)],teal)
text(107,595,'USB音频',23,teal)
text(859,490,'USB数据线',25,blue)
text(859,532,'传按钮命令',24,blue)
text(859,572,'电脑同时供电',23,muted)
box((635,915,1040,1020), ['网页接收按钮命令','切换地点 / 打开录音准备页'], size=24)
arrow([(837,840),(837,915)])
box((100,915,480,1020), ['电脑分析录音','音高决定花色，音量决定尺寸'], border=teal, size=23)
arrow([(290,840),(290,915)],teal)
arrow([(635,964),(555,964),(555,787),(480,787)],teal)
text(566,856,'网页',20,muted)
text(566,885,'确认',20,muted)
box((100,1080,1040,1175), ['网页生成彩色花朵；录音、参数与署名保存在本机浏览器'], border=teal, size=26)
arrow([(290,1020),(290,1080)],teal)

text(110,1250,'独立灯光支路：只有供电，没有按钮或音频数据',26,amber)
box((100,1330,480,1435), ['现有5V USB电源','例如普通USB充电器'], border=amber, fill='#fff9ee', size=25)
box((635,1330,1040,1435), ['单色花灯','固定暖白光，持续发光'], border=amber, fill='#fff9ee', size=25)
arrow([(480,1382),(635,1382)],amber)
text(505,1335,'USB供电',22,amber)
text(110,1473,'电脑是运行核心；ESP32只负责读取四个按钮。',27)
text(110,1520,'录音分析、画面生成和档案保存均在本机进行。',24,muted)

steps = [
 ('01  连接与启动', '插好USB，运行本地连接程序并打开网页'),
 ('02  按一个地点键', '网页显示西门、二校门或新土木馆对应场景'),
 ('03  在网页点击“进入花园”', '显示该地点的声音共创画布'),
 ('04  按实体“开始播种”键', '网页打开花型与署名准备页'),
 ('05  在网页选择花型、填写名字', '使用键鼠确认，点击开始录音'),
 ('06  对麦克风发声五秒', '首次录音允许麦克风访问；录完自动停止采集本段'),
 ('07  分析声音，生成花朵', '按当前地点配色，花朵在预设位置长出'),
 ('08  保存与继续参与', '查看花主和录音；下一位继续，或换地点种花')
]
for i,(title,desc) in enumerate(steps):
    y = 285+i*146
    rect=(1175,y,2090,y+111)
    d.rounded_rectangle(rect,radius=18,fill='#ffffff' if i%2==0 else '#eff8f7',outline='#b1cbdc',width=2)
    text(1200,y+16,title,28)
    text(1200,y+64,desc,23,muted)
    if i<7: arrow([(1632,y+111),(1632,y+146)],teal)
text(1185,1484,'循环：继续在本园种花，可从步骤04开始；',25)
text(1185,1527,'更换场景从步骤02开始。姓名和花型仍在网页填写。',24,muted)
text(72,1655,'说明：流程按现有花型/署名界面设计；所有接线以模块标识和最终实物为准。',25,muted)
im.save(OUT/'声音花园_完整操作与连接流程.png')

generated=Path('C:/Users/31508/.codex/generated_images/01a1b93a-ff21-7ff3-99d9-284851a4b988')
for source,target in [
 ('exec-cf44144e-031e-4711-b951-65ebf64e4017.png','声音花园_亚克力盒体爆炸图.png'),
 ('exec-f30cd01a-7a1f-48d6-bba7-257d5dfeed21.png','声音花园_连接与部件细节图.png')
]:
    dest=OUT/target
    if not dest.exists(): shutil.copy2(generated/source,dest)
print(OUT)
print('Saved three diagrams; application files unchanged.')
