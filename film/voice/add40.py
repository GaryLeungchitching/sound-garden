from pathlib import Path
import sys,asyncio
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'lib'))
import edge_tts
parts={
 'fleeting': ('声音，转瞬即逝。','-6%','-8Hz','Yunjian'),
 'fade': ('声音，转瞬即逝。','-14%','-8Hz','Yunjian'),
 'press': ('选好地点，按下播种键。','-8%','-8Hz','Yunjian'),
 'talk': ('你好，未来的清华。','-8%','+0Hz','Xiaoxiao'),
 'talk2': ('你好，未来的清华。','-7%','-2Hz','Xiaoyi'),
 'logo': ('声生未来。','-25%','-12Hz','Yunjian'),
 'logo2': ('声声，未来。','-22%','-11Hz','Yunjian'),
 'logo3': ('声生，未来。','-26%','-15Hz','Yunyang'),
 'logo4': ('声生，未来。','-21%','-10Hz','Yunjian'),
}
async def main():
 sem=asyncio.Semaphore(3)
 async def say(name):
  txt,rate,pitch,voice=parts[name]
  path=root/f"{name}_{voice}.mp3"
  if path.exists() and path.stat().st_size>1200:return
  async with sem:
   req=edge_tts.Communicate(txt,voice='zh-CN-'+voice+'Neural',rate=rate,pitch=pitch,connect_timeout=9,receive_timeout=15)
   try:
    await req.save(str(path))
    print(path.name, path.stat().st_size,flush=True)
   except Exception as err:print(name,voice,type(err).__name__, str(err).split('url=')[0][:120],flush=True)
 await asyncio.gather(*(say(k) for k in parts))
asyncio.run(main())
