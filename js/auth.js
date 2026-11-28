/**
 * نُور القرآن | NOOR AL-QURAN
 * auth.js - إدارة المصادقة الرسمية المباشرة (Google, Discord, Facebook OAuth2)
 */

const Auth = {
  currentUser: null,
  isInitialized: false,
  _listeners: [],

  async init() {
    // 1. فحص الجلسة الحالية
    await this.checkSession();

    // 2. ربط الأحداث ومعالجة بارامترات الرابط
    this.bindEvents();
    this.handleUrlParams();
    this.renderNavState();

    this.isInitialized = true;
    this.notify('init', this.currentUser);
  },

  async checkSession() {
    try {
      const res = await fetch('/api/auth/session');
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          this.currentUser = data.user;
          this.renderNavState();
          this.renderProfileView();
          return this.currentUser;
        }
      }
    } catch (e) {
      console.warn('[Auth] Session check error:', e);
    }
    this.currentUser = null;
    this.renderNavState();
    return null;
  },

  onStateChange(fn) {
    if (typeof fn === 'function') {
      this._listeners.push(fn);
    }
  },

  notify(event, payload) {
    this._listeners.forEach(fn => {
      try { fn(event, payload); } catch (e) { console.error(e); }
    });
  },

  /**
   * 1. فتح تدفق Google الرسمي المباشر (accounts.google.com - Choose an account)
   */
  loginWithGoogle() {
    this.setButtonLoading('btn-login-google', true);
    this.hideError();
    // التحويل فورًا إلى مسار OAuth الرسمي لـ Google
    window.location.href = '/api/auth/google/login';
  },

  /**
   * 2. فتح تدفق Discord الرسمي المباشر (discord.com/oauth2/authorize)
   */
  loginWithDiscord() {
    this.setButtonLoading('btn-login-discord', true);
    this.hideError();
    // التحويل فورًا إلى مسار OAuth2 الرسمي لـ Discord
    window.location.href = '/api/auth/discord/login';
  },

  /**
   * 3. فتح تدفق Facebook الرسمي المباشر (facebook.com/dialog/oauth)
   */
  loginWithFacebook() {
    this.setButtonLoading('btn-login-facebook', true);
    this.hideError();
    // التحويل فورًا إلى مسار Facebook Login الرسمي
    window.location.href = '/api/auth/facebook/login';
  },

  /**
   * معالجة نتائج العودة من OAuth
   */
  handleUrlParams() {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    let paramsString = '';

    if (hash.includes('?')) {
      paramsString = hash.split('?')[1];
    } else if (search) {
      paramsString = search.replace(/^\?/, '');
    }

    if (!paramsString) return;

    const params = new URLSearchParams(paramsString);
    const authSuccess = params.get('auth');
    const authError = params.get('error');

    if (authSuccess) {
      this.checkSession().then(u => {
        if (u) {
          const providerNames = { google: 'Google', discord: 'Discord', facebook: 'Facebook' };
          const pName = providerNames[u.provider] || u.provider;
          if (window.App && typeof window.App.showToast === 'function') {
            window.App.showToast(`أهلاً بك يا ${u.name}! تم تسجيل الدخول بنجاح عبر حساب ${pName} الحقيقي.`);
          }
          if (window.Sync) Sync.pull();
          if (window.App && typeof window.App.navigateTo === 'function') {
            window.App.navigateTo('profile');
          }
        }
      });
      window.history.replaceState(null, '', window.location.pathname + '#profile');
    } else if (authError) {
      const errorMap = {
        cancelled: 'تم إلغاء عملية تسجيل الدخول أو إغلاق الصفحة.',
        access_denied: 'تم رفض طلب منح الصلاحيات من قبل الحساب.',
        invalid_csrf_state: 'انتهت صلاحية جلسة تسجيل الدخول المؤقتة، يرجى المحاولة مجددًا.',
        token_exchange_failed: 'تعذر التحقق من الرمز مع المزود الرسمي.',
        google_failed: 'حدث خطأ أثناء الاتصال بـ Google.',
        discord_failed: 'حدث خطأ أثناء الاتصال بـ Discord.',
        facebook_failed: 'حدث خطأ أثناء الاتصال بـ Facebook.'
      };
      this.showError(errorMap[authError] || 'حدث خطأ أثناء تسجيل الدخول. يرجى المحاولة لاحقاً.');
      window.history.replaceState(null, '', window.location.pathname + '#login');
    }
  },

  /**
   * تسجيل الخروج
   */
  async logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.warn('[Auth] Logout error:', e);
    }

    this.currentUser = null;
    this.renderNavState();
    this.notify('logout', null);

    if (window.App && typeof window.App.showToast === 'function') {
      window.App.showToast('تم تسجيل الخروج بنجاح. أنت الآن تتصفح كزائر.');
    }

    if (window.App && typeof window.App.navigateTo === 'function') {
      window.App.navigateTo('home');
    }
  },

  /**
   * تحديث واجهة الهيدر والقائمة المنسدلة
   */
  renderNavState() {
    const loginBtn = document.getElementById('btn-header-login');
    const userMenu = document.getElementById('header-user-menu');
    const avatarImg = document.getElementById('header-user-avatar');
    const nameSpan = document.getElementById('header-user-name');
    const dropName = document.getElementById('dropdown-user-name');
    const dropEmail = document.getElementById('dropdown-user-email');
    const dropProvider = document.getElementById('dropdown-user-provider');

    if (this.currentUser) {
      if (loginBtn) loginBtn.style.display = 'none';
      if (userMenu) userMenu.style.display = 'inline-flex';

      const avatarSrc = this.currentUser.avatar || 'assets/icons/icon-192.png';
      if (avatarImg) {
        avatarImg.src = avatarSrc;
        avatarImg.onerror = () => { avatarImg.src = 'assets/icons/icon-192.png'; };
      }
      if (nameSpan) {
        const firstName = this.currentUser.name ? this.currentUser.name.split(' ')[0] : 'حسابي';
        nameSpan.textContent = firstName;
      }
      if (dropName) dropName.textContent = this.currentUser.name;
      if (dropEmail) dropEmail.textContent = this.currentUser.email || 'حساب موثق';

      if (dropProvider) {
        const providerLabels = {
          google: 'حساب Google موثق',
          discord: 'حساب Discord موثق',
          facebook: 'حساب Facebook موثق'
        };
        dropProvider.textContent = providerLabels[this.currentUser.provider] || 'حساب نور القرآن';
      }
    } else {
      if (loginBtn) loginBtn.style.display = 'inline-flex';
      if (userMenu) userMenu.style.display = 'none';
    }
  },

  /**
   * تعبئة بيانات البروفايل
   */
  renderProfileView() {
    if (!this.currentUser) return;

    const pAvatar = document.getElementById('profile-user-avatar');
    const pName = document.getElementById('profile-user-name');
    const pEmail = document.getElementById('profile-user-email');
    const pProviderBadge = document.getElementById('profile-user-provider-badge');
    const pMemberSince = document.getElementById('profile-member-since');
    const pLastSync = document.getElementById('profile-last-sync-time');

    if (pAvatar) {
      pAvatar.src = this.currentUser.avatar || 'assets/icons/icon-192.png';
      pAvatar.onerror = () => { pAvatar.src = 'assets/icons/icon-192.png'; };
    }
    if (pName) pName.textContent = this.currentUser.name;
    if (pEmail) pEmail.textContent = this.currentUser.email || 'لا يوجد بريد إلكتروني عام';

    if (pProviderBadge) {
      const pIcons = { google: 'Google', discord: 'Discord', facebook: 'Facebook' };
      pProviderBadge.textContent = `مسجل بواسطة ${pIcons[this.currentUser.provider] || 'المصادقة الرسمية'}`;
    }

    if (pMemberSince && this.currentUser.createdAt) {
      const date = new Date(this.currentUser.createdAt);
      pMemberSince.textContent = `عضو منذ: ${date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' })}`;
    }

    if (pLastSync) {
      const syncDate = this.currentUser.lastSyncedAt ? new Date(this.currentUser.lastSyncedAt) : new Date();
      pLastSync.textContent = `آخر مزامنة سحابية: ${syncDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
    }

    if (window.Quran) {
      const bookmarks = Quran.bookmarks || [];
      const countEl = document.getElementById('profile-stat-favorites-count');
      if (countEl) countEl.textContent = bookmarks.length;

      const lastRead = Quran.lastRead || {};
      const lastReadSurahEl = document.getElementById('profile-last-read-surah');
      const lastReadPageEl = document.getElementById('profile-last-read-page');
      if (lastReadSurahEl && lastRead.surahName) {
        lastReadSurahEl.textContent = `سورة ${lastRead.surahName} (الآية ${lastRead.ayahNumber || 1})`;
      }
      if (lastReadPageEl && lastRead.pageNumber) {
        lastReadPageEl.textContent = `الصفحة ${lastRead.pageNumber}`;
      }
    }
  },

  /**
   * ربط الأزرار والأحداث
   */
  bindEvents() {
    const btnGoogle = document.getElementById('btn-login-google');
    if (btnGoogle) {
      btnGoogle.addEventListener('click', () => this.loginWithGoogle());
    }

    const btnDiscord = document.getElementById('btn-login-discord');
    if (btnDiscord) {
      btnDiscord.addEventListener('click', () => this.loginWithDiscord());
    }

    const btnFacebook = document.getElementById('btn-login-facebook');
    if (btnFacebook) {
      btnFacebook.addEventListener('click', () => this.loginWithFacebook());
    }

    const userToggle = document.getElementById('btn-user-dropdown-toggle');
    const userDropdown = document.getElementById('user-dropdown-menu');
    if (userToggle && userDropdown) {
      userToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = userDropdown.classList.contains('active');
        userDropdown.classList.toggle('active', !isOpen);
        userToggle.setAttribute('aria-expanded', !isOpen ? 'true' : 'false');
      });

      document.addEventListener('click', (e) => {
        if (!userDropdown.contains(e.target) && !userToggle.contains(e.target)) {
          userDropdown.classList.remove('active');
          userToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }

    const dropFavs = document.getElementById('dropdown-link-favs');
    if (dropFavs) {
      dropFavs.addEventListener('click', (e) => {
        e.preventDefault();
        if (userDropdown) userDropdown.classList.remove('active');
        if (window.App) window.App.navigateTo('quran');
        setTimeout(() => {
          const tab = document.querySelector('.quran-tab-btn[data-tab="bookmarks"]');
          if (tab) tab.click();
        }, 150);
      });
    }

    const dropLastRead = document.getElementById('dropdown-link-last-read');
    if (dropLastRead) {
      dropLastRead.addEventListener('click', (e) => {
        e.preventDefault();
        if (userDropdown) userDropdown.classList.remove('active');
        if (window.Quran && typeof Quran.resumeLastRead === 'function') {
          Quran.resumeLastRead();
        } else if (window.App) {
          window.App.navigateTo('quran');
        }
      });
    }

    const logoutBtn = document.getElementById('btn-dropdown-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (userDropdown) userDropdown.classList.remove('active');
        this.logout();
      });
    }

    const pLogoutBtn = document.getElementById('btn-profile-logout');
    if (pLogoutBtn) {
      pLogoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.logout();
      });
    }

    const syncNowBtn = document.getElementById('btn-profile-sync-now');
    if (syncNowBtn) {
      syncNowBtn.addEventListener('click', async () => {
        if (window.Sync) {
          syncNowBtn.classList.add('is-spinning');
          await Sync.push();
          setTimeout(() => syncNowBtn.classList.remove('is-spinning'), 700);
          this.renderProfileView();
        }
      });
    }

    const gpGoogle = document.getElementById('btn-guest-prompt-google');
    if (gpGoogle) gpGoogle.addEventListener('click', () => this.loginWithGoogle());

    const gpDiscord = document.getElementById('btn-guest-prompt-discord');
    if (gpDiscord) gpDiscord.addEventListener('click', () => this.loginWithDiscord());

    const gpFacebook = document.getElementById('btn-guest-prompt-facebook');
    if (gpFacebook) gpFacebook.addEventListener('click', () => this.loginWithFacebook());

    const gpClose = document.getElementById('btn-close-guest-prompt');
    if (gpClose) gpClose.addEventListener('click', () => this.closeGuestPrompt());

    const gpSkip = document.getElementById('btn-skip-guest-prompt');
    if (gpSkip) gpSkip.addEventListener('click', () => this.closeGuestPrompt());
  },

  showGuestPrompt(contextMsg) {
    const modal = document.getElementById('guest-prompt-modal');
    const msgEl = document.getElementById('guest-prompt-context-text');
    if (msgEl && contextMsg) msgEl.textContent = contextMsg;
    if (modal) {
      modal.style.display = 'flex';
      void modal.offsetWidth;
      modal.classList.add('active');
    }
  },

  closeGuestPrompt() {
    const modal = document.getElementById('guest-prompt-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => { modal.style.display = 'none'; }, 200);
    }
  },

  setButtonLoading(btnId, isLoading) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (isLoading) {
      btn.classList.add('is-loading');
      btn.disabled = true;
    } else {
      btn.classList.remove('is-loading');
      btn.disabled = false;
    }
  },

  showError(msg) {
    const box = document.getElementById('login-error-banner');
    const text = document.getElementById('login-error-text');
    if (text) text.textContent = msg;
    if (box) {
      box.style.display = 'flex';
      void box.offsetWidth;
      box.classList.add('active');
    }
  },

  hideError() {
    const box = document.getElementById('login-error-banner');
    if (box) {
      box.classList.remove('active');
      box.style.display = 'none';
    }
  }
};

window.Auth = Auth;
