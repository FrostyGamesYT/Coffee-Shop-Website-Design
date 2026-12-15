(function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");

  const COLS = 9;
  const ROWS = 5;
  const CELL_W = 100;
  const CELL_H = 110;
  const GRID_X = 70;
  const GRID_Y = 130;

  const PLANT_TYPES = {
    sproutshot: { name: "Sproutshot", cost: 100, hp: 130, recharge: 6, action: "shoot", rate: 1.4, dmg: 22, hue: "#7cc95c", dark: "#4e9334" },
    sunbud: { name: "Sunbud", cost: 50, hp: 100, recharge: 6, action: "produce", period: 9, hue: "#f5c33b", dark: "#c98f16" },
    thornwall: { name: "Thornwall", cost: 50, hp: 440, recharge: 14, hue: "#9a7b4f", dark: "#6b5233" },
    frostfern: { name: "Frostfern", cost: 175, hp: 110, recharge: 10, action: "shoot", rate: 1.5, dmg: 18, slow: true, hue: "#6fc3e8", dark: "#3a7fae" },
    boombloom: { name: "Boombloom", cost: 150, hp: 220, recharge: 22, action: "bomb", fuse: 1.1, hue: "#e8654f", dark: "#a33423" }
  };

  const MONSTER_TYPES = {
    shambler: { hp: 110, speed: 21, dps: 32, size: 30, color: "#8aa15f", name: "Shambler" },
    sprinter: { hp: 85, speed: 46, dps: 26, size: 26, color: "#c4785a", name: "Sprinter" },
    brute: { hp: 340, speed: 14, dps: 70, size: 38, color: "#6b7d4a", name: "Brute" },
    boss: { hp: 1500, speed: 11, dps: 130, size: 50, color: "#55418a", name: "The Gnarler" }
  };

  const WAVES = [
    [["shambler", 0], ["shambler", 9]],
    [["shambler", 0], ["shambler", 7], ["shambler", 14], ["sprinter", 18]],
    [["shambler", 0], ["sprinter", 4], ["shambler", 8], ["sprinter", 13], ["shambler", 16]],
    [["shambler", 0], ["shambler", 6], ["brute", 10], ["sprinter", 15], ["shambler", 19], ["sprinter", 22]],
    [["brute", 0], ["shambler", 3], ["sprinter", 6], ["shambler", 9], ["brute", 13], ["sprinter", 17], ["shambler", 20]],
    [["sprinter", 0], ["sprinter", 3], ["shambler", 5], ["brute", 8], ["shambler", 11], ["brute", 14], ["sprinter", 17], ["shambler", 20], ["brute", 23]],
    [["shambler", 0], ["sprinter", 2], ["brute", 5], ["shambler", 8], ["sprinter", 10], ["brute", 13], ["shambler", 15], ["sprinter", 18], ["brute", 21], ["shambler", 24], ["sprinter", 27]],
    [["brute", 0], ["shambler", 3], ["boss", 6], ["sprinter", 10], ["brute", 13], ["shambler", 16], ["sprinter", 19], ["brute", 22], ["shambler", 25], ["sprinter", 28], ["shambler", 30]]
  ];

  const CARD_ORDER = ["sunbud", "sproutshot", "thornwall", "frostfern", "boombloom"];

  const state = {
    mode: "start",
    sun: 50,
    grid: [],
    monsters: [],
    projectiles: [],
    suns: [],
    particles: [],
    rakes: [],
    cooldowns: {},
    selected: null,
    shovel: false,
    waveIndex: -1,
    waveClock: 0,
    spawnQueue: [],
    skySunTimer: 6,
    time: 0,
    muted: false,
    hoverCell: null
  };

  const hud = {
    sunCount: document.getElementById("sunCount"),
    seedBar: document.getElementById("seedBar"),
    shovelBtn: document.getElementById("shovelBtn"),
    muteBtn: document.getElementById("muteBtn"),
    waveLabel: document.getElementById("waveLabel"),
    waveFill: document.getElementById("waveFill"),
    startOverlay: document.getElementById("startOverlay"),
    endOverlay: document.getElementById("endOverlay"),
    pauseOverlay: document.getElementById("pauseOverlay"),
    endTitle: document.getElementById("endTitle"),
    endText: document.getElementById("endText")
  };

  const cardEls = {};

  let audioCtx = null;

  function beep(freq, duration, type, volume, slide) {
    if (state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), audioCtx.currentTime + duration);
      gain.gain.value = volume || 0.08;
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (err) {
      audioCtx = null;
    }
  }

  function sfx(name) {
    if (name === "plant") beep(190, 0.12, "square", 0.07);
    else if (name === "shoot") beep(620, 0.06, "triangle", 0.04);
    else if (name === "hit") beep(160, 0.08, "sawtooth", 0.05);
    else if (name === "sun") beep(880, 0.14, "sine", 0.09, 1320);
    else if (name === "boom") beep(90, 0.5, "sawtooth", 0.16, 30);
    else if (name === "lose") beep(220, 0.7, "sawtooth", 0.12, 60);
    else if (name === "win") { beep(523, 0.18, "sine", 0.1); setTimeout(() => beep(659, 0.18, "sine", 0.1), 160); setTimeout(() => beep(784, 0.3, "sine", 0.1), 320); }
    else if (name === "chomp") beep(110, 0.1, "square", 0.05);
  }

  function resetGame() {
    state.sun = 50;
    state.grid = [];
    for (let r = 0; r < ROWS; r++) {
      state.grid.push(new Array(COLS).fill(null));
    }
    state.monsters = [];
    state.projectiles = [];
    state.suns = [];
    state.particles = [];
    state.rakes = new Array(ROWS).fill(true);
    state.cooldowns = {};
    CARD_ORDER.forEach((key) => { state.cooldowns[key] = 0; });
    state.selected = null;
    state.shovel = false;
    state.waveIndex = -1;
    state.waveClock = 0;
    state.spawnQueue = [];
    state.skySunTimer = 6;
    state.time = 0;
    hud.shovelBtn.classList.remove("active");
    updateHud();
  }

  function startGame() {
    resetGame();
    state.mode = "playing";
    hud.startOverlay.classList.add("hidden");
    hud.endOverlay.classList.add("hidden");
    hud.pauseOverlay.classList.add("hidden");
    if (!audioCtx) sfx("sun");
  }

  function gameOver() {
    state.mode = "over";
    sfx("lose");
    hud.endTitle.textContent = "The Garden Fell";
    hud.endText.textContent = "A monster chewed through everything. You held " + Math.max(0, state.waveIndex) + " of " + WAVES.length + " waves.";
    hud.endOverlay.classList.remove("hidden");
  }

  function winGame() {
    state.mode = "won";
    sfx("win");
    hud.endTitle.textContent = "Garden Defended";
    hud.endText.textContent = "Every monster was turned into mulch. The lawn is safe.";
    hud.endOverlay.classList.remove("hidden");
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      hud.pauseOverlay.classList.remove("hidden");
    } else if (state.mode === "paused") {
      state.mode = "playing";
      hud.pauseOverlay.classList.add("hidden");
    }
  }

  function buildSeedBar() {
    hud.seedBar.innerHTML = "";
    CARD_ORDER.forEach((key) => {
      const def = PLANT_TYPES[key];
      const card = document.createElement("button");
      card.type = "button";
      card.className = "seed-card";
      card.dataset.plant = key;
      card.innerHTML =
        '<span class="seed-swatch" style="background:' + def.hue + '"></span>' +
        '<span class="seed-name">' + def.name + "</span>" +
        '<span class="seed-cost"><span class="sun-icon small"></span>' + def.cost + "</span>" +
        '<span class="cooldown"></span>';
      card.addEventListener("click", () => selectCard(key));
      hud.seedBar.appendChild(card);
      cardEls[key] = card;
    });
  }

  function selectCard(key) {
    if (state.mode !== "playing") return;
    if (state.selected === key) {
      state.selected = null;
      state.shovel = false;
    } else {
      state.selected = key;
      state.shovel = false;
    }
    hud.shovelBtn.classList.remove("active");
    updateHud();
  }

  function updateHud() {
    hud.sunCount.textContent = Math.floor(state.sun);
    CARD_ORDER.forEach((key) => {
      const def = PLANT_TYPES[key];
      const card = cardEls[key];
      if (!card) return;
      const cd = state.cooldowns[key] || 0;
      const ready = cd <= 0 && state.sun >= def.cost;
      card.classList.toggle("ready", ready && state.selected === key);
      card.classList.toggle("locked", !ready);
      card.querySelector(".cooldown").style.height = Math.max(0, Math.min(1, cd / def.recharge)) * 100 + "%";
    });
  }

  function spawnSun(x, y, fromSky) {
    const targetY = y !== undefined ? y : GRID_Y + 40 + Math.random() * (ROWS * CELL_H - 80);
    state.suns.push({
      x: x !== undefined ? x : GRID_X + 40 + Math.random() * (COLS * CELL_W - 80),
      y: fromSky ? -30 : y,
      targetY: targetY,
      vy: 70,
      life: 9,
      value: 25,
      fromSky: !!fromSky,
      wobble: Math.random() * Math.PI * 2
    });
  }

  function spawnMonster(typeKey) {
    const def = MONSTER_TYPES[typeKey];
    const row = Math.floor(Math.random() * ROWS);
    state.monsters.push({
      type: typeKey,
      def: def,
      row: row,
      x: canvas.width + 40,
      y: GRID_Y + row * CELL_H + CELL_H / 2,
      hp: def.hp,
      maxHp: def.hp,
      slowT: 0,
      eating: false,
      phase: Math.random() * Math.PI * 2
    });
  }

  function startWave(index) {
    state.waveIndex = index;
    state.waveClock = 0;
    state.spawnQueue = WAVES[index].slice();
    sfx(index === WAVES.length - 1 ? "boom" : "hit");
  }

  function addParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = (0.4 + Math.random() * 0.6) * (speed || 120);
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 40,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 3 + Math.random() * 4,
        color: color
      });
    }
  }

  function plantAt(row, col, key) {
    const def = PLANT_TYPES[key];
    state.sun -= def.cost;
    state.cooldowns[key] = def.recharge;
    const plant = {
      key: key,
      def: def,
      row: row,
      col: col,
      hp: def.hp,
      maxHp: def.hp,
      timer: key === "sunbud" ? def.period * 0.55 : def.rate || 0,
      fuse: def.action === "bomb" ? def.fuse : 0
    };
    state.grid[row][col] = plant;
    addParticles(GRID_X + col * CELL_W + CELL_W / 2, GRID_Y + row * CELL_H + CELL_H / 2, def.hue, 8, 90);
    sfx("plant");
    state.selected = null;
  }

  function explode(plant) {
    const cx = GRID_X + plant.col * CELL_W + CELL_W / 2;
    const cy = GRID_Y + plant.row * CELL_H + CELL_H / 2;
    state.grid[plant.row][plant.col] = null;
    addParticles(cx, cy, "#e8654f", 26, 260);
    addParticles(cx, cy, "#f5c33b", 18, 200);
    state.monsters.forEach((m) => {
      const mx = m.x;
      const my = m.y;
      if (Math.hypot(mx - cx, my - cy) < 170) {
        m.hp -= 1200;
        m.slowT = 0;
      }
    });
    sfx("boom");
  }

  function updateWave(dt) {
    if (state.waveIndex < 0) {
      state.waveClock += dt;
      if (state.waveClock > 4) startWave(0);
      return;
    }
    state.waveClock += dt;
    while (state.spawnQueue.length && state.spawnQueue[0][1] <= state.waveClock) {
      spawnMonster(state.spawnQueue.shift()[0]);
    }
    const lastTime = WAVES[state.waveIndex][WAVES[state.waveIndex].length - 1][1];
    if (!state.spawnQueue.length && state.waveClock > lastTime + 5) {
      if (state.waveIndex < WAVES.length - 1) {
        startWave(state.waveIndex + 1);
      } else if (!state.monsters.length) {
        winGame();
      }
    }
    hud.waveLabel.textContent = Math.max(0, state.waveIndex + 1) + " / " + WAVES.length;
    hud.waveFill.style.width = ((state.waveIndex + 1) / WAVES.length) * 100 + "%";
  }

  function updatePlants(dt) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const plant = state.grid[r][c];
        if (!plant) continue;
        if (plant.def.action === "bomb") {
          plant.fuse -= dt;
          if (plant.fuse <= 0) explode(plant);
          continue;
        }
        if (plant.def.action === "produce") {
          plant.timer -= dt;
          if (plant.timer <= 0) {
            plant.timer = plant.def.period;
            const px = GRID_X + c * CELL_W + CELL_W / 2 + (Math.random() * 40 - 20);
            const py = GRID_Y + r * CELL_H + CELL_H / 2;
            spawnSun(px, py, false);
            state.suns[state.suns.length - 1].targetY = py + 24;
            state.suns[state.suns.length - 1].y = py - 10;
          }
          continue;
        }
        if (plant.def.action === "shoot") {
          plant.timer -= dt;
          const px = GRID_X + c * CELL_W + CELL_W / 2;
          const hasTarget = state.monsters.some((m) => m.row === r && m.x > px - 20 && m.x < canvas.width + 30);
          if (plant.timer <= 0 && hasTarget) {
            plant.timer = plant.def.rate;
            state.projectiles.push({
              x: px + 24,
              y: GRID_Y + r * CELL_H + CELL_H / 2,
              row: r,
              dmg: plant.def.dmg,
              slow: !!plant.def.slow,
              frost: !!plant.def.slow
            });
            sfx("shoot");
          }
        }
      }
    }
  }

  function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += 330 * dt;
      let hit = false;
      for (const m of state.monsters) {
        if (m.row !== p.row) continue;
        if (Math.abs(m.x - p.x) < m.def.size * 0.7 + 8) {
          m.hp -= p.dmg;
          if (p.slow) m.slowT = 4;
          addParticles(p.x, p.y, p.frost ? "#6fc3e8" : "#7cc95c", 4, 70);
          sfx("hit");
          hit = true;
          break;
        }
      }
      if (hit || p.x > canvas.width + 20) {
        state.projectiles.splice(i, 1);
      }
    }
  }

  function updateMonsters(dt) {
    for (let i = state.monsters.length - 1; i >= 0; i--) {
      const m = state.monsters[i];
      if (m.hp <= 0) {
        addParticles(m.x, m.y, m.def.color, 14, 140);
        state.monsters.splice(i, 1);
        continue;
      }
      if (m.slowT > 0) m.slowT -= dt;
      const slowFactor = m.slowT > 0 ? 0.5 : 1;
      const front = m.x - m.def.size * 0.6;
      let target = null;
      const col = Math.floor((front - GRID_X) / CELL_W);
      if (col >= 0 && col < COLS) {
        const plant = state.grid[m.row][col];
        if (plant) target = plant;
      }
      if (target) {
        m.eating = true;
        target.hp -= m.def.dps * dt;
        if (Math.random() < dt * 2.2) sfx("chomp");
        if (target.hp <= 0) {
          addParticles(GRID_X + target.col * CELL_W + CELL_W / 2, GRID_Y + m.row * CELL_H + CELL_H / 2, target.def.hue, 12, 130);
          state.grid[m.row][target.col] = null;
          m.eating = false;
        }
      } else {
        m.eating = false;
        m.x -= m.def.speed * slowFactor * dt;
      }
      if (m.x < GRID_X - 14) {
        if (state.rakes[m.row]) {
          state.rakes[m.row] = false;
          m.hp = 0;
          addParticles(m.x, m.y, "#c9c2b4", 16, 180);
        } else {
          gameOver();
          return;
        }
      }
    }
  }

  function updateSuns(dt) {
    for (let i = state.suns.length - 1; i >= 0; i--) {
      const s = state.suns[i];
      s.wobble += dt * 3;
      if (s.y < s.targetY) {
        s.y += s.vy * dt;
        if (s.y > s.targetY) s.y = s.targetY;
      } else {
        s.life -= dt;
      }
      if (s.life <= 0) state.suns.splice(i, 1);
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function drawLawn() {
    ctx.fillStyle = "#3f5a2e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#5a3d22";
    ctx.fillRect(0, 0, GRID_X, canvas.height);
    ctx.fillStyle = "#4a311b";
    ctx.fillRect(GRID_X + COLS * CELL_W, 0, canvas.width - GRID_X - COLS * CELL_W, canvas.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#6d9c43" : "#628e3b";
        ctx.fillRect(GRID_X + c * CELL_W, GRID_Y + r * CELL_H, CELL_W - 2, CELL_H - 2);
      }
    }
    for (let r = 0; r < ROWS; r++) {
      if (state.rakes[r]) {
        const ry = GRID_Y + r * CELL_H + CELL_H / 2;
        ctx.strokeStyle = "#c9a15e";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(12, ry - 24);
        ctx.lineTo(34, ry);
        ctx.stroke();
        ctx.beginPath();
        for (let t = 0; t < 4; t++) {
          ctx.moveTo(34, ry);
          ctx.lineTo(46, ry - 12 + t * 8);
        }
        ctx.stroke();
      }
    }
    if (state.hoverCell && state.mode === "playing") {
      const { row, col } = state.hoverCell;
      const occupied = !!state.grid[row][col];
      ctx.fillStyle = state.shovel
        ? occupied ? "rgba(232,101,79,0.4)" : "rgba(0,0,0,0.15)"
        : occupied ? "rgba(232,101,79,0.3)" : "rgba(255,255,255,0.22)";
      ctx.fillRect(GRID_X + col * CELL_W, GRID_Y + row * CELL_H, CELL_W - 2, CELL_H - 2);
    }
  }

  function drawPlant(plant) {
    const cx = GRID_X + plant.col * CELL_W + CELL_W / 2;
    const cy = GRID_Y + plant.row * CELL_H + CELL_H / 2;
    const bob = Math.sin(state.time * 3 + plant.col + plant.row) * 3;
    const def = plant.def;
    ctx.save();
    ctx.translate(cx, cy + bob);
    if (def.action === "bomb") {
      const pulse = 1 + Math.max(0, 1 - plant.fuse) * 0.5;
      ctx.scale(pulse, pulse);
    }
    ctx.fillStyle = "#3e6b28";
    ctx.fillRect(-4, 8, 8, 32);
    if (plant.key === "thornwall") {
      ctx.fillStyle = def.dark;
      ctx.beginPath();
      ctx.roundRect(-26, -30, 52, 60, 12);
      ctx.fill();
      ctx.fillStyle = def.hue;
      ctx.beginPath();
      ctx.roundRect(-20, -24, 40, 48, 10);
      ctx.fill();
      ctx.strokeStyle = "#5c3f22";
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 14, -22);
        ctx.lineTo(i * 14, 22);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = def.dark;
      ctx.beginPath();
      ctx.ellipse(0, -18, 22, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.hue;
      ctx.beginPath();
      ctx.ellipse(0, -22, 18, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf5";
      ctx.beginPath();
      ctx.arc(-6, -24, 4.5, 0, Math.PI * 2);
      ctx.arc(7, -24, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#26301c";
      ctx.beginPath();
      ctx.arc(-5, -23, 2.2, 0, Math.PI * 2);
      ctx.arc(8, -23, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#26301c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(1, -16, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      if (plant.key === "sproutshot") {
        ctx.fillStyle = def.dark;
        ctx.beginPath();
        ctx.ellipse(20, -26, 10, 7, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (plant.key === "boombloom") {
        ctx.strokeStyle = def.dark;
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + state.time * 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 22, -22 + Math.sin(a) * 22);
          ctx.lineTo(Math.cos(a) * 30, -22 + Math.sin(a) * 30);
          ctx.stroke();
        }
      }
    }
    if (plant.hp < plant.maxHp) {
      const w = 44;
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(-w / 2, 44, w, 6);
      ctx.fillStyle = "#8fd66a";
      ctx.fillRect(-w / 2, 44, w * Math.max(0, plant.hp / plant.maxHp), 6);
    }
    ctx.restore();
  }

  function drawMonster(m) {
    const s = m.def.size;
    const walk = m.eating ? 0 : Math.sin(state.time * 7 + m.phase) * 4;
    const lean = m.eating ? Math.sin(state.time * 10) * 0.06 : 0;
    ctx.save();
    ctx.translate(m.x, m.y + Math.abs(walk) * 0.3);
    ctx.rotate(lean);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.85, s * 0.8, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.def.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.72, s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.35, s * 0.6, s * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = m.def.color;
    ctx.lineWidth = Math.max(4, s * 0.18);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.2);
    ctx.lineTo(-s * 0.95, -s * 0.2 + walk);
    ctx.moveTo(s * 0.55, -s * 0.2);
    ctx.lineTo(s * 0.95, -s * 0.2 - walk);
    ctx.stroke();
    ctx.fillStyle = "#fffdf5";
    ctx.beginPath();
    ctx.arc(-s * 0.24, -s * 0.32, s * 0.17, 0, Math.PI * 2);
    ctx.arc(s * 0.24, -s * 0.32, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#26180f";
    ctx.beginPath();
    ctx.arc(-s * 0.22, -s * 0.3, s * 0.08, 0, Math.PI * 2);
    ctx.arc(s * 0.26, -s * 0.3, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#26180f";
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    ctx.arc(0, s * 0.08, s * 0.3, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#fffdf5";
    for (let t = 0; t < 3; t++) {
      const tx = -s * 0.18 + t * s * 0.18;
      ctx.beginPath();
      ctx.moveTo(tx, s * 0.08 + 2);
      ctx.lineTo(tx + 4, s * 0.08 + 2);
      ctx.lineTo(tx + 2, s * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    if (m.type === "boss") {
      ctx.fillStyle = "#f5c33b";
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, -s * 0.9);
      ctx.lineTo(-s * 0.25, -s * 1.25);
      ctx.lineTo(0, -s * 0.95);
      ctx.lineTo(s * 0.25, -s * 1.25);
      ctx.lineTo(s * 0.5, -s * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    if (m.slowT > 0) {
      ctx.fillStyle = "rgba(111,195,232,0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.8, s * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (m.hp < m.maxHp) {
      const w = s * 1.5;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(-w / 2, -s * 1.45, w, 6);
      ctx.fillStyle = "#e8654f";
      ctx.fillRect(-w / 2, -s * 1.45, w * Math.max(0, m.hp / m.maxHp), 6);
    }
    ctx.restore();
  }

  function drawProjectile(p) {
    ctx.fillStyle = p.frost ? "#9fdcf5" : "#a4e06e";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.arc(p.x - 2, p.y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSun(s) {
    const pulse = 1 + Math.sin(s.wobble) * 0.08;
    const alpha = s.life < 2 ? Math.max(0.2, s.life / 2) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "rgba(245,195,59,0.35)";
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5c33b";
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe28a";
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    state.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function draw() {
    drawLawn();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (state.grid[r][c]) drawPlant(state.grid[r][c]);
      }
    }
    state.monsters.forEach(drawMonster);
    state.projectiles.forEach(drawProjectile);
    state.suns.forEach(drawSun);
    drawParticles();
  }

  function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const x = (event.clientX - rect.left) * scale;
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    const col = Math.floor((x - GRID_X) / CELL_W);
    const row = Math.floor((y - GRID_Y) / CELL_H);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    return { row, col, x, y };
  }

  canvas.addEventListener("pointermove", function (event) {
    state.hoverCell = cellFromEvent(event);
  });

  canvas.addEventListener("pointerleave", function () {
    state.hoverCell = null;
  });

  canvas.addEventListener("pointerdown", function (event) {
    if (state.mode !== "playing") return;
    const cell = cellFromEvent(event);
    if (!cell) return;
    for (let i = state.suns.length - 1; i >= 0; i--) {
      const s = state.suns[i];
      if (Math.hypot(s.x - cell.x, s.y - cell.y) < 34) {
        state.sun += s.value;
        addParticles(s.x, s.y, "#f5c33b", 8, 90);
        state.suns.splice(i, 1);
        sfx("sun");
        updateHud();
        return;
      }
    }
    if (state.shovel) {
      const plant = state.grid[cell.row][cell.col];
      if (plant) {
        state.grid[cell.row][cell.col] = null;
        addParticles(cell.x, cell.y, plant.def.hue, 10, 110);
        state.shovel = false;
        hud.shovelBtn.classList.remove("active");
        sfx("hit");
      }
      return;
    }
    if (state.selected) {
      const def = PLANT_TYPES[state.selected];
      if (!state.grid[cell.row][cell.col] && state.sun >= def.cost && state.cooldowns[state.selected] <= 0) {
        plantAt(cell.row, cell.col, state.selected);
        updateHud();
      }
    }
  });

  hud.shovelBtn.addEventListener("click", function () {
    if (state.mode !== "playing") return;
    state.shovel = !state.shovel;
    state.selected = null;
    hud.shovelBtn.classList.toggle("active", state.shovel);
  });

  hud.muteBtn.addEventListener("click", function () {
    state.muted = !state.muted;
    hud.muteBtn.textContent = state.muted ? "Sound: Off" : "Sound: On";
  });

  document.getElementById("startBtn").addEventListener("click", startGame);
  document.getElementById("retryBtn").addEventListener("click", startGame);
  document.getElementById("resumeBtn").addEventListener("click", togglePause);

  document.addEventListener("keydown", function (event) {
    if (event.key === "p" || event.key === "P") togglePause();
    if (event.key === "Escape") {
      state.selected = null;
      state.shovel = false;
      hud.shovelBtn.classList.remove("active");
      updateHud();
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.mode === "playing") togglePause();
  });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.mode === "playing") {
      state.time += dt;
      CARD_ORDER.forEach((key) => {
        if (state.cooldowns[key] > 0) state.cooldowns[key] -= dt;
      });
      state.skySunTimer -= dt;
      if (state.skySunTimer <= 0) {
        state.skySunTimer = 7 + Math.random() * 4;
        spawnSun(undefined, undefined, true);
      }
      updateWave(dt);
      if (state.mode === "playing") {
        updatePlants(dt);
        updateProjectiles(dt);
        updateMonsters(dt);
        updateSuns(dt);
        updateParticles(dt);
        updateHud();
      }
    }
    draw();
    requestAnimationFrame(loop);
  }

  buildSeedBar();
  resetGame();
  requestAnimationFrame(loop);
})();
