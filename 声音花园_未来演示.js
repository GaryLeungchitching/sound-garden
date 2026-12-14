/* 水木清华的概念短片。镜头在观众看得到时播放。 */
(() => {
  const film = document.getElementById("storyCampusFilm");
  const canvas = document.getElementById("storyCampusCanvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { width, height } = canvas;
  const duration = 18;
  const cuts = [0, 4.8, 10.5, duration];
  const titles = ["一句话，唤醒湖面。", "风和雨，化成光。", "从湖面，到整座花园。"];
  const title = document.getElementById("storyCampusFrame");
  const playback = document.getElementById("storyCampusPlayback");
  const progress = film.querySelectorAll(".story-film-progress span");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const sky = document.createElement("canvas");
  sky.width = width;
  sky.height = height;
  const background = sky.getContext("2d");
  let elapsed = .65;
  let lastFrame = 0;
  let animation = 0;
  let currentShot = -1;
  let inView = false;
  let paused = false;

  const clamp = value => Math.min(1, Math.max(0, value));
  const smooth = value => {
    const p = clamp(value);
    return p * p * (3 - 2 * p);
  };
  const seed = value => ((Math.sin(39.164 * value + 4.913) * 18951.371) % 1 + 1) % 1;
  const tau = Math.PI * 2;

  function polyline(pen, points) {
    pen.beginPath();
    pen.moveTo(...points[0]);
    for (let index = 1; index < points.length; index++) pen.lineTo(...points[index]);
  }

  function fillShape(points, color) {
    polyline(background, points);
    background.closePath();
    background.fillStyle = color;
    background.fill();
  }

  const horizon = 244;
  const water = [640, 369];
  const shores = [[341, 330], [553, 282], [753, 278], [944, 336]];
  const colors = ["#f6bf89", "#91efea", "#d3a8ff", "#87dfff"];

  function paintLandscape() {
    const skyGradient = background.createLinearGradient(0, 0, 0, height);
    skyGradient.addColorStop(0, "#070e23");
    skyGradient.addColorStop(.41, "#2e3155");
    skyGradient.addColorStop(.42, "#112b3e");
    skyGradient.addColorStop(1, "#071321");
    background.fillStyle = skyGradient;
    background.fillRect(0, 0, width, height);
    const light = background.createRadialGradient(640, horizon, 0, 640, horizon, 520);
    light.addColorStop(0, "#8c69b165");
    light.addColorStop(.53, "#2a6d8636");
    light.addColorStop(1, "#0b152400");
    background.fillStyle = light;
    background.fillRect(0, 0, width, height);

    for (let index = 0; index < 105; index++) {
      const x = seed(index + 3) * width;
      const y = seed(index + 200) * (horizon - 21);
      background.fillStyle = index % 7 === 0 ? "#c8dfffc7" : "#b6dbfa43";
      background.fillRect(x, y, index % 7 === 0 ? 2 : 1, 1);
    }

    for (let row = 0; row < 3; row++) {
      const ridge = [[0, horizon + 22]];
      for (let x = 0; x <= width; x += 25) {
        const elevation = (Math.sin(x * .006 + row * 1.6) + 1) * (19 + row * 11);
        ridge.push([x, horizon - elevation - seed(x + row) * (12 + row * 4)]);
      }
      ridge.push([width, horizon + 22]);
      fillShape(ridge, ["#232844", "#1b283e", "#12243a"][row]);
    }

    // 亭影与低矮岸线保留园林尺度，高架灯廊向湖的两端展开。
    const pavilion = [816, 223];
    fillShape([[767, 207], [790, 201], [813, 181], [819, 181], [842, 201], [865, 207], [852, 212], [779, 212]], "#0a1629");
    fillShape([[780, 214], [852, 214], [859, 221], [773, 221]], "#1e2d43");
    for (const post of [-26, -8, 10, 29]) {
      background.fillStyle = "#081829";
      background.fillRect(pavilion[0] + post, 219, 4, 34);
    }
    for (const x of [782, 800, 819, 838]) {
      background.fillStyle = "#ffc790a3";
      background.fillRect(x, 223, 2.5, 8);
    }

    const left = [[0, 237], [190, 253], [312, 266], [387, 282], [324, 303], [218, 345], [74, 422], [0, 452]];
    const right = [[1280, 229], [1085, 246], [974, 263], [913, 280], [958, 305], [1068, 346], [1191, 413], [1280, 481]];
    for (const bank of [left, right]) {
      fillShape(bank, "#101e31");
      polyline(background, bank.slice(3));
      background.strokeStyle = "#5295ad83";
      background.lineWidth = 1.5;
      background.stroke();
      for (const [index, point] of bank.slice(1).entries()) {
        const [x, y] = point;
        const previous = bank[index];
        polyline(background, [[previous[0], previous[1] - 22], [x, y - 22], [x, y]]);
        background.strokeStyle = "#678ca46d";
        background.stroke();
        background.fillStyle = "#aacdef92";
        background.fillRect(x - 1, y - 23, 3, 3);
      }
    }
  }

  function drawWater(t, light) {
    // 透视网格随声源和风振起伏，保留水面纵深。
    const mesh = [];
    ctx.strokeStyle = `rgba(87, 195, 216, ${.13 + light * .16})`;
    ctx.lineWidth = 1;
    for (let row = 0; row < 22; row++) {
      const depth = (row / 21) ** 1.84;
      const span = 215 + depth * 960;
      const line = [];
      for (let col = 0; col <= 48; col++) {
        const x = width / 2 + (col / 24 - 1) * span;
        const y = 257 + depth * 380;
        const distance = Math.hypot(x - water[0], (y - water[1]) * 2.7);
        const ripple = Math.sin(distance * .023 - t * 5.6) * Math.max(0, 1 - distance / 720);
        const drift = Math.sin(x * .014 + depth * 13 - t * 2.4);
        line.push([x, y + depth * (light * 20 * ripple + (3 + light * 8) * drift)]);
      }
      mesh.push(line);
      polyline(ctx, line);
      ctx.stroke();
    }
    for (let col = 0; col <= 48; col += 2) {
      polyline(ctx, mesh.map(row => row[col]));
      ctx.stroke();
    }
  }

  function glow(x, y, radius, color, strength) {
    if (strength <= 0) return;
    ctx.save();
    ctx.globalAlpha = strength;
    const aura = ctx.createRadialGradient(x, y, 0, x, y, radius);
    aura.addColorStop(0, color);
    aura.addColorStop(1, `${color}00`);
    ctx.fillStyle = aura;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function ripple(x, y, age, span, color, strength = 1) {
    if (age < 0 || age > 1) return;
    const radius = 11 + age * span;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = strength * (1 - age) ** .76;
    ctx.lineWidth = 1.4 + (1 - age) * 2.8;
    ctx.shadowBlur = 13;
    ctx.shadowColor = color;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * .28, -.08, 0, tau);
    ctx.stroke();
    ctx.restore();
  }

  function drawVoice(t) {
    if (t > 4.55) return;
    const landing = smooth((t - 1.08) / 1.65);
    const center = 151 + landing * 211;
    const length = 247 * (1 - landing * .88);
    const waveform = [];
    for (let index = 0; index <= 112; index++) {
      const x = (index - 56) / 56;
      const envelope = (1 - Math.abs(x)) ** 1.2;
      waveform.push([640 + x * length, center + Math.sin(x * 27 - t * 10) * envelope * (49 - landing * 42)]);
    }
    ctx.save();
    ctx.globalAlpha = smooth(t * 3) * (1 - smooth((t - 2.5) / 1.05));
    ctx.strokeStyle = "#b8fff7";
    ctx.lineWidth = 2.7;
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#78fbea";
    polyline(ctx, waveform);
    ctx.stroke();
    ctx.restore();
  }

  function drawWeather(t) {
    const opacity = smooth((t - 4.5) / 1.5) * (1 - .85 * smooth((t - 10.2) / 1.7));
    if (opacity <= 0) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    for (let index = 0; index < 16; index++) {
      const cycle = (t * (.53 + seed(index) * .21) + seed(index + 40)) % 1;
      const x = 272 + seed(index + 58) * 736;
      const y = 281 + seed(index + 113) * 184;
      if (cycle < .64) {
        const tail = (1 - cycle / .64) * 116;
        polyline(ctx, [[x - tail * .32 - 5, y - tail - 20], [x - tail * .32, y - tail]]);
        ctx.strokeStyle = "#aebeff9e";
        ctx.lineWidth = 1.15;
        ctx.stroke();
      } else {
        ripple(x, y, (cycle - .64) / .36, 50, "#c1a7ff", opacity * .88);
      }
    }
    for (let index = 0; index < 4; index++) {
      const offset = (t * 121 + index * 248) % 1550;
      const y = 312 + index * 23;
      ctx.beginPath();
      ctx.moveTo(offset - 330, y);
      ctx.quadraticCurveTo(offset - 210, y - 34, offset - 85, y - 10);
      ctx.strokeStyle = "#6dffdb68";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function lightGarden(t) {
    for (const [index, [x, y]] of shores.entries()) {
      const progress = smooth((t - 9.85 - index * .48) / 2.15);
      if (!progress) continue;
      const color = colors[index];
      const route = [];
      for (let step = 0; step <= 30; step++) {
        const s = step / 30 * progress;
        const bend = Math.sin(s * Math.PI) * (index % 2 ? 47 : 28);
        route.push([water[0] + (x - water[0]) * s, water[1] + (y - water[1]) * s - bend]);
      }
      ctx.save();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = color;
      ctx.shadowBlur = 14;
      ctx.shadowColor = color;
      polyline(ctx, route);
      ctx.stroke();
      glow(...route.at(-1), 14, color, .93);
      ctx.restore();

      const bloom = smooth((t - 11.5 - index * .48) / 2.3);
      if (!bloom) continue;
      const scale = (index === 1 || index === 2 ? .75 : 1.15) * bloom;
      const crown = y - 65 * scale;
      glow(x, crown, 90 * scale, color, .39 * bloom);
      ctx.save();
      ctx.translate(x, crown);
      ctx.scale(scale, scale);
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(-9, 29, 0, 65);
      ctx.stroke();
      for (let petal = 0; petal < 7; petal++) {
        ctx.save();
        ctx.rotate((petal - 3) * .48 + Math.sin(t * 1.6 + index) * .055);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-25, -25, -12, -49, 0, -57);
        ctx.bezierCurveTo(20, -42, 22, -20, 0, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function render(t) {
    ctx.drawImage(sky, 0, 0);
    const energy = smooth((t - 1.8) / 2.1);
    glow(...water, 215, "#3ba8ce", .11 + .19 * energy);
    drawWater(t, energy);
    drawVoice(t);
    for (let i = 0; i < 4; i++) {
      const emission = 2.12 + i * .57;
      ripple(...water, (t - emission) / 2.9, 380, "#96ffeb");
    }
    drawWeather(t);
    lightGarden(t);
    const shot = t < cuts[1] ? 0 : t < cuts[2] ? 1 : 2;
    if (shot !== currentShot) {
      title.textContent = titles[shot];
      currentShot = shot;
    }
    for (const [index, segment] of progress.entries()) {
      const amount = (t - cuts[index]) / (cuts[index + 1] - cuts[index]);
      segment.style.setProperty("--film-progress", clamp(amount).toFixed(3));
    }
  }

  function frame(now) {
    if (lastFrame) elapsed = (elapsed + (now - lastFrame) / 1000) % duration;
    lastFrame = now;
    render(elapsed);
    animation = requestAnimationFrame(frame);
  }

  function syncPlayback() {
    film.toggleAttribute("data-static", motion.matches);
    playback.hidden = motion.matches;
    const shouldPlay = inView && !paused && !motion.matches && !document.hidden;
    if (!shouldPlay && animation) {
      cancelAnimationFrame(animation);
      animation = 0;
      lastFrame = 0;
    }
    if (motion.matches) render(15.6);
    else if (shouldPlay && !animation) animation = requestAnimationFrame(frame);
  }

  paintLandscape();
  render(motion.matches ? 15.6 : elapsed);
  playback.addEventListener("click", () => {
    paused = !paused;
    playback.textContent = paused ? "继续播放" : "暂停动画";
    syncPlayback();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  motion.addEventListener("change", syncPlayback);
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .42;
    syncPlayback();
  }, { threshold: .42 });
  observer.observe(film.querySelector(".story-film-screen"));
})();
