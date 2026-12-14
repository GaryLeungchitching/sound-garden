from pathlib import Path
from html import escape

root = Path(__file__).resolve().parent.parent
out = root / '声生未来_项目工作流程图.svg'
parts = []
def add(s): parts.append(s)
def text(x,y,s,size=30,color='#eaf4fa',weight=400):
    add(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}">{escape(s)}</text>')
def box(x,y,w,h,stroke='#315166',fill='#102333',radius=25,dash=''):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="2" {dash}/>')
def arrow(x1,y1,x2,y2,color='#72d4d5'):
    add(f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="{color}" stroke-width="4" marker-end="url(#arrow)"/>')
def pill(x,y,w,label,color='#81ded6'):
    box(x,y,w,38,stroke=color,fill='#102833',radius=19)
    text(x+16,y+27,label,19,color,600)
def section(x,y,num,title,sub):
    text(x,y,num,24,'#64d9d1',700); text(x+65,y,title,36,'#f2f8fa',700)
    text(x+65,y+39,sub,23,'#a5b8c7')

add('''<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="2520" viewBox="0 0 1400 2520">
<defs>
<linearGradient id="bg" x2="1" y2="1"><stop stop-color="#081522"/><stop offset="1" stop-color="#10283a"/></linearGradient>
<linearGradient id="accent" x2="1" y2="0"><stop stop-color="#65ded4"/><stop offset="1" stop-color="#cf9ee9"/></linearGradient>
<marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8z" fill="#72d4d5"/></marker>
</defs><rect width="1400" height="2520" fill="url(#bg)"/>
<circle cx="1300" cy="110" r="240" fill="#29616c" opacity=".10"/><circle cx="80" cy="1450" r="280" fill="#7c58ab" opacity=".06"/>
<g font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif">''')
text(80,105,'声 生 未 来',64,'#f6fbfd',700)
text(82,162,'声音花园 · 项目工作流程',34,'#a8dcd9')
text(82,204,'从一次发声，到一座共同生长的未来花园',24,'#9db2c0')
add('<rect x="80" y="234" width="1240" height="3" fill="url(#accent)"/>')

# Hardware input; explicit two branches converge at the webpage
section(85,297,'01','选择地点 · 发起参与','实体按钮与网页操作提供两种入口')
box(85,365,1230,300,'#a981c7','#142332',30,'stroke-dasharray="12 8"')
pill(112,383,125,'拟开发','#cfafe8')
text(112,457,'实体地图台',33,'#f0e6fa',700)
text(112,500,'3 个地点按钮 ＋ 播种按钮',26,'#c3d2db')
box(575,410,275,92,'#9370af','#241f35'); text(612,468,'ESP32 读取按键',25,'#f0e9f5',600)
box(951,410,320,92,'#9370af','#241f35'); text(982,468,'本地连接程序',27,'#f0e9f5',600)
arrow(470,455,560,455); arrow(855,455,936,455)
text(112,559,'地点：二校门  /  西门  /  新土木馆',25,'#bacbd4')
text(112,605,'电脑网页也可直接点击选择和操作（已实现）',25,'#8de0d5',600)
arrow(700,665,700,710)

section(85,762,'02','选择花型，录制声音','一位观众的一次参与')
box(85,825,1230,186)
pill(112,843,125,'已实现')
text(112,922,'网页选择花型并署名',31,'#f2f8fa',700)
text(112,971,'确认录音 → 对麦克风说话或哼唱约 5 秒',26,'#b8ced8')
box(835,850,432,122,'#3b7580','#13313a'); text(864,899,'麦克风 → 电脑',30,'#a8f0e3',700); text(864,941,'声音直接进入电脑',23,'#b9d3d5')
arrow(700,1011,700,1056)

section(85,1108,'03','数字化与声音特征提取','电脑获取数字音频数据，分析发声特征')
box(85,1172,1230,132)
text(116,1227,'声音信号 → 采样数据 → 分段分析',32,'#f2f8fa',700)
text(116,1271,'响度使用相对值；基频仅采用可靠的估计结果',25,'#aec4d0')
add('<path d="M700 1304 L700 1340 L380 1340 L380 1370" fill="none" stroke="#72d4d5" stroke-width="4" marker-end="url(#arrow)"/><path d="M700 1340 L1020 1340 L1020 1370" fill="none" stroke="#72d4d5" stroke-width="4" marker-end="url(#arrow)"/>')

box(85,1380,590,255,'#458b91','#102a36')
pill(112,1400,108,'响度')
text(112,1478,'有效发声段的平均响度',30,'#edfafa',700)
text(112,1526,'反映采集声音的相对强弱',24,'#b1cbd2')
text(112,1593,'映射 → 花朵大小',29,'#8ee4da',700)
box(725,1380,590,255,'#9874b4','#242336')
pill(752,1400,108,'基频','#cfafe8')
text(752,1478,'可靠基频的统计特征',30,'#f4effa',700)
text(752,1526,'低位 / 中位 / 高位基频',24,'#c5b8d4')
text(752,1593,'映射 → 主色 · 流光 · 强调色',27,'#d4b6ee',700)
add('<path d="M380 1635 L380 1670 L700 1670 M1020 1635 L1020 1670 L700 1670 L700 1704" fill="none" stroke="#72d4d5" stroke-width="4" marker-end="url(#arrow)"/>')

section(85,1762,'04','视觉映射 · 花朵生长','声音特征与预先设计的规则共同决定视觉效果')
box(85,1822,1230,175,'#4f8e8d','#102e37')
text(116,1884,'花型选择 ＋ 大小映射 ＋ 色彩映射',32,'#effcf8',700)
text(116,1934,'数字花在所选地点的未来校园中生长、绽放',26,'#b8d8d6')
text(116,1973,'映射为设计规则，不进行情绪识别',22,'#83c8c3')

add('<path d="M700 1997 L700 2032 L390 2032 L390 2064" fill="none" stroke="#72d4d5" stroke-width="4" marker-end="url(#arrow)"/><path d="M700 2032 L1020 2032 L1020 2064" fill="none" stroke="#72d4d5" stroke-width="4" marker-end="url(#arrow)"/>')
box(85,2075,590,235,'#448b89','#102b34')
pill(112,2095,125,'已实现')
text(112,2172,'多人依次共创花园',29,'#edfafa',700)
text(112,2219,'花园满后收录至本地展馆',24,'#b9cfd3')
text(112,2262,'各地点独立保存',24,'#b9cfd3')
box(725,2075,590,235,'#a981c7','#242234',25,'stroke-dasharray="12 8"')
pill(752,2095,125,'拟开发','#cfafe8')
text(752,2160,'网页绽放 → 本地连接程序',25,'#f2eafa',700)
text(752,2201,'→ ESP32 → 电子开关 → 单色花灯',24,'#e6d9ef')
text(752,2242,'花灯同步亮约 3 秒；由 5V 电源供电',22,'#c7b7d0')
text(752,2279,'ESP32 只输出开关信号',21,'#c7b7d0')
add('<rect x="80" y="2370" width="1240" height="2" fill="#355165"/>')
text(85,2421,'已实现：网页声音花园与本地展馆     /     拟开发：实体按键与花灯联动',22,'#9db2c0')
text(85,2463,'声音花园 · 未来校园公共空间交互原型',22,'#7694a4')
add('</g></svg>')
out.write_text('\n'.join(parts),encoding='utf-8')
print(out)
