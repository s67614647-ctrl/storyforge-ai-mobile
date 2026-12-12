const storyPrompt = document.querySelector("#storyPrompt");
const charCount = document.querySelector("#charCount");
const generateBtn = document.querySelector("#generateBtn");
const emptyPreview = document.querySelector("#emptyPreview");
const videoResult = document.querySelector("#videoResult");
const heroArt = document.querySelector("#heroArt");
const exportBtn = document.querySelector("#exportBtn");
const toast = document.querySelector("#toast");
let selectedStyle = "Realistic";
let selectedDuration = 1200;
let playing = false;
let playTimer = null;
let elapsed = 0;
let scenes = [];
let sceneImages = [];
let currentScene = -1;

storyPrompt.addEventListener("input", () => {
  charCount.textContent = storyPrompt.value.length;
});

document.querySelectorAll(".style-card").forEach(card => {
  card.addEventListener("click", () => {
    document.querySelectorAll(".style-card").forEach(item => {
      item.classList.remove("active");
      item.querySelector(".check")?.remove();
    });
    card.classList.add("active");
    const check = document.createElement("span");
    check.className = "check";
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="m7 12 3 3 7-7"/></svg>';
    card.querySelector(".style-preview").appendChild(check);
    selectedStyle = card.dataset.style;
  });
});

document.querySelector("#randomStyle").addEventListener("click", () => {
  const cards = [...document.querySelectorAll(".style-card")];
  cards[Math.floor(Math.random() * cards.length)].click();
  showToast("Visual style badal diya gaya");
});

document.querySelectorAll("#durationOptions button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("#durationOptions button").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    selectedDuration = Number(button.dataset.duration);
  });
});

document.querySelector("#enhanceBtn").addEventListener("click", () => {
  if (!storyPrompt.value.trim()) {
    showToast("Pehle story prompt likhein");
    return;
  }
  storyPrompt.value = storyPrompt.value.trim().replace(/[.!?]?$/, "") + ". Cinematic opening, emotional moments, dramatic suspense aur inspiring ending ke saath.";
  charCount.textContent = storyPrompt.value.length;
  showToast("Prompt AI ke liye enhance ho gaya");
});

generateBtn.addEventListener("click", () => {
  if (!storyPrompt.value.trim()) {
    showToast("Video banane ke liye prompt zaroori hai");
    return;
  }
  generateBtn.classList.add("loading");
  generateBtn.querySelector("span").textContent = "Generating 0%";
  let progress = 0;
  const interval = setInterval(() => {
    progress += 4;
    generateBtn.querySelector("span").textContent = `Generating ${progress}%`;
    if (progress >= 100) {
      clearInterval(interval);
      generateBtn.classList.remove("loading");
      generateBtn.querySelector("span").textContent = "Generate video";
      createScenes();
      revealResult();
      loadFreeAIImages();
      showToast("Aapki AI story ready hai");
    }
  }, 55);
});

function revealResult() {
  emptyPreview.hidden = true;
  videoResult.hidden = false;
  exportBtn.disabled = false;
  heroArt.className = "hero-art";
  if (selectedStyle === "3D Cartoon") heroArt.classList.add("cartoon");
  if (selectedStyle === "Anime") heroArt.classList.add("anime");
  if (selectedStyle === "Cinematic") heroArt.classList.add("cinematic");
  document.querySelector("#durationLabel").textContent = formatTime(selectedDuration);
}

function createScenes() {
  const clean = storyPrompt.value.trim();
  const parts = clean.split(/[.!?]+/).map(part => part.trim()).filter(Boolean);
  const base = parts.slice(0, 6);
  while (base.length < 6) base.push(clean);
  scenes = base.slice(0, 6).map((text, index) => ({
    title: `Scene ${index + 1}`,
    text
  }));
  const strip = document.querySelector("#sceneStrip");
  strip.hidden = false;
  strip.innerHTML = scenes.map((scene, index) =>
    `<div class="scene-thumb" id="thumb-${index}"><span>${index + 1}</span></div>`
  ).join("");
}

async function loadFreeAIImages() {
  sceneImages = [];
  const stylePrompt = {
    "Realistic": "photorealistic cinematic",
    "3D Cartoon": "premium 3D animated movie",
    "Anime": "high quality anime",
    "Cinematic": "cinematic concept art"
  }[selectedStyle] || "cinematic";

  for (let index = 0; index < scenes.length; index++) {
    const prompt = encodeURIComponent(`${stylePrompt}, ${scenes[index].text}, wide cinematic composition, dramatic lighting, no text`);
    const url = `https://image.pollinations.ai/prompt/${prompt}?width=1280&height=720&seed=${Date.now() + index}&nologo=true&model=flux`;
    const thumb = document.querySelector(`#thumb-${index}`);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Image service unavailable");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      sceneImages[index] = objectUrl;
      thumb.style.backgroundImage = `url("${objectUrl}")`;
    } catch {
      thumb.style.background = ["#516a99", "#7f789f", "#a27672", "#596e77", "#8a7752", "#5e8092"][index];
    }
  }
  showToast("Free AI scene images ready");
}

document.querySelector("#playBtn").addEventListener("click", () => {
  if (videoResult.hidden) return;
  playing = !playing;
  const icon = document.querySelector("#playBtn");
  icon.innerHTML = playing
    ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="m9 7 8 5-8 5z"/></svg>';
  if (playing) {
    currentScene = 0;
    speakScene(0);
    playTimer = setInterval(() => {
      elapsed += 1;
      if (elapsed > selectedDuration) elapsed = 0;
      document.querySelector("#timeLabel").textContent = formatTime(elapsed);
      document.querySelector("#timelineFill").style.width = `${(elapsed / selectedDuration) * 100}%`;
      const sceneIndex = Math.min(scenes.length - 1, Math.floor((elapsed / selectedDuration) * scenes.length));
      showScene(sceneIndex);
      if (sceneIndex !== currentScene) {
        currentScene = sceneIndex;
        speakScene(sceneIndex);
      }
    }, 1000);
  } else {
    clearInterval(playTimer);
    window.speechSynthesis?.cancel();
  }
});

function showScene(index) {
  if (sceneImages[index]) heroArt.style.backgroundImage = `url("${sceneImages[index]}")`;
  document.querySelectorAll(".scene-thumb").forEach((thumb, thumbIndex) =>
    thumb.style.borderColor = thumbIndex === index ? "#fff" : "#ffffff55"
  );
}

function speakScene(index) {
  if (!("speechSynthesis" in window) || !scenes[index]) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(scenes[index].text);
  utterance.lang = "hi-IN";
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

exportBtn.addEventListener("click", () => {
  const project = {
    title: "The Lost Observer",
    prompt: storyPrompt.value,
    style: selectedStyle,
    durationSeconds: selectedDuration,
    language: "Hindi",
    scenes,
    generatedAt: new Date().toISOString()
  };
  const html = `<!doctype html><meta charset="utf-8"><title>${project.title}</title>
<style>body{margin:0;background:#111;color:#fff;font-family:Arial}main{height:100vh;display:grid;place-items:center}section{text-align:center}h1{font-size:clamp(28px,7vw,72px)}p{max-width:700px;font-size:20px;line-height:1.6;margin:auto}</style>
<main><section><h1>${project.title}</h1><p>${project.prompt}</p><pre style="text-align:left">${JSON.stringify(project, null, 2)}</pre></section></main>`;
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "storyforge-project.html";
  link.click();
  URL.revokeObjectURL(url);
  showToast("Project file export ho gayi");
});

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
