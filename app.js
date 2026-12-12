const storyPrompt = document.querySelector("#storyPrompt");
const charCount = document.querySelector("#charCount");
const generateBtn = document.querySelector("#generateBtn");
const emptyPreview = document.querySelector("#emptyPreview");
const videoResult = document.querySelector("#videoResult");
const heroArt = document.querySelector("#heroArt");
const exportBtn = document.querySelector("#exportBtn");
const exportAudioBtn = document.querySelector("#exportAudioBtn");
const toast = document.querySelector("#toast");
let selectedStyle = "Realistic";
let selectedDuration = 30;
let playing = false;
let playTimer = null;
let elapsed = 0;
let scenes = [];
let sceneImages = [];
let sceneImageUrls = [];
let currentScene = -1;
let speechChunks = [];
let speechIndex = 0;
let speechResumeTimer = null;
let selectedVoice = "";
let exportProgressTimer = null;
const voiceChoice = document.querySelector("#voiceChoice");

charCount.textContent = storyPrompt.value.length;
storyPrompt.addEventListener("input", () => {
  charCount.textContent = storyPrompt.value.length;
});

function updateVoiceChoices(voices, source) {
  const available = voices.filter(voice => voice.lang?.toLowerCase().startsWith("hi"));
  document.querySelector("#voiceHelp").textContent = available.length
    ? `${available.length} Hindi voice(s) available. Woman/Man tone is selectable.`
    : "Hindi phone voice will be used; Woman/Man tone adjusts pitch.";
}

selectedVoice = voiceChoice.value;
voiceChoice.addEventListener("change", () => {
  selectedVoice = voiceChoice.value;
});

function refreshAvailableVoices() {
  if (window.AndroidFiles?.getVoices) {
    try {
      updateVoiceChoices(JSON.parse(window.AndroidFiles.getVoices()), "Android");
      return;
    } catch (error) {
      console.error("Could not read Android voices", error);
    }
  }
  if ("speechSynthesis" in window) {
    updateVoiceChoices(window.speechSynthesis.getVoices(), "Browser");
  }
}

window.updateNativeVoices = voices => {
  const list = typeof voices === "string" ? JSON.parse(voices) : voices;
  updateVoiceChoices(list, "Android");
};
refreshAvailableVoices();
if ("speechSynthesis" in window) {
  window.speechSynthesis.addEventListener("voiceschanged", refreshAvailableVoices);
}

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

generateBtn.addEventListener("click", async () => {
  if (!storyPrompt.value.trim()) {
    showToast("Video banane ke liye prompt zaroori hai");
    return;
  }
  generateBtn.disabled = true;
  generateBtn.classList.add("loading");
  generateBtn.querySelector("span").textContent = "Story taiyar ho rahi hai...";
  try {
    createScenes();
    revealResult();
    await loadFreeAIImages();
    generateBtn.querySelector("span").textContent = "Generate video";
    showToast("Scenes taiyar; video render aur download ho raha hai.");
    renderAndDownloadVideo();
  } catch (error) {
    console.error("Scene generation failed", error);
    showToast("Scenes nahi ban paye. Internet check karke dobara try karein.");
  } finally {
    generateBtn.disabled = false;
    generateBtn.classList.remove("loading");
  }
});

function revealResult() {
  emptyPreview.hidden = true;
  videoResult.hidden = false;
  exportBtn.disabled = false;
  exportAudioBtn.disabled = false;
  heroArt.className = "hero-art";
  if (selectedStyle === "3D Cartoon") heroArt.classList.add("cartoon");
  if (selectedStyle === "Anime") heroArt.classList.add("anime");
  if (selectedStyle === "Cinematic") heroArt.classList.add("cinematic");
  document.querySelector("#durationLabel").textContent = formatTime(selectedDuration);
}

function createScenes() {
  const clean = storyPrompt.value.trim();
  const chunkSize = Math.ceil(clean.length / 12);
  const storySeed = Array.from({ length: 12 }, (_, index) =>
    clean.slice(index * chunkSize, Math.min(clean.length, (index + 1) * chunkSize)).trim()
  );
  const chapters = [
    "Shuruat: Kahani ke kirdar aur unki duniya ka parichay hota hai.",
    "Naya mod: Ek achanak ghatna unki zindagi badal deti hai.",
    "Safar: Kirdar apne maqsad ki taraf pehla kadam uthate hain.",
    "Mulaqat: Unhe naye dost aur anokhe saathi milte hain.",
    "Raaz: Purani nishani ek chhupe hue sach ka pata deti hai.",
    "Rukawat: Mushkil faisla unke hausle ka imtihaan leta hai.",
    "Khatra: Virodhi taqat unke mission ke kareeb aa jaati hai.",
    "Tayyari: Dost milkar aakhri muqable ki yojna banate hain.",
    "Muqabla: Sabse kathin pal mein unki himmat kaam aati hai.",
    "Khulasa: Raaz khulta hai aur kahani ka asli matlab saamne aata hai.",
    "Jeet: Kirdar apne saathiyon ki madad se mushkil paar karte hain.",
    "Nayi subah: Kahani ek ummeed bhare anjaam aur naye sapne par khatam hoti hai."
  ];
  scenes = chapters.map((chapter, index) => ({
    title: `Scene ${index + 1}`,
    text: `${chapter} ${storySeed[index] || clean}`
  }));
  const strip = document.querySelector("#sceneStrip");
  strip.hidden = false;
  strip.replaceChildren(...scenes.map((scene, index) => {
    const thumb = document.createElement("button");
    thumb.className = "scene-thumb";
    thumb.id = `thumb-${index}`;
    thumb.type = "button";
    thumb.setAttribute("aria-label", `Scene ${index + 1}`);
    const label = document.createElement("span");
    label.textContent = String(index + 1);
    thumb.append(label);
    thumb.addEventListener("click", () => {
      showScene(index);
      downloadSceneImage(index);
    });
    return thumb;
  }));
}

async function loadFreeAIImages() {
  sceneImages = [];
  const stylePrompt = {
    "Realistic": "photorealistic cinematic",
    "3D Cartoon": "premium 3D animated movie",
    "Anime": "high quality anime",
    "Cinematic": "cinematic concept art"
  }[selectedStyle] || "cinematic";

  const results = await Promise.all(scenes.map(async (scene, index) => {
    const promptText = `${stylePrompt}, ${scene.text.slice(0, 180)}, wide cinematic composition, dramatic lighting, no text`;
    const prompt = encodeURIComponent(promptText);
    const url = `https://image.pollinations.ai/prompt/${prompt}?width=1280&height=720&seed=${Date.now() + index}&nologo=true&model=flux`;
    sceneImageUrls[index] = url;
    const result = await loadImage(url, true);
    if (result) {
      sceneImages[index] = result;
      document.querySelector(`#thumb-${index}`).style.backgroundImage = `url("${url}")`;
      return true;
    }
    const previewOnly = await loadImage(url, false);
    if (previewOnly) {
      sceneImages[index] = previewOnly;
      document.querySelector(`#thumb-${index}`).style.backgroundImage = `url("${url}")`;
      return true;
    }
    return false;
  }));
  const ready = results.filter(Boolean).length;
  for (let index = 0; index < scenes.length; index++) {
    if (!sceneImages[index]) {
      const illustration = makeFallbackIllustration(scenes[index], index);
      const image = await loadImage(illustration, true);
      sceneImages[index] = image;
      sceneImageUrls[index] = illustration;
      document.querySelector(`#thumb-${index}`).style.backgroundImage = `url("${illustration}")`;
    }
  }
  showScene(0);
  showToast(ready
    ? `${ready}/${scenes.length} AI photos ready`
    : "AI service unavailable; original scene illustrations are ready");
}

function makeFallbackIllustration(scene, index) {
  const palettes = [
    ["#172554", "#db8b63"], ["#234b63", "#a9c486"], ["#45265e", "#d59683"],
    ["#173c48", "#d4a756"], ["#34436b", "#d18b70"], ["#283f5e", "#b2a378"]
  ];
  const [sky, ground] = palettes[index % palettes.length];
  const title = scene.title.replace(/[<>&]/g, "");
  const caption = scene.text.slice(0, 100).replace(/[<>&]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${ground}"/></linearGradient><radialGradient id="planet"><stop stop-color="#ffe2a1"/><stop offset="1" stop-color="#cf765c"/></radialGradient></defs><rect width="1280" height="720" fill="url(#sky)"/><circle cx="${920 + index * 23}" cy="180" r="95" fill="url(#planet)" opacity=".94"/><path d="M0 520 Q220 360 470 510 T950 485 T1280 500 V720 H0Z" fill="#192d3b" opacity=".82"/><path d="M0 590 Q260 480 530 590 T1000 550 T1280 570 V720 H0Z" fill="#101d2c" opacity=".84"/><circle cx="185" cy="135" r="3" fill="white"/><circle cx="340" cy="215" r="4" fill="white"/><circle cx="585" cy="98" r="3" fill="white"/><circle cx="720" cy="250" r="2" fill="white"/><rect x="72" y="540" width="1136" height="116" rx="20" fill="#101827" opacity=".74"/><text x="110" y="592" fill="white" font-family="Arial,sans-serif" font-size="32" font-weight="700">${title}</text><text x="110" y="632" fill="#f3e8d2" font-family="Arial,sans-serif" font-size="22">${caption}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadImage(url, cors) {
  return new Promise(resolve => {
    const image = new Image();
    if (cors) image.crossOrigin = "anonymous";
    const timeout = setTimeout(() => {
      image.src = "";
      resolve(null);
    }, 15000);
    image.onload = () => {
      clearTimeout(timeout);
      resolve({ image, exportable: cors, url });
    };
    image.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    image.src = url;
  });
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
    if (window.AndroidFiles?.playStoryAudio) {
      window.AndroidFiles.playStoryAudio(scenes.map(scene => scene.text).join(". "), selectedVoice);
    } else {
      speakFullStory();
    }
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
    window.AndroidFiles?.stopStoryAudio?.();
    clearInterval(speechResumeTimer);
  }
});

function showScene(index) {
  if (sceneImages[index]) heroArt.style.backgroundImage = `url("${sceneImages[index].url}")`;
  document.querySelectorAll(".scene-thumb").forEach((thumb, thumbIndex) =>
    thumb.style.borderColor = thumbIndex === index ? "#fff" : "#ffffff55"
  );
}

function speakFullStory() {
  if (!("speechSynthesis" in window) || !scenes.length) return;
  window.speechSynthesis.cancel();
  const text = scenes.map(scene => scene.text).join(". ");
  speechChunks = text.match(/[\s\S]{1,180}(?:\s|$)/g) || [text];
  speechIndex = 0;
  const voices = window.speechSynthesis.getVoices();
  const wantedVoice = selectedVoice === "male" ? /male|man|masculine/i : /female|woman|feminine/i;
  const hindiVoice = voices.find(voice => wantedVoice.test(voice.name))
    || voices.find(voice => voice.lang.toLowerCase().startsWith("hi"));
  function speakNext() {
    if (!playing || speechIndex >= speechChunks.length) return;
    const utterance = new SpeechSynthesisUtterance(speechChunks[speechIndex++].trim());
    utterance.lang = hindiVoice?.lang || "hi-IN";
    if (hindiVoice) utterance.voice = hindiVoice;
    utterance.rate = 0.9;
    utterance.pitch = selectedVoice === "male" ? 0.82 : selectedVoice === "female" ? 1.18 : 1;
    utterance.volume = 1;
    utterance.onend = speakNext;
    utterance.onerror = event => {
      if (event.error !== "interrupted" && event.error !== "canceled") {
        showToast("Is phone par Hindi voice available nahi hai");
      }
    };
    window.speechSynthesis.speak(utterance);
  }
  speakNext();
  clearInterval(speechResumeTimer);
  speechResumeTimer = setInterval(() => {
    if (playing && window.speechSynthesis.paused) window.speechSynthesis.resume();
  }, 8000);
}

exportBtn.addEventListener("click", () => {
  renderAndDownloadVideo();
});

exportAudioBtn.addEventListener("click", () => {
  if (!scenes.length) {
    showToast("Pehle Generate video dabayein");
    return;
  }
  if (window.AndroidFiles?.saveStoryAudio) {
    window.AndroidFiles.saveStoryAudio(scenes.map(scene => scene.text).join(". "), selectedVoice);
    showToast("Audio parts Downloads folder mein save ho rahe hain");
  } else {
    showToast("Audio file save karne ke liye Android app use karein; Play se voice sun sakte hain");
  }
});

function downloadBlob(blob, filename) {
  if (window.AndroidFiles?.beginFile && window.AndroidFiles?.appendFileChunk && window.AndroidFiles?.finishFile) {
    saveBlobInChunks(blob, filename).catch(error => {
      console.error("Android file save failed", error);
      showToast("Phone ke Downloads folder mein save nahi hua.");
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function saveBlobInChunks(blob, filename) {
  const fileId = window.AndroidFiles.beginFile(filename, blob.type || "application/octet-stream");
  if (!fileId) throw new Error("Could not open phone download");
  try {
    const chunkSize = 96 * 1024;
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + chunkSize).arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
      if (!window.AndroidFiles.appendFileChunk(fileId, btoa(binary))) {
        throw new Error("Could not write video chunk");
      }
    }
    if (!window.AndroidFiles.finishFile(fileId)) throw new Error("Could not finish saving video");
  } catch (error) {
    window.AndroidFiles.abortFile(fileId);
    throw error;
  }
}

function downloadSceneImage(index) {
  const scene = sceneImages[index];
  if (!sceneImageUrls[index]) {
    showToast("Is scene ki AI photo abhi available nahi hai");
    return;
  }
  if (window.AndroidFiles?.downloadUrl) {
    if (sceneImageUrls[index].startsWith("https://")) {
      window.AndroidFiles.downloadUrl(sceneImageUrls[index], `StoryForge-scene-${index + 1}.jpg`);
      showToast("Photo Downloads folder mein save ho rahi hai");
    } else {
      fetch(sceneImageUrls[index]).then(response => response.blob()).then(blob =>
        downloadBlob(blob, `StoryForge-scene-${index + 1}.svg`)
      ).catch(() => showToast("Photo save nahi hui."));
    }
    return;
  }
  fetch(sceneImageUrls[index]).then(response => response.blob()).then(blob =>
    downloadBlob(blob, `StoryForge-scene-${index + 1}.${sceneImageUrls[index].startsWith("data:image/svg") ? "svg" : "jpg"}`)
  ).catch(() => showToast("Photo save nahi hui."));
}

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
  exportBtn.innerHTML = "Video 0%";
  window.AndroidFiles?.setKeepScreenOn?.(true);
  const canvas = document.createElement("canvas");
  canvas.width = 854;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  const mime = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"]
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) {
    exportBtn.disabled = false;
    exportBtn.innerHTML = "Export video";
    showToast("Phone browser WebM video export support nahi karta.");
    window.AndroidFiles?.setKeepScreenOn?.(false);
    return;
  }
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 450_000 });
  const chunks = [];
  recorder.ondataavailable = event => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onstop = () => {
    clearInterval(exportProgressTimer);
    const blob = new Blob(chunks, { type: "video/webm" });
    downloadBlob(blob, "storyforge-ai-video.webm");
    exportBtn.disabled = false;
    exportBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14"/></svg>Export video';
    showToast("Video download start ho gayi");
    window.AndroidFiles?.setKeepScreenOn?.(false);
  };

  recorder.onerror = () => {
    clearInterval(exportProgressTimer);
    exportBtn.disabled = false;
    exportBtn.innerHTML = "Export video";
    showToast("Video export fail hua; dobara try karein");
    stream.getTracks().forEach(track => track.stop());
    window.AndroidFiles?.setKeepScreenOn?.(false);
  };
  recorder.start(1000);
  const sceneSeconds = selectedDuration / scenes.length;
  showToast(`Video ${formatTime(selectedDuration)} ka hoga. Render ko poora hone dein.`);
  const renderStarted = performance.now();
  exportProgressTimer = setInterval(() => {
    const progress = Math.min(99, Math.floor(((performance.now() - renderStarted) / (selectedDuration * 1000)) * 100));
    exportBtn.innerHTML = `Video ${progress}%`;
  }, 1000);
  try {
    for (let index = 0; index < scenes.length; index++) {
      await drawExportScene(ctx, canvas, index, scenes[index], sceneSeconds);
      exportBtn.innerHTML = `Video ${Math.round(((index + 1) / scenes.length) * 100)}%`;
    }
    recorder.stop();
    recorder.addEventListener("stop", () => stream.getTracks().forEach(track => track.stop()), { once: true });
  } catch (error) {
    console.error("Video export failed", error);
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    exportBtn.disabled = false;
    exportBtn.innerHTML = "Export video";
    showToast("Video export fail hua; dobara try karein");
    window.AndroidFiles?.setKeepScreenOn?.(false);
  }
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
    const image = sceneImages[index];
    if (image?.exportable) {
      const scale = Math.max(canvas.width / image.image.width, canvas.height / image.image.height);
      const width = image.image.width * scale;
      const height = image.image.height * scale;
      ctx.drawImage(image.image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }

    ctx.fillStyle = "rgba(12,18,33,.76)";
    ctx.fillRect(70, 500, 1140, 160);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px Arial";
    ctx.fillText(scene.title.toUpperCase(), 105, 555);
    ctx.font = "500 30px Arial";
    const words = scene.text.slice(0, 230).split(" ");
    let line = "";
    let y = 605;
    for (const word of words) {
      const test = line + word + " ";
      if (ctx.measureText(test).width > 1040) {
        ctx.fillText(line.trim(), 105, y);
        line = word + " ";
        y += 36;
      } else line = test;
    }
    ctx.fillText(line.trim(), 105, y);
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 30)));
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
