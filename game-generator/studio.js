const DEFAULT_PROXY_URL = "";
const GEMINI_MODELS = [
    "gemini-3.0-flash",
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite-preview"
];

let projectFiles = {};
let activeFileName = "index.html";
let compiledPreviewHTML = "";

window.addEventListener('DOMContentLoaded', () => {
    updateStatusBadge();
});

function getConfig() {
    return {
        proxyUrl: localStorage.getItem('af_proxy_url') || DEFAULT_PROXY_URL,
        geminiKey: localStorage.getItem('af_gemini_key') || ""
    };
}

function updateStatusBadge() {
    const { proxyUrl, geminiKey } = getConfig();
    const dot = document.getElementById('status-dot');
    const text = document.getElementById('status-text');
    if (proxyUrl || geminiKey) {
        dot.className = "w-2 h-2 rounded-full bg-emerald-400";
        text.textContent = proxyUrl ? "Engine Ready" : "Key Active";
    } else {
        dot.className = "w-2 h-2 rounded-full bg-amber-400";
        text.textContent = "API Setup";
    }
}

function openSettings() {
    const { proxyUrl, geminiKey } = getConfig();
    document.getElementById('proxy-url-input').value = proxyUrl;
    document.getElementById('gemini-key-input').value = geminiKey;
    document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function saveSettings() {
    localStorage.setItem('af_proxy_url', document.getElementById('proxy-url-input').value.trim());
    localStorage.setItem('af_gemini_key', document.getElementById('gemini-key-input').value.trim());
    updateStatusBadge();
    closeSettings();
}

function openApkModal() {
    if (!compiledPreviewHTML) return;
    document.getElementById('apk-modal').classList.remove('hidden');
}

function closeApkModal() {
    document.getElementById('apk-modal').classList.add('hidden');
}

function useSample(text, engine, style) {
    document.getElementById('prompt-input').value = text;
    if (engine) document.getElementById('engine-mode').value = engine;
    if (style) document.getElementById('genre-preset').value = style;
}

function resetStudio() {
    projectFiles = {};
    compiledPreviewHTML = "";
    document.getElementById('prompt-input').value = "";
    document.getElementById('game-frame').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    document.getElementById('code-output').textContent = "";
    document.getElementById('gen-btn-text').textContent = "Run Multi-Agent Game Builder";
    ['download-btn', 'apk-btn', 'fullscreen-btn', 'restart-btn'].forEach(id => {
        document.getElementById(id).disabled = true;
    });
    document.getElementById('agent-pipeline').classList.add('hidden');
}

function switchTab(tab) {
    const isPlay = tab === 'play';
    document.getElementById('view-play').classList.toggle('hidden', !isPlay);
    document.getElementById('view-code').classList.toggle('hidden', isPlay);

    document.getElementById('tab-play').className = isPlay
        ? "text-xs font-medium px-3 py-1 rounded-md bg-purple-600 text-white transition"
        : "text-xs font-medium px-3 py-1 rounded-md text-slate-400 hover:text-white transition";
    document.getElementById('tab-code').className = !isPlay
        ? "text-xs font-medium px-3 py-1 rounded-md bg-purple-600 text-white transition"
        : "text-xs font-medium px-3 py-1 rounded-md text-slate-400 hover:text-white transition";
}

function selectFile(filename) {
    activeFileName = filename;
    document.querySelectorAll('.file-tab').forEach(btn => {
        const isSelected = btn.getAttribute('data-file') === filename;
        btn.className = isSelected
            ? "file-tab px-2.5 py-1 rounded bg-purple-600/25 text-purple-300 border border-purple-500/40 font-mono"
            : "file-tab px-2.5 py-1 rounded text-slate-400 hover:text-white font-mono";
    });
    document.getElementById('code-output').textContent = projectFiles[filename] || "// Generate a game first to inspect this file.";
}

function copyActiveFile() {
    const text = projectFiles[activeFileName] || "";
    if (!text) return;
    navigator.clipboard.writeText(text);
    const btn = document.getElementById('copy-btn');
    btn.innerHTML = '<i class="fa-solid fa-check text-emerald-400 mr-1"></i>Copied';
    setTimeout(() => { btn.innerHTML = '<i class="fa-regular fa-copy mr-1"></i>Copy File'; }, 1800);
}

function setStepState(stepNum, state) {
    const el = document.getElementById('step-' + stepNum);
    if (!el) return;
    const iconSpan = el.querySelector('.step-icon');
    if (state === 'running') {
        el.className = "flex items-center gap-2.5 text-purple-300 font-medium";
        iconSpan.innerHTML = '<div class="w-3.5 h-3.5 border-2 border-slate-700 loader-spin rounded-full inline-block"></div>';
    } else if (state === 'done') {
        el.className = "flex items-center gap-2.5 text-emerald-400";
        iconSpan.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
    } else if (state === 'error') {
        el.className = "flex items-center gap-2.5 text-rose-400";
        iconSpan.innerHTML = '<i class="fa-solid fa-circle-xmark"></i>';
    } else {
        el.className = "flex items-center gap-2.5 text-slate-400";
        iconSpan.innerHTML = '<i class="fa-regular fa-circle"></i>';
    }
}

function cleanCodeBlock(raw) {
    let cleaned = (raw || "").trim();
    const match = cleaned.match(/```(?:html|javascript|js|json)?\s*([\s\S]*?)```/i);
    if (match) cleaned = match[1].trim();
    return cleaned;
}

async function callAI(systemPrompt, userMessage, jsonMode = false) {
    const { proxyUrl, geminiKey } = getConfig();

    if (proxyUrl) {
        const res = await fetch(proxyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ systemPrompt, userMessage })
        });
        if (!res.ok) throw new Error("Proxy error: " + res.status);
        const data = await res.json();
        return data.html || data.text || "";
    }

    let lastErr = null;
    for (const model of GEMINI_MODELS) {
        try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
            const body = {
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userMessage }] }],
                generationConfig: {
                    temperature: 0.4,
                    ...(jsonMode ? { responseMimeType: "application/json" } : {})
                }
            };
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (text) return text;
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr || new Error("All AI models failed to respond.");
}

function buildVerified3DWorldCode(spec) {
    const skyColor = spec.skyColor || "#6b9ed4";
    const fogColor = spec.fogColor || "#87b0d6";
    const groundColor = spec.groundColor || "#46593b";
    const buildingColor = spec.buildingColor || "#7a8075";
    const uniformColor = spec.uniformColor || "#354726";
    const weaponType = spec.weaponType || "M4A1 Tactical Carbine";

    return `// IGI-Style 3D Military Base, Towers, Fuel Silos, Textures & Web Audio
window.MISSION_SPEC = ${JSON.stringify(spec, null, 2)};

window.GameWorld = {
  ctxAudio: null,

  initAudio() {
    if (!this.ctxAudio) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctxAudio = new AudioCtx();
    }
    if (this.ctxAudio && this.ctxAudio.state === 'suspended') {
      this.ctxAudio.resume();
    }
  },

  playTone(freqStart, freqEnd, duration, type = 'sawtooth', gainVal = 0.18) {
    if (!this.ctxAudio) return;
    const now = this.ctxAudio.currentTime;
    const osc = this.ctxAudio.createOscillator();
    const gain = this.ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctxAudio.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  playShoot() {
    this.playTone(590, 68, 0.10, 'sawtooth', 0.22);
    this.playTone(190, 38, 0.09, 'square', 0.16);
  },

  playEnemyShoot() {
    this.playTone(410, 55, 0.09, 'sawtooth', 0.11);
  },

  playReload() {
    this.playTone(320, 640, 0.11, 'triangle', 0.16);
    setTimeout(() => this.playTone(480, 860, 0.12, 'triangle', 0.16), 190);
  },

  playHit() {
    this.playTone(1050, 320, 0.07, 'square', 0.18);
  },

  playPlayerHurt() {
    this.playTone(160, 48, 0.18, 'sawtooth', 0.22);
  },

  playExplosion() {
    this.playTone(145, 25, 0.45, 'sawtooth', 0.28);
  },

  playWin() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, f * 1.02, 0.24, 'triangle', 0.2), idx * 140);
    });
  },

  makeTexture(type, baseHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    if (type === 'ground') {
      for (let i = 0; i < 4500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 256; g += 64) {
        ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(256, g); ctx.stroke();
      }
    } else if (type === 'concrete') {
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
      }
      ctx.strokeStyle = 'rgba(15,23,42,0.38)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 248, 120);
      ctx.strokeRect(4, 132, 248, 120);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(42, 38, 62, 28);
      ctx.fillRect(152, 38, 62, 28);
    } else if (type === 'wood') {
      ctx.strokeStyle = 'rgba(30, 15, 5, 0.55)';
      ctx.lineWidth = 4;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 240, 240);
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(246, 246); ctx.stroke();
    } else if (type === 'container') {
      for (let x = 0; x < 256; x += 16) {
        ctx.fillStyle = (x / 16) % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, 0, 8, 256);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('SECTOR-07', 24, 44);
    } else if (type === 'camo') {
      const patches = ['#1e293b', '#4d5d36', '#29351c', '#655941'];
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = patches[i % patches.length];
        ctx.beginPath();
        ctx.ellipse(Math.random() * 256, Math.random() * 256, 22, 14, Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  },

  buildEnvironment(scene) {
    scene.background = new THREE.Color("${skyColor}");
    scene.fog = new THREE.FogExp2("${fogColor}", 0.0065);
    // 1. Sky Gradient Dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 2;
    skyCanvas.height = 256;
    const sCtx = skyCanvas.getContext('2d');
    const grad = sCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1e3a5f');
    grad.addColorStop(0.55, "${skyColor}");
    grad.addColorStop(1, "${fogColor}");
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 2, 256);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 24, 16),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(skyCanvas), side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.05);
    hemi.position.set(0, 60, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.35);
    sun.position.set(50, 90, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    scene.add(sun);

    const groundTex = this.makeTexture('ground', "${groundColor}");
    groundTex.repeat.set(32, 32);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ map: groundTex, bumpMap: groundTex, bumpScale: 0.18, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Main Base Access Road
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 150),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    scene.add(road);

    const colliders = [];
    const obstacleMeshes = [];

    const wallTex = this.makeTexture('concrete', "${buildingColor}");
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: wallTex, bumpScale: 0.15, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const woodTex = this.makeTexture('wood', "#854d0e");
    const crateMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82 });
    const blueContMat = new THREE.MeshStandardMaterial({ map: this.makeTexture('container', "#1d4ed8"), roughness: 0.55 });
    const redContMat = new THREE.MeshStandardMaterial({ map: this.makeTexture('container', "#991b1b"), roughness: 0.55 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.35 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

    function addBox(w, h, d, x, y, z, mat, solid = true) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (solid) {
        obstacleMeshes.push(mesh);
        colliders.push({
          minX: x - w / 2 - 0.65,
          maxX: x + w / 2 + 0.65,
          minZ: z - d / 2 - 0.65,
          maxZ: z + d / 2 + 0.65
        });
      }
      return mesh;
    }

    function addTower(x, z, height = 14) {
      const legOffsets = [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]];
      legOffsets.forEach(([lx, lz]) => {
        addBox(0.55, height, 0.55, x + lx, height / 2, z + lz, metalMat, false);
      });
      addBox(5.8, 0.6, 5.8, x, height - 1.5, z, roofMat, true);
      addBox(4.6, 2.4, 4.6, x, height, z, wallMat, false);
      addBox(5.2, 0.4, 5.2, x, height + 1.3, z, roofMat, false);
      // Communication Antenna on top
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5, 8), metalMat);
      ant.position.set(x, height + 3.8, z);
      scene.add(ant);
    }

    function addFuelTank(x, z) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 7.5, 16), tankMat);
      silo.position.set(x, 3.75, z);
      silo.castShadow = true;
      silo.receiveShadow = true;
      scene.add(silo);
      obstacleMeshes.push(silo);
      colliders.push({ minX: x - 3.1, maxX: x + 3.1, minZ: z - 3.1, maxZ: z + 3.1 });
    }

    // Perimeter Walls with Front Checkpoint Gate Opening
    addBox(56, 5.5, 2, -42, 2.75, 16, wallMat);
    addBox(56, 5.5, 2, 42, 2.75, 16, wallMat);
    addBox(140, 6.5, 2, 0, 3.25, -72, wallMat);
    addBox(2, 6.5, 90, -70, 3.25, -27, wallMat);
    addBox(2, 6.5, 90, 70, 3.25, -27, wallMat);

    // Gate Guard Bunkers & Watchtowers Directly Visible Ahead
    addBox(7.5, 4.2, 6.5, -10, 2.1, 14, wallMat);
    addBox(7.5, 4.2, 6.5, 10, 2.1, 14, wallMat);
    addTower(-24, 6, 13);
    addTower(24, 6, 13);
    addTower(0, -56, 16);

    // Main Command Headquarters & Barracks Buildings
    addBox(22, 9.5, 14, 0, 4.75, -42, wallMat);
    addBox(24, 1.0, 16, 0, 9.9, -42, roofMat, false);

    addBox(16, 7.5, 12, -32, 3.75, -24, wallMat);
    addBox(17, 0.9, 13, -32, 7.8, -24, roofMat, false);

    addBox(16, 7.5, 12, 32, 3.75, -24, wallMat);
    addBox(17, 0.9, 13, 32, 7.8, -24, roofMat, false);

    // Industrial Fuel Tanks & Cargo Containers
    addFuelTank(-46, -6);
    addFuelTank(46, -6);
    addBox(4.4, 4.0, 10.5, -15, 2.0, -8, blueContMat);
    addBox(10.5, 4.0, 4.4, 16, 2.0, -12, redContMat);

    // Low Tactical Cover Crates
    const crateCoords = [
      [-6, 6], [6, 5], [-11, -16], [11, -18], [-5, -28], [14, -26], [-22, -6], [22, -4]
    ];
    crateCoords.forEach(([cx, cz]) => {
      addBox(2.0, 1.35, 2.0, cx, 0.675, cz, crateMat, true);
    });

    return { colliders, obstacleMeshes };
  },

  createPlayerWeapon(camera) {
    // Weapon: ${weaponType}
    const weaponGroup = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 });
    const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 });
    const holoGlass = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.45 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.105, 0.44), gunMetal);
    weaponGroup.add(receiver);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.40), railMat);
    topRail.position.set(0, 0.06, -0.02);
    weaponGroup.add(topRail);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.26, 12), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.32);
    weaponGroup.add(barrel);

    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 14), darkPolymer);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.02, -0.49);
    weaponGroup.add(suppressor);

    const holoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.055, 0.09), darkPolymer);
    holoFrame.position.set(0, 0.092, -0.03);
    weaponGroup.add(holoFrame);

    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.04), holoGlass);
    lens.position.set(0, 0.094, 0.016);
    weaponGroup.add(lens);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.075), darkPolymer);
    mag.position.set(0, -0.12, -0.07);
    mag.rotation.x = 0.25;
    weaponGroup.add(mag);

    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.12), gloveMat);
    rightHand.position.set(0.015, -0.085, 0.11);
    weaponGroup.add(rightHand);

    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), gloveMat);
    leftHand.position.set(-0.025, -0.04, -0.19);
    weaponGroup.add(leftHand);

    const muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.95 })
    );
    muzzleFlash.position.set(0, 0.02, -0.60);
    muzzleFlash.visible = false;
    weaponGroup.add(muzzleFlash);

    weaponGroup.position.set(0.26, -0.24, -0.50);
    camera.add(weaponGroup);

    return { weaponGroup, muzzleFlash };
  },

  createEnemySoldier(scene, x, z, index) {
    const soldier = new THREE.Group();
    soldier.position.set(x, 0, z);

    const camoTex = this.makeTexture('camo', "${uniformColor}");
    const uniformMat = new THREE.MeshStandardMaterial({ map: camoTex, roughness: 0.82 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0ac69, roughness: 0.75 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.35, roughness: 0.45 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.85, roughness: 0.2 });

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.26), uniformMat);
    leftLeg.position.set(-0.16, 0.44, 0);
    leftLeg.castShadow = true;
    soldier.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.26), uniformMat);
    rightLeg.position.set(0.16, 0.44, 0);
    rightLeg.castShadow = true;
    soldier.add(rightLeg);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.90, 0.36), uniformMat);
    torso.position.set(0, 1.32, 0);
    torso.castShadow = true;
    soldier.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.66, 0.42), vestMat);
    vest.position.set(0, 1.35, 0);
    soldier.add(vest);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.72, 0.22), uniformMat);
    leftArm.position.set(-0.43, 1.35, 0.16);
    leftArm.rotation.x = -0.65;
    soldier.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.72, 0.22), uniformMat);
    rightArm.position.set(0.43, 1.35, 0.16);
    rightArm.rotation.x = -0.65;
    soldier.add(rightArm);

    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.98), gunMat);
    rifle.position.set(0.14, 1.28, 0.48);
    soldier.add(rifle);

    const enemyFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xff4500 })
    );
    enemyFlash.position.set(0.14, 1.28, 1.02);
    enemyFlash.visible = false;
    soldier.add(enemyFlash);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.36), skinMat);
    head.position.set(0, 1.96, 0);
    head.castShadow = true;
    soldier.add(head);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.23, 0.43), helmetMat);
    helmet.position.set(0, 2.11, 0);
    soldier.add(helmet);

    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.05), visorMat);
    goggles.position.set(0, 1.98, 0.19);
    soldier.add(goggles);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.48, 0);
    soldier.add(hpBg);

    const hpBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.90, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    hpBar.position.set(0, 2.48, 0.01);
    soldier.add(hpBar);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.35, 1.15),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(0, 1.18, 0);
    hitbox.userData.enemyIndex = index;
    soldier.add(hitbox);

    scene.add(soldier);
    return {
      mesh: soldier,
      hitbox,
      hpBar,
      enemyFlash,
      leftLeg,
      rightLeg,
      health: 100,
      maxHealth: 100,
      alive: true,
      alerted: false,
      patrolOriginX: x,
      patrolOriginZ: z,
      patrolPhase: index * 1.4,
      fireCooldown: 1.4 + (index % 3) * 0.5
    };
  }
};`;
}

function buildVerified3DCoreCode(spec) {
    const enemyCount = Math.min(12, Math.max(3, parseInt(spec.enemyCount) || 6));
    const playerSpeed = spec.playerSpeed || 11.5;
    const enemyDamage = spec.enemyDamage || 6;
    const missionTitle = spec.gameTitle || "OPERATION SHADOW GATE";

    return `// IGI-Style Combat Loop: Mission Tracker, Proximity/Alert AI, Radar, Scope ADS & Hitmarkers
(function() {
  const wrap = document.getElementById('game-canvas-wrap');
  const hudHealth = document.getElementById('hud-health');
  const hudAmmo = document.getElementById('hud-ammo');
  const hudEnemies = document.getElementById('hud-enemies');
  const hudScore = document.getElementById('hud-score');
  const startOverlay = document.getElementById('start-overlay');
  const winOverlay = document.getElementById('win-overlay');
  const gameOverOverlay = document.getElementById('gameover-overlay');
  const crosshair = document.getElementById('crosshair');

  // Mission Objective Banner (Top-Center below HUD)
  const missionBanner = document.createElement('div');
  missionBanner.style.cssText = 'position:fixed; top:60px; left:50%; transform:translateX(-50%); background:rgba(9,15,28,0.84); border-left:4px solid #fbbf24; border-top:1px solid rgba(148,163,184,0.22); border-right:1px solid rgba(148,163,184,0.22); border-bottom:1px solid rgba(148,163,184,0.22); padding:7px 16px; border-radius:8px; font-size:12px; font-weight:700; color:#f8fafc; z-index:11; pointer-events:none; text-align:center; letter-spacing:0.4px;';
  missionBanner.textContent = 'OBJECTIVE: Advance into compound & eliminate all hostiles';
  document.body.appendChild(missionBanner);

  // Tactical Radar
  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = 132;
  radarCanvas.height = 132;
  radarCanvas.style.cssText = 'position:fixed; top:62px; left:14px; border-radius:50%; border:2px solid rgba(52,211,153,0.55); background:rgba(6,12,24,0.82); z-index:11; pointer-events:none; box-shadow:0 0 18px rgba(16,185,129,0.2);';
  document.body.appendChild(radarCanvas);
  const radarCtx = radarCanvas.getContext('2d');

  // Red Damage Vignette & Hitmarker
  const damageVignette = document.createElement('div');
  damageVignette.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:8; opacity:0; transition:opacity 0.18s; box-shadow:inset 0 0 95px 38px rgba(220,38,38,0.88);';
  document.body.appendChild(damageVignette);

  const hitmarker = document.createElement('div');
  hitmarker.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); color:#ef4444; font-weight:900; font-size:24px; pointer-events:none; z-index:10; opacity:0; transition:opacity 0.1s; text-shadow:0 0 6px #000;';
  hitmarker.textContent = '✕';
  document.body.appendChild(hitmarker);

  let scene, camera, renderer, colliders = [], obstacleMeshes = [];
  let weaponGroup, muzzleFlash;
  let enemies = [];
  let tracers = [];
  let sparks = [];
  let keys = {};
  let yaw = 0, pitch = 0;
  let velocityY = 0, isGrounded = true;
  let adsActive = false, adsLerp = 0;
  let isDragging = false, lastMouseX = 0, lastMouseY = 0;
  let joyVecZ = 0;

const state = {
    started: false,
    ended: false,
    wave: 1,
    maxWaves: 3,
    hp: 100,
    ammo: 30,
    maxAmmo: 30,
    reserveAmmo: 90,
    reloading: false,
    score: 0,
    combo: 1,
    comboTimer: 0,
    enemiesLeft: ${enemyCount},
    recoil: 0
  };

  function updateMissionText() {
    const eliminated = ${enemyCount} - state.enemiesLeft;
    if (state.enemiesLeft <= 0) {
      missionBanner.style.borderLeftColor = '#34d399';
      missionBanner.textContent = 'MISSION COMPLETE: Sector 07 Secured';
    } else if (eliminated === 0) {
      missionBanner.textContent = 'PHASE 1: Breach gate & neutralize perimeter guards (0 / ${enemyCount})';
    } else {
      missionBanner.textContent = 'PHASE 2: Sweep compound & clear remaining hostiles (' + eliminated + ' / ${enemyCount} down)';
    }
  }

  function init3D() {
    scene = new THREE.Scene();
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;

    camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 450);
    camera.position.set(0, 1.75, 32);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    wrap.innerHTML = '';
    wrap.appendChild(renderer.domElement);

    const env = window.GameWorld.buildEnvironment(scene);
    colliders = env.colliders;
    obstacleMeshes = env.obstacleMeshes;

    const rig = window.GameWorld.createPlayerWeapon(camera);
    weaponGroup = rig.weaponGroup;
    muzzleFlash = rig.muzzleFlash;

    // Guards stationed at gate, courtyard, and command HQ
    const spawnPoints = [
      [-6, 11], [7, 9], [-12, -12], [11, -15], [-7, -30], [8, -32],
      [-24, -14], [24, -14], [-14, -42], [14, -42], [-28, 2], [28, 2]
    ];

    enemies = [];
    for (let i = 0; i < ${enemyCount}; i++) {
      const [sx, sz] = spawnPoints[i % spawnPoints.length];
      enemies.push(window.GameWorld.createEnemySoldier(scene, sx, sz, i));
    }

    updateHUD();
    updateMissionText();
    renderer.render(scene, camera);
  }

  function updateHUD() {
    hudHealth.textContent = Math.max(0, Math.round(state.hp));
    hudAmmo.textContent = state.reloading ? "RELOADING..." : (state.ammo + " / " + state.maxAmmo);
    hudEnemies.textContent = state.enemiesLeft;
    hudScore.textContent = state.score;
  }

  function flashDamage() {
    damageVignette.style.opacity = '1';
    setTimeout(() => { damageVignette.style.opacity = '0'; }, 240);
  }

  function flashHitmarker() {
    hitmarker.style.opacity = '1';
    setTimeout(() => { hitmarker.style.opacity = '0'; }, 140);
  }

  function spawnImpactSparks(point, colorHex) {
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      p.position.copy(point);
      scene.add(p);
      sparks.push({
        mesh: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6),
        life: 0.28
      });
    }
  }

  function reloadWeapon() {
    if (state.reloading || state.ammo === state.maxAmmo || state.ended) return;
    state.reloading = true;
    adsActive = false;
    window.GameWorld.playReload();
    updateHUD();
    setTimeout(() => {
      state.ammo = state.maxAmmo;
      state.reloading = false;
      updateHUD();
    }, 900);
  }

  function spawnTracer(startPos, endPos, colorHex) {
    const geom = new THREE.BufferGeometry().setFromPoints([startPos.clone(), endPos.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex });
    const line = new THREE.Line(geom, mat);
    scene.add(line);
    tracers.push({ line, life: 0.11 });
  }

  function alertNearbyEnemies(originPos, radius = 34) {
    enemies.forEach(e => {
      if (!e.alive) return;
      if (e.mesh.position.distanceTo(originPos) <= radius) {
        e.alerted = true;
      }
    });
  }

  function shootWeapon() {
    if (!state.started || state.ended || state.reloading) return;
    if (state.ammo <= 0) {
      reloadWeapon();
      return;
    }

    state.ammo--;
    state.recoil = adsActive ? 0.05 : 0.095;
    muzzleFlash.visible = true;
    setTimeout(() => { if (muzzleFlash) muzzleFlash.visible = false; }, 50);
    window.GameWorld.playShoot();
    alertNearbyEnemies(camera.position, 32);
    updateHUD();

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

    const hitboxes = enemies.filter(e => e.alive).map(e => e.hitbox);
    const allTargets = [...hitboxes, ...obstacleMeshes];
    const hits = raycaster.intersectObjects(allTargets, false);

    const muzzleWorld = new THREE.Vector3();
    muzzleFlash.getWorldPosition(muzzleWorld);

    if (hits.length > 0) {
      const hit = hits[0];
      spawnTracer(muzzleWorld, hit.point, 0xfbbf24);

      if (hit.object.userData && hit.object.userData.enemyIndex !== undefined) {
        const idx = hit.object.userData.enemyIndex;
        const enemy = enemies[idx];
        spawnImpactSparks(hit.point, 0xef4444);
        flashHitmarker();

        if (enemy && enemy.alive) {
          enemy.alerted = true;
          const isHeadshot = hit.point.y > 1.78;
          const dmg = isHeadshot ? 50 : 25; // Takes 2 headshots or 4 body shots (real IGI feel)
          enemy.health -= dmg;
          window.GameWorld.playHit();

          const ratio = Math.max(0, enemy.health / enemy.maxHealth);
          enemy.hpBar.scale.x = Math.max(0.01, ratio);

          if (enemy.health <= 0) {
            enemy.alive = false;
            enemy.mesh.rotation.x = -Math.PI / 2;
            enemy.mesh.position.y = 0.25;
            enemy.hpBar.visible = false;
            window.GameWorld.playExplosion();

            state.enemiesLeft--;
            state.score += isHeadshot ? 250 : 150;
            updateHUD();
            updateMissionText();

            if (state.enemiesLeft <= 0) {
              if (state.wave < state.maxWaves) {
                state.wave++;
                missionBanner.style.borderLeftColor = '#38bdf8';
                missionBanner.textContent = 'WAVE ' + state.wave + ' INCOMING! Reinforcements deployed...';
                setTimeout(() => spawnWave(state.wave), 1800);
              } else {
                triggerVictory();
              }
            }
          }
        }
      } else {
        spawnImpactSparks(hit.point, 0xfde047);
      }
    } else {
      const farPoint = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(90));
      spawnTracer(muzzleWorld, farPoint, 0xfef08a);
    }
  }

  function hasLineOfSight(enemyPos) {
    const origin = new THREE.Vector3(enemyPos.x, 1.55, enemyPos.z);
    const target = new THREE.Vector3(camera.position.x, camera.position.y - 0.15, camera.position.z);
    const dir = target.clone().sub(origin);
    const dist = dir.length();
    dir.normalize();

    const losRay = new THREE.Raycaster(origin, dir, 0.5, dist);
    const wallHits = losRay.intersectObjects(obstacleMeshes, false);
    return wallHits.length === 0;
  }

  function drawTacticalRadar() {
    const size = 132;
    const half = size / 2;
    const scale = 1.35;

    radarCtx.clearRect(0, 0, size, size);

    radarCtx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
    radarCtx.lineWidth = 1;
    [22, 44, 62].forEach(r => {
      radarCtx.beginPath();
      radarCtx.arc(half, half, r, 0, Math.PI * 2);
      radarCtx.stroke();
    });

    radarCtx.fillStyle = 'rgba(52, 211, 153, 0.14)';
    radarCtx.beginPath();
    radarCtx.moveTo(half, half);
    radarCtx.arc(half, half, 62, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    radarCtx.closePath();
    radarCtx.fill();

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    enemies.forEach(e => {
      if (!e.alive) return;
      const dx = e.mesh.position.x - camera.position.x;
      const dz = e.mesh.position.z - camera.position.z;

      const rx = (dx * cosY - dz * sinY) * scale;
      const rz = (dx * sinY + dz * cosY) * scale;

      const dist = Math.hypot(rx, rz);
      const clampedDist = Math.min(58, dist);
      const angle = Math.atan2(rz, rx);

      const bx = half + Math.cos(angle) * clampedDist;
      const by = half + Math.sin(angle) * clampedDist;

      radarCtx.fillStyle = e.alerted ? '#ef4444' : '#f59e0b';
      radarCtx.beginPath();
      radarCtx.arc(bx, by, 4, 0, Math.PI * 2);
      radarCtx.fill();
    });

    radarCtx.fillStyle = '#34d399';
    radarCtx.beginPath();
    radarCtx.arc(half, half, 4, 0, Math.PI * 2);
    radarCtx.fill();
  }

  function triggerVictory() {
    state.ended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    window.GameWorld.playWin();
    winOverlay.classList.remove('hidden');
  }

  function triggerGameOver() {
    state.ended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    window.GameWorld.playExplosion();
    gameOverOverlay.classList.remove('hidden');
  }

  function canMoveTo(nx, nz) {
    if (nx < -67 || nx > 67 || nz < -68 || nz > 68) return false;
    for (const c of colliders) {
      if (nx > c.minX && nx < c.maxX && nz > c.minZ && nz < c.maxZ) return false;
    }
    return true;
  }

  document.getElementById('btn-start').addEventListener('click', () => {
    window.GameWorld.initAudio();
    startOverlay.classList.add('hidden');
    state.started = true;
    try { renderer.domElement.requestPointerLock(); } catch (e) {}
  });

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyR') reloadWeapon();
    if (e.code === 'KeyF') shootWeapon();
    if (e.code === 'KeyE') adsActive = !adsActive;
    if (e.code === 'Space' && isGrounded && state.started) {
      velocityY = 7.4;
      isGrounded = false;
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  window.addEventListener('mousedown', (e) => {
    if (!state.started || state.ended) return;
    if (e.target.closest('button')) return;
    if (e.button === 2) {
      adsActive = !adsActive;
      return;
    }
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (document.pointerLockElement !== renderer.domElement) {
      try { renderer.domElement.requestPointerLock(); } catch (err) {}
    }
    if (e.button === 0) shootWeapon();
  });

  window.addEventListener('mouseup', () => { isDragging = false; });

  window.addEventListener('mousemove', (e) => {
    if (!state.started || state.ended) return;
    const sens = adsActive ? 0.0013 : 0.0024;
    if (document.pointerLockElement === renderer.domElement) {
      yaw -= e.movementX * sens;
      pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * sens));
    } else if (isDragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      yaw -= dx * (sens * 2.1);
      pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * (sens * 2.1)));
    }
  });

  const btnFire = document.getElementById('touch-fire');
  const btnFwd = document.getElementById('touch-forward');
  const btnRel = document.getElementById('btn-reload-weapon');
  if (btnFire) btnFire.addEventListener('pointerdown', (e) => { e.stopPropagation(); shootWeapon(); });
  if (btnRel) btnRel.addEventListener('pointerdown', (e) => { e.stopPropagation(); reloadWeapon(); });
  if (btnFwd) {
    btnFwd.addEventListener('pointerdown', (e) => { e.stopPropagation(); joyVecZ = 1; });
    btnFwd.addEventListener('pointerup', () => { joyVecZ = 0; });
    btnFwd.addEventListener('pointerleave', () => { joyVecZ = 0; });
  }

  window.addEventListener('resize', () => {
    if (!renderer || !camera) return;
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  let prevTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    if (state.started && !state.ended) {
      if (keys['ArrowLeft']) yaw += 1.8 * dt;
      if (keys['ArrowRight']) yaw -= 1.8 * dt;
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      const targetAds = adsActive ? 1 : 0;
      adsLerp += (targetAds - adsLerp) * Math.min(1, dt * 14);
      const targetFov = 72 - adsLerp * 30;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      if (crosshair) crosshair.style.transform = 'translate(-50%, -50%) scale(' + (1 - adsLerp * 0.35) + ')';

      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const moveDir = new THREE.Vector3();

      if (keys['KeyW'] || keys['ArrowUp'] || joyVecZ > 0) moveDir.add(forward);
      if (keys['KeyS'] || keys['ArrowDown']) moveDir.sub(forward);
      if (keys['KeyD']) moveDir.add(right);
      if (keys['KeyA']) moveDir.sub(right);

      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        const speed = (keys['ShiftLeft'] && !adsActive ? ${playerSpeed * 1.4} : ${playerSpeed}) * dt;
        const nx = camera.position.x + moveDir.x * speed;
        const nz = camera.position.z + moveDir.z * speed;
        if (canMoveTo(nx, camera.position.z)) camera.position.x = nx;
        if (canMoveTo(camera.position.x, nz)) camera.position.z = nz;
      }

      velocityY -= 20 * dt;
      camera.position.y += velocityY * dt;
      if (camera.position.y <= 1.75) {
        camera.position.y = 1.75;
        velocityY = 0;
        isGrounded = true;
      }

      state.recoil = Math.max(0, state.recoil - dt * 0.65);
      const bob = moveDir.lengthSq() > 0 ? Math.sin(now * 0.012) * (0.011 * (1 - adsLerp * 0.7)) : 0;
      const wx = 0.26 * (1 - adsLerp);
      const wy = -0.24 + adsLerp * 0.092 + bob;
      const wz = -0.50 + adsLerp * 0.14 + state.recoil;
      weaponGroup.position.set(wx, wy, wz);
      weaponGroup.rotation.x = state.recoil * 1.5;

      // IGI-Style Patrol + Proximity/Alert Combat AI
      enemies.forEach((enemy) => {
        if (!enemy.alive) return;
        const dist = enemy.mesh.position.distanceTo(camera.position);
        const seesPlayer = dist < 34 && hasLineOfSight(enemy.mesh.position);

        if (seesPlayer) {
          enemy.alerted = true;
        }

        if (!enemy.alerted) {
          // Calm Sentry Patrol when player hasn't approached or fired nearby
          enemy.patrolPhase += dt * 1.2;
          const nextX = enemy.patrolOriginX + Math.sin(enemy.patrolPhase) * 4.5;
          if (canMoveTo(nextX, enemy.mesh.position.z)) {
            enemy.mesh.position.x = nextX;
          }
          enemy.leftLeg.rotation.x = Math.sin(enemy.patrolPhase * 2.8) * 0.35;
          enemy.rightLeg.rotation.x = -Math.sin(enemy.patrolPhase * 2.8) * 0.35;
          enemy.mesh.rotation.y = Math.sin(enemy.patrolPhase) > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          // Engaged / Alert Mode: Face player & advance when within range
          enemy.mesh.lookAt(camera.position.x, 0, camera.position.z);

          if (dist > 14 && dist < 44) {
            const toPlayer = new THREE.Vector3(camera.position.x - enemy.mesh.position.x, 0, camera.position.z - enemy.mesh.position.z).normalize();
            const ex = enemy.mesh.position.x + toPlayer.x * 3.4 * dt;
            const ez = enemy.mesh.position.z + toPlayer.z * 3.4 * dt;
            if (canMoveTo(ex, enemy.mesh.position.z)) enemy.mesh.position.x = ex;
            if (canMoveTo(enemy.mesh.position.x, ez)) enemy.mesh.position.z = ez;
            enemy.leftLeg.rotation.x = Math.sin(now * 0.01) * 0.5;
            enemy.rightLeg.rotation.x = -Math.sin(now * 0.01) * 0.5;
          }

          if (dist < 42 && seesPlayer) {
            enemy.fireCooldown -= dt;
            if (enemy.fireCooldown <= 0) {
              enemy.fireCooldown = 1.65 + Math.random() * 1.0;
              enemy.enemyFlash.visible = true;
              setTimeout(() => { if (enemy.enemyFlash) enemy.enemyFlash.visible = false; }, 75);
              window.GameWorld.playEnemyShoot();

              const eGunPos = enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.35, 0));
              const targetPos = camera.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.3, -0.25, (Math.random() - 0.5) * 1.3));
              spawnTracer(eGunPos, targetPos, 0xef4444);

              if (Math.random() < 0.42) {
                state.hp -= ${enemyDamage};
                window.GameWorld.playPlayerHurt();
                flashDamage();
                updateHUD();
                if (state.hp <= 0) triggerGameOver();
              }
            }
          }
        }
      });

      drawTacticalRadar();
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) {
        scene.remove(tracers[i].line);
        tracers.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      sparks[i].life -= dt;
      sparks[i].vel.y -= 14 * dt;
      sparks[i].mesh.position.addScaledVector(sparks[i].vel, dt);
      if (sparks[i].life <= 0) {
        scene.remove(sparks[i].mesh);
        sparks.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
  }
    function spawnWave(waveNum) {
    const count = waveNum === 1 ? ${enemyCount} : waveNum === 2 ? ${enemyCount + 2} : ${enemyCount + 3};
    enemies.forEach(e => scene.remove(e.mesh));
    enemies = [];
    state.enemiesLeft = count;

    for (let i = 0; i < count; i++) {
      const [sx, sz] = spawnPoints[i % spawnPoints.length];
      const e = window.GameWorld.createEnemySoldier(scene, sx, sz, i);
      const isBoss = (waveNum === state.maxWaves && i === 0);
      const isRusher = (!isBoss && waveNum >= 2 && i % 3 === 0);

      if (isBoss) {
        e.mesh.scale.set(1.35, 1.35, 1.35);
        e.health = 320;
        e.maxHealth = 320;
        e.speed = 4.2;
        e.damage = ${enemyDamage * 2};
        e.isBoss = true;
      } else if (isRusher) {
        e.health = 85;
        e.maxHealth = 85;
        e.speed = 5.6;
        e.damage = ${enemyDamage};
        e.isRusher = true;
      } else {
        e.speed = 3.2;
        e.damage = ${enemyDamage};
      }
      e.alerted = waveNum >= 2;
      enemies.push(e);
    }

    missionBanner.style.borderLeftColor = waveNum === state.maxWaves ? '#ef4444' : '#fbbf24';
    missionBanner.textContent = waveNum === state.maxWaves
      ? 'FINAL WAVE ' + waveNum + ': Eliminate the Heavy Commander & Squad!'
      : 'WAVE ' + waveNum + ' / ' + state.maxWaves + ': Neutralize all hostiles (' + count + ')';
    updateHUD();
  }

  init3D();
  requestAnimationFrame(animate);
})();`;
}

function generateApkConfigFiles(appName = "ArcadeForge Game", packageId = "com.arcadeforge.game", orientation = "landscape", version = "1.0.0") {
    const packageJson = JSON.stringify({
        name: packageId.replace(/\./g, "-"),
        version: version,
        description: `${appName} — Built with ArcadeForge AI`,
        scripts: {
            "cap:init": "npx cap add android",
            "cap:sync": "npx cap sync android",
            "apk:debug": "npx cap sync android && cd android && ./gradlew assembleDebug"
        },
        dependencies: {
            "@capacitor/android": "^6.0.0",
            "@capacitor/core": "^6.0.0"
        },
        devDependencies: {
            "@capacitor/cli": "^6.0.0"
        }
    }, null, 2);

    const capacitorConfig = JSON.stringify({
        appId: packageId,
        appName: appName,
        webDir: "www",
        bundledWebRuntime: false,
        server: {
            androidScheme: "https"
        },
        android: {
            allowMixedContent: true,
            backgroundColor: "#000000"
        }
    }, null, 2);

    const githubWorkflow = `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Accept Android SDK Licenses
        run: |
          yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --licenses > /dev/null 2>&1 || true

      - name: Install Capacitor & Generate Android Project
        run: |
          npm install
          npx cap add android
          npx cap sync android

      - name: Configure Fullscreen & Orientation
        run: |
          sed -i 's/android:name=".MainActivity"/android:name=".MainActivity" android:screenOrientation="${orientation}"/' android/app/src/main/AndroidManifest.xml

      - name: Build Debug APK
        run: |
          cd android
          chmod +x gradlew
          ./gradlew assembleDebug

      - name: Upload Downloadable APK
        uses: actions/upload-artifact@v4
        with:
          name: ${appName.replace(/\s+/g, '_')}_APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
`;

    const readmeGuide = `# ${appName} — Android APK Build Guide

## Zero-Setup Cloud APK Build (No Android Studio Needed)
1. Create a new repository on GitHub and upload all files from this ZIP.
2. Open the **Actions** tab in your GitHub repository.
3. Click **Build Android APK** -> **Run workflow**.
4. Download your compiled **app-debug.apk** from Artifacts and install on Android.
`;

    return {
        "package.json": packageJson,
        "capacitor.config.json": capacitorConfig,
        ".github/workflows/build-apk.yml": githubWorkflow,
        "BUILD_APK_GUIDE.md": readmeGuide
    };
}

async function runAutonomousAgent() {
    const prompt = document.getElementById('prompt-input').value.trim();
    if (!prompt) {
        alert("Please enter a game mission or click one of the presets!");
        return;
    }

    const { proxyUrl, geminiKey } = getConfig();
    if (!proxyUrl && !geminiKey) {
        openSettings();
        return;
    }

    const engineMode = document.getElementById('engine-mode').value;
    const style = document.getElementById('genre-preset').value;
    const btn = document.getElementById('generate-btn');
    const pipeline = document.getElementById('agent-pipeline');
    const statusMsg = document.getElementById('agent-status-msg');

    btn.disabled = true;
    btn.classList.add('opacity-70');
    pipeline.classList.remove('hidden');
    [1, 2, 3, 4].forEach(n => setStepState(n, 'idle'));

    let currentStep = 1;
    try {
        setStepState(1, 'running');
        statusMsg.textContent = "Architect Agent is designing military base layout, mission stages & enemy squad...";

        const archSystem = "You are a Senior Game Architect. Output ONLY valid JSON designing mission parameters for a 3D/2D game.";
        const archPrompt = `Design mission parameters for: "${prompt}"
Engine: ${engineMode}, Visual Style: ${style}.
Return ONLY JSON:
{
  "gameTitle": "OPERATION SHADOW GATE",
  "weaponType": "M4A1 Tactical Carbine",
  "enemyCount": 6,
  "playerSpeed": 11.5,
  "enemyDamage": 6,
  "skyColor": "#6b9ed4",
  "fogColor": "#87b0d6",
  "groundColor": "#46593b",
  "buildingColor": "#7a8075",
  "uniformColor": "#354726"
}`;
        const blueprintRaw = await callAI(archSystem, archPrompt, true);
        const spec = JSON.parse(cleanCodeBlock(blueprintRaw));
        document.getElementById('apk-app-name').value = spec.gameTitle || "ArcadeForge 3D";
        document.getElementById('apk-package-id').value = "com.arcadeforge." + (spec.gameTitle || "game").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
        setStepState(1, 'done');

        currentStep = 2;
        setStepState(2, 'running');
        statusMsg.textContent = "Building IGI compound, watchtowers, fuel tanks, M4 rig & camo guards...";

        const is3D = engineMode === "threejs-3d";
        let worldModelsCode = "";
        let gameCoreCode = "";

        if (is3D) {
            worldModelsCode = buildVerified3DWorldCode(spec);
            setStepState(2, 'done');

            currentStep = 3;
            setStepState(3, 'running');
            statusMsg.textContent = "Activating mission objective tracker, sentry alert AI, radar & scope zoom...";
            gameCoreCode = buildVerified3DCoreCode(spec);
            setStepState(3, 'done');
        } else {
            const modelsSystem = "You are an HTML5 Canvas 2D Game Specialist. Write ONLY clean vanilla JS for 'world_models.js' defining 'window.GameWorld' with 'initAudio()', 'drawBackground(ctx, w, h)', 'drawPlayer(ctx, p)', and 'drawEnemy(ctx, e)'.";
            worldModelsCode = cleanCodeBlock(await callAI(modelsSystem, `Spec: ${JSON.stringify(spec)}, Goal: ${prompt}`, false));
            setStepState(2, 'done');

            currentStep = 3;
            setStepState(3, 'running');
            statusMsg.textContent = "Coding 2D combat loop, HUD & Victory overlay...";
            const coreSystem = "Write ONLY clean vanilla JS for 'game_core.js' using '#game-canvas', '#start-overlay', '#win-overlay', '#gameover-overlay', '#btn-start', '#hud-health', '#hud-ammo', '#hud-enemies', '#hud-score'.";
            gameCoreCode = cleanCodeBlock(await callAI(coreSystem, `Spec: ${JSON.stringify(spec)}, World: ${worldModelsCode.slice(0, 4000)}`, false));
            setStepState(3, 'done');
        }

        currentStep = 4;
        setStepState(4, 'running');
        statusMsg.textContent = "Packaging mission files, HUD & Android APK project...";

        const indexHtmlCode = buildShellHTML(spec.gameTitle || "OPERATION SHADOW GATE", is3D);
        const apkFiles = generateApkConfigFiles(
            document.getElementById('apk-app-name').value,
            document.getElementById('apk-package-id').value,
            document.getElementById('apk-orientation').value,
            document.getElementById('apk-version').value
        );

        projectFiles = {
            "index.html": indexHtmlCode,
            "world_models.js": worldModelsCode,
            "game_core.js": gameCoreCode,
            ...apkFiles
        };

        compiledPreviewHTML = indexHtmlCode
            .replace('<script src="world_models.js"></script>', () => `<script>\n${worldModelsCode}\n</script>`)
            .replace('<script src="game_core.js"></script>', () => `<script>\n${gameCoreCode}\n</script>`);

        renderPreview(compiledPreviewHTML);
        selectFile("index.html");
        setStepState(4, 'done');
        statusMsg.innerHTML = '<span class="text-emerald-400 font-semibold"><i class="fa-solid fa-check-double mr-1"></i>IGI-Style Mission Ready! Advance into the base & engage guards.</span>';
        document.getElementById('gen-btn-text').textContent = "Regenerate Game";

    } catch (err) {
        setStepState(currentStep, 'error');
        statusMsg.innerHTML = `<span class="text-rose-400"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Error: ${err.message}</span>`;
    } finally {
        btn.disabled = false;
        btn.classList.remove('opacity-70');
    }
}

function buildShellHTML(title, is3D) {
    const threeTag = is3D ? `<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>` : "";
    const stageMarkup = is3D
        ? `<div id="game-canvas-wrap" class="w-full h-full"></div>`
        : `<canvas id="game-canvas" class="w-full h-full block"></canvas>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #050811; font-family: system-ui, -apple-system, sans-serif; color: #fff; }
    #hud { position: fixed; top: 14px; left: 14px; right: 14px; display: flex; justify-content: space-between; pointer-events: none; z-index: 10; }
    .hud-box { background: rgba(10, 15, 28, 0.85); border: 1px solid rgba(148, 163, 184, 0.28); padding: 8px 14px; border-radius: 10px; font-size: 13px; font-weight: 700; backdrop-filter: blur(6px); }
    .hp { color: #34d399; } .ammo { color: #fbbf24; } .enemy { color: #f87171; } .score { color: #a78bfa; }
    #crosshair { position: fixed; top: 50%; left: 50%; width: 22px; height: 22px; transform: translate(-50%, -50%); pointer-events: none; z-index: 9; transition: transform 0.1s; }
    #crosshair::before, #crosshair::after { content: ""; position: absolute; background: rgba(52, 211, 153, 0.95); }
    #crosshair::before { top: 10px; left: 0; width: 22px; height: 2px; }
    #crosshair::after { left: 10px; top: 0; width: 2px; height: 22px; }
    .overlay { position: fixed; inset: 0; background: rgba(5, 8, 17, 0.85); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; z-index: 20; backdrop-filter: blur(6px); }
    .hidden { display: none !important; }
    .btn { margin-top: 18px; background: linear-gradient(135deg, #7c3aed, #db2777); border: none; color: #fff; font-weight: 800; font-size: 15px; padding: 12px 28px; border-radius: 12px; cursor: pointer; box-shadow: 0 10px 25px rgba(124, 58, 237, 0.4); }
    .mobile-controls { position: fixed; bottom: 18px; left: 18px; right: 18px; display: flex; justify-content: space-between; z-index: 12; pointer-events: none; }
    .m-btn { pointer-events: auto; width: 58px; height: 58px; border-radius: 50%; background: rgba(15, 23, 42, 0.78); border: 2px solid rgba(168, 85, 247, 0.55); color: #fff; font-weight: 800; font-size: 12px; display: flex; align-items: center; justify-content: center; }
  </style>
  ${threeTag}
</head>
<body>
  ${stageMarkup}
  <div id="crosshair"></div>
  <div id="hud">
    <div class="hud-box">HP: <span id="hud-health" class="hp">100</span>% &nbsp;|&nbsp; AMMO: <span id="hud-ammo" class="ammo">30 / 30</span></div>
    <div class="hud-box">ENEMIES LEFT: <span id="hud-enemies" class="enemy">6</span> &nbsp;|&nbsp; SCORE: <span id="hud-score" class="score">0</span></div>
  </div>
  <div class="mobile-controls">
    <button id="touch-forward" class="m-btn">MOVE</button>
    <div style="display:flex; gap:10px;">
      <button id="btn-reload-weapon" class="m-btn">RELOAD</button>
      <button id="touch-fire" class="m-btn" style="background:rgba(220,38,38,0.85); border-color:#f87171;">FIRE</button>
    </div>
  </div>
  <div id="start-overlay" class="overlay">
    <span style="color:#a78bfa; font-size:12px; letter-spacing:2px; font-weight:700;">TACTICAL OPERATION</span>
    <h1 style="font-size:32px; margin:8px 0;">${title}</h1>
    <p style="color:#cbd5e1; max-width:480px; font-size:13px; line-height:1.6;">Breach the military compound, avoid unwanted alerts until ready, and eliminate all hostiles.<br/><strong>Controls:</strong> WASD to Move • Space to Jump • Right-Click / E for Scope Zoom • Left Click / F to Shoot • R to Reload</p>
    <button id="btn-start" class="btn">DEPLOY & START MISSION</button>
  </div>
  <div id="win-overlay" class="overlay hidden">
    <span style="color:#34d399; font-size:13px; letter-spacing:2px; font-weight:800;">OBJECTIVE COMPLETE</span>
    <h1 style="font-size:36px; color:#34d399; margin:8px 0;">MISSION ACCOMPLISHED!</h1>
    <p style="color:#cbd5e1; font-size:15px;">All enemy hostiles neutralized. Area secured.</p>
    <button id="btn-restart-win" class="btn" onclick="location.reload()">PLAY MISSION AGAIN</button>
  </div>
  <div id="gameover-overlay" class="overlay hidden">
    <span style="color:#f87171; font-size:13px; letter-spacing:2px; font-weight:800;">KIA — OPERATIVE DOWN</span>
    <h1 style="font-size:36px; color:#f87171; margin:8px 0;">MISSION FAILED</h1>
    <p style="color:#cbd5e1; font-size:14px;">You were overwhelmed by enemy fire.</p>
    <button id="btn-restart-loss" class="btn" onclick="location.reload()">RETRY MISSION</button>
  </div>
  <script src="world_models.js"></script>
  <script src="game_core.js"></script>
</body>
</html>`;
}

function renderPreview(html) {
    document.getElementById('empty-state').classList.add('hidden');
    const frame = document.getElementById('game-frame');
    frame.classList.remove('hidden');
    frame.srcdoc = html;
    frame.onload = () => frame.contentWindow?.focus();

    ['download-btn', 'apk-btn', 'fullscreen-btn', 'restart-btn'].forEach(id => {
        document.getElementById(id).disabled = false;
    });
}

function restartGame() {
    if (!compiledPreviewHTML) return;
    const frame = document.getElementById('game-frame');
    frame.srcdoc = compiledPreviewHTML;
    frame.onload = () => frame.contentWindow?.focus();
}

function openFullscreen() {
    if (!compiledPreviewHTML) return;
    const blob = new Blob([compiledPreviewHTML], { type: 'text/html' });
    window.open(URL.createObjectURL(blob), '_blank');
}

async function downloadProjectZip() {
    if (!projectFiles["index.html"]) return;
    const zip = new JSZip();
    Object.entries(projectFiles).forEach(([path, content]) => {
        zip.file(path, content);
    });
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ArcadeForge-MultiFile-Game.zip';
    a.click();
    URL.revokeObjectURL(url);
}

async function downloadApkBundle() {
    if (!projectFiles["index.html"]) return;
    const appName = document.getElementById('apk-app-name').value.trim() || "ArcadeForge Game";
    const packageId = document.getElementById('apk-package-id').value.trim() || "com.arcadeforge.game";
    const orientation = document.getElementById('apk-orientation').value;
    const version = document.getElementById('apk-version').value.trim() || "1.0.0";

    const apkConfigs = generateApkConfigFiles(appName, packageId, orientation, version);
    const zip = new JSZip();

    zip.file("www/index.html", projectFiles["index.html"]);
    zip.file("www/world_models.js", projectFiles["world_models.js"]);
    zip.file("www/game_core.js", projectFiles["game_core.js"]);

    Object.entries(apkConfigs).forEach(([path, content]) => {
        zip.file(path, content);
    });

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${appName.replace(/\s+/g, '-')}-Android-APK-Project.zip`;
    a.click();
    URL.revokeObjectURL(url);
    closeApkModal();
}