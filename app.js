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
  const chapters = [
    `Chapter one: ${clean} Kahani ki shuruat ek shaant subah se hoti hai.`,
    "Chapter two: Naye doston ki mulaqat hoti hai aur woh milkar ek raazdhishta pehchan dete hain.",
    "Chapter three: Mushkil raste par woh ek purani map aur ek anokhi dharti ki taraf badhte hain.",
    "Chapter four: Andheri haveli ke andar ek purana secret door khulta hai.",
    "Chapter five: Sabse bada rokaavat samne aata hai, lekin himmat aur milkar koshish se ummeed banti hai.",
    "Chapter six: Dost ek saath mushkil ka samna karte hain aur chhupa hua sach saamne aata hai.",
    "Chapter seven: Ek sangeen faisla lena padta hai jo poori kahani ka mudda badal deta hai.",
    "Chapter eight: Woh raasta dhoondhte hain jo har ek ko ghar aur nayi zindagi ki taraf le jaata hai.",
    "Chapter nine: Mushkil ke baad rishte aur majboot hote hain aur woh ek naye mission ki tayyari karte hain.",
    "Chapter ten: Aakhri imtihaan mein dost ek doosre par bharosa karte hain aur ujala jeet jaata hai.",
    "Chapter eleven: Jeet ke baad sab phir ek shaant, khoobsurat duniya mein lautte hain.",
    "Chapter twelve: Kahani ka ant ek naye sapne ke vaade ke saath hota hai: agla adventure abhi baaki hai."
  ];
  scenes = chapters.map((text, index) => ({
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
    speakFullStory();
    playTimer = setInterval(() => {
      elapsed += 1;
      if (elapsed > selectedDuration) elapsed = 0;
      document.querySelector("#timeLabel").textContent = formatTime(elapsed);
      document.querySelector("#timelineFill").style.width = `${(elapsed / selectedDuration) * 100}%`;
      const sceneIndex = Math.min(scenes.length - 1, Math.floor((elapsed / selectedDuration) * scenes.length));
      showScene(sceneIndex);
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

function speakFullStory() {
  if (!("speechSynthesis" in window) || !scenes.length) return;
  window.speechSynthesis.cancel();
  const text = scenes.map(scene => scene.text).join(". ");
  const chunks = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk.trim());
    utterance.lang = "hi-IN";
    utterance.rate = 0.82;
    utterance.pitch = index % 3 === 0 ? 1 : 0.95;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  });
}

exportBtn.addEventListener("click", () => {
  renderAndDownloadVideo();
});

async function renderAndDownloadVideo() {
  if (!scenes.length) {
    showToast("Pehle Generate video dabayein");
    return;
  }
  if (!HTMLCanvasElement.prototype.captureStream || !window.MediaRecorder) {
    showToast("Is browser mein video export supported nahi hai");
    return;
  }

  exportBtn.disabled = true;
  exportBtn.innerHTML = "Rendering 0%";
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  recorder.ondataavailable = event => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "storyforge-ai-video.webm";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    exportBtn.disabled = false;
    exportBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14"/></svg>Export';
    showToast("Video download start ho gayi");
  };

  recorder.start();
  const previewSeconds = 24;
  const sceneSeconds = previewSeconds / scenes.length;
  for (let index = 0; index < scenes.length; index++) {
    await drawExportScene(ctx, canvas, index, scenes[index], sceneSeconds);
    exportBtn.innerHTML = `Rendering ${Math.round(((index + 1) / scenes.length) * 100)}%`;
  }
  recorder.stop();
  stream.getTracks().forEach(track => track.stop());
}

async function drawExportScene(ctx, canvas, index, scene, seconds) {
  const start = performance.now();
  const duration = seconds * 1000;
  while (performance.now() - start < duration) {
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, ["#1d315e", "#6e4e78", "#355d62"][index % 3]);
    gradient.addColorStop(1, ["#b37a65", "#5b7d8c", "#b49a66"][index % 3]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#ffffff";
    for (let star = 0; star < 45; star++) {
      const x = (star * 97 + index * 53) % canvas.width;
      const y = (star * 61 + index * 37) % canvas.height;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(12,18,33,.72)";
    ctx.fillRect(70, 510, 1140, 145);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px Arial";
    ctx.fillText(scene.title.toUpperCase(), 105, 555);
    ctx.font = "500 34px Arial";
    const words = scene.text.split(" ");
    let line = "";
    let y = 605;
    for (const word of words) {
      const test = line + word + " ";
      if (ctx.measureText(test).width > 1040) {
        ctx.fillText(line.trim(), 105, y);
        line = word + " ";
        y += 42;
      } else line = test;
    }
    ctx.fillText(line.trim(), 105, y);
    await new Promise(resolve => setTimeout(resolve, 33));
  }
}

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
