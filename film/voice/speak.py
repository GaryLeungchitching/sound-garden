from pathlib import Path
import sys,asyncio,time
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'lib'))
import edge_tts
parts={
 'intro': ('今天，是我第一次走进清华。','-6%','-6Hz'),
 'reply': ('我也是。','-6%','-2Hz'),
 'tag': ('让每一种声音，在未来相遇。','-10%','-9Hz'),
 'if': ('如果，它能开花呢？','-10%','-8Hz'),
 'level': ('响度，决定大小。','-6%','-8Hz'),
 'pitch': ('基频，赋予色彩。','-6%','-8Hz'),
 'one': ('一人，一朵花。','-10%','-7Hz'),
 'us': ('我们，一座花园。','-10%','-7Hz'),
}
async def main():
 sem=asyncio.Semaphore(3)
 async def say(name,voice):
  path=root/f"{name}_{voice}.mp3"
  if path.exists() and path.stat().st_size>1200:return
  async with sem:
   txt,rate,pitch=parts[name]
   req=edge_tts.Communicate(txt,voice='zh-CN-'+voice+'Neural',rate=rate,pitch=pitch,connect_timeout=8,receive_timeout=13)
   try:
    await req.save(str(path))
    print(path.name, path.stat().st_size,flush=True)
   except Exception as err:print(name,voice,type(err).__name__, str(err).split('url=')[0][:120],flush=True)
 jobs=[(k,'Xiaoxiao' if k=='reply' else 'Yunxi') for k in parts]
 jobs.extend([('tag','Yunyang'),('intro','Yunyang'),('tag','Yunjian')])
 jobs.extend([(k,'Yunyang') for k in ('if','level','pitch','one','us')])
 jobs.extend([(k,'Yunjian') for k in ('if','level','pitch','one','us','intro')])
 await asyncio.gather(*(say(k,v) for k,v in jobs))
asyncio.run(main())
