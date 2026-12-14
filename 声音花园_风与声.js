// 空间中的同一阵风。x 为画布上的花位，depth 为透视地坪上的距离。
// 先舒展，再反向回弹，下一阵到达前逐步回到微风状态。
export function gust(time,x,depth) {
  const local=time-x/435-(.72-depth)*.86;
  const phase=local-8.6*Math.floor((local+2.5)/8.6);
  return .96*Math.exp(-((phase/.77)**2))
       - .34*Math.exp(-(((phase-1.04)/.47)**2))
       + .115*Math.exp(-(((phase-1.75)/.36)**2))
       + .075*Math.sin(local*2.3)+.044*Math.sin(local*3.9);
}

// 采样录音分析保留的真实秒数。没有声音的前缀和静音段不会被补上节拍。
export function levelAt(track,seconds) {
  if(!track?.length || !Number.isFinite(seconds) || seconds<track[0][0]) return 0;
  let a=0,b=track.length-1;
  while(b-a>1) {
    const i=(a+b)>>1;
    if(track[i][0]<=seconds) a=i;
    else b=i;
  }
  const fraction=b===a ? 0 : Math.min(1,(seconds-track[a][0])/Math.max(.0001,track[b][0]-track[a][0]));
  const level=track[a][1]+(track[b][1]-track[a][1])*fraction;
  return Math.max(0,Math.min(1,(level-3)/85));
}

// 将最近 0.44 秒的真实响度分布在花心至瓣尖的九个位置。
// 只由播放时间取样，跳播、暂停和低帧率均不会积累进度偏差。
export function followVoice(values,track,seconds,dt) {
  const playing=Number.isFinite(seconds) && track?.length>0;
  for(let i=0;i<values.length;i++) {
    const target=playing ? levelAt(track,seconds-i*.055) : 0;
    const tau=playing ? (target>values[i] ? .035 : .092) : .19;
    values[i]+=(target-values[i])*(1-Math.exp(-dt/tau));
    if(values[i]<.0001) values[i]=0;
  }
}
