/**
 * نُور القرآن | NOOR AL-QURAN
 * sound.js - محرك المؤثرات الصوتية الروحانية والطبيعية (Studio Web Audio Engine)
 * توليد أصوات طبيعية متقدمة داخل المتصفح مع تنسيق كامل بين التلاوة والأذان والخلفيات الروحانية
 */

const Sound = {
  ctx: null,
  isMuted: false,
  masterVolume: 0.85,
  rainVolume: 0.35,
  uiVolume: 0.45,
  tasbeehVolume: 0.65,
  pageTurnVolume: 0.5,
  ambientType: 'rain', // 'rain' | 'fountain' | 'night'
  isRainPlaying: false,
  isAmbientDucked: false,
  ambientNodes: null,
  rainGainNode: null,
  dropletTimer: null,
  hasUserInteracted: false,
  _noiseBuffer: null,

  init() {
    this.loadPreferences();
    this.bindAutoplayUnlock();
    this.syncExternalAudioStates();
    this.updateMuteUI();
  },

  loadPreferences() {
    try {
      const saved = localStorage.getItem('noor_sound_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.isMuted !== undefined) this.isMuted = !!parsed.isMuted;
        if (parsed.masterVolume !== undefined && !isNaN(parsed.masterVolume)) this.masterVolume = parseFloat(parsed.masterVolume);
        if (parsed.rainVolume !== undefined && !isNaN(parsed.rainVolume)) this.rainVolume = parseFloat(parsed.rainVolume);
        if (parsed.uiVolume !== undefined && !isNaN(parsed.uiVolume)) this.uiVolume = parseFloat(parsed.uiVolume);
        if (parsed.pageTurnVolume !== undefined && !isNaN(parsed.pageTurnVolume)) this.pageTurnVolume = parseFloat(parsed.pageTurnVolume);
        if (parsed.tasbeehVolume !== undefined && !isNaN(parsed.tasbeehVolume)) this.tasbeehVolume = parseFloat(parsed.tasbeehVolume);
        if (parsed.ambientType) this.ambientType = parsed.ambientType;
        if (parsed.isRainPlaying !== undefined) this.isRainPlaying = !!parsed.isRainPlaying;
      }
    } catch (e) {
      console.warn('Could not load sound preferences:', e);
    }
  },

  savePreferences() {
    try {
      localStorage.setItem('noor_sound_settings', JSON.stringify({
        isMuted: this.isMuted,
        masterVolume: this.masterVolume,
        rainVolume: this.rainVolume,
        uiVolume: this.uiVolume,
        pageTurnVolume: this.pageTurnVolume,
        tasbeehVolume: this.tasbeehVolume,
        ambientType: this.ambientType,
        isRainPlaying: this.isRainPlaying
      }));
    } catch (e) {
      console.warn('Could not save sound preferences:', e);
    }
  },

  getContext() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  getSharedNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    // إنشاء بافر ستيريو غني بطول 6 ثوانٍ يمزج بين Pink و Brown noise لتجنب التكرار المسموع
    const bufferSize = ctx.sampleRate * 6;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let brown = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Pink noise (Paul Kellet)
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;

        // Brown noise دافئ
        brown = (brown + 0.02 * white) / 1.02;
        data[i] = Math.max(-1, Math.min(1, pink * 0.55 + brown * 2.1));
      }
      // معالجة حواف البافر (Crossfade) لمنع أي نقرة عند التكرار
      const fadeLen = Math.floor(ctx.sampleRate * 0.05);
      for (let i = 0; i < fadeLen; i++) {
        const t = i / fadeLen;
        data[i] = data[i] * t + data[bufferSize - fadeLen + i] * (1 - t);
      }
    }

    this._noiseBuffer = buffer;
    return buffer;
  },

  bindAutoplayUnlock() {
    const unlock = () => {
      this.hasUserInteracted = true;
      const ctx = this.getContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (this.isRainPlaying && !this.isMuted && !this.ambientNodes) {
        this.startRainSound();
      }
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };

    window.addEventListener('click', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
  },

  syncExternalAudioStates() {
    if (window.Quran && Quran.audio) {
      Quran.audio.muted = this.isMuted;
      Quran.audio.volume = this.masterVolume * (Quran.volume !== undefined ? Quran.volume : 1);
    }
    if (window.Prayer && Prayer.adhanAudio) {
      Prayer.adhanAudio.muted = this.isMuted;
      const adhanSettingVol = window.Settings ? (Settings.get('adhanVolume') ?? 1) : 1;
      Prayer.adhanAudio.volume = Math.max(0, Math.min(1, this.masterVolume * adhanSettingVol));
    }
  },

  /**
   * تنسيق الصوت بين المصادر الخارجية (القرآن الكريم والأذان)
   */
  onExternalAudioStart(source) {
    if (source === 'adhan') {
      if (window.Quran && Quran.isPlaying) {
        Quran.pauseAudio();
      }
      this.duckAmbient(true);
    } else if (source === 'quran') {
      if (window.Prayer && Prayer.adhanAudio && !Prayer.adhanAudio.paused) {
        Prayer.stopAdhan();
      }
    }
  },

  onExternalAudioStop(source) {
    if (source === 'adhan') {
      this.duckAmbient(false);
    }
  },

  duckAmbient(shouldDuck) {
    this.isAmbientDucked = !!shouldDuck;
    if (this.rainGainNode && this.ctx && this.ambientNodes) {
      const target = this.getAmbientTargetGain();
      this.rainGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  },

  getAmbientTargetGain() {
    const baseScale = this.ambientType === 'night' ? 0.22 : (this.ambientType === 'fountain' ? 0.28 : 0.32);
    const duckFactor = this.isAmbientDucked ? 0.25 : 1.0;
    return this.rainVolume * this.masterVolume * baseScale * duckFactor;
  },

  /**
   * كتم أو تفعيل كل الأصوات
   */
  toggleMasterMute() {
    this.isMuted = !this.isMuted;
    this.savePreferences();

    if (this.isMuted) {
      this.stopRainSound(true);
      this.syncExternalAudioStates();
      if (window.App) App.showToast('تم كتم الصوت العام للمنصة');
    } else {
      this.syncExternalAudioStates();
      if (this.isRainPlaying) {
        this.startRainSound();
      }
      if (window.App) App.showToast('تم تفعيل الصوت العام');
    }

    this.updateMuteUI();
    return this.isMuted;
  },

  updateMuteUI() {
    const muteButtons = document.querySelectorAll('.btn-master-mute-toggle');
    muteButtons.forEach(btn => {
      btn.classList.toggle('is-muted', this.isMuted);
      btn.setAttribute('title', this.isMuted ? 'إلغاء كتم الصوت' : 'كتم جميع الأصوات');
      const labelSpan = btn.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = this.isMuted ? 'إلغاء الكتم' : 'كتم';
      } else {
        btn.innerHTML = this.isMuted
          ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`
          : `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
      }
    });

    const isActive = this.isRainPlaying && !this.isMuted;
    const rainToggleBtn = document.getElementById('btn-toggle-rain-sound');
    if (rainToggleBtn) {
      rainToggleBtn.classList.toggle('active', isActive);
      const label = rainToggleBtn.querySelector('.pill-label');
      if (label) {
        const names = { rain: 'صوت المطر', fountain: 'خرير الماء', night: 'سكينة الليل' };
        label.textContent = names[this.ambientType] || 'صوت المطر';
      }
    }

    const rainCheck = document.getElementById('setting-rain-sound');
    if (rainCheck) {
      rainCheck.checked = isActive;
    }

    const ambientSelect = document.getElementById('setting-ambient-type');
    if (ambientSelect) {
      ambientSelect.value = this.ambientType;
    }
  },

  /**
   * 1. محرك الأجواء الصوتية الطبيعية متعددة الطبقات (Ambient Soundscapes)
   */
  setAmbientType(type) {
    if (!['rain', 'fountain', 'night'].includes(type)) return;
    this.ambientType = type;
    this.savePreferences();

    if (this.isRainPlaying && !this.isMuted) {
      this.teardownAmbientImmediate();
      this.startRainSound();
    } else {
      this.updateMuteUI();
    }
  },

  teardownAmbientImmediate() {
    if (this.dropletTimer) {
      clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
    if (this.ambientNodes) {
      this.ambientNodes.forEach(node => {
        try { if (node.stop) node.stop(); } catch (e) {}
        try { node.disconnect(); } catch (e) {}
      });
      this.ambientNodes = null;
    }
    this.rainGainNode = null;
  },

  startRainSound() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    if (this.ambientNodes) return;

    try {
      const now = ctx.currentTime;
      const noiseBuffer = this.getSharedNoiseBuffer(ctx);

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const masterGain = ctx.createGain();
      const targetVol = this.getAmbientTargetGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.exponentialRampToValueAtTime(Math.max(0.001, targetVol), now + 1.4);

      const nodes = [noiseSource, masterGain];

      if (this.ambientType === 'rain') {
        // طبقة 1: هطول المطر المستمر الدافئ
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(1600, now);

        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.setValueAtTime(140, now);

        // طبقة 2: نسيم وتنوع شدة الهطول (LFO طبيعي بطيء)
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.11, now);
        lfoGain.gain.setValueAtTime(280, now);
        lfo.connect(lfoGain);
        lfoGain.connect(lowpass.frequency);
        lfo.start(now);

        noiseSource.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(masterGain);
        nodes.push(lowpass, highpass, lfo, lfoGain);

        // قطرات مطر متفرقة ناعمة في الخلفية
        this.dropletTimer = setInterval(() => {
          if (!this.isRainPlaying || this.isMuted || !this.ctx || document.hidden) return;
          if (Math.random() > 0.45) {
            this.spawnRainDroplet();
          }
        }, 420);
      } else if (this.ambientType === 'fountain') {
        // خرير نافورة مياه هادئة في صحن مسجد
        const bandpass = ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.setValueAtTime(780, now);
        bandpass.Q.setValueAtTime(1.1, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.32, now);
        lfoGain.gain.setValueAtTime(190, now);
        lfo.connect(lfoGain);
        lfoGain.connect(bandpass.frequency);
        lfo.start(now);

        noiseSource.connect(bandpass);
        bandpass.connect(masterGain);
        nodes.push(bandpass, lfo, lfoGain);

        this.dropletTimer = setInterval(() => {
          if (!this.isRainPlaying || this.isMuted || !this.ctx || document.hidden) return;
          if (Math.random() > 0.35) {
            this.spawnWaterBubble();
          }
        }, 320);
      } else {
        // سكينة الليل: نسيم هادئ جداً مع رنين روحاني خافت
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(420, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.08, now);
        lfoGain.gain.setValueAtTime(120, now);
        lfo.connect(lfoGain);
        lfoGain.connect(lowpass.frequency);
        lfo.start(now);

        noiseSource.connect(lowpass);
        lowpass.connect(masterGain);
        nodes.push(lowpass, lfo, lfoGain);
      }

      masterGain.connect(ctx.destination);
      noiseSource.start(now);

      this.ambientNodes = nodes;
      this.rainGainNode = masterGain;
      this.isRainPlaying = true;
      this.savePreferences();
      this.updateMuteUI();
    } catch (e) {
      console.warn('Ambient sound initialization failed:', e);
    }
  },

  spawnRainDroplet() {
    if (!this.ctx || !this.rainGainNode) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const startFreq = 900 + Math.random() * 1400;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 1.35, now + 0.045);

      const dropVol = Math.min(0.18, this.rainVolume * this.masterVolume * 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(dropVol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch (e) {}
  },

  spawnWaterBubble() {
    if (!this.ctx || !this.rainGainNode) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const f = 360 + Math.random() * 480;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.65, now + 0.06);

      const vol = Math.min(0.16, this.rainVolume * this.masterVolume * 0.048);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch (e) {}
  },

  stopRainSound(temporary = false) {
    if (!temporary) {
      this.isRainPlaying = false;
      this.savePreferences();
    }
    if (this.dropletTimer) {
      clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
    if (this.ambientNodes && this.ctx) {
      try {
        const gainNode = this.rainGainNode;
        const nodesToStop = this.ambientNodes;
        this.ambientNodes = null;
        this.rainGainNode = null;

        if (gainNode) {
          gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), this.ctx.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.55);
        }
        setTimeout(() => {
          nodesToStop.forEach(n => {
            try { if (n.stop) n.stop(); } catch (err) {}
            try { n.disconnect(); } catch (err) {}
          });
        }, 600);
      } catch (e) {
        this.ambientNodes = null;
        this.rainGainNode = null;
      }
    }
    this.updateMuteUI();
  },

  toggleRainSound(forceState = null) {
    const targetState = forceState !== null ? !!forceState : !this.isRainPlaying;
    const names = { rain: 'صوت المطر الهادئ', fountain: 'صوت خرير الماء', night: 'سكينة الليل' };
    const label = names[this.ambientType] || 'صوت المطر الهادئ';

    if (!targetState) {
      this.stopRainSound(false);
      if (window.App) App.showToast(`تم إيقاف ${label}`);
    } else {
      if (this.isMuted) {
        this.isMuted = false;
        this.syncExternalAudioStates();
      }
      this.startRainSound();
      if (window.App) App.showToast(`بدأ تشغيل ${label} في الخلفية`);
    }
  },

  setRainVolume(val) {
    this.rainVolume = Math.max(0, Math.min(1, parseFloat(val)));
    if (this.rainGainNode && this.ctx) {
      const targetVol = this.getAmbientTargetGain();
      this.rainGainNode.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
    }
    this.savePreferences();
  },

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, parseFloat(val)));
    if (this.rainGainNode && this.ctx) {
      const targetVol = this.getAmbientTargetGain();
      this.rainGainNode.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
    }
    this.syncExternalAudioStates();
    this.savePreferences();
  },

  setUISoundEnabled(enabled) {
    this.uiVolume = enabled ? 0.45 : 0;
    this.savePreferences();
  },

  setPageTurnSoundEnabled(enabled) {
    this.pageTurnVolume = enabled ? 0.5 : 0;
    this.savePreferences();
  },

  /**
   * 2. صوت نقرة خرزة السبحة المخصص حسب خامة السبحة (Material-Matched Bead Synthesis)
   */
  playTasbeehBeadClick(style = null, isSeparator = false) {
    const soundEnabled = window.Settings ? Settings.get('tasbeehSound') : true;
    if (this.isMuted || !soundEnabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const activeStyle = style || (window.Tasbeeh ? Tasbeeh.currentStyle : 'classic');

    try {
      const now = ctx.currentTime;
      const masterBeadGain = ctx.createGain();
      const baseVol = this.tasbeehVolume * this.masterVolume * 0.36;
      masterBeadGain.gain.setValueAtTime(baseVol, now);
      masterBeadGain.connect(ctx.destination);

      // طبقة 1: نقرة ارتطام قصيرة جداً من الضوضاء المفلترة (Transient Impact)
      const bufSize = Math.floor(ctx.sampleRate * 0.018);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const transientFilter = ctx.createBiquadFilter();
      transientFilter.type = 'bandpass';
      transientFilter.Q.setValueAtTime(2.5, now);

      // طبقة 2: رنين الجسم (Body Resonance) حسب المادة
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      const pitchJitter = 1 + (Math.random() - 0.5) * 0.08;

      if (activeStyle === 'wooden') {
        transientFilter.frequency.setValueAtTime(950 * pitchJitter, now);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
        oscGain.gain.setValueAtTime(0.95, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      } else if (activeStyle === 'luxury') {
        transientFilter.frequency.setValueAtTime(1850 * pitchJitter, now);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(620 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(260, now + 0.04);
        oscGain.gain.setValueAtTime(0.85, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      } else if (activeStyle === 'minimal') {
        transientFilter.frequency.setValueAtTime(2600 * pitchJitter, now);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
        oscGain.gain.setValueAtTime(0.7, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      } else {
        // classic (زمرد) & dark (لازورد) - صوت حجر كريم مصقول
        transientFilter.frequency.setValueAtTime(2200 * pitchJitter, now);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(840 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.038);
        oscGain.gain.setValueAtTime(0.8, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      }

      noiseSrc.connect(transientFilter);
      transientFilter.connect(masterBeadGain);
      osc.connect(oscGain);
      oscGain.connect(masterBeadGain);

      noiseSrc.start(now);
      osc.start(now);
      osc.stop(now + 0.055);

      // لمسة ذهبية خفيفة عند خرزة الشاهد الفاصلة
      if (isSeparator) {
        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(1320, now);
        chimeGain.gain.setValueAtTime(baseVol * 0.35, now);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        chime.connect(chimeGain);
        chimeGain.connect(ctx.destination);
        chime.start(now);
        chime.stop(now + 0.17);
      }
    } catch (e) {}
  },

  /**
   * 3. صوت الاحتفال بإتمام الورد أو التسبيح (Harmonic Singing Bowl Chord)
   */
  playGoalCelebration() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const freqs = [432, 648, 864, 1296];
      const masterGain = ctx.createGain();
      const vol = this.masterVolume * 0.32;
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(vol, now + 0.06);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      masterGain.connect(ctx.destination);

      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const individualVol = 0.42 / Math.pow(idx + 1, 1.15);
        oscGain.gain.setValueAtTime(individualVol, now);
        oscGain.gain.exponentialRampToValueAtTime(0.0005, now + (2.4 - idx * 0.35));

        osc.connect(oscGain);
        oscGain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 2.65);
      });
    } catch (e) {}
  },

  /**
   * رنين ناعم عند تطابق البوصلة مع اتجاه القبلة المشرفة
   */
  playQiblaAligned() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.001, now + idx * 0.07);
        gain.gain.linearRampToValueAtTime(this.masterVolume * 0.14, now + idx * 0.07 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.6);
      });
    } catch (e) {}
  },

  /**
   * 4. صوت تقليب صفحات المصحف الشريف (Two-Stage Realistic Paper Rustle)
   */
  playPageTurn() {
    if (this.isMuted || this.pageTurnVolume <= 0) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const duration = 0.24;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let prev = 0;
      for (let i = 0; i < bufferSize; i++) {
        const progress = i / bufferSize;
        // غلاف موجي مزدوج: سحب الورقة ثم استقرارها
        const envelope = Math.sin(progress * Math.PI) * (0.7 + 0.3 * Math.sin(progress * Math.PI * 3));
        const white = Math.random() * 2 - 1;
        prev = prev * 0.45 + white * 0.55;
        data[i] = prev * envelope;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1150, now);
      bandpass.frequency.exponentialRampToValueAtTime(480, now + duration);
      bandpass.Q.setValueAtTime(0.95, now);

      const gain = ctx.createGain();
      const vol = this.pageTurnVolume * this.masterVolume * 0.32;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      noise.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + duration + 0.02);
    } catch (e) {}
  },

  /**
   * 5. أصوات نقرات واجهة المستخدم الرقيقة
   */
  playUIClick() {
    if (this.isMuted || this.uiVolume <= 0 || !this.hasUserInteracted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.028);

      const vol = this.uiVolume * this.masterVolume * 0.13;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.035);
    } catch (e) {}
  },

  playClickSound() {
    this.playUIClick();
  }
};

window.Sound = Sound;
