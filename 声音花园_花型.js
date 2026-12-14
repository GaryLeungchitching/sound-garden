/* 花型在录音、画布和展馆之间共用同一组标识。旧录音默认为簇瓣。 */
window.soundGardenForms = Object.freeze({
  rosette: Object.freeze({ id: "rosette", name: "簇瓣", asset: "assets/bioglass-blossom.png", stemHeight: 210, bloomY: -202, turn: 18, headRadius: .94 }),
  star: Object.freeze({ id: "star", name: "星芒", asset: "assets/bioglass-star.png", stemHeight: 210, bloomY: -202, turn: 12, headRadius: 1.02 }),
  cup: Object.freeze({ id: "cup", name: "晶杯", asset: "assets/bioglass-cup.png", stemHeight: 125, bloomY: -202, turn: 6, headRadius: .86 }),
  bells: Object.freeze({ id: "bells", name: "风铃", asset: "assets/bioglass-bells.png", stemHeight: 260, bloomY: -175, turn: 5, headRadius: .98 })
});
window.soundGardenForm = id => Object.hasOwn(window.soundGardenForms, id) ? window.soundGardenForms[id] : window.soundGardenForms.rosette;
