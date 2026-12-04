/**
 * نُور القرآن | NOOR AL-QURAN
 * api.js - إدارة مصادر البيانات والاتصال بالواجهات البرمجية والحساب الفلكي المحلي الدقيق
 */

const API = {
  // مصادر الصوت الموثوقة لمشاهير القراء الـ 8 (MP3Quran & EveryAyah CDN)
  reciters: (typeof QuranMeta !== 'undefined' && QuranMeta.reciters) ? QuranMeta.reciters : [
    { id: 'afs', name: 'الشيخ مشاري راشد العفاسي', nameEn: 'Mishary Rashid Alafasy', nameFr: 'Mishary Rashid Alafasy', serverUrl: 'https://server8.mp3quran.net/afs/', everyAyahSubfolder: 'Alafasy_128kbps' },
    { id: 'basit', name: 'الشيخ عبد الباسط عبد الصمد (مرتل)', nameEn: 'Abdul Basit Murattal', nameFr: 'Abdul Basit', serverUrl: 'https://server7.mp3quran.net/basit/', everyAyahSubfolder: 'Abdul_Basit_Murattal_192kbps' },
    { id: 'maher', name: 'الشيخ ماهر المعيقلي', nameEn: 'Maher Al-Muaiqly', nameFr: 'Maher Al-Muaiqly', serverUrl: 'https://server12.mp3quran.net/maher/', everyAyahSubfolder: 'MaherAlMuaiqly128kbps' },
    { id: 'minsh', name: 'الشيخ محمد صديق المنشاوي (مرتل)', nameEn: 'Mohamed Siddiq Al-Minshawi', nameFr: 'Al-Minshawi', serverUrl: 'https://server10.mp3quran.net/minsh/', everyAyahSubfolder: 'Minshawy_Murattal_128kbps' },
    { id: 'husr', name: 'الشيخ محمود خليل الحصري', nameEn: 'Mahmoud Khalil Al-Husary', nameFr: 'Al-Husary', serverUrl: 'https://server13.mp3quran.net/husr/', everyAyahSubfolder: 'Husary_128kbps' },
    { id: 'dosr', name: 'الشيخ ياسر الدوسري', nameEn: 'Yasser Al-Dosari', nameFr: 'Yasser Al-Dosari', serverUrl: 'https://server11.mp3quran.net/yasser/', everyAyahSubfolder: 'Yasser_Ad-Dussary_128kbps' },
    { id: 's_gmd', name: 'الشيخ سعد الغامدي', nameEn: 'Saad Al-Ghamdi', nameFr: 'Saad Al-Ghamdi', serverUrl: 'https://server7.mp3quran.net/s_gmd/', everyAyahSubfolder: 'Ghamadi_40kbps' },
    { id: 'ajm', name: 'الشيخ أحمد بن علي العجمي', nameEn: 'Ahmed Al-Ajmi', nameFr: 'Ahmed Al-Ajmi', serverUrl: 'https://server10.mp3quran.net/ajm/', everyAyahSubfolder: 'Ahmed_ibn_Ali_al-Ajamy_128kbps' }
  ],

  cache: {
    surahsList: null,
    surahDetail: {},
    pageDetail: {},
    offlinePages: null,
    offlineSurahs: null,
    tafsir: {},
    translations: {},
    prayerTimes: null
  },

  /**
   * تطبيع النصوص العربية لإزالة التشكيل وتوحيد الهمزات أثناء البحث
   */
  normalizeArabic(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .trim();
  },

  async getSurahs() {
    if (this.cache.surahsList) {
      return this.cache.surahsList;
    }

    if (typeof QuranMeta !== 'undefined' && QuranMeta.surahs && QuranMeta.surahs.length === 114) {
      this.cache.surahsList = QuranMeta.surahs;
      return this.cache.surahsList;
    }

    try {
      const localRes = await fetch('data/quran-surahs.json');
      if (localRes.ok) {
        const data = await localRes.json();
        this.cache.surahsList = data;
        return data;
      }
    } catch (e) {
      console.warn('Local surahs json failed, fetching from API:', e);
    }

    try {
      const apiRes = await fetch('https://api.alquran.cloud/v1/surah');
      const apiData = await apiRes.json();
      if (apiData.code === 200) {
        this.cache.surahsList = apiData.data;
        return apiData.data;
      }
    } catch (err) {
      console.error('Failed to load surahs list:', err);
    }

    return [];
  },

  async getSurahDetail(surahNumber) {
    if (this.cache.surahDetail[surahNumber]) {
      return this.cache.surahDetail[surahNumber];
    }

    if (!this.cache.offlineSurahs) {
      try {
        const offlineSample = await fetch('data/quran-offline-sample.json');
        if (offlineSample.ok) {
          this.cache.offlineSurahs = await offlineSample.json();
        }
      } catch (e) {
        this.cache.offlineSurahs = {};
      }
    }

    if (this.cache.offlineSurahs && this.cache.offlineSurahs[surahNumber]) {
      this.cache.surahDetail[surahNumber] = this.cache.offlineSurahs[surahNumber];
    }

    try {
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}`);
      const data = await res.json();
      if (data.code === 200) {
        this.cache.surahDetail[surahNumber] = data.data;
        return data.data;
      }
    } catch (err) {
      console.warn(`Online fetch for surah ${surahNumber} failed:`, err);
    }

    if (this.cache.surahDetail[surahNumber]) {
      return this.cache.surahDetail[surahNumber];
    }

    throw new Error(`تعذر تحميل آيات السورة رقم ${surahNumber}`);
  },

  async getPageDetail(pageNumber) {
    if (this.cache.pageDetail[pageNumber]) {
      return this.cache.pageDetail[pageNumber];
    }

    if (!this.cache.offlinePages) {
      try {
        const cacheRes = await fetch('data/quran-page-cache.json');
        if (cacheRes.ok) {
          this.cache.offlinePages = await cacheRes.json();
        }
      } catch (e) {
        this.cache.offlinePages = {};
      }
    }

    if (this.cache.offlinePages && this.cache.offlinePages[pageNumber]) {
      this.cache.pageDetail[pageNumber] = this.cache.offlinePages[pageNumber];
      return this.cache.pageDetail[pageNumber];
    }

    try {
      const res = await fetch(`https://api.alquran.cloud/v1/page/${pageNumber}/quran-uthmani`);
      const data = await res.json();
      if (data.code === 200 && data.data) {
        this.cache.pageDetail[pageNumber] = data.data;
        return data.data;
      }
    } catch (err) {
      console.warn(`Online fetch for page ${pageNumber} failed:`, err);
    }

    return null;
  },

  async searchQuran(query) {
    if (!query || query.trim().length < 2) return [];

    const cleanQuery = query.trim();
    const normQuery = this.normalizeArabic(cleanQuery);

    try {
      const res = await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(cleanQuery)}/all/ar`);
      const data = await res.json();
      if (data.code === 200 && data.data && data.data.matches) {
        return data.data.matches.map(m => ({
          surahNumber: m.surah.number,
          surahName: m.surah.name,
          surahEnglishName: m.surah.englishName,
          ayahNumber: m.numberInSurah,
          ayahOverallNumber: m.number,
          text: m.text
        }));
      }
    } catch (err) {
      console.warn('API Search failed, using local fallback:', err);
    }

    // بحث محلي ذكي في الصفحات والسور المخزنة مع تطبيع التشكيل
    const results = [];
    const seen = new Set();

    const searchPool = [
      ...Object.values(this.cache.surahDetail || {}),
      ...Object.values(this.cache.offlineSurahs || {})
    ];

    searchPool.forEach(surah => {
      if (surah && surah.ayahs) {
        surah.ayahs.forEach(ayah => {
          const sNum = surah.number || (ayah.surah && ayah.surah.number);
          const key = `${sNum}:${ayah.numberInSurah}`;
          if (seen.has(key)) return;
          if (this.normalizeArabic(ayah.text).includes(normQuery)) {
            seen.add(key);
            results.push({
              surahNumber: sNum,
              surahName: surah.name,
              surahEnglishName: surah.englishName,
              ayahNumber: ayah.numberInSurah,
              ayahOverallNumber: ayah.number,
              text: ayah.text
            });
          }
        });
      }
    });

    return results;
  },

  getSurahAudioUrl(reciterId, surahNumber) {
    const reciter = this.reciters.find(r => r.id === reciterId) || this.reciters[0];
    const formattedNum = String(surahNumber).padStart(3, '0');
    return `${reciter.serverUrl}${formattedNum}.mp3`;
  },

  getAyahAudioUrl(reciterId, surahNumber, ayahNumber) {
    const reciter = this.reciters.find(r => r.id === reciterId) || this.reciters[0];
    const sPadded = String(surahNumber).padStart(3, '0');
    const aPadded = String(ayahNumber).padStart(3, '0');
    const subfolder = reciter.everyAyahSubfolder || 'Alafasy_128kbps';
    return `https://everyayah.com/data/${subfolder}/${sPadded}${aPadded}.mp3`;
  },

  async getAyahTafsir(surahNumber, ayahNumber) {
    const cacheKey = `${surahNumber}:${ayahNumber}`;
    if (this.cache.tafsir[cacheKey]) {
      return this.cache.tafsir[cacheKey];
    }

    try {
      const res = await fetch(`https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/ar.muyassar`);
      const data = await res.json();
      if (data.code === 200 && data.data && data.data.text) {
        const tafsirObj = {
          source: 'التفسير الميسر',
          text: data.data.text,
          ayahNumber: data.data.numberInSurah,
          surahName: data.data.surah ? data.data.surah.name : ''
        };
        this.cache.tafsir[cacheKey] = tafsirObj;
        return tafsirObj;
      }
    } catch (e) {
      console.warn(`Failed to fetch tafsir for ${cacheKey}:`, e);
    }

    return {
      source: 'التفسير الميسر',
      text: 'يتعذر جلب التفسير حالياً نظراً لانقطاع الاتصال بالإنترنت.',
      ayahNumber,
      surahName: ''
    };
  },

  async getAyahTranslation(surahNumber, ayahNumber, lang = 'en') {
    const edition = lang === 'fr' ? 'fr.hamidullah' : 'en.sahih';
    const cacheKey = `${edition}:${surahNumber}:${ayahNumber}`;
    if (this.cache.translations[cacheKey]) {
      return this.cache.translations[cacheKey];
    }

    try {
      const res = await fetch(`https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/${edition}`);
      const data = await res.json();
      if (data.code === 200 && data.data && data.data.text) {
        const transObj = {
          lang,
          edition: lang === 'fr' ? 'Traduction Muhammad Hamidullah' : 'Sahih International',
          text: data.data.text
        };
        this.cache.translations[cacheKey] = transObj;
        return transObj;
      }
    } catch (e) {
      console.warn(`Failed to fetch translation for ${cacheKey}:`, e);
    }

    return null;
  },

  async getPrayerTimings({ lat, lng, method = 3, city, country }) {
    try {
      let url = '';
      if (lat && lng) {
        url = `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lng}&method=${method}`;
      } else if (city && country) {
        url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=${method}`;
      } else {
        url = `https://api.aladhan.com/v1/timings?latitude=21.4225&longitude=39.8262&method=${method}`;
      }

      const res = await fetch(url);
      const data = await res.json();
      if (data.code === 200 && data.data) {
        this.cache.prayerTimes = data.data;
        return data.data;
      }
    } catch (err) {
      console.warn('Aladhan API fetch failed, activating mathematical prayer engine:', err);
    }

    return this.calculateOfflinePrayers(lat || 21.4225, lng || 39.8262, method);
  },

  /**
   * محرك الحساب الفلكي المحلي الدقيق لمواقيت الصلاة (Solar Position Equations)
   * يعمل عند انقطاع الإنترنت اعتماداً على خط العرض والطول والتاريخ وطريقة الحساب
   */
  calculateOfflinePrayers(lat, lng, methodId) {
    const now = new Date();
    const d2r = Math.PI / 180;
    const r2d = 180 / Math.PI;
    const sin = d => Math.sin(d * d2r);
    const cos = d => Math.cos(d * d2r);
    const tan = d => Math.tan(d * d2r);
    const acos = x => Math.acos(Math.max(-1, Math.min(1, x))) * r2d;
    const acot = x => Math.atan(1 / x) * r2d;

    // يوم السنة اليولياني
    let year = now.getFullYear();
    let month = now.getMonth() + 1;
    const day = now.getDate();
    if (month <= 2) { year -= 1; month += 12; }
    const A = Math.floor(year / 100);
    const B = 2 - A + Math.floor(A / 4);
    const jd = Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;

    const D = jd - 2451545.0;
    const g = (357.529 + 0.98560028 * D) % 360;
    const q = (280.459 + 0.98564736 * D) % 360;
    const L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) % 360;
    const e = 23.439 - 0.00000036 * D;
    const decl = Math.asin(sin(e) * sin(L)) * r2d;
    const RA = Math.atan2(cos(e) * sin(L), cos(L)) * r2d / 15;
    const eqt = ((q / 15) - ((RA + 24) % 24));
    const fixEqt = eqt > 12 ? eqt - 24 : (eqt < -12 ? eqt + 24 : eqt);

    const tzOffset = -now.getTimezoneOffset() / 60;
    const dhuhr = 12 + tzOffset - lng / 15 - fixEqt;

    const methodAngles = {
      1: { fajr: 18, isha: 18 },    // Karachi
      2: { fajr: 15, isha: 15 },    // ISNA
      3: { fajr: 18, isha: 17 },    // MWL
      4: { fajr: 18.5, isha: 90 },  // Umm Al-Qura (Isha = Maghrib + 90m)
      5: { fajr: 19.5, isha: 17.5 },// Egyptian
      8: { fajr: 19.5, isha: 90 }   // Gulf
    };
    const angles = methodAngles[methodId] || methodAngles[3];

    const sunAngleTime = (angle) => {
      const top = -sin(angle) - sin(lat) * sin(decl);
      const bottom = cos(lat) * cos(decl);
      return acos(top / bottom) / 15;
    };

    const asrTime = () => {
      const angle = -acot(1 + tan(Math.abs(lat - decl)));
      const top = sin(angle) - sin(lat) * sin(decl);
      const bottom = cos(lat) * cos(decl);
      return acos(top / bottom) / 15;
    };

    const sunrise = dhuhr - sunAngleTime(0.833);
    const sunset = dhuhr + sunAngleTime(0.833);
    const fajr = dhuhr - sunAngleTime(angles.fajr);
    const asr = dhuhr + asrTime();
    const isha = (angles.isha >= 60) ? (sunset + angles.isha / 60) : (dhuhr + sunAngleTime(angles.isha));

    const fmt = (hours) => {
      const norm = ((hours % 24) + 24) % 24;
      const h = Math.floor(norm);
      const m = Math.round((norm - h) * 60);
      const finalH = m === 60 ? (h + 1) % 24 : h;
      const finalM = m === 60 ? 0 : m;
      return `${String(finalH).padStart(2, '0')}:${String(finalM).padStart(2, '0')}`;
    };

    let hijriStr = { day: String(now.getDate()), month: { ar: 'هجري', en: 'Hijri' }, year: '1448' };
    try {
      const parts = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(now);
      const hDay = parts.find(p => p.type === 'day')?.value;
      const hMonth = parts.find(p => p.type === 'month')?.value;
      const hYear = parts.find(p => p.type === 'year')?.value;
      if (hDay && hMonth && hYear) {
        hijriStr = { day: hDay, month: { ar: hMonth, en: hMonth }, year: hYear.replace(/[^0-9٠-٩]/g, '') };
      }
    } catch (e) {}

    return {
      timings: {
        Fajr: fmt(fajr),
        Sunrise: fmt(sunrise),
        Dhuhr: fmt(dhuhr),
        Asr: fmt(asr),
        Sunset: fmt(sunset),
        Maghrib: fmt(sunset),
        Isha: fmt(isha),
        Imsak: fmt(fajr - 10 / 60),
        Midnight: fmt((sunset + (fajr + 24 - sunset) / 2))
      },
      date: {
        readable: now.toDateString(),
        hijri: hijriStr,
        gregorian: {
          date: `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
        }
      },
      meta: {
        latitude: lat,
        longitude: lng,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        method: { id: methodId, name: 'Calculated Astronomical Offline Engine' }
      }
    };
  },

  async getAdhkar() {
    try {
      const res = await fetch('data/adhkar.json');
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Local adhkar.json fetch failed (normal on file:///), using built-in data:', e);
    }
    return (window.Adhkar && window.Adhkar.data) ? window.Adhkar.data : { morning: [], evening: [] };
  }
};

window.API = API;
