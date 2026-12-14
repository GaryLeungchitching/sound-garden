/* 故事里的声音花园和声学参数演示都在当前页面运行。 */
(() => {
  const storyTab = document.getElementById("storyTab");
  const gardenTab = document.getElementById("gardenTab");
  const story = document.getElementById("storyView");
  const memory = document.getElementById("storyMemory");
  const memoryCopy = document.getElementById("storyMemoryQuote");
  const memoryButtons = memory.querySelectorAll("button[data-memory]");
  const memories = {
    plant: ["“希望未来的我，依然对世界充满好奇。”", "一位新生走进二校门，把这句话种成了一朵花。"],
    listen: ["“今天是我第一次走进清华。”", "新生触碰一朵旧花，听到一位毕业生愿意分享的入学录音。他们在同一座门前，怀着相似的期待。"]
  };
  let memoryAnimation;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = window.soundGardenScene;
  let sceneId = scenes.active?.id || "old-gate";
  const siteButtons = story.querySelectorAll(".story-lab-sites button");
  const loudness = document.getElementById("storyLoudness");
  const pitch = document.getElementById("storyPitch");
  const loudnessValue = document.getElementById("storyLoudnessValue");
  const pitchValue = document.getElementById("storyPitchValue");
  const wave = document.getElementById("storyWavePath");
  const bloomStage = document.getElementById("storyLabBloom");
  const flower = document.getElementById("storyBloomFlower");
  const paletteName = document.getElementById("storyPaletteName");
  const visuals = window.soundGardenVisuals;
  let textureTimer;

  function selectButton(buttons, selected) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button === selected));
  }

  for (const button of memoryButtons) {
    button.addEventListener("click", () => {
      const key = button.dataset.memory;
      if (memory.dataset.memory === key) return;
      selectButton(memoryButtons, button);
      memory.dataset.memory = key;
      const [quote, description] = memories[key];
      memoryCopy.querySelector("blockquote").textContent = quote;
      memoryCopy.querySelector("p").textContent = description;
      if (!reducedMotion.matches) {
        memoryAnimation?.cancel();
        memoryAnimation = memoryCopy.animate([
          {opacity: .3, transform: "translateY(8px)"},
          {opacity: 1, transform: "translateY(0)"}
        ], {duration: 360, easing: "ease-out"});
      }
    });
  }

  function updateLab() {
    const level = loudness.valueAsNumber;
    const frequency = Math.round(70 * (1200 / 70) ** (pitch.valueAsNumber / 100));
    const {flowerSize} = summarizePoints([{level, frequencyHz: frequency}]);
    const {rgb, flowRgb, paletteName: name} = scenes.colorsFor(frequency, frequency, frequency, scenes.definitions[sceneId]);
    loudnessValue.textContent = `${level} / 100`;
    pitchValue.textContent = `${frequency} Hz`;
    loudness.setAttribute("aria-valuetext", `${level}，满值 100`);
    pitch.setAttribute("aria-valuetext", `${frequency} 赫兹`);
    paletteName.textContent = name;
    const samples = [];
    for (let x = 0; x <= 480; x += 2) {
      const seconds = x / 480 * .020;
      const y = 68 - level * .60 * Math.sin(2 * Math.PI * frequency * seconds);
      samples.push(`${x} ${y.toFixed(2)}`);
    }
    wave.setAttribute("d", `M${samples.join("L")}`);
    // 显微预览放大了花冠，保留真实映射得到的相对大小。
    bloomStage.style.setProperty("--bloom-scale", String(flowerSize / 142));
    bloomStage.style.setProperty("--bloom-main", `rgb(${rgb.join(",")})`);
    bloomStage.style.setProperty("--bloom-flow", `rgb(${flowRgb.join(",")})`);

    clearTimeout(textureTimer);
    textureTimer = setTimeout(() => {
      const texture = visuals.texture("rosette", rgb, flowRgb);
      if (texture) {
        flower.src = texture.url;
        flower.style.removeProperty("--bloom-fallback-angle");
      } else {
        const [r, g, b] = rgb, range = Math.max(r, g, b) - Math.min(r, g, b);
        const hue = range ? 60 * (r >= g && r >= b ? (g - b) / range : g >= b ? 2 + (b - r) / range : 4 + (r - g) / range) : 0;
        flower.style.setProperty("--bloom-fallback-angle", `${hue - 20}deg`);
      }
    }, 45);
  }

  for (const button of siteButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.scene === sceneId));
    button.addEventListener("click", () => {
      selectButton(siteButtons, button);
      sceneId = button.dataset.scene;
      updateLab();
    });
  }
  loudness.addEventListener("input", updateLab);
  pitch.addEventListener("input", updateLab);
  storyTab.addEventListener("click", updateLab, {once: true});
  visuals.ready.then(() => {
    if (!story.hidden) updateLab();
  });

  function setupJourney() {
    const route = document.getElementById("storyRoute");
    const caption = document.getElementById("storyRouteCaption");
    const buttons = route.querySelectorAll("button[data-route]");
    const originNote = document.getElementById("storyRouteOriginNote");
    const destination = document.getElementById("storyRouteDestination");
    const destinationNote = document.getElementById("storyRouteDestinationNote");
    const paths = {
      time: {
        origin: "多年以前", destination: "清华 · 二校门", arrival: "2160 年",
        ready: "同一座门，等到下一代人来听。",
        arrived: "多年后，一位新生在这里听见前人愿意留下的声音。"
      },
      space: {
        origin: "校园里的学生", destination: "另一座城市", arrival: "远方的毕业生",
        ready: "一次播种，连接相隔千里的两个人。",
        arrived: "远方的毕业生和校园里的学生，共同种下一朵花。"
      }
    };
    let arrivalTimer;

    for (const button of buttons) {
      button.addEventListener("click", () => {
        if (route.dataset.route === button.dataset.route) return;
        clearTimeout(arrivalTimer);
        selectButton(buttons, button);
        route.dataset.route = button.dataset.route;
        route.dataset.phase = "ready";
        const path = paths[route.dataset.route];
        originNote.textContent = path.origin;
        destination.textContent = path.destination;
        destinationNote.textContent = path.arrival;
        caption.textContent = path.ready;
      });
    }

    document.getElementById("storySendSeed").addEventListener("click", () => {
      if (route.dataset.phase === "sending") return;
      const path = paths[route.dataset.route];
      function arrive() {
        route.dataset.phase = "arrived";
        caption.textContent = path.arrived;
      }
      if (reducedMotion.matches) {
        arrive();
        return;
      }
      route.dataset.phase = "sending";
      caption.textContent = "声音种子在路上。";
      arrivalTimer = setTimeout(arrive, 1250);
    });
  }

  setupJourney();

  for (const link of story.querySelectorAll('.story-hero-actions a')) {
    link.addEventListener("click", event => {
      event.preventDefault();
      const chapter = document.getElementById(link.hash.slice(1));
      chapter.focus({preventScroll: true});
      const block = chapter.classList.contains("story-film") ? "center" : "start";
      chapter.scrollIntoView({block, behavior: reducedMotion.matches ? "instant" : "smooth"});
    });
  }
  document.getElementById("storyReturnButton").addEventListener("click", () => {
    gardenTab.click();
    gardenTab.focus({preventScroll: true});
  });
})();
