/**
 * نُور القرآن | NOOR AL-QURAN
 * atmosphere.js - محرك الأجواء الروحانية التفاعلي (السماء المرصعة بالنجوم، الشهب الهادئة، المطر الحي، والهلال)
 */

const Atmosphere = {
  canvas: null,
  ctx: null,
  width: 0,
  height: 0,
  dpr: 1,
  mode: 'both', // 'both' | 'stars' | 'rain' | 'clear'
  stars: [],
  shootingStars: [],
  raindrops: [],
  splashes: [],
  animationFrameId: null,
  isReducedMotion: false,
  isPaused: false,
  starsOpacity: 1,
  rainOpacity: 1,
  nextShootingStarAt: 0,

  init() {
    this.mode = localStorage.getItem('noor_ambiance_mode') || 'both';
    this.starsOpacity = (this.mode === 'both' || this.mode === 'stars') ? 1 : 0;
    this.rainOpacity = (this.mode === 'both' || this.mode === 'rain') ? 1 : 0;
    this.checkReducedMotion();
    this.createCanvas();
    this.initParticles();
    this.bindEvents();
    this.syncButtonStates();
    this.startLoop();
  },

  checkReducedMotion() {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.isReducedMotion = mq.matches;
    mq.addEventListener('change', (e) => {
      this.isReducedMotion = e.matches;
      if (this.isReducedMotion) {
        this.stopLoop();
        this.drawStatic();
      } else {
        this.startLoop();
      }
    });
  },

  createCanvas() {
    let cvs = document.getElementById('sky-canvas');
    if (!cvs) {
      cvs = document.createElement('canvas');
      cvs.id = 'sky-canvas';
      cvs.className = 'sky-canvas';
      document.body.prepend(cvs);
    }
    this.canvas = cvs;
    this.ctx = cvs.getContext('2d', { alpha: true });
    this.resize();
  },

  resize() {
    if (!this.canvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.initParticles();
  },

  initParticles() {
    const isMobile = this.width < 768;

    // 1. النجوم - طبقات عمق متعددة وتدرجات دافئة
    const starCount = isMobile ? 65 : 155;
    this.stars = [];
    for (let i = 0; i < starCount; i++) {
      const tier = Math.random();
      let size, speedY, baseAlpha, isBright;

      if (tier < 0.48) {
        size = Math.random() * 0.7 + 0.75;
        speedY = Math.random() * 0.1 + 0.06;
        baseAlpha = Math.random() * 0.35 + 0.28;
        isBright = false;
      } else if (tier < 0.84) {
        size = Math.random() * 1.05 + 1.3;
        speedY = Math.random() * 0.16 + 0.12;
        baseAlpha = Math.random() * 0.3 + 0.55;
        isBright = false;
      } else {
        size = Math.random() * 1.3 + 2.2;
        speedY = Math.random() * 0.22 + 0.16;
        baseAlpha = Math.random() * 0.2 + 0.78;
        isBright = true;
      }

      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size,
        speedY,
        speedX: (Math.random() - 0.5) * 0.06,
        baseAlpha,
        twinkleSpeed: Math.random() * 0.025 + 0.014,
        twinkleOffset: Math.random() * Math.PI * 2,
        isBright,
        hasCross: isBright && Math.random() > 0.35
      });
    }

    // 2. قطرات المطر الروحانية
    const rainCount = isMobile ? 30 : 70;
    this.raindrops = [];
    for (let i = 0; i < rainCount; i++) {
      const depth = Math.random();
      let length, speedY, width, alpha;

      if (depth < 0.55) {
        length = Math.random() * 8 + 10;
        speedY = Math.random() * 2 + 4.0;
        width = 0.75;
        alpha = Math.random() * 0.09 + 0.09;
      } else if (depth < 0.85) {
        length = Math.random() * 10 + 14;
        speedY = Math.random() * 2.5 + 5.5;
        width = 0.95;
        alpha = Math.random() * 0.11 + 0.17;
      } else {
        length = Math.random() * 12 + 19;
        speedY = Math.random() * 3 + 7.2;
        width = 1.25;
        alpha = Math.random() * 0.12 + 0.24;
      }

      this.raindrops.push({
        x: Math.random() * (this.width + 140) - 70,
        y: Math.random() * this.height,
        length,
        speedY,
        width,
        alpha,
        slant: 0.11
      });
    }

    this.splashes = [];
    this.shootingStars = [];
    this.nextShootingStarAt = performance.now() + 4500 + Math.random() * 6000;
  },

  syncButtonStates() {
    document.querySelectorAll('.btn-ambiance-mode').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === this.mode);
    });
  },

  setMode(newMode) {
    this.mode = newMode;
    localStorage.setItem('noor_ambiance_mode', newMode);
    this.syncButtonStates();

    if (this.mode === 'clear' && window.Sound && Sound.isRainPlaying) {
      Sound.stopRainSound(false);
    }
  },

  startLoop() {
    if (this.isReducedMotion) {
      this.drawStatic();
      return;
    }

    const render = (time) => {
      if (!this.isPaused) {
        this.updateAndDraw(time);
      }
      this.animationFrameId = requestAnimationFrame(render);
    };

    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = requestAnimationFrame(render);
  },

  stopLoop() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  },

  clearCanvas() {
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  },

  spawnShootingStar() {
    const startX = Math.random() * this.width * 0.75 + this.width * 0.15;
    const startY = Math.random() * this.height * 0.35 + 20;
    const angle = (Math.PI * 0.68) + (Math.random() - 0.5) * 0.22;
    const speed = 7 + Math.random() * 4.5;

    this.shootingStars.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      length: 55 + Math.random() * 45,
      alpha: 0.95,
      life: 1.0
    });
  },

  updateAndDraw(time) {
    if (!this.ctx) return;

    // انتقال سلس لنسبة الشفافية عند تبديل الوضع
    const targetStars = (this.mode === 'stars' || this.mode === 'both') ? 1 : 0;
    const targetRain = (this.mode === 'rain' || this.mode === 'both') ? 1 : 0;
    this.starsOpacity += (targetStars - this.starsOpacity) * 0.06;
    this.rainOpacity += (targetRain - this.rainOpacity) * 0.06;

    this.ctx.clearRect(0, 0, this.width, this.height);

    if (this.starsOpacity < 0.01 && this.rainOpacity < 0.01) {
      return;
    }

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

    // 0. الهلال المضيء في الوضع الليلي
    if (isDark && this.starsOpacity > 0.02) {
      this.ctx.save();
      this.ctx.globalAlpha = this.starsOpacity;
      this.drawCelestialMoon(time);
      this.ctx.restore();
    }

    // 1. النجوم والشهب
    if (this.starsOpacity > 0.02) {
      const starRgb = isDark ? '255, 248, 222' : '205, 160, 45';
      this.ctx.save();
      this.ctx.globalAlpha = this.starsOpacity;

      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        s.y += s.speedY;
        s.x += s.speedX;

        if (s.y > this.height + 10) {
          s.y = -10;
          s.x = Math.random() * this.width;
        }
        if (s.x > this.width + 10) s.x = -10;
        if (s.x < -10) s.x = this.width + 10;

        const twinkle = Math.sin(time * 0.0012 * s.twinkleSpeed * 100 + s.twinkleOffset);
        const currentAlpha = Math.max(0.12, Math.min(1.0, s.baseAlpha + twinkle * 0.35));

        if (s.isBright) {
          const glowGrad = this.ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.size * 3.8);
          glowGrad.addColorStop(0, `rgba(${starRgb}, ${currentAlpha * 0.58})`);
          glowGrad.addColorStop(1, `rgba(${starRgb}, 0)`);
          this.ctx.fillStyle = glowGrad;
          this.ctx.beginPath();
          this.ctx.arc(s.x, s.y, s.size * 3.8, 0, Math.PI * 2);
          this.ctx.fill();
        }

        this.ctx.beginPath();
        this.ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        this.ctx.fillStyle = `rgba(${starRgb}, ${currentAlpha})`;
        this.ctx.fill();

        if (s.hasCross && currentAlpha > 0.75) {
          const crossLen = s.size * 3.0;
          this.ctx.strokeStyle = `rgba(${starRgb}, ${currentAlpha * 0.45})`;
          this.ctx.lineWidth = 0.85;
          this.ctx.beginPath();
          this.ctx.moveTo(s.x - crossLen, s.y);
          this.ctx.lineTo(s.x + crossLen, s.y);
          this.ctx.moveTo(s.x, s.y - crossLen);
          this.ctx.lineTo(s.x, s.y + crossLen);
          this.ctx.stroke();
        }
      }

      // شهب سماوية لطيفة متفرقة في الوضع الليلي
      if (isDark) {
        if (time > this.nextShootingStarAt && this.shootingStars.length < 2) {
          this.spawnShootingStar();
          this.nextShootingStarAt = time + 8000 + Math.random() * 11000;
        }

        for (let i = this.shootingStars.length - 1; i >= 0; i--) {
          const sh = this.shootingStars[i];
          sh.x += sh.vx;
          sh.y += sh.vy;
          sh.life -= 0.022;
          sh.alpha = Math.max(0, sh.life);

          if (sh.life <= 0) {
            this.shootingStars.splice(i, 1);
            continue;
          }

          const mag = Math.hypot(sh.vx, sh.vy) || 1;
          const tailX = sh.x - (sh.vx / mag) * sh.length;
          const tailY = sh.y - (sh.vy / mag) * sh.length;

          const grad = this.ctx.createLinearGradient(sh.x, sh.y, tailX, tailY);
          grad.addColorStop(0, `rgba(255, 248, 222, ${sh.alpha * 0.9})`);
          grad.addColorStop(0.35, `rgba(229, 185, 69, ${sh.alpha * 0.45})`);
          grad.addColorStop(1, 'rgba(229, 185, 69, 0)');

          this.ctx.strokeStyle = grad;
          this.ctx.lineWidth = 1.6;
          this.ctx.lineCap = 'round';
          this.ctx.beginPath();
          this.ctx.moveTo(sh.x, sh.y);
          this.ctx.lineTo(tailX, tailY);
          this.ctx.stroke();
        }
      }

      this.ctx.restore();
    }

    // 2. المطر ورذاذ الأسفل
    if (this.rainOpacity > 0.02) {
      const rainBaseColor = isDark ? '215, 245, 240' : '110, 160, 150';
      this.ctx.save();
      this.ctx.globalAlpha = this.rainOpacity;
      this.ctx.lineCap = 'round';

      for (let i = 0; i < this.raindrops.length; i++) {
        const r = this.raindrops[i];
        r.y += r.speedY;
        r.x += r.speedY * r.slant;

        if (r.y > this.height) {
          if (Math.random() > 0.62 && this.splashes.length < 28) {
            this.splashes.push({
              x: r.x,
              y: this.height - 4,
              radius: Math.random() * 2.5 + 1,
              alpha: r.alpha * 0.7,
              life: 1.0
            });
          }

          r.y = -r.length - 10;
          r.x = Math.random() * (this.width + 140) - 70;
        }

        this.ctx.lineWidth = r.width;
        this.ctx.strokeStyle = `rgba(${rainBaseColor}, ${r.alpha})`;

        this.ctx.beginPath();
        this.ctx.moveTo(r.x, r.y);
        this.ctx.lineTo(r.x + (r.length * r.slant), r.y + r.length);
        this.ctx.stroke();
      }

      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const sp = this.splashes[i];
        sp.radius += 0.38;
        sp.life -= 0.095;
        sp.alpha *= 0.88;

        if (sp.life <= 0 || sp.alpha <= 0.02) {
          this.splashes.splice(i, 1);
          continue;
        }

        this.ctx.beginPath();
        this.ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
        this.ctx.strokeStyle = `rgba(${rainBaseColor}, ${sp.alpha})`;
        this.ctx.lineWidth = 0.8;
        this.ctx.stroke();
      }

      this.ctx.restore();
    }
  },

  drawCelestialMoon(time) {
    const isMobile = this.width < 768;
    const moonX = isMobile ? this.width - 55 : this.width - 110;
    const moonY = 85 + Math.sin(time * 0.0007) * 7;
    const moonR = isMobile ? 22 : 31;

    const halo = this.ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 2.9);
    halo.addColorStop(0, 'rgba(235, 195, 85, 0.22)');
    halo.addColorStop(0.5, 'rgba(197, 155, 39, 0.08)');
    halo.addColorStop(1, 'rgba(197, 155, 39, 0)');

    this.ctx.fillStyle = halo;
    this.ctx.beginPath();
    this.ctx.arc(moonX, moonY, moonR * 2.9, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(255, 245, 210, 0.9)';
    this.ctx.shadowColor = 'rgba(235, 195, 85, 0.6)';
    this.ctx.shadowBlur = 12;
    this.ctx.fill();

    this.ctx.globalCompositeOperation = 'destination-out';
    this.ctx.beginPath();
    this.ctx.arc(moonX - (moonR * 0.55), moonY - (moonR * 0.25), moonR * 0.92, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  },

  drawStatic() {
    this.clearCanvas();
    if (!this.ctx || this.mode === 'clear') return;
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const starRgb = isDark ? '255, 248, 222' : '205, 160, 45';

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      this.ctx.beginPath();
      this.ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      this.ctx.fillStyle = `rgba(${starRgb}, ${s.baseAlpha * 0.8})`;
      this.ctx.fill();
    }
  },

  bindEvents() {
    window.addEventListener('resize', () => this.resize(), { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isPaused = document.hidden;
      if (window.Sound && typeof Sound.duckAmbient === 'function') {
        Sound.duckAmbient(document.hidden);
      }
    });

    document.querySelectorAll('.btn-ambiance-mode').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setMode(btn.dataset.mode);
        if (window.Sound) Sound.playUIClick();
      });
    });
  }
};

window.Atmosphere = Atmosphere;
