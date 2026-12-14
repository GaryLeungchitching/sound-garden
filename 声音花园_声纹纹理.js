/* 时间→径向进度；响度→线宽/亮度；相对基频→弯曲。无可靠基频不推断音高。 */
(() => {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  function profile(points) {
    if (!Array.isArray(points) || !points.length) return null;
    const valid = points.filter(p => Number.isFinite(p.seconds) && Number.isFinite(p.level))
      .slice().sort((a,b) => a.seconds-b.seconds);
    if (!valid.length) return null;
    const pitches = valid.filter(p => p.level >= 8 && Number.isFinite(p.frequencyHz) && p.frequencyHz > 0)
      .map(p => p.frequencyHz).sort((a,b) => a-b);
    const middle = Math.floor(pitches.length/2);
    const median = pitches.length ? (pitches[middle] + pitches[Math.max(0, middle-(pitches.length%2 ? 0 : 1))])/2 : null;
    const start = valid[0].seconds, duration = valid[valid.length-1].seconds-start;
    const groups = Array.from({length:32}, () => []);
    valid.forEach(p => groups[duration > 0 ? Math.min(31, Math.floor((p.seconds-start)/duration*32)) : 0].push(p));
    return {version:1, bins:groups.map(group => {
      if (!group.length) return [0,null];
      const power = clamp(group.reduce((n,p) => n+p.level,0)/group.length/100,0,1);
      const voiced = group.filter(p => p.level >= 8 && Number.isFinite(p.frequencyHz) && p.frequencyHz > 0);
      const bend = median && voiced.length ? clamp(voiced.reduce((n,p) => n+12*Math.log2(p.frequencyHz/median),0)/voiced.length,-12,12)/12 : null;
      return [Math.round(power*1000)/1000, bend === null ? null : Math.round(bend*1000)/1000];
    })};
  }
  window.soundGardenVeins = Object.freeze({profile});
})();
