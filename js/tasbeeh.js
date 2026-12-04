/**
 * نُور القرآن | NOOR AL-QURAN
 * tasbeeh.js - السبحة الحقيقية المرئية التفاعلية الملكية مع فيزياء حركة الخرز، الأصوات المخصصة، وضع تسابيح بعد الصلاة، والتراجع والاهتزاز
 */

const Tasbeeh = {
  count: 0,
  dailyCount: 0,
  target: 33, // 33, 100, 1000, 0 (مفتوح) أو مخصص
  currentDhikr: 'سبحان الله',
  currentStyle: 'classic', // 'classic' | 'wooden' | 'dark' | 'luxury' | 'minimal'
  totalBeads: 33,
  beadRotation: 0,
  guidedMode: false,
  guidedStep: 0,
  guidedSequence: [
    { dhikr: 'سبحان الله', target: 33 },
    { dhikr: 'الحمد لله', target: 33 },
    { dhikr: 'الله أكبر', target: 34 }
  ],

  init() {
    this.loadState();
    this.renderBeadsRing();
    this.bindDOMEvents();
    this.updateUI();
  },

  getLocalDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  loadState() {
    try {
      const savedCount = localStorage.getItem('noor_tasbeeh_count');
      const savedTarget = localStorage.getItem('noor_tasbeeh_target');
      const savedDhikr = localStorage.getItem('noor_tasbeeh_dhikr');
      const savedStyle = localStorage.getItem('noor_tasbeeh_style');
      const savedDaily = localStorage.getItem(`noor_tasbeeh_daily_${this.getLocalDateKey()}`);

      if (savedCount !== null) this.count = parseInt(savedCount, 10) || 0;
      if (savedTarget !== null) this.target = parseInt(savedTarget, 10);
      if (savedDhikr) this.currentDhikr = savedDhikr;
      if (savedStyle) this.currentStyle = savedStyle;
      if (savedDaily !== null) this.dailyCount = parseInt(savedDaily, 10) || 0;
    } catch (e) {
      console.warn(e);
    }
  },

  saveState() {
    try {
      localStorage.setItem('noor_tasbeeh_count', this.count);
      localStorage.setItem('noor_tasbeeh_target', this.target);
      localStorage.setItem('noor_tasbeeh_dhikr', this.currentDhikr);
      localStorage.setItem('noor_tasbeeh_style', this.currentStyle);
      localStorage.setItem(`noor_tasbeeh_daily_${this.getLocalDateKey()}`, this.dailyCount);
    } catch (e) {
      console.warn(e);
    }
  },

  renderBeadsRing() {
    const ringContainer = document.getElementById('tasbeeh-beads-track');
    if (!ringContainer) return;

    const radius = 108;
    const centerX = 130;
    const centerY = 130;
    let beadsHtml = '';

    for (let i = 0; i < this.totalBeads; i++) {
      const angle = (i * (360 / this.totalBeads) - 90) * (Math.PI / 180);
      const x = centerX + radius * Math.cos(angle);
      const y = centerY + radius * Math.sin(angle);

      const isSeparator = i === 0 || i === 11 || i === 22;
      const beadClass = isSeparator ? 'tasbeeh-bead separator-bead' : 'tasbeeh-bead';

      beadsHtml += `
        <div class="${beadClass}" 
             data-index="${i}" 
             title="حبة ${i + 1}"
             style="transform: translate(${x - 10}px, ${y - 10}px);">
        </div>
      `;
    }

    ringContainer.innerHTML = beadsHtml;
  },

  increment(clickEvent = null) {
    this.count += 1;
    this.dailyCount += 1;
    this.saveState();

    this.beadRotation += (360 / this.totalBeads);
    const track = document.getElementById('tasbeeh-beads-track');
    if (track) {
      track.style.transform = `rotate(${this.beadRotation}deg)`;
    }

    const minaret = document.querySelector('.tasbeeh-minaret-assembly');
    if (minaret) {
      minaret.classList.remove('minaret-sway');
      void minaret.offsetWidth;
      minaret.classList.add('minaret-sway');
    }

    const activeBeadIndex = this.count % this.totalBeads;
    const isSeparator = activeBeadIndex === 0 || activeBeadIndex === 11 || activeBeadIndex === 22;

    if (window.Sound) {
      Sound.playTasbeehBeadClick(this.currentStyle, isSeparator);
    }

    if (window.Settings && Settings.get('tasbeehVibrate') && navigator.vibrate) {
      try { navigator.vibrate(isSeparator ? 32 : 20); } catch (e) {}
    }

    this.animateTapEffects(clickEvent);

    if (this.guidedMode) {
      const step = this.guidedSequence[this.guidedStep];
      if (step && this.count >= step.target) {
        this.celebrateGoal(true);
        if (this.guidedStep < this.guidedSequence.length - 1) {
          this.guidedStep++;
          const nextStep = this.guidedSequence[this.guidedStep];
          this.count = 0;
          this.currentDhikr = nextStep.dhikr;
          this.target = nextStep.target;
          this.saveState();
          if (window.App) App.showToast(`الانتقال تلقائياً إلى: ${nextStep.dhikr} (${nextStep.target})`, 3200);
        } else {
          this.guidedMode = false;
          this.guidedStep = 0;
          this.count = 0;
          this.currentDhikr = 'لا إله إلا الله وحده لا شريك له';
          this.target = 1;
          this.saveState();
          if (window.App) App.showToast('أتممت تسابيح بعد الصلاة (33 - 33 - 34) • اختم بـ لا إله إلا الله وحده لا شريك له', 5000);
        }
      }
    } else if (this.target > 0 && this.count % this.target === 0) {
      this.celebrateGoal(false);
    }

    this.updateUI();
  },

  undo() {
    if (this.count <= 0) {
      if (window.App) App.showToast('العداد صفر بالفعل');
      return;
    }

    this.count -= 1;
    if (this.dailyCount > 0) this.dailyCount -= 1;
    this.beadRotation -= (360 / this.totalBeads);
    const track = document.getElementById('tasbeeh-beads-track');
    if (track) {
      track.style.transform = `rotate(${this.beadRotation}deg)`;
    }

    if (window.Sound) Sound.playUIClick();

    this.saveState();
    this.updateUI();
    if (window.App) App.showToast('تم التراجع عن التسبيحة الأخيرة');
  },

  celebrateGoal(isGuidedStep = false) {
    if (navigator.vibrate) {
      try { navigator.vibrate([60, 80, 100]); } catch (e) {}
    }

    if (window.Sound) Sound.playGoalCelebration();

    if (!isGuidedStep && window.App) {
      App.showToast(`مبارك لك! أتممت دورة التسبيح (${this.target} تسبيحة) • تقبل الله طاعتكم`, 4500);
    }

    const device = document.getElementById('tasbeeh-main-device');
    const surface = document.getElementById('tasbeeh-click-surface');
    if (device) {
      device.classList.add('goal-celebrating');
      setTimeout(() => device.classList.remove('goal-celebrating'), 1200);
    }
    if (surface) {
      surface.classList.add('goal-reached');
      setTimeout(() => surface.classList.remove('goal-reached'), 900);
    }
  },

  animateTapEffects(clickEvent) {
    const counterEl = document.getElementById('tasbeeh-counter-number');
    const surface = document.getElementById('tasbeeh-click-surface');

    if (counterEl) {
      counterEl.classList.remove('counter-bounce');
      void counterEl.offsetWidth;
      counterEl.classList.add('counter-bounce');
    }

    if (surface) {
      surface.classList.remove('pulse-bead');
      void surface.offsetWidth;
      surface.classList.add('pulse-bead');
      setTimeout(() => surface.classList.remove('pulse-bead'), 220);

      if (clickEvent && clickEvent.clientX) {
        const rect = surface.getBoundingClientRect();
        const x = clickEvent.clientX - rect.left;
        const y = clickEvent.clientY - rect.top;
        const ripple = document.createElement('span');
        ripple.className = 'tasbeeh-bead-ripple';
        ripple.style.left = `${x}px`;
        ripple.style.top = `${y}px`;
        surface.appendChild(ripple);
        setTimeout(() => ripple.remove(), 600);
      }
    }
  },

  reset() {
    this.count = 0;
    this.beadRotation = 0;
    const track = document.getElementById('tasbeeh-beads-track');
    if (track) track.style.transform = 'rotate(0deg)';
    this.saveState();
    this.updateUI();
    if (window.Sound) Sound.playUIClick();
    if (window.App) App.showToast('تمت إعادة ضبط عداد السبحة');
  },

  toggleGuidedMode() {
    this.guidedMode = !this.guidedMode;
    if (this.guidedMode) {
      this.guidedStep = 0;
      this.count = 0;
      this.currentDhikr = this.guidedSequence[0].dhikr;
      this.target = this.guidedSequence[0].target;
      this.beadRotation = 0;
      const track = document.getElementById('tasbeeh-beads-track');
      if (track) track.style.transform = 'rotate(0deg)';
      this.saveState();
      if (window.App) App.showToast('بدأ وضع تسابيح بعد الصلاة: سبحان الله (33) ← الحمد لله (33) ← الله أكبر (34)', 4200);
    } else {
      if (window.App) App.showToast('تم إيقاف وضع التتابع التلقائي');
    }
    this.updateUI();
  },

  setTarget(targetVal) {
    if (targetVal === 'custom') {
      if (window.App && typeof App.openDialog === 'function') {
        App.openDialog({
          title: 'تحديد هدف مخصص للتسبيح',
          message: 'أدخل عدد التسبيحات المطلوب في هذه الدورة:',
          inputMode: true,
          inputType: 'number',
          inputPlaceholder: 'مثال: 70 أو 500',
          defaultValue: String(this.target > 0 ? this.target : 70),
          confirmText: 'حفظ الهدف',
          onConfirm: (val) => {
            const parsed = parseInt(val, 10);
            if (!isNaN(parsed) && parsed > 0) {
              this.guidedMode = false;
              this.target = parsed;
              this.saveState();
              this.updateUI();
              App.showToast(`تم تحديد الهدف: ${this.target} تسبيحة`);
            }
          }
        });
      }
      return;
    }
    this.guidedMode = false;
    this.target = parseInt(targetVal, 10);
    this.saveState();
    this.updateUI();
    if (window.App) {
      App.showToast(this.target > 0 ? `تم تحديد الهدف: ${this.target} تسبيحة` : 'تم تفعيل العداد المفتوح');
    }
  },

  setDhikr(dhikrText) {
    this.currentDhikr = dhikrText;
    this.saveState();
    this.updateUI();
  },

  setStyle(styleName) {
    this.currentStyle = styleName;
    this.saveState();
    this.updateUI();

    const device = document.getElementById('tasbeeh-main-device');
    if (device) {
      device.classList.add('style-switch-anim');
      setTimeout(() => device.classList.remove('style-switch-anim'), 400);
    }
  },

  updateUI() {
    const countEl = document.getElementById('tasbeeh-counter-number');
    if (countEl) countEl.textContent = String(this.count).padStart(3, '0');

    const dhikrEl = document.getElementById('tasbeeh-current-dhikr-text');
    if (dhikrEl) dhikrEl.textContent = this.currentDhikr;

    const progressTextEl = document.getElementById('tasbeeh-progress-ratio');
    if (progressTextEl) {
      if (this.target > 0) {
        const currentInCycle = (this.count % this.target) || (this.count > 0 && this.count % this.target === 0 ? this.target : 0);
        progressTextEl.textContent = `${currentInCycle} / ${this.target}`;
      } else {
        progressTextEl.textContent = `${this.count} (مفتوح)`;
      }
    }

    const targetBadge = document.getElementById('tasbeeh-target-badge');
    if (targetBadge) {
      if (this.guidedMode) {
        targetBadge.textContent = `بعد الصلاة (${this.guidedStep + 1}/3) • الهدف: ${this.target}`;
      } else {
        targetBadge.textContent = this.target > 0 ? `الهدف: ${this.target}` : 'الهدف: مفتوح';
      }
    }

    const circle = document.getElementById('tasbeeh-progress-circle');
    if (circle) {
      const radius = circle.r.baseVal.value;
      const circumference = 2 * Math.PI * radius;
      circle.style.strokeDasharray = `${circumference} ${circumference}`;

      if (this.target > 0) {
        const fraction = (this.count % this.target) / this.target;
        const progress = (this.count > 0 && fraction === 0) ? 1 : fraction;
        circle.style.strokeDashoffset = circumference - progress * circumference;
      } else {
        const progress = (this.count % 33) / 33;
        circle.style.strokeDashoffset = circumference - progress * circumference;
      }
    }

    const container = document.getElementById('tasbeeh-main-device');
    if (container) container.className = `tasbeeh-device style-${this.currentStyle}`;

    document.querySelectorAll('.btn-tasbeeh-style').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.style === this.currentStyle);
    });

    document.querySelectorAll('.btn-tasbeeh-target').forEach(btn => {
      const targetVal = parseInt(btn.dataset.target, 10);
      if (btn.dataset.target === 'custom') {
        btn.classList.toggle('active', this.target !== 33 && this.target !== 100 && this.target !== 1000 && this.target !== 0 && !this.guidedMode);
      } else {
        btn.classList.toggle('active', targetVal === this.target);
      }
    });

    const guidedBtn = document.getElementById('btn-tasbeeh-guided-mode');
    if (guidedBtn) guidedBtn.classList.toggle('active', this.guidedMode);

    document.querySelectorAll('.btn-dhikr-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dhikr === this.currentDhikr);
    });

    const select = document.getElementById('tasbeeh-dhikr-select');
    if (select) {
      const hasOption = Array.from(select.options).some(o => o.value === this.currentDhikr);
      if (!hasOption) {
        const opt = document.createElement('option');
        opt.value = this.currentDhikr;
        opt.textContent = this.currentDhikr;
        select.insertBefore(opt, select.lastElementChild);
      }
      select.value = this.currentDhikr;
    }

    const statTotal = document.getElementById('tasbeeh-stat-total');
    if (statTotal) statTotal.textContent = this.count;

    const statCycles = document.getElementById('tasbeeh-stat-cycles');
    if (statCycles) {
      const cycleTarget = this.target > 0 ? this.target : 33;
      statCycles.textContent = Math.floor(this.count / cycleTarget);
    }

    const statTarget = document.getElementById('tasbeeh-stat-target');
    if (statTarget) statTarget.textContent = this.target > 0 ? this.target : 'مفتوح';

    const statDaily = document.getElementById('tasbeeh-stat-daily');
    if (statDaily) statDaily.textContent = this.dailyCount;
  },

  bindDOMEvents() {
    const assembly = document.querySelector('.tasbeeh-visual-assembly');
    if (assembly) {
      assembly.addEventListener('click', (e) => {
        e.preventDefault();
        this.increment(e);
      });
    }

    const surface = document.getElementById('tasbeeh-click-surface');
    if (surface) {
      surface.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          this.increment();
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          this.undo();
        }
      });
    }

    const resetBtn = document.getElementById('btn-tasbeeh-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.reset();
      });
    }

    const undoBtn = document.getElementById('btn-tasbeeh-undo');
    if (undoBtn) {
      undoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.undo();
      });
    }

    const guidedBtn = document.getElementById('btn-tasbeeh-guided-mode');
    if (guidedBtn) {
      guidedBtn.addEventListener('click', () => {
        this.toggleGuidedMode();
        if (window.Sound) Sound.playUIClick();
      });
    }

    document.querySelectorAll('.btn-tasbeeh-style').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setStyle(btn.dataset.style);
        if (window.Sound) Sound.playUIClick();
      });
    });

    document.querySelectorAll('.btn-tasbeeh-target').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setTarget(btn.dataset.target);
        if (window.Sound) Sound.playUIClick();
      });
    });

    document.querySelectorAll('.btn-dhikr-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const dhikr = btn.dataset.dhikr;
        if (dhikr) {
          this.guidedMode = false;
          this.setDhikr(dhikr);
          if (window.Sound) Sound.playUIClick();
          if (window.App) App.showToast(`تم اختيار: ${dhikr}`);
        }
      });
    });

    const dhikrSelect = document.getElementById('tasbeeh-dhikr-select');
    if (dhikrSelect) {
      dhikrSelect.addEventListener('change', (e) => {
        if (e.target.value === 'custom') {
          if (window.App && typeof App.openDialog === 'function') {
            App.openDialog({
              title: 'إضافة ذكر مخصص',
              message: 'اكتب الذكر الذي ترغب في التسبيح به:',
              inputMode: true,
              inputType: 'text',
              inputPlaceholder: 'مثال: رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ',
              confirmText: 'اعتماد الذكر',
              onConfirm: (customText) => {
                if (customText && customText.trim()) {
                  this.guidedMode = false;
                  this.setDhikr(customText.trim());
                } else {
                  this.updateUI();
                }
              },
              onCancel: () => this.updateUI()
            });
          }
        } else {
          this.guidedMode = false;
          this.setDhikr(e.target.value);
        }
        if (window.Sound) Sound.playUIClick();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (window.App && App.currentSection === 'tasbeeh') {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
        const openDialog = document.getElementById('noor-dialog-modal');
        if (openDialog && openDialog.classList.contains('active')) return;

        if (e.code === 'Space') {
          e.preventDefault();
          this.increment();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          this.undo();
        }
      }
    });
  }
};

window.Tasbeeh = Tasbeeh;
