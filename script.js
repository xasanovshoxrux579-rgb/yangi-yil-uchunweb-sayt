(() => {
  'use strict';

  /* =========================================================
     1. Utilities & Safe Storage
     ========================================================= */
  const STORAGE_KEYS = {
    ornaments: 'sehrli2027_ornaments',
    lightMode: 'sehrli2027_light_mode',
    lightsOn: 'sehrli2027_lights_on',
    wishes: 'sehrli2027_wishes',
    greetings: 'sehrli2027_greetings',
    giftsOpened: 'sehrli2027_gifts_opened',
    bestScore: 'sehrli2027_best_score',
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Storage may be unavailable in private browsing */
    }
  }

  function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function escapeText(value) {
    return String(value ?? '');
  }

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  }

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     2. Web Audio Synthesizer & Sound Effects
     ========================================================= */
  const NOTE_FREQ = {
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
    C6: 1046.5, G3: 196.0, F3: 174.61, A3: 220.0, D3: 146.83, E3: 164.81, Bb4: 466.16,
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.volume = 0.55;
      this.muted = false;
    }

    ensure() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
      }
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
      }
    }

    playTone(freq, duration = 0.35, type = 'triangle', gainAmount = 0.16, delay = 0) {
      const ctx = this.ensure();
      if (!ctx || !this.master || this.muted) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainAmount, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    }

    playBell(freq, duration = 0.6, gainAmount = 0.12, delay = 0) {
      this.playTone(freq, duration, 'sine', gainAmount, delay);
      this.playTone(freq * 2, duration * 0.55, 'triangle', gainAmount * 0.35, delay);
    }

    playChimeUp() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => this.playBell(n, 0.55, 0.09, idx * 0.07));
    }

    playGlobeShake() {
      const bells = [880, 1046.5, 1318.5, 1174.66, 987.77, 1396.9];
      bells.forEach((n, idx) => this.playBell(n, 0.45, 0.07, idx * 0.055));
    }

    playGiftOpen() {
      const chord = [392.0, 493.88, 587.33, 783.99, 987.77];
      chord.forEach((n, idx) => this.playBell(n, 0.75, 0.1, idx * 0.06));
    }

    playFireworkPop() {
      this.playTone(140, 0.25, 'sine', 0.12, 0);
      this.playBell(1046.5 + Math.random() * 420, 0.4, 0.05, 0.04);
    }

    playCatch(bonus = false) {
      if (bonus) {
        this.playBell(880, 0.3, 0.09, 0);
        this.playBell(1174.66, 0.35, 0.09, 0.05);
      } else {
        this.playBell(659.25, 0.24, 0.08, 0);
      }
    }

    playHit() {
      this.playTone(190, 0.28, 'sawtooth', 0.08, 0);
      this.playTone(130, 0.32, 'triangle', 0.09, 0.05);
    }
  }

  const sfx = new SoundEngine();

  /* =========================================================
     3. Navigation Drawer & Active Section Tracking
     ========================================================= */
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!isOpen));
      mobileDrawer.hidden = isOpen;
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        menuToggle.setAttribute('aria-expanded', 'false');
        mobileDrawer.hidden = true;
      });
    });
  }

  const navLinks = Array.from(document.querySelectorAll('.site-nav .nav-link'));
  const observedSections = navLinks
    .map((l) => document.querySelector(l.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window && observedSections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = `#${entry.target.id}`;
            navLinks.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === id));
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    observedSections.forEach((s) => observer.observe(s));
  }

  /* =========================================================
     4. Ambient Sky Canvas (Stars, Aurora, Snow, Wishes, Fireworks)
     ========================================================= */
  const skyCanvas = document.getElementById('sky-canvas');
  const skyCtx = skyCanvas.getContext('2d');
  let skyW = window.innerWidth;
  let skyH = window.innerHeight;
  let snowMode = 'normal';
  let stars = [];
  let snowflakes = [];
  let shootingStars = [];
  let fireworks = [];
  let flyingWishes = [];
  let mouseSkyX = -9999;
  let mouseSkyY = -9999;
  let skyTime = 0;

  function resizeSky() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    skyW = window.innerWidth;
    skyH = window.innerHeight;
    skyCanvas.width = Math.floor(skyW * dpr);
    skyCanvas.height = Math.floor(skyH * dpr);
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedStars();
    seedSnow();
  }

  function seedStars() {
    const count = Math.min(180, Math.floor((skyW * skyH) / 8500));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * skyW,
      y: Math.random() * skyH * 0.85,
      r: 0.6 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.8,
      tint: Math.random() > 0.72 ? '#ffe49e' : Math.random() > 0.4 ? '#b7e8ff' : '#ffffff',
    }));
  }

  function targetSnowCount() {
    if (snowMode === 'off') return 0;
    const base = Math.min(160, Math.max(55, Math.floor(skyW / 10)));
    return snowMode === 'heavy' ? Math.floor(base * 2) : base;
  }

  function createSnowflake(randomY = false) {
    const depth = Math.random();
    return {
      x: Math.random() * skyW,
      y: randomY ? Math.random() * skyH : -12 - Math.random() * 40,
      r: 1 + depth * 3.1,
      speedY: (0.45 + depth * 1.45) * (snowMode === 'heavy' ? 1.55 : 1),
      drift: (Math.random() - 0.5) * 0.45,
      swingPhase: Math.random() * Math.PI * 2,
      swingAmp: 0.3 + depth * 0.7,
      alpha: 0.32 + depth * 0.55,
    };
  }

  function seedSnow() {
    const count = targetSnowCount();
    snowflakes = Array.from({ length: count }, () => createSnowflake(true));
  }

  function launchFirework(x, y, playSound = false) {
    const cx = x ?? skyW * (0.18 + Math.random() * 0.64);
    const cy = y ?? skyH * (0.14 + Math.random() * 0.32);
    const palettes = [
      ['#ffe28a', '#f4c95d', '#fff7d6'],
      ['#8be0ff', '#c9f1ff', '#ffffff'],
      ['#b794f4', '#f28ba8', '#ffe099'],
      ['#7cf0c9', '#8be0ff', '#ffe28a'],
    ];
    const palette = palettes[Math.floor(Math.random() * palettes.length)];
    const count = 42;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
      const speed = 1.6 + Math.random() * 3.9;
      fireworks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.011 + Math.random() * 0.012,
        r: 1.5 + Math.random() * 2,
        color: palette[i % palette.length],
        trail: [],
      });
    }
    if (playSound) sfx.playFireworkPop();
  }

  function launchFireworkSalvo(count = 4, playSound = true) {
    for (let i = 0; i < count; i++) {
      setTimeout(() => launchFirework(undefined, undefined, playSound && i < 2), i * 260);
    }
  }

  function spawnFlyingWish(text, author) {
    const label = text.length > 34 ? `${text.slice(0, 31)}…` : text;
    flyingWishes.push({
      x: skyW * (0.16 + Math.random() * 0.68),
      y: skyH + 30,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(1.2 + Math.random() * 0.55),
      phase: Math.random() * Math.PI * 2,
      alpha: 1,
      label: author ? `${label} — ${author}` : label,
    });
  }

  window.addEventListener('resize', resizeSky);
  window.addEventListener(
    'pointermove',
    (e) => {
      mouseSkyX = e.clientX;
      mouseSkyY = e.clientY;
    },
    { passive: true }
  );

  resizeSky();

  let tossedGifts = [];
  let nextGiftTossAt = 0;

  function spawnTossedGift() {
    if (skyW < 360) return;
    const scale = skyW >= 1024 ? 1 : skyW >= 640 ? 0.78 : 0.56;
    const startX = skyW - 108 * scale;
    const startY = skyH - 102 * scale;
    const colors = [
      { box: '#d9385a', ribbon: '#ffe18f' },
      { box: '#2ea8db', ribbon: '#ffffff' },
      { box: '#7b5cd6', ribbon: '#ffe18f' },
      { box: '#d99a26', ribbon: '#fff4cc' },
    ];
    const pick = colors[Math.floor(Math.random() * colors.length)];
    tossedGifts.push({
      x: startX,
      y: startY,
      vx: -(2.0 + Math.random() * 1.9) * scale,
      vy: -(5.8 + Math.random() * 2.1) * scale,
      rot: 0,
      vr: (Math.random() > 0.5 ? 1 : -1) * (0.04 + Math.random() * 0.04),
      size: (18 + Math.random() * 5) * scale,
      box: pick.box,
      ribbon: pick.ribbon,
      trail: [],
      alpha: 1,
    });
  }

  function drawAuroraBorealis(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bands = [
      { yBase: 0.05, height: 0.25, amp: 28, freq: 0.0028, speed: 0.55, cTop: 'rgba(66, 245, 194, 0)', cMid: 'rgba(72, 242, 196, 0.24)', cBot: 'rgba(139, 224, 255, 0)' },
      { yBase: 0.1, height: 0.28, amp: 36, freq: 0.0036, speed: -0.42, cTop: 'rgba(167, 118, 255, 0)', cMid: 'rgba(148, 102, 255, 0.22)', cBot: 'rgba(92, 200, 245, 0)' },
      { yBase: 0.03, height: 0.22, amp: 22, freq: 0.0042, speed: 0.72, cTop: 'rgba(116, 224, 255, 0)', cMid: 'rgba(120, 226, 255, 0.2)', cBot: 'rgba(244, 201, 93, 0)' },
    ];

    bands.forEach((b, i) => {
      const topY = skyH * b.yBase;
      const h = skyH * b.height;
      const grad = ctx.createLinearGradient(0, topY, 0, topY + h);
      grad.addColorStop(0, b.cTop);
      grad.addColorStop(0.45, b.cMid);
      grad.addColorStop(1, b.cBot);

      ctx.beginPath();
      ctx.moveTo(0, topY);
      const step = 36;
      for (let x = 0; x <= skyW + step; x += step) {
        const wave =
          Math.sin(x * b.freq + skyTime * b.speed + i * 1.3) * b.amp +
          Math.cos(x * b.freq * 1.9 - skyTime * 0.4) * (b.amp * 0.35);
        ctx.lineTo(x, topY + wave);
      }
      for (let x = skyW + step; x >= 0; x -= step) {
        const wave =
          Math.sin(x * b.freq + skyTime * b.speed + i * 1.3) * b.amp +
          Math.cos(x * b.freq * 1.9 - skyTime * 0.4) * (b.amp * 0.35);
        const curtainDrop = h * (0.72 + 0.28 * Math.sin(x * 0.008 + skyTime * 0.9 + i));
        ctx.lineTo(x, topY + wave + curtainDrop);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    });

    ctx.restore();
  }

  function drawChildDecoratingTree(ctx, scale) {
    ctx.save();
    ctx.translate(18 * scale, skyH - 12 * scale);
    ctx.scale(scale, scale);
    if (scale < 0.7) ctx.globalAlpha = 0.72;

    // Snow mound
    ctx.fillStyle = 'rgba(218, 240, 255, 0.26)';
    ctx.beginPath();
    ctx.ellipse(98, 2, 118, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tree trunk
    ctx.fillStyle = '#52341e';
    ctx.fillRect(58, -32, 16, 30);

    // Evergreen tree tiers
    const tiers = [
      { yBot: -28, yTop: -96, halfW: 54, col: '#0e4c40' },
      { yBot: -72, yTop: -136, halfW: 44, col: '#135f50' },
      { yBot: -112, yTop: -172, halfW: 32, col: '#17705d' },
    ];
    tiers.forEach((t) => {
      ctx.fillStyle = t.col;
      ctx.beginPath();
      ctx.moveTo(66, t.yTop);
      ctx.lineTo(66 - t.halfW, t.yBot);
      ctx.lineTo(66 + t.halfW, t.yBot);
      ctx.closePath();
      ctx.fill();
    });

    // Top star
    const starGlow = ctx.createRadialGradient(66, -178, 3, 66, -178, 24);
    starGlow.addColorStop(0, 'rgba(255, 232, 150, 0.9)');
    starGlow.addColorStop(1, 'rgba(255, 232, 150, 0)');
    ctx.fillStyle = starGlow;
    ctx.beginPath();
    ctx.arc(66, -178, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe18f';
    ctx.beginPath();
    ctx.arc(66, -178, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling tree ornaments
    const orbs = [
      [50, -52, '#ff6b8b'], [82, -48, '#ffd97d'], [66, -64, '#8be0ff'],
      [52, -96, '#ffd97d'], [78, -94, '#b794f4'], [66, -126, '#ff6b8b'],
    ];
    orbs.forEach(([ox, oy, col], idx) => {
      const pulse = 0.65 + 0.35 * Math.sin(skyTime * 3.5 + idx);
      ctx.globalAlpha = pulse * (scale < 0.7 ? 0.72 : 1);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(ox, oy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = scale < 0.7 ? 0.72 : 1;

    // Child standing on the right side of the tree
    const reach = Math.sin(skyTime * 2.2);
    const childX = 128;

    // Boots & legs
    ctx.fillStyle = '#25314d';
    ctx.fillRect(childX - 9, -22, 7, 20);
    ctx.fillRect(childX + 3, -22, 7, 20);
    ctx.fillStyle = '#181e2e';
    ctx.beginPath();
    ctx.roundRect(childX - 11, -6, 10, 6, 3);
    ctx.roundRect(childX + 2, -6, 10, 6, 3);
    ctx.fill();

    // Warm winter coat
    ctx.fillStyle = '#d9486a';
    ctx.beginPath();
    ctx.roundRect(childX - 14, -56, 28, 38, 10);
    ctx.fill();

    // Fluttering golden scarf
    ctx.strokeStyle = '#ffd97d';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(childX - 10, -54);
    ctx.lineTo(childX + 10, -54);
    ctx.moveTo(childX + 8, -54);
    ctx.quadraticCurveTo(childX + 22, -46 + reach * 4, childX + 30, -34 + reach * 5);
    ctx.stroke();

    // Reaching arm hanging a golden ornament on the tree
    const handX = 94;
    const handY = -74 - reach * 12;
    ctx.strokeStyle = '#d9486a';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(childX - 10, -48);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.fillStyle = '#f8fbff';
    ctx.beginPath();
    ctx.arc(handX, handY, 5, 0, Math.PI * 2);
    ctx.fill();
    // Hanging glowing bauble in hand
    ctx.fillStyle = '#ffe18f';
    ctx.beginPath();
    ctx.arc(handX - 2, handY + 9, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Other arm balanced softly
    ctx.strokeStyle = '#d9486a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(childX + 12, -48);
    ctx.lineTo(childX + 22, -32);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fbd6bc';
    ctx.beginPath();
    ctx.arc(childX, -69, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(childX - 5, -70, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Cozy knit beanie hat with pom-pom
    ctx.fillStyle = '#3ab4e6';
    ctx.beginPath();
    ctx.arc(childX, -73, 13.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f9ff';
    ctx.beginPath();
    ctx.roundRect(childX - 14, -76, 28, 6, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(childX + 2, -89, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSantaTossingGifts(ctx, scale) {
    ctx.save();
    ctx.translate(skyW - 18 * scale, skyH - 12 * scale);
    ctx.scale(scale, scale);
    if (scale < 0.7) ctx.globalAlpha = 0.72;

    // Snow mound
    ctx.fillStyle = 'rgba(218, 240, 255, 0.26)';
    ctx.beginPath();
    ctx.ellipse(-98, 2, 118, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big gift sack beside Qorbobo
    ctx.fillStyle = '#9e2b47';
    ctx.beginPath();
    ctx.ellipse(-46, -26, 26, 28, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd97d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-58, -48);
    ctx.lineTo(-34, -46);
    ctx.stroke();

    // Peeking gift corner inside sack
    ctx.fillStyle = '#8be0ff';
    ctx.fillRect(-52, -62, 14, 14);
    ctx.fillStyle = '#ffe18f';
    ctx.fillRect(-47, -62, 4, 14);

    // Qorbobo figure
    const sx = -102;
    const throwSwing = Math.sin(skyTime * 2.4);

    // Royal blue fur-trimmed coat
    const coatG = ctx.createLinearGradient(sx - 28, -96, sx + 28, 0);
    coatG.addColorStop(0, '#1e4ea8');
    coatG.addColorStop(1, '#10285e');
    ctx.fillStyle = coatG;
    ctx.beginPath();
    ctx.moveTo(sx - 24, -84);
    ctx.lineTo(sx + 24, -84);
    ctx.lineTo(sx + 34, -4);
    ctx.lineTo(sx - 34, -4);
    ctx.closePath();
    ctx.fill();

    // Fur trim & gold belt
    ctx.fillStyle = '#f2f7ff';
    ctx.fillRect(sx - 6, -84, 12, 80);
    ctx.beginPath();
    ctx.roundRect(sx - 36, -12, 72, 11, 5);
    ctx.fill();
    ctx.fillStyle = '#f4c95d';
    ctx.fillRect(sx - 27, -48, 54, 7);

    // Tossing arm (swings left & upward to toss gifts toward the sky!)
    ctx.save();
    ctx.translate(sx - 20, -76);
    ctx.rotate(-0.9 - Math.max(0, throwSwing) * 0.85);
    ctx.fillStyle = '#194391';
    ctx.beginPath();
    ctx.roundRect(-36, -7, 38, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#f2f7ff';
    ctx.beginPath();
    ctx.arc(-36, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Right arm resting warmly near sack
    ctx.strokeStyle = '#194391';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + 20, -74);
    ctx.lineTo(sx + 34, -48);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#f7d2b5';
    ctx.beginPath();
    ctx.arc(sx, -102, 17, 0, Math.PI * 2);
    ctx.fill();

    // Eyes & cheeks
    ctx.fillStyle = '#f09aa0';
    ctx.beginPath();
    ctx.arc(sx - 7, -100, 3.2, 0, Math.PI * 2);
    ctx.arc(sx + 7, -100, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(sx - 5, -105, 2, 0, Math.PI * 2);
    ctx.arc(sx + 5, -105, 2, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy white beard
    ctx.fillStyle = '#f8fbff';
    ctx.beginPath();
    ctx.moveTo(sx - 17, -96);
    ctx.quadraticCurveTo(sx, -50, sx + 17, -96);
    ctx.quadraticCurveTo(sx, -88, sx - 17, -96);
    ctx.fill();

    // Tall hat
    ctx.fillStyle = '#1e4ea8';
    ctx.beginPath();
    ctx.moveTo(sx - 19, -112);
    ctx.quadraticCurveTo(sx, -148, sx + 19, -112);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2f7ff';
    ctx.beginPath();
    ctx.roundRect(sx - 21, -118, 42, 10, 5);
    ctx.fill();

    ctx.restore();
  }

  function renderSky() {
    skyTime += 0.012;
    skyCtx.clearRect(0, 0, skyW, skyH);

    // Rich Northern Lights (Qutb yog‘dusi) at the top
    drawAuroraBorealis(skyCtx);

    // Twinkling stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.45 + 0.55 * Math.sin(skyTime * s.speed + s.phase);
      skyCtx.globalAlpha = twinkle;
      skyCtx.fillStyle = s.tint;
      skyCtx.beginPath();
      skyCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      skyCtx.fill();
    }
    skyCtx.globalAlpha = 1;

    // Occasional shooting star
    if (!prefersReducedMotion && Math.random() < 0.0035 && shootingStars.length < 2) {
      shootingStars.push({
        x: Math.random() * skyW * 0.75,
        y: Math.random() * skyH * 0.3,
        vx: 7 + Math.random() * 4,
        vy: 3 + Math.random() * 2,
        life: 1,
      });
    }

    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const st = shootingStars[i];
      st.x += st.vx;
      st.y += st.vy;
      st.life -= 0.022;
      if (st.life <= 0) {
        shootingStars.splice(i, 1);
        continue;
      }
      const grad = skyCtx.createLinearGradient(st.x, st.y, st.x - st.vx * 14, st.y - st.vy * 14);
      grad.addColorStop(0, `rgba(255, 240, 195, ${st.life})`);
      grad.addColorStop(1, 'rgba(255, 240, 195, 0)');
      skyCtx.strokeStyle = grad;
      skyCtx.lineWidth = 2;
      skyCtx.beginPath();
      skyCtx.moveTo(st.x, st.y);
      skyCtx.lineTo(st.x - st.vx * 14, st.y - st.vy * 14);
      skyCtx.stroke();
    }

    // Snowfall
    const desired = targetSnowCount();
    while (snowflakes.length < desired) snowflakes.push(createSnowflake(false));
    if (snowflakes.length > desired) snowflakes.length = desired;

    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      if (!prefersReducedMotion) {
        f.swingPhase += 0.02;
        f.y += f.speedY;
        f.x += f.drift + Math.sin(f.swingPhase) * f.swingAmp * 0.45;
        const dx = f.x - mouseSkyX;
        const dy = f.y - mouseSkyY;
        const distSq = dx * dx + dy * dy;
        if (distSq < 8100 && distSq > 1) {
          const push = (90 - Math.sqrt(distSq)) * 0.028;
          f.x += (dx / Math.sqrt(distSq)) * push;
        }
        if (f.y > skyH + 12) {
          snowflakes[i] = createSnowflake(false);
        }
        if (f.x < -12) f.x = skyW + 10;
        if (f.x > skyW + 12) f.x = -10;
      }
      skyCtx.globalAlpha = f.alpha;
      skyCtx.fillStyle = '#e9f6ff';
      skyCtx.beginPath();
      skyCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      skyCtx.fill();
    }
    skyCtx.globalAlpha = 1;

    // Flying wish lanterns
    for (let i = flyingWishes.length - 1; i >= 0; i--) {
      const w = flyingWishes[i];
      w.phase += 0.03;
      w.x += w.vx + Math.sin(w.phase) * 0.4;
      w.y += w.vy;
      if (w.y < 100) w.alpha -= 0.012;
      if (w.alpha <= 0 || w.y < -60) {
        flyingWishes.splice(i, 1);
        continue;
      }
      skyCtx.save();
      skyCtx.globalAlpha = Math.max(0, w.alpha);
      const glow = skyCtx.createRadialGradient(w.x, w.y, 4, w.x, w.y, 38);
      glow.addColorStop(0, 'rgba(255, 232, 156, 0.95)');
      glow.addColorStop(0.4, 'rgba(244, 185, 78, 0.45)');
      glow.addColorStop(1, 'rgba(244, 185, 78, 0)');
      skyCtx.fillStyle = glow;
      skyCtx.beginPath();
      skyCtx.arc(w.x, w.y, 38, 0, Math.PI * 2);
      skyCtx.fill();

      // Lantern body
      skyCtx.fillStyle = '#ffd97d';
      skyCtx.beginPath();
      skyCtx.roundRect(w.x - 10, w.y - 13, 20, 26, 7);
      skyCtx.fill();
      skyCtx.fillStyle = '#fff9df';
      skyCtx.beginPath();
      skyCtx.arc(w.x, w.y + 2, 5, 0, Math.PI * 2);
      skyCtx.fill();

      // Floating wish text
      skyCtx.font = '500 13px "Plus Jakarta Sans", sans-serif';
      skyCtx.textAlign = 'center';
      skyCtx.fillStyle = '#fff6d8';
      skyCtx.fillText(w.label, w.x, w.y - 24);
      skyCtx.restore();
    }

    // Fireworks particles
    for (let i = fireworks.length - 1; i >= 0; i--) {
      const p = fireworks[i];
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 5) p.trail.shift();
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.045;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        fireworks.splice(i, 1);
        continue;
      }
      skyCtx.globalAlpha = p.alpha;
      if (p.trail.length > 1) {
        skyCtx.strokeStyle = p.color;
        skyCtx.lineWidth = p.r * 0.85;
        skyCtx.beginPath();
        skyCtx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) skyCtx.lineTo(p.trail[t].x, p.trail[t].y);
        skyCtx.stroke();
      }
      skyCtx.fillStyle = p.color;
      skyCtx.beginPath();
      skyCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      skyCtx.fill();
    }
    skyCtx.globalAlpha = 1;

    // Corner holiday scenes: child decorating tree (left) & Qorbobo tossing gifts (right)
    const sceneScale = skyW >= 1024 ? 1 : skyW >= 640 ? 0.78 : 0.56;
    if (!prefersReducedMotion && skyTime >= nextGiftTossAt) {
      spawnTossedGift();
      nextGiftTossAt = skyTime + 2.4 + Math.random() * 1.4;
    }

    for (let i = tossedGifts.length - 1; i >= 0; i--) {
      const g = tossedGifts[i];
      g.trail.push({ x: g.x, y: g.y });
      if (g.trail.length > 10) g.trail.shift();
      g.x += g.vx;
      g.y += g.vy;
      g.vy += 0.14 * sceneScale;
      g.rot += g.vr;
      if (g.y > skyH + 40 || g.x < -50) {
        tossedGifts.splice(i, 1);
        continue;
      }

      // Golden sparkle trail
      g.trail.forEach((pt, idx) => {
        const a = (idx / g.trail.length) * 0.5;
        skyCtx.globalAlpha = a;
        skyCtx.fillStyle = '#ffe599';
        skyCtx.beginPath();
        skyCtx.arc(pt.x, pt.y, 2.2 * sceneScale, 0, Math.PI * 2);
        skyCtx.fill();
      });

      // Flying gift box
      skyCtx.save();
      skyCtx.globalAlpha = 0.94;
      skyCtx.translate(g.x, g.y);
      skyCtx.rotate(g.rot);
      const s = g.size;
      skyCtx.fillStyle = g.box;
      skyCtx.beginPath();
      skyCtx.roundRect(-s / 2, -s / 2, s, s, 3);
      skyCtx.fill();
      skyCtx.fillStyle = g.ribbon;
      skyCtx.fillRect(-s * 0.12, -s / 2, s * 0.24, s);
      skyCtx.fillRect(-s / 2, -s * 0.12, s, s * 0.24);
      skyCtx.restore();
    }
    skyCtx.globalAlpha = 1;

    drawChildDecoratingTree(skyCtx, sceneScale);
    drawSantaTossingGifts(skyCtx, sceneScale);

    requestAnimationFrame(renderSky);
  }

  requestAnimationFrame(renderSky);

  /* Snowfall controls */
  document.querySelectorAll('[data-snow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      snowMode = btn.dataset.snow;
      document.querySelectorAll('[data-snow]').forEach((b) => b.classList.toggle('active', b === btn));
      seedSnow();
    });
  });

  /* =========================================================
     5. Live 2027 Countdown
     ========================================================= */
  const TARGET_2027 = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMinutes = document.getElementById('cd-minutes');
  const cdSeconds = document.getElementById('cd-seconds');
  const countdownGrid = document.getElementById('countdown-grid');
  const celebrationBanner = document.getElementById('celebration-banner');
  let celebrationShown = false;

  function updateCountdown() {
    const now = Date.now();
    const diff = TARGET_2027 - now;
    if (diff <= 0) {
      if (!celebrationShown) {
        celebrationShown = true;
        countdownGrid.hidden = true;
        celebrationBanner.hidden = false;
        launchFireworkSalvo(6, true);
      }
      return;
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    cdDays.textContent = String(days).padStart(2, '0');
    cdHours.textContent = String(hours).padStart(2, '0');
    cdMinutes.textContent = String(minutes).padStart(2, '0');
    cdSeconds.textContent = String(seconds).padStart(2, '0');
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);

  document.getElementById('btn-fireworks').addEventListener('click', () => {
    launchFireworkSalvo(4, true);
  });

  let previewCelebrateActive = false;
  const celebrateBtn = document.getElementById('btn-celebrate-preview');
  celebrateBtn.addEventListener('click', () => {
    previewCelebrateActive = !previewCelebrateActive;
    if (previewCelebrateActive) {
      celebrationBanner.hidden = false;
      countdownGrid.hidden = true;
      celebrateBtn.textContent = 'Hisoblagichga qaytish';
      launchFireworkSalvo(6, true);
      sfx.playChimeUp();
    } else if (!celebrationShown) {
      celebrationBanner.hidden = true;
      countdownGrid.hidden = false;
      celebrateBtn.textContent = '2027-yilni nishonlash';
    }
  });

  /* =========================================================
     6. Music Player (Web Audio Melodies + Custom File Upload)
     ========================================================= */
  const TRACKS = [
    {
      title: 'Qishki qo‘ng‘iroqlar',
      artist: 'Sehrli musiqa qutisi · Jingle Bells',
      tempo: 136,
      notes: [
        ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
        ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
        ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
        ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
        ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
        ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
        ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
        ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
      ],
    },
    {
      title: 'Bayram tilagi',
      artist: 'Sehrli musiqa qutisi · Merry Wish',
      tempo: 128,
      notes: [
        ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['A4', 1],
        ['A4', 1], ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['G4', 1],
        ['G4', 1], ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1],
        ['G4', 0.5], ['G4', 0.5], ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 3],
      ],
    },
    {
      title: 'Sokin qishki tun',
      artist: 'Sehrli musiqa qutisi · Silent Night',
      tempo: 88,
      notes: [
        ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
        ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
        ['D5', 2], ['D5', 1], ['B4', 3],
        ['C5', 2], ['C5', 1], ['G4', 3],
        ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
        ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ],
    },
  ];

  let trackIndex = 0;
  let isMusicPlaying = false;
  let musicStepTimer = null;
  let musicNoteIdx = 0;
  let musicElapsed = 0;
  let musicProgressTimer = null;
  let customAudio = null;
  let customAudioUrl = null;
  let usingCustomAudio = false;

  const trackTitleEl = document.getElementById('track-title');
  const trackArtistEl = document.getElementById('track-artist');
  const musicPlayBtn = document.getElementById('music-play');
  const musicPlayIcon = document.getElementById('music-play-icon');
  const musicPrevBtn = document.getElementById('music-prev');
  const musicNextBtn = document.getElementById('music-next');
  const musicProgress = document.getElementById('music-progress');
  const musicCurrentEl = document.getElementById('music-current');
  const musicDurationEl = document.getElementById('music-duration');
  const musicVolume = document.getElementById('music-volume');
  const musicMuteBtn = document.getElementById('music-mute');
  const musicVolIcon = document.getElementById('music-vol-icon');
  const musicUpload = document.getElementById('music-upload');
  const audioVizCanvas = document.getElementById('audio-viz');
  const vizCtx = audioVizCanvas.getContext('2d');

  function getTrackDurationSec(track) {
    const beatSec = 60 / track.tempo;
    return track.notes.reduce((sum, [, beats]) => sum + beats * beatSec, 0);
  }

  function updatePlayButtonUI() {
    musicPlayIcon.innerHTML = isMusicPlaying
      ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';
    musicPlayBtn.setAttribute('aria-label', isMusicPlaying ? 'Musiqani to‘xtatish' : 'Musiqani ijro etish');
  }

  function renderTrackMeta() {
    if (usingCustomAudio && customAudio) {
      musicDurationEl.textContent = formatTime(customAudio.duration || 0);
      return;
    }
    const track = TRACKS[trackIndex];
    trackTitleEl.textContent = track.title;
    trackArtistEl.textContent = track.artist;
    musicDurationEl.textContent = formatTime(getTrackDurationSec(track));
  }

  function stopSynthTimers() {
    clearTimeout(musicStepTimer);
    clearInterval(musicProgressTimer);
  }

  function scheduleNextSynthNote() {
    if (!isMusicPlaying || usingCustomAudio) return;
    const track = TRACKS[trackIndex];
    const beatSec = 60 / track.tempo;
    if (musicNoteIdx >= track.notes.length) {
      trackIndex = (trackIndex + 1) % TRACKS.length;
      musicNoteIdx = 0;
      musicElapsed = 0;
      renderTrackMeta();
    }
    const currentTrack = TRACKS[trackIndex];
    const [noteName, beats] = currentTrack.notes[musicNoteIdx];
    const duration = beats * beatSec;
    const freq = NOTE_FREQ[noteName];
    if (freq) {
      sfx.playBell(freq, Math.min(1.1, duration * 1.15), 0.11, 0);
      if (musicNoteIdx % 4 === 0) {
        sfx.playTone(freq / 2, duration * 1.8, 'triangle', 0.045, 0);
      }
    }
    musicNoteIdx += 1;
    musicStepTimer = setTimeout(scheduleNextSynthNote, duration * 1000);
  }

  function startMusic() {
    isMusicPlaying = true;
    updatePlayButtonUI();
    if (usingCustomAudio && customAudio) {
      customAudio.volume = sfx.muted ? 0 : sfx.volume;
      customAudio.play().catch(() => {});
      return;
    }
    sfx.ensure();
    stopSynthTimers();
    scheduleNextSynthNote();
    musicProgressTimer = setInterval(() => {
      if (!isMusicPlaying || usingCustomAudio) return;
      const total = getTrackDurationSec(TRACKS[trackIndex]);
      musicElapsed = Math.min(total, musicElapsed + 0.25);
      musicCurrentEl.textContent = formatTime(musicElapsed);
      musicProgress.value = total > 0 ? String((musicElapsed / total) * 100) : '0';
    }, 250);
  }

  function pauseMusic() {
    isMusicPlaying = false;
    updatePlayButtonUI();
    stopSynthTimers();
    if (customAudio) customAudio.pause();
  }

  function switchTrack(delta) {
    usingCustomAudio = false;
    if (customAudio) customAudio.pause();
    trackIndex = (trackIndex + delta + TRACKS.length) % TRACKS.length;
    musicNoteIdx = 0;
    musicElapsed = 0;
    musicCurrentEl.textContent = '0:00';
    musicProgress.value = '0';
    renderTrackMeta();
    if (isMusicPlaying) {
      stopSynthTimers();
      scheduleNextSynthNote();
      musicProgressTimer = setInterval(() => {
        if (!isMusicPlaying || usingCustomAudio) return;
        const total = getTrackDurationSec(TRACKS[trackIndex]);
        musicElapsed = Math.min(total, musicElapsed + 0.25);
        musicCurrentEl.textContent = formatTime(musicElapsed);
        musicProgress.value = total > 0 ? String((musicElapsed / total) * 100) : '0';
      }, 250);
    }
  }

  musicPlayBtn.addEventListener('click', () => (isMusicPlaying ? pauseMusic() : startMusic()));
  musicPrevBtn.addEventListener('click', () => switchTrack(-1));
  musicNextBtn.addEventListener('click', () => switchTrack(1));

  musicProgress.addEventListener('input', () => {
    const pct = Number(musicProgress.value) / 100;
    if (usingCustomAudio && customAudio && customAudio.duration) {
      customAudio.currentTime = pct * customAudio.duration;
      musicCurrentEl.textContent = formatTime(customAudio.currentTime);
    } else {
      const track = TRACKS[trackIndex];
      const total = getTrackDurationSec(track);
      musicElapsed = pct * total;
      musicNoteIdx = Math.floor(pct * track.notes.length);
      musicCurrentEl.textContent = formatTime(musicElapsed);
    }
  });

  musicVolume.addEventListener('input', () => {
    const val = Number(musicVolume.value);
    sfx.setVolume(val);
    if (customAudio) customAudio.volume = sfx.muted ? 0 : val;
  });

  musicMuteBtn.addEventListener('click', () => {
    const nextMuted = !sfx.muted;
    sfx.setMuted(nextMuted);
    if (customAudio) customAudio.muted = nextMuted;
    musicVolIcon.innerHTML = nextMuted
      ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
      : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';
  });

  musicUpload.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customAudioUrl) URL.revokeObjectURL(customAudioUrl);
    customAudioUrl = URL.createObjectURL(file);
    if (!customAudio) {
      customAudio = new Audio();
      customAudio.addEventListener('timeupdate', () => {
        if (!usingCustomAudio || !customAudio.duration) return;
        musicCurrentEl.textContent = formatTime(customAudio.currentTime);
        musicProgress.value = String((customAudio.currentTime / customAudio.duration) * 100);
      });
      customAudio.addEventListener('loadedmetadata', () => renderTrackMeta());
      customAudio.addEventListener('ended', () => {
        pauseMusic();
      });
    }
    customAudio.src = customAudioUrl;
    usingCustomAudio = true;
    stopSynthTimers();
    trackTitleEl.textContent = file.name.replace(/\.[^.]+$/, '');
    trackArtistEl.textContent = 'Yuklangan audio fayl';
    startMusic();
    showToast('O‘z musiqangiz ijro etilmoqda!');
  });

  renderTrackMeta();

  let vizPhase = 0;
  function renderViz() {
    vizPhase += isMusicPlaying ? 0.14 : 0.03;
    vizCtx.clearRect(0, 0, 64, 36);
    const bars = 8;
    for (let i = 0; i < bars; i++) {
      const h = isMusicPlaying
        ? 8 + Math.abs(Math.sin(vizPhase + i * 0.7)) * 22
        : 4 + Math.abs(Math.sin(vizPhase + i * 0.5)) * 4;
      const x = 6 + i * 7;
      const y = 32 - h;
      vizCtx.fillStyle = i % 2 === 0 ? '#f4c95d' : '#8be0ff';
      vizCtx.fillRect(x, y, 4, h);
    }
    requestAnimationFrame(renderViz);
  }
  requestAnimationFrame(renderViz);

  /* =========================================================
     7. Interactive Christmas Tree Studio
     ========================================================= */
  const ORNAMENT_TYPES = [
    {
      id: 'ball-gold',
      label: 'Oltin shar',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><rect x="15" y="3" width="6" height="5" rx="1" fill="#d9a433"/><circle cx="18" cy="20" r="12" fill="url(#og)"/><defs><radialGradient id="og" cx="35%" cy="30%"><stop offset="0%" stop-color="#fff4bf"/><stop offset="65%" stop-color="#eab53d"/><stop offset="100%" stop-color="#8b5c0c"/></radialGradient></defs></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32"><rect x="15" y="2" width="6" height="5" rx="1" fill="#ffe18f"/><circle cx="18" cy="20" r="12" fill="#eab53d" stroke="#fff3c4" stroke-width="1"/><circle cx="13" cy="15" r="3" fill="rgba(255,255,255,0.65)"/></svg>',
    },
    {
      id: 'ball-red',
      label: 'Qizil shar',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><rect x="15" y="3" width="6" height="5" rx="1" fill="#f4c95d"/><circle cx="18" cy="20" r="12" fill="#d9385a" stroke="#ff9db2" stroke-width="1"/><circle cx="13" cy="15" r="3" fill="rgba(255,255,255,0.55)"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32"><rect x="15" y="2" width="6" height="5" rx="1" fill="#f4c95d"/><circle cx="18" cy="20" r="12" fill="#d9385a" stroke="#ff9db2" stroke-width="1"/><circle cx="13" cy="15" r="3" fill="rgba(255,255,255,0.55)"/></svg>',
    },
    {
      id: 'ball-ice',
      label: 'Muzrang shar',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><rect x="15" y="3" width="6" height="5" rx="1" fill="#dff6ff"/><circle cx="18" cy="20" r="12" fill="#3ab4e6" stroke="#c8f2ff" stroke-width="1"/><circle cx="13" cy="15" r="3" fill="rgba(255,255,255,0.65)"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32"><rect x="15" y="2" width="6" height="5" rx="1" fill="#dff6ff"/><circle cx="18" cy="20" r="12" fill="#3ab4e6" stroke="#c8f2ff" stroke-width="1"/><circle cx="13" cy="15" r="3" fill="rgba(255,255,255,0.65)"/></svg>',
    },
    {
      id: 'star-violet',
      label: 'Binafsha yulduz',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><polygon points="18,3 22,13 33,14 24,21 27,32 18,26 9,32 12,21 3,14 14,13" fill="#b794f4" stroke="#f0e7ff" stroke-width="1.2" stroke-linejoin="round"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="34" height="34"><polygon points="18,3 22,13 33,14 24,21 27,32 18,26 9,32 12,21 3,14 14,13" fill="#b794f4" stroke="#f0e7ff" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'bell',
      label: 'Qo‘ng‘iroq',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><path d="M18 5c-6 0-10 5-10 12v5l-3 4h26l-3-4v-5c0-7-4-12-10-12z" fill="#f4c95d" stroke="#fff3c4" stroke-width="1"/><circle cx="18" cy="29" r="3" fill="#d99721"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32"><path d="M18 5c-6 0-10 5-10 12v5l-3 4h26l-3-4v-5c0-7-4-12-10-12z" fill="#f4c95d" stroke="#fff3c4" stroke-width="1"/><circle cx="18" cy="29" r="3" fill="#d99721"/></svg>',
    },
    {
      id: 'snowflake',
      label: 'Qor parchasi',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28" stroke="#c8f2ff" stroke-width="2" stroke-linecap="round"><line x1="18" y1="4" x2="18" y2="32"/><line x1="6" y1="11" x2="30" y2="25"/><line x1="30" y1="11" x2="6" y2="25"/><circle cx="18" cy="18" r="3" fill="#fff"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32" stroke="#c8f2ff" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="4" x2="18" y2="32"/><line x1="6" y1="11" x2="30" y2="25"/><line x1="30" y1="11" x2="6" y2="25"/><circle cx="18" cy="18" r="3" fill="#fff"/></svg>',
    },
    {
      id: 'gift',
      label: 'Kichik sovg‘a',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28"><rect x="6" y="13" width="24" height="18" rx="3" fill="#e04f77" stroke="#ffd5e1" stroke-width="1"/><rect x="15" y="13" width="6" height="18" fill="#ffe18f"/><rect x="6" y="19" width="24" height="5" fill="#ffe18f"/><circle cx="15" cy="10" r="3" fill="none" stroke="#ffe18f" stroke-width="2"/><circle cx="21" cy="10" r="3" fill="none" stroke="#ffe18f" stroke-width="2"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="30" height="30"><rect x="6" y="13" width="24" height="18" rx="3" fill="#e04f77" stroke="#ffd5e1" stroke-width="1"/><rect x="15" y="13" width="6" height="18" fill="#ffe18f"/><rect x="6" y="19" width="24" height="5" fill="#ffe18f"/><circle cx="15" cy="10" r="3" fill="none" stroke="#ffe18f" stroke-width="2"/><circle cx="21" cy="10" r="3" fill="none" stroke="#ffe18f" stroke-width="2"/></svg>',
    },
    {
      id: 'candy',
      label: 'Tayoqcha',
      svg: '<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke-linecap="round"><path d="M22 30V13a5 5 0 1 0-10 0v2" stroke="#ffffff" stroke-width="5.5"/><path d="M22 30V13a5 5 0 1 0-10 0v2" stroke="#e03a5c" stroke-width="5.5" stroke-dasharray="4 5"/></svg>',
      renderSvg: () =>
        '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke-linecap="round"><path d="M22 30V13a5 5 0 1 0-10 0v2" stroke="#ffffff" stroke-width="5.5"/><path d="M22 30V13a5 5 0 1 0-10 0v2" stroke="#e03a5c" stroke-width="5.5" stroke-dasharray="4 5"/></svg>',
    },
  ];

  const LIGHT_PALETTES = {
    gold: ['#ffe79e', '#f4c95d', '#fff4cc', '#ffca4b'],
    rainbow: ['#ff6b8b', '#ffd97d', '#58e2b5', '#6bc8ff', '#b794f4'],
    ice: ['#e8faff', '#8be0ff', '#5cc5f2', '#c3f0ff'],
    festival: ['#ff5e7d', '#ffd97d', '#7ee3ff', '#c299ff'],
  };

  const LIGHT_POSITIONS = [
    [206, 148], [224, 158], [240, 161], [257, 158], [274, 148],
    [172, 238], [198, 250], [224, 256], [248, 256], [276, 250], [306, 238],
    [140, 330], [168, 344], [198, 353], [226, 357], [254, 357], [282, 352], [312, 344], [340, 330],
    [106, 424], [136, 440], [168, 450], [202, 456], [240, 458], [278, 456], [312, 450], [344, 440], [374, 424],
  ];

  const DEFAULT_ORNAMENTS = [
    { id: 'd1', type: 'ball-red', x: 50, y: 31 },
    { id: 'd2', type: 'ball-gold', x: 43, y: 41 },
    { id: 'd3', type: 'snowflake', x: 57, y: 42 },
    { id: 'd4', type: 'star-violet', x: 37, y: 55 },
    { id: 'd5', type: 'ball-ice', x: 50, y: 52 },
    { id: 'd6', type: 'bell', x: 63, y: 56 },
    { id: 'd7', type: 'ball-gold', x: 30, y: 72 },
    { id: 'd8', type: 'gift', x: 44, y: 71 },
    { id: 'd9', type: 'ball-red', x: 57, y: 73 },
    { id: 'd10', type: 'candy', x: 69, y: 71 },
    { id: 'd11', type: 'snowflake', x: 50, y: 63 },
  ];

  let activeOrnamentType = ORNAMENT_TYPES[0].id;
  let treeOrnaments = loadJSON(STORAGE_KEYS.ornaments, DEFAULT_ORNAMENTS);
  let selectedOrnamentId = null;
  let lightMode = loadJSON(STORAGE_KEYS.lightMode, 'gold');
  let lightsOn = loadJSON(STORAGE_KEYS.lightsOn, true);

  const treeCanvasWrap = document.getElementById('tree-canvas-wrap');
  const ornamentsLayer = document.getElementById('ornaments-layer');
  const treeLightsLayer = document.getElementById('tree-lights-layer');
  const paletteEl = document.getElementById('ornament-palette');
  const ornamentCountEl = document.getElementById('ornament-count');
  const selectedHintEl = document.getElementById('selected-ornament-hint');
  const toggleLightsBtn = document.getElementById('toggle-lights');
  const deleteSelectedBtn = document.getElementById('btn-delete-selected');

  function renderPalette() {
    paletteEl.innerHTML = '';
    ORNAMENT_TYPES.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-item${item.id === activeOrnamentType ? ' active' : ''}`;
      btn.innerHTML = `<span class="palette-icon">${item.svg}</span><span>${item.label}</span>`;
      btn.addEventListener('click', () => {
        activeOrnamentType = item.id;
        selectedHintEl.textContent = `${item.label} tanlandi — archaga bosing`;
        renderPalette();
      });
      paletteEl.appendChild(btn);
    });
  }

  function renderLights() {
    const palette = LIGHT_PALETTES[lightMode] || LIGHT_PALETTES.gold;
    const svgNS = 'http://www.w3.org/2000/svg';
    treeLightsLayer.innerHTML = '';
    LIGHT_POSITIONS.forEach(([x, y], idx) => {
      const color = palette[idx % palette.length];
      if (lightsOn) {
        const halo = document.createElementNS(svgNS, 'circle');
        halo.setAttribute('cx', x);
        halo.setAttribute('cy', y);
        halo.setAttribute('r', '10');
        halo.setAttribute('fill', color);
        halo.setAttribute('opacity', '0.28');
        halo.classList.add('tree-light-bulb', 'twinkle');
        halo.style.setProperty('--dur', `${1.2 + (idx % 5) * 0.32}s`);
        halo.style.setProperty('--delay', `${(idx * 0.14) % 1.8}s`);
        treeLightsLayer.appendChild(halo);
      }

      const bulb = document.createElementNS(svgNS, 'circle');
      bulb.setAttribute('cx', x);
      bulb.setAttribute('cy', y);
      bulb.setAttribute('r', '4.6');
      bulb.setAttribute('fill', lightsOn ? color : 'rgba(130, 148, 175, 0.35)');
      if (lightsOn) {
        bulb.classList.add('tree-light-bulb', 'twinkle');
        bulb.style.setProperty('--dur', `${1.2 + (idx % 5) * 0.32}s`);
        bulb.style.setProperty('--delay', `${(idx * 0.14) % 1.8}s`);
      }
      treeLightsLayer.appendChild(bulb);
    });

    toggleLightsBtn.textContent = lightsOn ? 'Yoqilgan' : 'O‘chirilgan';
    toggleLightsBtn.setAttribute('aria-pressed', String(lightsOn));
    document.querySelectorAll('#light-modes .mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === lightMode);
    });
  }

  function renderOrnaments() {
    ornamentsLayer.innerHTML = '';
    treeOrnaments.forEach((orn) => {
      const def = ORNAMENT_TYPES.find((t) => t.id === orn.type) || ORNAMENT_TYPES[0];
      const node = document.createElement('div');
      node.className = `tree-ornament${orn.id === selectedOrnamentId ? ' selected' : ''}`;
      node.style.left = `${orn.x}%`;
      node.style.top = `${orn.y}%`;
      node.setAttribute('role', 'button');
      node.setAttribute('tabindex', '0');
      node.setAttribute('aria-label', `${def.label} — sudrab suring yoki ikki marta bosib o‘chiring`);
      node.innerHTML = def.renderSvg();

      let dragging = false;
      let startX = 0;
      let startY = 0;
      let moved = false;

      node.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        selectedOrnamentId = orn.id;
        deleteSelectedBtn.disabled = false;
        node.setPointerCapture(e.pointerId);
        node.classList.add('dragging');
        document.querySelectorAll('.tree-ornament.selected').forEach((el) => el.classList.remove('selected'));
        node.classList.add('selected');
      });

      node.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 3) moved = true;
        const rect = treeCanvasWrap.getBoundingClientRect();
        const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
        const yPct = Math.max(12, Math.min(86, ((e.clientY - rect.top) / rect.height) * 100));
        orn.x = xPct;
        orn.y = yPct;
        node.style.left = `${xPct}%`;
        node.style.top = `${yPct}%`;
      });

      node.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        node.classList.remove('dragging');
        try {
          node.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        if (moved) {
          saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
        }
      });

      node.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        treeOrnaments = treeOrnaments.filter((o) => o.id !== orn.id);
        if (selectedOrnamentId === orn.id) {
          selectedOrnamentId = null;
          deleteSelectedBtn.disabled = true;
        }
        saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
        renderOrnaments();
        showToast('Bezak o‘chirildi.');
      });

      ornamentsLayer.appendChild(node);
    });

    ornamentCountEl.textContent = `${treeOrnaments.length} ta bezak`;
    deleteSelectedBtn.disabled = !selectedOrnamentId;
  }

  treeCanvasWrap.addEventListener('click', (e) => {
    if (e.target.closest('.tree-ornament')) return;
    const rect = treeCanvasWrap.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    const newOrn = {
      id: `o_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: activeOrnamentType,
      x: Math.max(10, Math.min(90, xPct)),
      y: Math.max(14, Math.min(84, yPct)),
    };
    treeOrnaments.push(newOrn);
    selectedOrnamentId = newOrn.id;
    saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
    sfx.playBell(880 + Math.random() * 240, 0.28, 0.06, 0);
    renderOrnaments();
  });

  document.querySelectorAll('#light-modes .mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      lightMode = btn.dataset.mode;
      saveJSON(STORAGE_KEYS.lightMode, lightMode);
      renderLights();
    });
  });

  toggleLightsBtn.addEventListener('click', () => {
    lightsOn = !lightsOn;
    saveJSON(STORAGE_KEYS.lightsOn, lightsOn);
    renderLights();
  });

  deleteSelectedBtn.addEventListener('click', () => {
    if (!selectedOrnamentId) return;
    treeOrnaments = treeOrnaments.filter((o) => o.id !== selectedOrnamentId);
    selectedOrnamentId = null;
    saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
    renderOrnaments();
    showToast('Tanlangan bezak o‘chirildi.');
  });

  document.getElementById('btn-clear-tree').addEventListener('click', () => {
    treeOrnaments = [];
    selectedOrnamentId = null;
    saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
    renderOrnaments();
    showToast('Archa tozalandi.');
  });

  document.getElementById('btn-auto-decorate').addEventListener('click', () => {
    const spots = [
      [50, 24], [46, 33], [55, 34], [40, 44], [50, 42], [60, 45],
      [35, 56], [46, 54], [55, 56], [65, 57], [28, 69], [39, 68],
      [50, 66], [61, 69], [72, 70], [23, 79], [36, 78], [50, 77], [64, 78], [76, 79],
    ];
    treeOrnaments = spots.map(([x, y], idx) => ({
      id: `auto_${idx}_${Date.now()}`,
      type: ORNAMENT_TYPES[idx % ORNAMENT_TYPES.length].id,
      x,
      y,
    }));
    selectedOrnamentId = null;
    saveJSON(STORAGE_KEYS.ornaments, treeOrnaments);
    sfx.playChimeUp();
    renderOrnaments();
    showToast('Archa bayramona bezatildi!');
  });

  renderPalette();
  renderLights();
  renderOrnaments();

  /* =========================================================
     8. Sky Wishes (Osmonga uchadigan tilaklar)
     ========================================================= */
  const DEFAULT_WISHES = [
    { id: 'w1', author: 'Malika', text: '2027-yilda barcha oilalarga tinchlik va fayz tilayman!' },
    { id: 'w2', author: 'Jamshid', text: 'Har bir kuningiz quvonch va yorug‘ orzularga to‘lsin!' },
    { id: 'w3', author: 'Dilnoza', text: 'Yangi yilda eng katta maqsadlarimiz amalga oshsin!' },
  ];

  let wishes = loadJSON(STORAGE_KEYS.wishes, DEFAULT_WISHES);
  const wishForm = document.getElementById('wish-form');
  const wishAuthorInput = document.getElementById('wish-author');
  const wishTextInput = document.getElementById('wish-text');
  const wishListEl = document.getElementById('wish-list');
  const wishCountEl = document.getElementById('wish-count');

  function renderWishes() {
    wishListEl.innerHTML = '';
    wishCountEl.textContent = `${wishes.length} ta tilak`;
    if (!wishes.length) {
      const empty = document.createElement('li');
      empty.className = 'wish-item';
      empty.textContent = 'Hozircha tilaklar yo‘q. Birinchi tilakni osmonga uchiring!';
      wishListEl.appendChild(empty);
      return;
    }

    wishes.forEach((w) => {
      const li = document.createElement('li');
      li.className = 'wish-item';

      const body = document.createElement('div');
      body.className = 'wish-item-body';
      const p = document.createElement('p');
      p.className = 'wish-item-text';
      p.textContent = escapeText(w.text);
      const meta = document.createElement('span');
      meta.className = 'wish-item-meta';
      meta.textContent = w.author ? `Muallif: ${w.author}` : 'Anonim tilak';
      body.append(p, meta);

      const actions = document.createElement('div');
      actions.className = 'wish-item-actions';

      const launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.className = 'btn btn-ghost btn-xs';
      launchBtn.textContent = 'Uchirish';
      launchBtn.addEventListener('click', () => {
        spawnFlyingWish(w.text, w.author);
        sfx.playChimeUp();
        showToast('Tilagingiz osmonga yo‘l oldi!');
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-xs';
      delBtn.textContent = 'O‘chirish';
      delBtn.addEventListener('click', () => {
        wishes = wishes.filter((x) => x.id !== w.id);
        saveJSON(STORAGE_KEYS.wishes, wishes);
        renderWishes();
      });

      actions.append(launchBtn, delBtn);
      li.append(body, actions);
      wishListEl.appendChild(li);
    });
  }

  wishForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = wishTextInput.value.trim();
    const author = wishAuthorInput.value.trim();
    if (!text) {
      wishTextInput.focus();
      showToast('Iltimos, avval tilak matnini yozing.');
      return;
    }
    const item = { id: `w_${Date.now()}`, author, text };
    wishes.unshift(item);
    wishes = wishes.slice(0, 20);
    saveJSON(STORAGE_KEYS.wishes, wishes);
    spawnFlyingWish(text, author);
    launchFirework(undefined, skyH * 0.25, false);
    sfx.playChimeUp();
    wishTextInput.value = '';
    renderWishes();
    showToast('Tilagingiz yulduzli osmonga uchirildi!');
  });

  renderWishes();

  /* =========================================================
     9. Shakeable Snow Globe (Silkitiladigan qor shari)
     ========================================================= */
  const GLOBE_FORTUNES = [
    '2027-yilda sizni kutilmagan quvonchli sayohat va yangi taassurotlar kutmoqda!',
    'Yaqinlaringiz davrasida ko‘p iliq xotiralar va mustahkam sog‘lik nasib etadi.',
    'Yangi yilda boshlagan har bir ezgu ishingiz baraka va muvaffaqiyat bilan yakunlanadi.',
    'Orzu qilgan maqsadingizga kutilganidan ham tezroq erishasiz!',
    'Uyingizda tinchlik, dasturxoningizda fayz va yuzingizda tabassum doimiy bo‘lsin.',
    'Bu yil ijodiy g‘oyalar, yangi do‘stlar va ilhomga boy bo‘ladi.',
  ];

  const globeEl = document.getElementById('snow-globe');
  const globeCanvas = document.getElementById('globe-canvas');
  const globeCtx = globeCanvas.getContext('2d');
  const globeFortuneEl = document.getElementById('globe-fortune');
  let globeSwirl = 0.2;
  let fortuneIdx = 0;

  const globeFlakes = Array.from({ length: 120 }, () => ({
    x: 20 + Math.random() * 240,
    y: 20 + Math.random() * 220,
    r: 1.2 + Math.random() * 2.5,
    vx: (Math.random() - 0.5) * 0.6,
    vy: 0.4 + Math.random() * 0.8,
  }));

  function shakeGlobe() {
    globeSwirl = 1.0;
    globeEl.classList.remove('shaking');
    void globeEl.offsetWidth;
    globeEl.classList.add('shaking');
    sfx.playGlobeShake();
    globeFlakes.forEach((f) => {
      f.vx = (Math.random() - 0.5) * 6.5;
      f.vy = -1.5 - Math.random() * 4.2;
    });
    globeFortuneEl.textContent = GLOBE_FORTUNES[fortuneIdx % GLOBE_FORTUNES.length];
    fortuneIdx += 1;
  }

  globeEl.addEventListener('click', shakeGlobe);
  globeEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      shakeGlobe();
    }
  });
  document.getElementById('btn-shake-globe').addEventListener('click', shakeGlobe);

  if (window.DeviceMotionEvent) {
    let lastShakeTime = 0;
    window.addEventListener('devicemotion', (e) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const force = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (force > 26 && Date.now() - lastShakeTime > 1200) {
        lastShakeTime = Date.now();
        shakeGlobe();
      }
    });
  }

  function renderGlobe() {
    const w = 280;
    const h = 280;
    globeCtx.clearRect(0, 0, w, h);

    // Sky gradient inside dome
    const skyG = globeCtx.createLinearGradient(0, 0, 0, h);
    skyG.addColorStop(0, '#0f1c45');
    skyG.addColorStop(0.55, '#1d2d66');
    skyG.addColorStop(1, '#312358');
    globeCtx.fillStyle = skyG;
    globeCtx.fillRect(0, 0, w, h);

    // Moon
    globeCtx.fillStyle = '#ffeeb3';
    globeCtx.beginPath();
    globeCtx.arc(204, 72, 22, 0, Math.PI * 2);
    globeCtx.fill();
    globeCtx.fillStyle = '#142352';
    globeCtx.beginPath();
    globeCtx.arc(213, 66, 20, 0, Math.PI * 2);
    globeCtx.fill();

    // Distant snowy hills
    globeCtx.fillStyle = '#b9d8ef';
    globeCtx.beginPath();
    globeCtx.ellipse(90, 212, 110, 46, 0, 0, Math.PI * 2);
    globeCtx.fill();

    globeCtx.fillStyle = '#e7f5ff';
    globeCtx.beginPath();
    globeCtx.ellipse(170, 228, 160, 56, 0, 0, Math.PI * 2);
    globeCtx.fill();

    // Miniature pine trees
    function drawMiniPine(tx, ty, s) {
      globeCtx.fillStyle = '#164d47';
      globeCtx.beginPath();
      globeCtx.moveTo(tx, ty - 42 * s);
      globeCtx.lineTo(tx - 16 * s, ty);
      globeCtx.lineTo(tx + 16 * s, ty);
      globeCtx.closePath();
      globeCtx.fill();

      globeCtx.beginPath();
      globeCtx.moveTo(tx, ty - 56 * s);
      globeCtx.lineTo(tx - 12 * s, ty - 24 * s);
      globeCtx.lineTo(tx + 12 * s, ty - 24 * s);
      globeCtx.closePath();
      globeCtx.fill();
    }
    drawMiniPine(72, 204, 0.9);
    drawMiniPine(96, 212, 0.65);
    drawMiniPine(208, 206, 0.85);

    // Cozy cabin
    globeCtx.fillStyle = '#5e3c24';
    globeCtx.fillRect(118, 164, 62, 42);
    globeCtx.fillStyle = '#f4f9ff';
    globeCtx.beginPath();
    globeCtx.moveTo(108, 166);
    globeCtx.lineTo(149, 134);
    globeCtx.lineTo(190, 166);
    globeCtx.closePath();
    globeCtx.fill();
    globeCtx.fillStyle = '#ffd97d';
    globeCtx.fillRect(130, 178, 14, 14);
    globeCtx.fillRect(154, 178, 14, 14);
    globeCtx.fillStyle = '#3b2414';
    globeCtx.fillRect(144, 184, 12, 22);

    // Warm window glow
    const winGlow = globeCtx.createRadialGradient(149, 185, 6, 149, 185, 44);
    winGlow.addColorStop(0, 'rgba(255, 217, 125, 0.4)');
    winGlow.addColorStop(1, 'rgba(255, 217, 125, 0)');
    globeCtx.fillStyle = winGlow;
    globeCtx.beginPath();
    globeCtx.arc(149, 185, 44, 0, Math.PI * 2);
    globeCtx.fill();

    // Swirling snow inside globe
    globeSwirl = Math.max(0.05, globeSwirl * 0.985);
    globeFlakes.forEach((f) => {
      if (!prefersReducedMotion) {
        f.x += f.vx;
        f.y += f.vy;
        f.vy += 0.04;
        f.vx *= 0.985;
        f.vy *= 0.98;
        if (globeSwirl > 0.25) {
          const dx = f.x - 140;
          const dy = f.y - 140;
          f.vx += -dy * 0.002 * globeSwirl;
          f.vy += dx * 0.0012 * globeSwirl;
        }
        if (f.y > 236) {
          if (globeSwirl > 0.18) {
            f.y = 20 + Math.random() * 60;
            f.x = 40 + Math.random() * 200;
            f.vy = 0.5 + Math.random() * 0.8;
          } else {
            f.y = 232;
            f.vy = 0;
            f.vx = 0;
          }
        }
        if (f.x < 18) f.vx = Math.abs(f.vx);
        if (f.x > 262) f.vx = -Math.abs(f.vx);
      }
      globeCtx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      globeCtx.beginPath();
      globeCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      globeCtx.fill();
    });

    requestAnimationFrame(renderGlobe);
  }
/* =========================================================
     10. Qorbobo va Qorqiz Video Player (Canvas Animation + File Upload)
     ========================================================= */
  const STORY_DURATION = 30;
  const storyCanvas = document.getElementById('story-canvas');
  const storyCtx = storyCanvas.getContext('2d');
  const customVideo = document.getElementById('custom-video');
  const videoViewport = document.getElementById('video-viewport');
  const videoCaption = document.getElementById('video-caption');
  const videoCenterPlay = document.getElementById('video-center-play');
  const videoPlayBtn = document.getElementById('video-play-btn');
  const videoSeek = document.getElementById('video-seek');
  const videoCurrent = document.getElementById('video-current');
  const videoDuration = document.getElementById('video-duration');
  const videoSoundBtn = document.getElementById('video-sound-btn');
  const videoUpload = document.getElementById('video-upload');
  const videoResetStory = document.getElementById('video-reset-story');

  let storyPlaying = false;
  let storyTime = 0;
  let lastStoryFrame = performance.now();
  let videoSoundOn = true;
  let usingCustomVideo = false;
  let customVideoUrl = null;
  let storyMusicTimer = null;
  let storyNoteStep = 0;

  /* Dialogue & Web Speech Engine for Qorbobo & Qorqiz */
  const STORY_DIALOGUE = [
    {
      start: 0,
      end: 5,
      speaker: 'qorbobo',
      label: 'Qorbobo',
      text: 'Salom, aziz do‘stlar! Men Qorbobo — sehrli o‘rmondan 2027-yil bayramiga yetib keldim!',
    },
    {
      start: 5,
      end: 10,
      speaker: 'qorqiz',
      label: 'Qorqiz',
      text: 'Assalomu alaykum! Men Qorqizman. Yangi yil kechangiz quvonch va mehrga to‘lsin!',
    },
    {
      start: 10,
      end: 15,
      speaker: 'qorbobo',
      label: 'Qorbobo',
      text: '2027-yil har bir xonadonga tinchlik, fayz-baraka va mustahkam sog‘lik olib kelsin!',
    },
    {
      start: 15,
      end: 20,
      speaker: 'qorqiz',
      label: 'Qorqiz',
      text: 'Qishki orzularingiz osmondagi yulduzlar kabi porlab, albatta amalga oshsin!',
    },
    {
      start: 20,
      end: 25,
      speaker: 'qorbobo',
      label: 'Qorbobo',
      text: 'Ho-ho-ho! Qani, salyutlarni yoqaylik va bayramni birga nishonlaylik!',
    },
    {
      start: 25,
      end: 30.1,
      speaker: 'qorqiz',
      label: 'Qorqiz',
      text: 'Yangi 2027-yil muborak bo‘lsin! Barchangizga baxtli va omadli yil tilaymiz!',
    },
  ];

  const speakQorboboBtn = document.getElementById('speak-qorbobo');
  const speakQorqizBtn = document.getElementById('speak-qorqiz');
  const speakBothBtn = document.getElementById('speak-both');
  const speakStopBtn = document.getElementById('speak-stop');
  const customSpeakForm = document.getElementById('custom-speak-form');
  const customSpeakInput = document.getElementById('custom-speak-input');

  const speechSupported = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  let availableVoices = [];
  let activeSpeaker = null; // 'qorbobo' | 'qorqiz' | null
  let activeSpeechText = '';
  let lastStoryLineIdx = -1;
  let manualSpeechTimer = null;
  let manualConversationQueue = [];
  let manualSpeaking = false;
  let mouthPhase = 0;

  function refreshVoices() {
    if (!speechSupported) return;
    availableVoices = window.speechSynthesis.getVoices() || [];
  }

  if (speechSupported) {
    refreshVoices();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }

  function pickVoice(speaker) {
    if (!availableVoices.length) return null;
    const byLang = (prefix) =>
      availableVoices.filter((v) => (v.lang || '').toLowerCase().startsWith(prefix));
    const pool =
      byLang('uz').length ? byLang('uz') :
      byLang('tr').length ? byLang('tr') :
      byLang('ru').length ? byLang('ru') :
      availableVoices;

    if (speaker === 'qorqiz') {
      return (
        pool.find((v) => /female|woman|yelda|irina|mila|anna|samantha|zira|alena|katya|filiz/i.test(v.name)) ||
        pool[Math.min(1, pool.length - 1)]
      );
    }
    return (
      pool.find((v) => /male|man|dmitry|pavel|tolga|ahmet|alex|daniel|david|yuri/i.test(v.name)) ||
      pool[0]
    );
  }

  function updateSpeakingButtons() {
    speakQorboboBtn.classList.toggle('is-speaking-qorbobo', activeSpeaker === 'qorbobo');
    speakQorqizBtn.classList.toggle('is-speaking-qorqiz', activeSpeaker === 'qorqiz');
    speakStopBtn.disabled = !activeSpeaker && !manualSpeaking;
  }

  function stopAllSpeech() {
    clearTimeout(manualSpeechTimer);
    manualConversationQueue = [];
    manualSpeaking = false;
    activeSpeaker = null;
    activeSpeechText = '';
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    updateSpeakingButtons();
  }

  function speakLine(speaker, text, onDone) {
    activeSpeaker = speaker;
    activeSpeechText = text;
    videoCaption.textContent = `${speaker === 'qorbobo' ? 'Qorbobo' : 'Qorqiz'}: “${text}”`;
    updateSpeakingButtons();

    const estDurationMs = Math.max(2400, Math.min(7200, text.length * 72));

    if (!videoSoundOn || !speechSupported) {
      clearTimeout(manualSpeechTimer);
      manualSpeechTimer = setTimeout(() => {
        if (activeSpeechText === text) {
          activeSpeaker = null;
          activeSpeechText = '';
          updateSpeakingButtons();
        }
        if (onDone) onDone();
      }, estDurationMs);
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }

    const utter = new SpeechSynthesisUtterance(text);
    const chosenVoice = pickVoice(speaker);
    if (chosenVoice) {
      utter.voice = chosenVoice;
      utter.lang = chosenVoice.lang;
    } else {
      utter.lang = 'tr-TR';
    }
    utter.volume = Math.max(0.2, Math.min(1, sfx.muted ? 0 : sfx.volume));
    if (speaker === 'qorbobo') {
      utter.pitch = 0.72;
      utter.rate = 0.88;
    } else {
      utter.pitch = 1.32;
      utter.rate = 1.02;
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(manualSpeechTimer);
      if (activeSpeechText === text) {
        activeSpeaker = null;
        activeSpeechText = '';
        updateSpeakingButtons();
      }
      if (onDone) onDone();
    };

    utter.onend = finish;
    utter.onerror = finish;
    // Safety fallback timer in case a browser never fires onend
    manualSpeechTimer = setTimeout(finish, estDurationMs + 2200);

    try {
      window.speechSynthesis.speak(utter);
    } catch {
      clearTimeout(manualSpeechTimer);
      manualSpeechTimer = setTimeout(finish, estDurationMs);
    }
  }

  function runManualQueue() {
    if (!manualConversationQueue.length) {
      manualSpeaking = false;
      updateSpeakingButtons();
      return;
    }
    manualSpeaking = true;
    const next = manualConversationQueue.shift();
    if (next.speaker === 'qorbobo') sfx.playBell(392, 0.35, 0.04, 0);
    else sfx.playBell(784, 0.35, 0.04, 0);
    speakLine(next.speaker, next.text, () => {
      if (!manualSpeaking) return;
      setTimeout(runManualQueue, 260);
    });
  }

  function triggerSingleSpeech(speaker, text) {
    if (usingCustomVideo) {
      showToast('Avval “Animatsiyaga qaytish” tugmasini bosing.');
      return;
    }
    if (storyPlaying) {
      storyPlaying = false;
      clearInterval(storyMusicTimer);
      setVideoPlayingUI(false);
    }
    stopAllSpeech();
    manualConversationQueue = [{ speaker, text }];
    runManualQueue();
  }

  const STORY_FLAKES = Array.from({ length: 85 }, () => ({
    x: Math.random() * 960,
    y: Math.random() * 540,
    r: 1.5 + Math.random() * 2.8,
    speed: 0.7 + Math.random() * 1.4,
  }));

  function getStoryLineIndex(t) {
    for (let i = 0; i < STORY_DIALOGUE.length; i++) {
      if (t >= STORY_DIALOGUE[i].start && t < STORY_DIALOGUE[i].end) return i;
    }
    return STORY_DIALOGUE.length - 1;
  }

  function getStoryCaption(t) {
    const line = STORY_DIALOGUE[getStoryLineIndex(t)];
    return `${line.label}: “${line.text}”`;
  }

  function syncChapterButtons(t) {
    const activeStart = t < 10 ? 0 : t < 20 ? 10 : 20;
    document.querySelectorAll('#video-chapters .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.time) === activeStart);
    });
  }

  function drawSpeechBubble(ctx, anchorX, anchorY, speaker, text) {
    const isSanta = speaker === 'qorbobo';
    const maxW = 290;
    const padX = 16;
    const padY = 12;
    const lineH = 19;

    ctx.save();
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxW - padX * 2 && current) {
        lines.push(current);
        current = words[i];
        if (lines.length === 3) break;
      } else {
        current = test;
      }
    }
    if (current && lines.length < 3) lines.push(current);
    if (lines.length === 3 && words.length > 14 && !lines[2].endsWith('…')) {
      lines[2] = `${lines[2].slice(0, Math.max(8, lines[2].length - 1))}…`;
    }

    const boxW = Math.max(
      170,
      Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2)
    );
    const boxH = lines.length * lineH + padY * 2 + 18;
    const boxX = Math.max(24, Math.min(936 - boxW, anchorX - boxW / 2));
    const boxY = Math.max(20, anchorY - boxH - 18);

    // Bubble card
    ctx.fillStyle = 'rgba(8, 14, 34, 0.9)';
    ctx.strokeStyle = isSanta ? '#f4c95d' : '#8be0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle
    const tailX = Math.max(boxX + 24, Math.min(boxX + boxW - 24, anchorX));
    ctx.fillStyle = 'rgba(8, 14, 34, 0.9)';
    ctx.beginPath();
    ctx.moveTo(tailX - 9, boxY + boxH - 1);
    ctx.lineTo(tailX, boxY + boxH + 14);
    ctx.lineTo(tailX + 9, boxY + boxH - 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailX - 9, boxY + boxH);
    ctx.lineTo(tailX, boxY + boxH + 14);
    ctx.lineTo(tailX + 9, boxY + boxH);
    ctx.stroke();

    // Speaker name
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = isSanta ? '#ffe18f' : '#9be6ff';
    ctx.fillText(isSanta ? 'Qorbobo' : 'Qorqiz', boxX + padX, boxY + 20);

    // Message lines
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#f4f7ff';
    lines.forEach((line, idx) => {
      ctx.fillText(line, boxX + padX, boxY + 39 + idx * lineH);
    });
    ctx.restore();
  }

  function drawStoryCharacterQorbobo(ctx, x, y, wavePhase, isTalking) {
    ctx.save();
    const bob = isTalking ? Math.sin(mouthPhase * 0.65) * 3 : 0;
    ctx.translate(x, y + bob);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 148 - bob, 56, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft speaking aura
    if (isTalking) {
      const aura = ctx.createRadialGradient(0, 10, 24, 0, 10, 118);
      aura.addColorStop(0, 'rgba(244, 201, 93, 0.24)');
      aura.addColorStop(1, 'rgba(244, 201, 93, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 10, 118, 0, Math.PI * 2);
      ctx.fill();
    }

    // Royal blue & gold coat
    const coatGrad = ctx.createLinearGradient(-50, 0, 50, 145);
    coatGrad.addColorStop(0, '#1e4ea8');
    coatGrad.addColorStop(1, '#10285e');
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(42, 0);
    ctx.lineTo(62, 146);
    ctx.lineTo(-62, 146);
    ctx.closePath();
    ctx.fill();

    // White fur trim
    ctx.fillStyle = '#f2f7ff';
    ctx.fillRect(-10, 0, 20, 146);
    ctx.beginPath();
    ctx.roundRect(-64, 132, 128, 18, 9);
    ctx.fill();

    // Gold sash
    ctx.fillStyle = '#f4c95d';
    ctx.fillRect(-48, 58, 96, 12);

    // Waving right arm
    ctx.save();
    ctx.translate(38, 18);
    ctx.rotate(-0.6 + Math.sin(wavePhase) * (isTalking ? 0.38 : 0.22));
    ctx.fillStyle = '#194391';
    ctx.beginPath();
    ctx.roundRect(0, -10, 48, 22, 10);
    ctx.fill();
    ctx.fillStyle = '#f2f7ff';
    ctx.beginPath();
    ctx.arc(46, 1, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Left arm holding staff
    ctx.fillStyle = '#194391';
    ctx.beginPath();
    ctx.roundRect(-72, 12, 42, 22, 10);
    ctx.fill();
    ctx.fillStyle = '#f2f7ff';
    ctx.beginPath();
    ctx.arc(-68, 24, 12, 0, Math.PI * 2);
    ctx.fill();

    // Magical staff
    ctx.strokeStyle = '#d9b56c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-68, 148);
    ctx.lineTo(-68, -68);
    ctx.stroke();
    const staffGlowR = isTalking ? 18 + Math.sin(mouthPhase) * 4 : 11;
    ctx.fillStyle = '#ffe596';
    ctx.beginPath();
    ctx.arc(-68, -74, staffGlowR * 0.72, 0, Math.PI * 2);
    ctx.fill();
    if (isTalking) {
      const sg = ctx.createRadialGradient(-68, -74, 4, -68, -74, 34);
      sg.addColorStop(0, 'rgba(255, 229, 150, 0.7)');
      sg.addColorStop(1, 'rgba(255, 229, 150, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(-68, -74, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head
    ctx.fillStyle = '#f7d2b5';
    ctx.beginPath();
    ctx.arc(0, -28, 26, 0, Math.PI * 2);
    ctx.fill();

    // Cheeks & eyes
    ctx.fillStyle = '#f09aa0';
    ctx.beginPath();
    ctx.arc(-11, -24, 5, 0, Math.PI * 2);
    ctx.arc(11, -24, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(-8, -32, 3, 0, Math.PI * 2);
    ctx.arc(8, -32, 3, 0, Math.PI * 2);
    ctx.fill();

    // Full white beard
    ctx.fillStyle = '#f8fbff';
    ctx.beginPath();
    ctx.moveTo(-26, -20);
    ctx.quadraticCurveTo(0, 62, 26, -20);
    ctx.quadraticCurveTo(0, -6, -26, -20);
    ctx.fill();

    // Animated speaking mouth
    const openAmt = isTalking ? 3 + Math.abs(Math.sin(mouthPhase * 1.15)) * 7 : 0;
    if (isTalking) {
      ctx.fillStyle = '#7a2538';
      ctx.beginPath();
      ctx.ellipse(0, -14, 8, openAmt, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#9c4d52';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -17, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Mustache
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-7, -18, 9, 4, -0.18, 0, Math.PI * 2);
    ctx.ellipse(7, -18, 9, 4, 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Tall blue winter hat
    ctx.fillStyle = '#1e4ea8';
    ctx.beginPath();
    ctx.moveTo(-30, -44);
    ctx.quadraticCurveTo(0, -96, 30, -44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2f7ff';
    ctx.beginPath();
    ctx.roundRect(-34, -52, 68, 16, 8);
    ctx.fill();

    ctx.restore();
  }

  function drawStoryCharacterQorqiz(ctx, x, y, wavePhase, isTalking) {
    ctx.save();
    const bob = isTalking ? Math.sin(mouthPhase * 0.72 + 1) * 3 : 0;
    ctx.translate(x, y + bob);

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 148 - bob, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft speaking aura
    if (isTalking) {
      const aura = ctx.createRadialGradient(0, 10, 20, 0, 10, 108);
      aura.addColorStop(0, 'rgba(139, 224, 255, 0.28)');
      aura.addColorStop(1, 'rgba(139, 224, 255, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 10, 108, 0, Math.PI * 2);
      ctx.fill();
    }

    // Icy blue fur-trimmed coat
    const dressG = ctx.createLinearGradient(-40, 0, 40, 146);
    dressG.addColorStop(0, '#6ed0f5');
    dressG.addColorStop(1, '#256fa8');
    ctx.fillStyle = dressG;
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.lineTo(28, 0);
    ctx.lineTo(54, 144);
    ctx.lineTo(-54, 144);
    ctx.closePath();
    ctx.fill();

    // Silver-white trim
    ctx.fillStyle = '#f0faff';
    ctx.fillRect(-7, 0, 14, 144);
    ctx.beginPath();
    ctx.roundRect(-56, 130, 112, 16, 8);
    ctx.fill();

    // Waving left arm
    ctx.save();
    ctx.translate(-28, 18);
    ctx.rotate(0.6 - Math.sin(wavePhase + 0.8) * (isTalking ? 0.42 : 0.22));
    ctx.fillStyle = '#5ac4ee';
    ctx.beginPath();
    ctx.roundRect(-42, -9, 44, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#f0faff';
    ctx.beginPath();
    ctx.arc(-42, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Right arm holding lantern
    ctx.fillStyle = '#5ac4ee';
    ctx.beginPath();
    ctx.roundRect(22, 14, 38, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffe18f';
    ctx.beginPath();
    ctx.arc(58, 38, 11, 0, Math.PI * 2);
    ctx.fill();
    const lanGlow = ctx.createRadialGradient(58, 38, 3, 58, 38, isTalking ? 56 : 42);
    lanGlow.addColorStop(0, 'rgba(255, 225, 143, 0.82)');
    lanGlow.addColorStop(1, 'rgba(255, 225, 143, 0)');
    ctx.fillStyle = lanGlow;
    ctx.beginPath();
    ctx.arc(58, 38, isTalking ? 56 : 42, 0, Math.PI * 2);
    ctx.fill();

    // Hair braid
    ctx.fillStyle = '#f6df98';
    ctx.beginPath();
    ctx.ellipse(24, 14, 8, 36, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#fce0cc';
    ctx.beginPath();
    ctx.arc(0, -24, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(-7, -27, 2.5, 0, Math.PI * 2);
    ctx.arc(7, -27, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Animated speaking mouth
    if (isTalking) {
      const openAmt = 2.6 + Math.abs(Math.sin(mouthPhase * 1.35)) * 5.8;
      ctx.fillStyle = '#a83457';
      ctx.beginPath();
      ctx.ellipse(0, -14, 6.2, openAmt, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#c84b6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -19, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Glittering Kokoshnik crown
    ctx.fillStyle = '#bcecff';
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.quadraticCurveTo(0, -82, 26, -34);
    ctx.lineTo(16, -36);
    ctx.quadraticCurveTo(0, -56, -16, -36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe599';
    ctx.beginPath();
    ctx.arc(0, -52, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderStoryFrame(t) {
    const w = 960;
    const h = 540;
    const sky = storyCtx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07102a');
    sky.addColorStop(0.55, '#192252');
    sky.addColorStop(1, '#2d1c4e');
    storyCtx.fillStyle = sky;
    storyCtx.fillRect(0, 0, w, h);

    // Stars
    for (let i = 0; i < 48; i++) {
      const sx = (i * 197 + 40) % w;
      const sy = (i * 89 + 20) % 280;
      const alpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i));
      storyCtx.fillStyle = `rgba(255,248,220,${alpha})`;
      storyCtx.beginPath();
      storyCtx.arc(sx, sy, (i % 3) * 0.7 + 1, 0, Math.PI * 2);
      storyCtx.fill();
    }

    // Golden full moon
    const moonG = storyCtx.createRadialGradient(740, 128, 12, 740, 128, 130);
    moonG.addColorStop(0, '#fff5cc');
    moonG.addColorStop(0.35, 'rgba(244, 201, 93, 0.45)');
    moonG.addColorStop(1, 'rgba(244, 201, 93, 0)');
    storyCtx.fillStyle = moonG;
    storyCtx.beginPath();
    storyCtx.arc(740, 128, 130, 0, Math.PI * 2);
    storyCtx.fill();
    storyCtx.fillStyle = '#ffebb0';
    storyCtx.beginPath();
    storyCtx.arc(740, 128, 52, 0, Math.PI * 2);
    storyCtx.fill();

    // Distant flying sleigh silhouette
    const sleighX = ((t * 48) % (w + 260)) - 130;
    const sleighY = 120 + Math.sin(t * 2.2) * 14;
    storyCtx.fillStyle = 'rgba(15, 22, 48, 0.85)';
    storyCtx.beginPath();
    storyCtx.roundRect(sleighX, sleighY, 46, 16, 6);
    storyCtx.fill();
    storyCtx.strokeStyle = 'rgba(244, 201, 93, 0.65)';
    storyCtx.lineWidth = 2;
    storyCtx.beginPath();
    storyCtx.moveTo(sleighX + 46, sleighY + 6);
    storyCtx.lineTo(sleighX + 86, sleighY + 2);
    storyCtx.stroke();
    storyCtx.fillStyle = 'rgba(20, 28, 58, 0.9)';
    storyCtx.beginPath();
    storyCtx.ellipse(sleighX + 94, sleighY + 2, 12, 6, 0, 0, Math.PI * 2);
    storyCtx.fill();

    // Fireworks in finale chapter (20s–30s)
    if (t >= 19.5) {
      for (let b = 0; b < 3; b++) {
        const bx = 220 + b * 260;
        const by = 115 + (b % 2) * 45;
        const local = ((t - 19.5 + b * 0.7) % 2.2) / 2.2;
        const radius = local * 88;
        const alpha = 1 - local;
        for (let k = 0; k < 14; k++) {
          const ang = (Math.PI * 2 * k) / 14;
          storyCtx.fillStyle = b === 1
            ? `rgba(139, 224, 255, ${alpha})`
            : `rgba(255, 217, 125, ${alpha})`;
          storyCtx.beginPath();
          storyCtx.arc(bx + Math.cos(ang) * radius, by + Math.sin(ang) * radius, 3.2, 0, Math.PI * 2);
          storyCtx.fill();
        }
      }
    }

    // Background snowy pines
    const pines = [80, 175, 260, 720, 815, 895];
    pines.forEach((px, i) => {
      const ph = 140 + (i % 2) * 45;
      storyCtx.fillStyle = '#0e3633';
      storyCtx.beginPath();
      storyCtx.moveTo(px, 415 - ph);
      storyCtx.lineTo(px - 58, 415);
      storyCtx.lineTo(px + 58, 415);
      storyCtx.closePath();
      storyCtx.fill();
    });

    // Snowy ground
    const groundG = storyCtx.createLinearGradient(0, 390, 0, h);
    groundG.addColorStop(0, '#c8e4f7');
    groundG.addColorStop(1, '#8fb8db');
    storyCtx.fillStyle = groundG;
    storyCtx.beginPath();
    storyCtx.moveTo(0, 410);
    storyCtx.quadraticCurveTo(480, 368, w, 410);
    storyCtx.lineTo(w, h);
    storyCtx.lineTo(0, h);
    storyCtx.closePath();
    storyCtx.fill();

    // Glowing "2027" floating crest
    storyCtx.font = '700 44px "Cormorant Garamond", Georgia, serif';
    storyCtx.textAlign = 'center';
    storyCtx.fillStyle = 'rgba(255, 232, 160, 0.92)';
    storyCtx.fillText('2027', 480, 96);

    // Characters: Qorbobo & Qorqiz
    const wave = t * 4.2 + mouthPhase * 0.16;
    drawStoryCharacterQorbobo(storyCtx, 392, 290, wave, activeSpeaker === 'qorbobo');
    drawStoryCharacterQorqiz(storyCtx, 574, 294, wave, activeSpeaker === 'qorqiz');

    // Speech bubble above active speaker
    if (activeSpeaker && activeSpeechText) {
      if (activeSpeaker === 'qorbobo') {
        drawSpeechBubble(storyCtx, 326, 200, 'qorbobo', activeSpeechText);
      } else {
        drawSpeechBubble(storyCtx, 636, 206, 'qorqiz', activeSpeechText);
      }
    }

    // Snowflakes
    storyCtx.fillStyle = 'rgba(255,255,255,0.85)';
    STORY_FLAKES.forEach((f) => {
      const fy = (f.y + (t + mouthPhase * 0.08) * f.speed * 42) % h;
      const fx = (f.x + Math.sin(t + f.y) * 14 + w) % w;
      storyCtx.beginPath();
      storyCtx.arc(fx, fy, f.r, 0, Math.PI * 2);
      storyCtx.fill();
    });
  }

  function startStoryMelody() {
    clearInterval(storyMusicTimer);
    if (!videoSoundOn || !storyPlaying || usingCustomVideo) return;
    const seq = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99];
    storyMusicTimer = setInterval(() => {
      if (!storyPlaying || !videoSoundOn || usingCustomVideo) return;
      // Keep music box soft under spoken dialogue
      const vol = activeSpeaker ? 0.025 : 0.055;
      sfx.playBell(seq[storyNoteStep % seq.length], 0.55, vol, 0);
      storyNoteStep += 1;
    }, 520);
  }

  function setVideoPlayingUI(playing) {
    videoPlayBtn.textContent = playing ? 'Pauza' : 'Ijro etish';
    videoCenterPlay.classList.toggle('hidden', playing || !!activeSpeaker);
  }

  function speakCurrentStoryLineIfNeeded(t) {
    const idx = getStoryLineIndex(t);
    if (idx !== lastStoryLineIdx) {
      lastStoryLineIdx = idx;
      const line = STORY_DIALOGUE[idx];
      speakLine(line.speaker, line.text);
    }
  }

  function toggleVideoPlayback() {
    if (usingCustomVideo) {
      if (customVideo.paused) {
        customVideo.play().catch(() => {});
        setVideoPlayingUI(true);
      } else {
        customVideo.pause();
        setVideoPlayingUI(false);
      }
      return;
    }
    stopAllSpeech();
    storyPlaying = !storyPlaying;
    lastStoryFrame = performance.now();
    if (storyPlaying) {
      if (storyTime >= STORY_DURATION - 0.1) {
        storyTime = 0;
        lastStoryLineIdx = -1;
      } else {
        lastStoryLineIdx = -1;
      }
      setVideoPlayingUI(true);
      startStoryMelody();
      speakCurrentStoryLineIfNeeded(storyTime);
    } else {
      clearInterval(storyMusicTimer);
      setVideoPlayingUI(false);
    }
  }

  function storyLoop(now) {
    const dt = (now - lastStoryFrame) / 1000;
    lastStoryFrame = now;
    if (activeSpeaker || storyPlaying) {
      mouthPhase += dt * 11;
    }
    if (!usingCustomVideo) {
      if (storyPlaying) {
        storyTime += dt;
        if (storyTime >= STORY_DURATION) {
          storyTime = STORY_DURATION;
          storyPlaying = false;
          lastStoryLineIdx = -1;
          clearInterval(storyMusicTimer);
          stopAllSpeech();
          setVideoPlayingUI(false);
        } else {
          videoSeek.value = String((storyTime / STORY_DURATION) * 100);
          videoCurrent.textContent = formatTime(storyTime);
          syncChapterButtons(storyTime);
          speakCurrentStoryLineIfNeeded(storyTime);
        }
      }
      videoCenterPlay.classList.toggle('hidden', storyPlaying || !!activeSpeaker);
      renderStoryFrame(storyTime);
    }
    requestAnimationFrame(storyLoop);
  }

  renderStoryFrame(0);
  requestAnimationFrame(storyLoop);

  videoPlayBtn.addEventListener('click', toggleVideoPlayback);
  videoCenterPlay.addEventListener('click', toggleVideoPlayback);

  speakQorboboBtn.addEventListener('click', () => {
    triggerSingleSpeech(
      'qorbobo',
      'Ho-ho-ho! Salom, aziz do‘stlar! 2027-yil barchangizga tinchlik, baraka va ulkan omad olib kelsin!'
    );
  });

  speakQorqizBtn.addEventListener('click', () => {
    triggerSingleSpeech(
      'qorqiz',
      'Assalomu alaykum! Men Qorqizman. Yangi 2027-yil muborak bo‘lsin, eng chiroyli orzularingiz ushalsin!'
    );
  });

  speakBothBtn.addEventListener('click', () => {
    if (usingCustomVideo) {
      showToast('Avval “Animatsiyaga qaytish” tugmasini bosing.');
      return;
    }
    if (storyPlaying) {
      storyPlaying = false;
      clearInterval(storyMusicTimer);
      setVideoPlayingUI(false);
    }
    stopAllSpeech();
    manualConversationQueue = [
      { speaker: 'qorbobo', text: 'Salom Qorqiz, 2027-yilga tayyormisan?' },
      { speaker: 'qorqiz', text: 'Albatta, Qorbobo! Barcha do‘stlarimizni bayram bilan tabriklaylik!' },
      { speaker: 'qorbobo', text: 'Yangi yilingiz qutlug‘ va barakali bo‘lsin, azizlar!' },
      { speaker: 'qorqiz', text: 'Har bir uyda baxt, quvonch va mehr hukmron bo‘lsin!' },
    ];
    runManualQueue();
  });

  speakStopBtn.addEventListener('click', () => {
    if (storyPlaying) {
      storyPlaying = false;
      clearInterval(storyMusicTimer);
      setVideoPlayingUI(false);
    }
    stopAllSpeech();
  });

  customSpeakForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const speaker = e.submitter?.dataset?.speaker || 'qorbobo';
    const text = customSpeakInput.value.trim();
    if (!text) {
      customSpeakInput.focus();
      showToast('Iltimos, avval aytish uchun matn yozing.');
      return;
    }
    triggerSingleSpeech(speaker, text);
  });

  document.getElementById('video-rewind').addEventListener('click', () => {
    if (usingCustomVideo) {
      customVideo.currentTime = Math.max(0, customVideo.currentTime - 5);
    } else {
      storyTime = Math.max(0, storyTime - 5);
      lastStoryLineIdx = -1;
      videoSeek.value = String((storyTime / STORY_DURATION) * 100);
      videoCurrent.textContent = formatTime(storyTime);
      videoCaption.textContent = getStoryCaption(storyTime);
      syncChapterButtons(storyTime);
      if (storyPlaying) speakCurrentStoryLineIfNeeded(storyTime);
    }
  });

  document.getElementById('video-forward').addEventListener('click', () => {
    if (usingCustomVideo) {
      customVideo.currentTime = Math.min(customVideo.duration || 0, customVideo.currentTime + 5);
    } else {
      storyTime = Math.min(STORY_DURATION, storyTime + 5);
      lastStoryLineIdx = -1;
      videoSeek.value = String((storyTime / STORY_DURATION) * 100);
      videoCurrent.textContent = formatTime(storyTime);
      videoCaption.textContent = getStoryCaption(storyTime);
      syncChapterButtons(storyTime);
      if (storyPlaying) speakCurrentStoryLineIfNeeded(storyTime);
    }
  });

  videoSeek.addEventListener('input', () => {
    const pct = Number(videoSeek.value) / 100;
    if (usingCustomVideo && customVideo.duration) {
      customVideo.currentTime = pct * customVideo.duration;
      videoCurrent.textContent = formatTime(customVideo.currentTime);
    } else {
      storyTime = pct * STORY_DURATION;
      lastStoryLineIdx = -1;
      videoCurrent.textContent = formatTime(storyTime);
      videoCaption.textContent = getStoryCaption(storyTime);
      syncChapterButtons(storyTime);
      if (storyPlaying) speakCurrentStoryLineIfNeeded(storyTime);
    }
  });

  videoSoundBtn.addEventListener('click', () => {
    videoSoundOn = !videoSoundOn;
    videoSoundBtn.textContent = videoSoundOn ? 'Ovoz: Yoqilgan' : 'Ovoz: O‘chirilgan';
    videoSoundBtn.setAttribute('aria-pressed', String(videoSoundOn));
    customVideo.muted = !videoSoundOn;
    if (!videoSoundOn) {
      clearInterval(storyMusicTimer);
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* ignore */
        }
      }
    } else if (storyPlaying && !usingCustomVideo) {
      startStoryMelody();
      lastStoryLineIdx = -1;
      speakCurrentStoryLineIfNeeded(storyTime);
    }
  });

  document.querySelectorAll('#video-chapters .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (usingCustomVideo) return;
      storyTime = Number(btn.dataset.time);
      lastStoryLineIdx = -1;
      videoSeek.value = String((storyTime / STORY_DURATION) * 100);
      videoCurrent.textContent = formatTime(storyTime);
      videoCaption.textContent = getStoryCaption(storyTime);
      syncChapterButtons(storyTime);
      if (storyPlaying) speakCurrentStoryLineIfNeeded(storyTime);
    });
  });

  videoUpload.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
    customVideoUrl = URL.createObjectURL(file);
    storyPlaying = false;
    clearInterval(storyMusicTimer);
    stopAllSpeech();
    usingCustomVideo = true;
    storyCanvas.hidden = true;
    customVideo.hidden = false;
    videoCaption.hidden = true;
    videoResetStory.hidden = false;
    customVideo.src = customVideoUrl;
    customVideo.muted = !videoSoundOn;
    customVideo.play().catch(() => {});
    setVideoPlayingUI(true);
    showToast('O‘z videongiz pleyerga yuklandi!');
  });

  customVideo.addEventListener('loadedmetadata', () => {
    videoDuration.textContent = formatTime(customVideo.duration || 0);
  });
  customVideo.addEventListener('timeupdate', () => {
    if (!usingCustomVideo || !customVideo.duration) return;
    videoCurrent.textContent = formatTime(customVideo.currentTime);
    videoSeek.value = String((customVideo.currentTime / customVideo.duration) * 100);
  });
  customVideo.addEventListener('ended', () => setVideoPlayingUI(false));

  videoResetStory.addEventListener('click', () => {
    customVideo.pause();
    stopAllSpeech();
    usingCustomVideo = false;
    customVideo.hidden = true;
    storyCanvas.hidden = false;
    videoCaption.hidden = false;
    videoResetStory.hidden = true;
    lastStoryLineIdx = -1;
    videoDuration.textContent = formatTime(STORY_DURATION);
    storyTime = 0;
    videoSeek.value = '0';
    videoCurrent.textContent = '0:00';
    setVideoPlayingUI(false);
  });

  window.addEventListener('beforeunload', stopAllSpeech);

  document.getElementById('video-fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (videoViewport.requestFullscreen) {
      videoViewport.requestFullscreen().catch(() => {});
    }
  });

  /* =========================================================
     11. Animated Gifts (Animatsiyali sovg‘alar)
     ========================================================= */
  const GIFTS = [
    {
      id: 'g1',
      theme: 'gift-theme-gold',
      label: 'Oltin quti',
      title: '2027-yilgi omad kartasi',
      text: 'Sehrli oltin qutidan siz uchun maxsus yil bashorati chiqdi. Istasangiz yana bir kartani ochib ko‘ring!',
    },
    {
      id: 'g2',
      theme: 'gift-theme-violet',
      label: 'Binafsha quti',
      title: 'VIP Orzular chiptasi 2027',
      text: 'Ismingizni yozing va 2027-yil uchun shaxsiy sehrli chiptangizni yuklab oling.',
    },
    {
      id: 'g3',
      theme: 'gift-theme-ice',
      label: 'Muzrang quti',
      title: 'Qishki topishmoq',
      text: 'To‘g‘ri javobni topib, maxsus bayram kodini oching va salyutlar yog‘dusidan bahramand bo‘ling!',
    },
    {
      id: 'g4',
      theme: 'gift-theme-crimson',
      label: 'Bayram qutisi',
      title: 'Sayohat manzili generatori',
      text: '2027-yilda qayerga sayohat qilishni xohlaysiz? Tugmani bosing va sehrli kompas sizga manzil tanlasin!',
    },
  ];

  const LUCKY_CARDS = [
    { text: 'Yangi yilda kutilmagan katta muvaffaqiyat va yangi imkoniyatlar eshigi ochiladi.', num: '07', day: 'Juma' },
    { text: 'Eng aziz orzularingizdan biri bahor oylaridayoq amalga oshadi.', num: '27', day: 'Yakshanba' },
    { text: 'Yangi do‘stlar, samimiy uchrashuvlar va quvonchli xabarlar sizni kutmoqda.', num: '14', day: 'Chorshanba' },
    { text: 'Moliyaviy baraka va ijodiy ilhom butun yil davomida hamrohingiz bo‘ladi.', num: '21', day: 'Seshanba' },
  ];

  const TRAVEL_DESTINATIONS = [
    { place: 'Samarqand', note: 'Qadimiy Registon chiroqlari va unutilmas tarixiy sayohat.' },
    { place: 'Istanbul', note: 'Bosfor bo‘yida issiq choy va ertaknamo shahar manzaralari.' },
    { place: 'Alp tog‘lari', note: 'Qorli cho‘qqilar, toza havo va qishki chang‘i sarguzashti.' },
    { place: 'Laplandiya', note: 'Shimol yog‘dusi ostida haqiqiy Qorbobo qishlog‘iga tashrif.' },
    { place: 'Tokio', note: 'Zamonaviy texnologiyalar va bahorgi sakura bog‘lari.' },
    { place: 'Buxoro', note: 'Sokin ko‘chalar, sharqona mehmondo‘stlik va iliq xotiralar.' },
  ];

  let openedGifts = new Set(loadJSON(STORAGE_KEYS.giftsOpened, []));
  const giftsGrid = document.getElementById('gifts-grid');
  const giftModal = document.getElementById('gift-modal');
  const giftModalBanner = document.getElementById('gift-modal-banner');
  const giftModalLabel = document.getElementById('gift-modal-label');
  const giftModalTitle = document.getElementById('gift-modal-title');
  const giftModalText = document.getElementById('gift-modal-text');
  const giftModalInteractive = document.getElementById('gift-modal-interactive');
  let luckyIdx = 0;

  function closeGiftModal() {
    giftModal.hidden = true;
  }

  function downloadVipTicket(ownerName) {
    const c = document.createElement('canvas');
    c.width = 1000;
    c.height = 460;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 1000, 460);
    bg.addColorStop(0, '#0b1433');
    bg.addColorStop(0.55, '#1d1647');
    bg.addColorStop(1, '#0d2642');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1000, 460);
    ctx.strokeStyle = '#f4c95d';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, 944, 404);
    ctx.fillStyle = '#ffe18f';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SEHRLI YANGI YIL · VIP CHIPTA', 70, 96);
    ctx.fillStyle = '#f4f7ff';
    ctx.font = '700 58px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(ownerName || 'Aziz Mehmon', 70, 192);
    ctx.fillStyle = '#b5c5e3';
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('2027-yilgi barcha ezgu orzularingiz ro‘yobi uchun amal qiladi.', 70, 260);
    ctx.fillStyle = '#8be0ff';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText('№ 2027-VIP-001', 70, 366);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe18f';
    ctx.font = '700 52px "JetBrains Mono", monospace';
    ctx.fillText('2027', 926, 370);
    const link = document.createElement('a');
    link.download = 'vip-chipta-2027.png';
    link.href = c.toDataURL('image/png');
    link.click();
    showToast('Shaxsiy 2027 VIP chiptangiz yuklab olindi!');
  }

  function buildGiftInteractive(gift) {
    giftModalInteractive.innerHTML = '';

    if (gift.id === 'g1') {
      const res = document.createElement('div');
      res.className = 'surprise-result';
      const meta = document.createElement('div');
      meta.className = 'surprise-meta';
      const showCard = () => {
        const card = LUCKY_CARDS[luckyIdx % LUCKY_CARDS.length];
        luckyIdx += 1;
        res.textContent = `“${card.text}”`;
        meta.textContent = `Omadli raqam: ${card.num} · Omadli kun: ${card.day}`;
      };
      showCard();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary btn-sm';
      btn.textContent = 'Yangi bashorat ochish';
      btn.addEventListener('click', () => {
        showCard();
        sfx.playBell(987, 0.35, 0.08, 0);
      });
      giftModalInteractive.append(res, meta, btn);
    } else if (gift.id === 'g2') {
      const row = document.createElement('div');
      row.className = 'surprise-input-row';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 34;
      input.placeholder = 'Ismingizni kiriting...';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = 'Chiptani yuklab olish';
      btn.addEventListener('click', () => {
        downloadVipTicket(input.value.trim());
        sfx.playChimeUp();
      });
      row.append(input, btn);
      giftModalInteractive.appendChild(row);
    } else if (gift.id === 'g3') {
      const q = document.createElement('div');
      q.className = 'surprise-result';
      q.textContent = 'Topishmoq: Osmondan tushadi, qo‘lga olsangiz eriydi, quyosh chiqsa g‘oyib bo‘ladi. Bu nima?';
      const opts = document.createElement('div');
      opts.className = 'surprise-options';
      const feedback = document.createElement('div');
      feedback.className = 'surprise-meta';
      feedback.textContent = 'Javobni tanlang:';

      ['Yomg‘ir', 'Qor parchasi', 'Bulut'].forEach((label) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-ghost btn-sm';
        b.textContent = label;
        b.addEventListener('click', () => {
          if (label === 'Qor parchasi') {
            feedback.textContent = 'To‘g‘ri! Maxsus bayram kodingiz: SEHRLI-2027';
            sfx.playGiftOpen();
            launchFireworkSalvo(3, false);
          } else {
            feedback.textContent = 'Yana bir bor urinib ko‘ring — bu qishda yog‘adi!';
            sfx.playHit();
          }
        });
        opts.appendChild(b);
      });
      giftModalInteractive.append(q, opts, feedback);
    } else {
      const res = document.createElement('div');
      res.className = 'surprise-result';
      res.textContent = 'Manzil hali tanlanmagan.';
      const note = document.createElement('div');
      note.className = 'surprise-meta';
      note.textContent = 'Sehrli kompasni ishga tushiring.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = 'Manzilni aniqlash';
      btn.addEventListener('click', () => {
        btn.disabled = true;
        let ticks = 0;
        const spin = setInterval(() => {
          const pick = TRAVEL_DESTINATIONS[Math.floor(Math.random() * TRAVEL_DESTINATIONS.length)];
          res.textContent = pick.place;
          note.textContent = pick.note;
          ticks += 1;
          if (ticks >= 10) {
            clearInterval(spin);
            btn.disabled = false;
            sfx.playChimeUp();
            launchFirework(undefined, skyH * 0.25, false);
          }
        }, 70);
      });
      giftModalInteractive.append(res, note, btn);
    }
  }

  function openGiftModal(gift) {
    giftModalBanner.className = `gift-modal-banner ${gift.theme}`;
    giftModalLabel.textContent = `${gift.label} ochildi`;
    giftModalTitle.textContent = gift.title;
    giftModalText.textContent = gift.text;
    buildGiftInteractive(gift);
    giftModal.hidden = false;
  }

  function renderGifts() {
    giftsGrid.innerHTML = '';
    GIFTS.forEach((gift) => {
      const isOpened = openedGifts.has(gift.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `gift-box-card ${gift.theme}${isOpened ? ' opened' : ''}`;
      card.innerHTML = `
        <div class="gift-box" aria-hidden="true">
          <div class="gift-glow"></div>
          <div class="gift-lid">
            <div class="gift-bow"></div>
            <div class="gift-ribbon-lid"></div>
          </div>
          <div class="gift-body">
            <div class="gift-ribbon-v"></div>
          </div>
        </div>
        <span class="gift-label">${gift.label}</span>
        <span class="gift-status">${isOpened ? 'Ochilgan · qayta ochish' : 'Ochish uchun bosing'}</span>
      `;

      card.addEventListener('click', () => {
        const wasNew = !openedGifts.has(gift.id);
        openedGifts.add(gift.id);
        saveJSON(STORAGE_KEYS.giftsOpened, Array.from(openedGifts));
        if (wasNew) {
          const rect = card.getBoundingClientRect();
          launchFirework(rect.left + rect.width / 2, rect.top + 40, false);
          sfx.playGiftOpen();
        } else {
          sfx.playBell(880, 0.3, 0.08, 0);
        }
        renderGifts();
        openGiftModal(gift);
      });

      giftsGrid.appendChild(card);
    });
  }

  document.getElementById('btn-reset-gifts').addEventListener('click', () => {
    openedGifts.clear();
    saveJSON(STORAGE_KEYS.giftsOpened, []);
    closeGiftModal();
    renderGifts();
    showToast('Barcha sovg‘alar qayta o‘raldi.');
  });

  document.getElementById('gift-modal-close').addEventListener('click', closeGiftModal);
  document.getElementById('gift-modal-done').addEventListener('click', closeGiftModal);
  document.getElementById('gift-modal-backdrop').addEventListener('click', closeGiftModal);
  document.getElementById('gift-modal-firework').addEventListener('click', () => {
    launchFireworkSalvo(4, true);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !giftModal.hidden) closeGiftModal();
  });

  renderGifts();

  /* =========================================================
     12. Greeting Card Composer & Saved Cards (Tabriklar)
     ========================================================= */
  const TEMPLATES = [
    'Yangi 2027-yil sizga sog‘lik, baxt, tinchlik va barcha ezgu orzularingizning ro‘yobini olib kelsin!',
    'Qishning eng iliq kechasida sizga cheksiz quvonch, fayz-baraka va ulkan zafarlar tilayman!',
    '2027-yil hayotingizdagi eng yorqin, unutilmas va muvaffaqiyatli yil bo‘lib qolsin!',
  ];
  let templateIdx = 0;

  const grFrom = document.getElementById('gr-from');
  const grTo = document.getElementById('gr-to');
  const grMessage = document.getElementById('gr-message');
  const postcardPreview = document.getElementById('postcard-preview');
  const previewTo = document.getElementById('preview-to');
  const previewFrom = document.getElementById('preview-from');
  const previewMessage = document.getElementById('preview-message');
  const savedGreetingsGrid = document.getElementById('saved-greetings-grid');
  const savedCountEl = document.getElementById('saved-count');

  let activeCardTheme = 'gold';
  let savedGreetings = loadJSON(STORAGE_KEYS.greetings, []);

  function updateCardPreview() {
    previewTo.textContent = grTo.value.trim() ? `${grTo.value.trim()}ga` : 'Aziz do‘stimga';
    previewFrom.textContent = grFrom.value.trim() ? `— ${grFrom.value.trim()}` : 'Samimiy tilaklar bilan';
    previewMessage.textContent =
      grMessage.value.trim() || TEMPLATES[0];
    postcardPreview.className = `postcard postcard-${activeCardTheme}`;
  }

  [grFrom, grTo, grMessage].forEach((el) => el.addEventListener('input', updateCardPreview));

  document.querySelectorAll('#theme-picker .theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCardTheme = btn.dataset.theme;
      document.querySelectorAll('#theme-picker .theme-btn').forEach((b) => b.classList.toggle('active', b === btn));
      updateCardPreview();
    });
  });

  document.getElementById('btn-template').addEventListener('click', () => {
    grMessage.value = TEMPLATES[templateIdx % TEMPLATES.length];
    templateIdx += 1;
    updateCardPreview();
  });

  function renderSavedGreetings() {
    savedCountEl.textContent = `${savedGreetings.length} ta tabrik`;
    savedGreetingsGrid.innerHTML = '';
    if (!savedGreetings.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-note';
      empty.textContent = 'Hozircha saqlangan tabriklar yo‘q. Yuqoridagi forma orqali birinchi tabriknomangizni saqlang.';
      savedGreetingsGrid.appendChild(empty);
      return;
    }

    savedGreetings.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'saved-card';

      const body = document.createElement('div');
      const h4 = document.createElement('h4');
      h4.textContent = item.to ? `${item.to}ga` : 'Aziz do‘stimga';
      const p = document.createElement('p');
      p.textContent = item.message;
      const meta = document.createElement('span');
      meta.className = 'saved-card-meta';
      meta.textContent = `${item.from || 'Anonim'} · ${item.date}`;
      body.append(h4, p, meta);

      const actions = document.createElement('div');
      actions.className = 'saved-card-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn btn-ghost btn-xs';
      loadBtn.textContent = 'Yuklash';
      loadBtn.addEventListener('click', () => {
        grFrom.value = item.from || '';
        grTo.value = item.to || '';
        grMessage.value = item.message || '';
        activeCardTheme = item.theme || 'gold';
        document.querySelectorAll('#theme-picker .theme-btn').forEach((b) =>
          b.classList.toggle('active', b.dataset.theme === activeCardTheme)
        );
        updateCardPreview();
        postcardPreview.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-xs';
      delBtn.textContent = 'O‘chirish';
      delBtn.addEventListener('click', () => {
        savedGreetings = savedGreetings.filter((x) => x.id !== item.id);
        saveJSON(STORAGE_KEYS.greetings, savedGreetings);
        renderSavedGreetings();
        showToast('Tabrik o‘chirildi.');
      });

      actions.append(loadBtn, delBtn);
      card.append(body, actions);
      savedGreetingsGrid.appendChild(card);
    });
  }

  document.getElementById('greeting-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const message = grMessage.value.trim();
    if (!message) {
      grMessage.focus();
      showToast('Iltimos, tabrik matnini kiriting.');
      return;
    }
    const entry = {
      id: `gr_${Date.now()}`,
      from: grFrom.value.trim(),
      to: grTo.value.trim(),
      message,
      theme: activeCardTheme,
      date: new Date().toLocaleDateString('uz-UZ'),
    };
    savedGreetings.unshift(entry);
    saveJSON(STORAGE_KEYS.greetings, savedGreetings);
    sfx.playChimeUp();
    renderSavedGreetings();
    showToast('Tabriknoma muvaffaqiyatli saqlandi!');
  });

  document.getElementById('btn-copy-card').addEventListener('click', async () => {
    const text = `${previewTo.textContent}\n\n${previewMessage.textContent}\n\n${previewFrom.textContent} (Sehrli 2027)`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Tabrik matni nusxalandi!');
    } catch {
      showToast('Matnni nusxalashda xatolik yuz berdi.');
    }
  });

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(/\s+/);
    let line = '';
    let curY = y;
    for (let i = 0; i < words.length; i++) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) ctx.fillText(line, x, curY);
  }

  document.getElementById('btn-download-card').addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 760;
    const c = canvas.getContext('2d');
    const palettes = {
      gold: ['#101936', '#090e22', 'rgba(244,201,93,0.28)'],
      ice: ['#0d213a', '#081326', 'rgba(139,224,255,0.28)'],
      violet: ['#211545', '#0f0a24', 'rgba(167,139,250,0.3)'],
      royal: ['#2e1125', '#100c20', 'rgba(219,76,114,0.3)'],
    };
    const [c1, c2, glow] = palettes[activeCardTheme] || palettes.gold;
    const bg = c.createLinearGradient(0, 0, 1200, 760);
    bg.addColorStop(0, c1);
    bg.addColorStop(1, c2);
    c.fillStyle = bg;
    c.fillRect(0, 0, 1200, 760);

    const g = c.createRadialGradient(240, 160, 40, 240, 160, 560);
    g.addColorStop(0, glow);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(0, 0, 1200, 760);

    c.strokeStyle = 'rgba(255, 232, 166, 0.35)';
    c.lineWidth = 3;
    c.strokeRect(56, 56, 1088, 648);

    c.fillStyle = '#f4c95d';
    c.font = '600 28px "Plus Jakarta Sans", sans-serif';
    c.fillText('YANGI 2027-YIL MUBORAK', 110, 148);

    c.fillStyle = '#f4f7ff';
    c.font = '700 66px "Cormorant Garamond", Georgia, serif';
    c.fillText(previewTo.textContent, 110, 246);

    c.fillStyle = '#eaf1ff';
    c.font = '400 36px "Plus Jakarta Sans", sans-serif';
    wrapCanvasText(c, previewMessage.textContent, 110, 340, 980, 54);

    c.fillStyle = '#b5c5e3';
    c.font = '600 30px "Plus Jakarta Sans", sans-serif';
    c.fillText(previewFrom.textContent, 110, 628);

    c.fillStyle = '#ffe18f';
    c.font = '700 54px "JetBrains Mono", monospace';
    c.textAlign = 'right';
    c.fillText('2027', 1090, 634);

    const link = document.createElement('a');
    link.download = 'tabrik-sehrli-2027.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Tabriknoma PNG rasm qilib yuklab olindi!');
  });

  updateCardPreview();
  renderSavedGreetings();

  /* =========================================================
     13. Winter Mini-Game: Yulduz ovchisi 2027
     ========================================================= */
  const gameCanvas = document.getElementById('game-canvas');
  const gameCtx = gameCanvas.getContext('2d');
  const gameOverlay = document.getElementById('game-overlay');
  const gameOverlayTitle = document.getElementById('game-overlay-title');
  const gameOverlayDesc = document.getElementById('game-overlay-desc');
  const gameStartBtn = document.getElementById('game-start-btn');
  const gamePauseBtn = document.getElementById('game-pause-btn');
  const gameScoreEl = document.getElementById('game-score');
  const gameBestEl = document.getElementById('game-best');
  const gameComboEl = document.getElementById('game-combo');
  const gameLevelEl = document.getElementById('game-level');
  const gameLivesEl = document.getElementById('game-lives');

  const GW = 900;
  const GH = 460;
  let gameState = 'MENU'; // MENU | PLAYING | PAUSED | GAME_OVER
  let score = 0;
  let bestScore = loadJSON(STORAGE_KEYS.bestScore, 0);
  let combo = 1;
  let lives = 3;
  let level = 1;
  let playerX = GW / 2;
  const playerW = 112;
  const playerY = GH - 52;
  let items = [];
  let popups = [];
  let gameParticles = [];
  let spawnAcc = 0;
  let lastGameTime = performance.now();
  const keys = { left: false, right: false };

  gameBestEl.textContent = String(bestScore);

  function updateHUD() {
    gameScoreEl.textContent = String(score);
    gameBestEl.textContent = String(bestScore);
    gameComboEl.textContent = `x${combo}`;
    gameLevelEl.textContent = String(level);
    gameLivesEl.textContent = `${lives} / 3`;
  }

  function resetGame() {
    score = 0;
    combo = 1;
    lives = 3;
    level = 1;
    playerX = GW / 2;
    items = [];
    popups = [];
    gameParticles = [];
    spawnAcc = 0;
    updateHUD();
  }

  function startGame() {
    resetGame();
    gameState = 'PLAYING';
    gameOverlay.hidden = true;
    gamePauseBtn.disabled = false;
    gamePauseBtn.textContent = 'Pauza';
    lastGameTime = performance.now();
    sfx.playChimeUp();
  }

  function togglePause() {
    if (gameState === 'PLAYING') {
      gameState = 'PAUSED';
      gamePauseBtn.textContent = 'Davom ettirish';
      gameOverlayTitle.textContent = 'O‘yin pauzada';
      gameOverlayDesc.textContent = `Hozirgi natija: ${score} ball`;
      gameStartBtn.textContent = 'Davom ettirish';
      gameOverlay.hidden = false;
    } else if (gameState === 'PAUSED') {
      gameState = 'PLAYING';
      gamePauseBtn.textContent = 'Pauza';
      gameOverlay.hidden = true;
      lastGameTime = performance.now();
    }
  }

  function endGame() {
    gameState = 'GAME_OVER';
    gamePauseBtn.disabled = true;
    if (score > bestScore) {
      bestScore = score;
      saveJSON(STORAGE_KEYS.bestScore, bestScore);
    }
    updateHUD();
    gameOverlayTitle.textContent = 'O‘yin tugadi!';
    gameOverlayDesc.textContent = `Yig‘ilgan ball: ${score} · Rekord: ${bestScore}`;
    gameStartBtn.textContent = 'Qayta o‘ynash';
    gameOverlay.hidden = false;
    launchFireworkSalvo(2, false);
  }

  function spawnGameItem() {
    const r = Math.random();
    let type = 'star';
    if (r < 0.22 + Math.min(0.16, level * 0.02)) type = 'icicle';
    else if (r < 0.34) type = 'crystal';
    else if (r < 0.5) type = 'gift';
    items.push({
      type,
      x: 42 + Math.random() * (GW - 84),
      y: -26,
      vy: 155 + level * 26 + Math.random() * 85,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 2.4,
    });
  }

  function burstGameParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.2;
      const spd = 60 + Math.random() * 140;
      gameParticles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1, color });
    }
  }

  function drawGameBackground() {
    const g = gameCtx.createLinearGradient(0, 0, 0, GH);
    g.addColorStop(0, '#070e28');
    g.addColorStop(1, '#1a1a46');
    gameCtx.fillStyle = g;
    gameCtx.fillRect(0, 0, GW, GH);

    // Subtle stars
    for (let i = 0; i < 36; i++) {
      gameCtx.fillStyle = 'rgba(255,250,220,0.45)';
      gameCtx.beginPath();
      gameCtx.arc((i * 151) % GW, (i * 73) % (GH - 80), (i % 2) + 1, 0, Math.PI * 2);
      gameCtx.fill();
    }

    // Snowy floor
    gameCtx.fillStyle = 'rgba(210, 236, 255, 0.14)';
    gameCtx.fillRect(0, GH - 24, GW, 24);
  }

  function drawPlayerBasket() {
    const x = playerX;
    const y = playerY;
    const glow = gameCtx.createRadialGradient(x, y, 8, x, y, 68);
    glow.addColorStop(0, 'rgba(244, 201, 93, 0.28)');
    glow.addColorStop(1, 'transparent');
    gameCtx.fillStyle = glow;
    gameCtx.beginPath();
    gameCtx.arc(x, y, 68, 0, Math.PI * 2);
    gameCtx.fill();

    // Sleigh / basket body
    gameCtx.fillStyle = '#c88e25';
    gameCtx.beginPath();
    gameCtx.moveTo(x - playerW / 2, y - 10);
    gameCtx.lineTo(x + playerW / 2, y - 10);
    gameCtx.lineTo(x + playerW / 2 - 14, y + 20);
    gameCtx.lineTo(x - playerW / 2 + 14, y + 20);
    gameCtx.closePath();
    gameCtx.fill();

    // Rim highlight
    gameCtx.fillStyle = '#ffe599';
    gameCtx.beginPath();
    gameCtx.roundRect(x - playerW / 2 - 4, y - 14, playerW + 8, 9, 4);
    gameCtx.fill();
  }

  function drawGameItem(it) {
    gameCtx.save();
    gameCtx.translate(it.x, it.y);
    gameCtx.rotate(it.rot);

    if (it.type === 'star') {
      gameCtx.fillStyle = '#ffd97d';
      gameCtx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 18 : 8;
        const a = (Math.PI * i) / 5 - Math.PI / 2;
        if (i === 0) gameCtx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else gameCtx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      gameCtx.closePath();
      gameCtx.fill();
    } else if (it.type === 'crystal') {
      gameCtx.fillStyle = '#8be0ff';
      gameCtx.beginPath();
      gameCtx.moveTo(0, -18);
      gameCtx.lineTo(14, 0);
      gameCtx.lineTo(0, 18);
      gameCtx.lineTo(-14, 0);
      gameCtx.closePath();
      gameCtx.fill();
    } else if (it.type === 'gift') {
      gameCtx.fillStyle = '#e04f77';
      gameCtx.fillRect(-14, -14, 28, 28);
      gameCtx.fillStyle = '#ffe18f';
      gameCtx.fillRect(-4, -14, 8, 28);
      gameCtx.fillRect(-14, -4, 28, 8);
    } else {
      gameCtx.fillStyle = '#473059';
      gameCtx.strokeStyle = '#ff7a8a';
      gameCtx.lineWidth = 2;
      gameCtx.beginPath();
      gameCtx.moveTo(0, -18);
      gameCtx.lineTo(15, 0);
      gameCtx.lineTo(0, 20);
      gameCtx.lineTo(-15, 0);
      gameCtx.closePath();
      gameCtx.fill();
      gameCtx.stroke();
    }
    gameCtx.restore();
  }

  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastGameTime) / 1000);
    lastGameTime = now;

    drawGameBackground();

    if (gameState === 'PLAYING') {
      const speed = 520;
      if (keys.left) playerX -= speed * dt;
      if (keys.right) playerX += speed * dt;
      playerX = Math.max(playerW / 2 + 8, Math.min(GW - playerW / 2 - 8, playerX));

      const spawnInterval = Math.max(0.45, 1.05 - level * 0.06);
      spawnAcc += dt;
      if (spawnAcc >= spawnInterval) {
        spawnAcc = 0;
        spawnGameItem();
      }

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;
        it.rot += it.vr * dt;

        // Check catch
        const hitX = Math.abs(it.x - playerX) < playerW / 2 + 12;
        const hitY = it.y >= playerY - 22 && it.y <= playerY + 20;
        if (hitX && hitY) {
          items.splice(i, 1);
          if (it.type === 'icicle') {
            lives -= 1;
            combo = 1;
            sfx.playHit();
            burstGameParticles(it.x, it.y, '#ff7a8a');
            popups.push({ x: it.x, y: it.y, text: '-1 jon', color: '#ff7a8a', life: 1 });
            updateHUD();
            if (lives <= 0) {
              endGame();
              break;
            }
          } else {
            const base = it.type === 'crystal' ? 25 : it.type === 'gift' ? 15 : 10;
            const gained = base * combo;
            score += gained;
            combo = Math.min(5, combo + 1);
            level = 1 + Math.floor(score / 180);
            sfx.playCatch(it.type !== 'star');
            const color = it.type === 'crystal' ? '#8be0ff' : it.type === 'gift' ? '#ff9db2' : '#ffe18f';
            burstGameParticles(it.x, it.y, color);
            popups.push({ x: it.x, y: it.y, text: `+${gained}`, color, life: 1 });
            updateHUD();
          }
          continue;
        }

        if (it.y > GH + 30) {
          items.splice(i, 1);
          if (it.type !== 'icicle') {
            combo = 1;
            updateHUD();
          }
        }
      }
    }

    items.forEach(drawGameItem);
    drawPlayerBasket();

    // Particles
    for (let i = gameParticles.length - 1; i >= 0; i--) {
      const p = gameParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.2;
      if (p.life <= 0) {
        gameParticles.splice(i, 1);
        continue;
      }
      gameCtx.globalAlpha = p.life;
      gameCtx.fillStyle = p.color;
      gameCtx.beginPath();
      gameCtx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      gameCtx.fill();
    }
    gameCtx.globalAlpha = 1;

    // Popups
    gameCtx.font = '700 18px "JetBrains Mono", monospace';
    gameCtx.textAlign = 'center';
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 48 * dt;
      pop.life -= dt * 1.3;
      if (pop.life <= 0) {
        popups.splice(i, 1);
        continue;
      }
      gameCtx.globalAlpha = pop.life;
      gameCtx.fillStyle = pop.color;
      gameCtx.fillText(pop.text, pop.x, pop.y);
    }
    gameCtx.globalAlpha = 1;

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);

  gameStartBtn.addEventListener('click', () => {
    if (gameState === 'PAUSED') togglePause();
    else startGame();
  });
  gamePauseBtn.addEventListener('click', togglePause);

  function movePlayerToClientX(clientX) {
    if (gameState !== 'PLAYING') return;
    const rect = gameCanvas.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * GW;
    playerX = Math.max(playerW / 2 + 8, Math.min(GW - playerW / 2 - 8, relX));
  }

  gameCanvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.buttons > 0) movePlayerToClientX(e.clientX);
  });
  gameCanvas.addEventListener('pointerdown', (e) => movePlayerToClientX(e.clientX));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  const leftBtn = document.getElementById('game-left-btn');
  const rightBtn = document.getElementById('game-right-btn');
  leftBtn.addEventListener('pointerdown', () => (keys.left = true));
  leftBtn.addEventListener('pointerup', () => (keys.left = false));
  leftBtn.addEventListener('pointerleave', () => (keys.left = false));
  rightBtn.addEventListener('pointerdown', () => (keys.right = true));
  rightBtn.addEventListener('pointerup', () => (keys.right = false));
  rightBtn.addEventListener('pointerleave', () => (keys.right = false));

  updateHUD();
})();
  requestAnimationFrame(renderGlobe);
