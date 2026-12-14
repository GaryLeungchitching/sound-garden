/* Point and basemap geometry use WGS84, without mixing GCJ-02/BD-09 coordinates. */
window.soundGardenCampus = Object.freeze({
  width: 1440,
  height: 1200,
  north: 40.0135,
  south: 39.9904,
  centerLongitude: 116.3206,
  locations: Object.freeze([
    Object.freeze({
      id: "old-gate", name: "二校门", english: "The Old Gate", icon: "old-gate", accent:"#ffd378",
      longitude: 116.3182903, latitude: 39.9997127,
      position: "清华路沿线 · 校园历史地标",
      description: "在熟悉的校门前，用一段声音留下此刻。",
      source: "https://www.openstreetmap.org/node/941370305"
    }),
    Object.freeze({
      id: "west-gate", name: "西门", english: "West Gate", icon: "west-gate", accent:"#57e5ff",
      longitude: 116.3093191, latitude: 39.9986019,
      position: "校园西侧 · 清华路入口",
      description: "从西门出发，让一次相遇在花园里生长。",
      source: "https://www.openstreetmap.org/node/380418396"
    }),
    Object.freeze({
      id: "new-civil", name: "新土木馆", english: "New Civil Building", icon: "civil", accent:"#d69cff",
      longitude: 116.32349, latitude: 40.00274,
      position: "二校门东北侧 · 教学科研空间",
      description: "在日常学习的地方，种下一朵属于你的花。",
      source: "https://www.openstreetmap.org/way/1178099039"
    })
  ]),
  project(longitude, latitude) {
    const scale = this.height / (this.north - this.south);
    return {
      x: (longitude - this.centerLongitude) * Math.cos(40 * Math.PI / 180) * scale + this.width / 2,
      y: (this.north - latitude) * scale
    };
  },
  gardenUrl(id) {
    return `声音花园_音量条原型.html?location=${encodeURIComponent(id)}#enter`;
  }
});
