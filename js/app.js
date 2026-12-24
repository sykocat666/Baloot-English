/* =====================================================================
   ۵. مدیریت وضعیت، پیشرفت محلی و رندوم‌سازی ترکیبی
   ===================================================================== */
const STORAGE_KEY = 'baloot_practice_progress_v1';

let appState = {
  view: 'home', // 'home' | 'session_intro' | 'practice' | 'summary'
  selectedLevelId: 'roots1',
  selectedSessionNumber: 1,
  practiceMode: 'mixed', // 'mixed' | 'wrong'
  queue: [],
  currentIndex: 0,
  runResults: [],
  selectedOptionIndex: null,
  scrambledTokens: [],
  scrambledSelectedIndices: [],
  isAnswered: false,
  lastAnswerCorrect: false,
  showReadingDrawer: false
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { xp: 0, answered: {}, wrongIds: [] };
    const parsed = JSON.parse(raw);
    return {
      xp: Number(parsed.xp) || 0,
      answered: parsed.answered || {},
      wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : []
    };
  } catch (e) {
    return { xp: 0, answered: {}, wrongIds: [] };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (e) {
    console.warn('Could not save progress:', e);
  }
  updateHeaderXP();
}

function updateHeaderXP() {
  const progress = loadProgress();
  const el = document.getElementById('header-xp');
  if (el) el.textContent = progress.xp.toLocaleString('fa-IR');
}

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* =====================================================================
   ۶. ناوبری و اجرای تمرین
   ===================================================================== */
function navigateToHome() {
  appState.view = 'home';
  renderApp();
}

function selectLevel(levelId) {
  appState.selectedLevelId = levelId;
  renderApp();
}

function openSession(levelId, sessionNumber) {
  appState.selectedLevelId = levelId;
  appState.selectedSessionNumber = sessionNumber;
  appState.view = 'session_intro';
  renderApp();
}

function startPracticeRun(mode = 'mixed') {
  const sessionData = getSessionData(appState.selectedLevelId, appState.selectedSessionNumber);
  const progress = loadProgress();
  let pool = [...sessionData.questions];

  if (mode === 'wrong') {
    const wrongSet = new Set(progress.wrongIds);
    const wrongOnly = pool.filter(q => wrongSet.has(q.id));
    if (wrongOnly.length > 0) {
      pool = wrongOnly;
    }
  }

  // همیشه سؤال‌ها را به‌صورت ترکیبی (MCQ و Scrambled) و رندوم می‌چینیم
  appState.practiceMode = mode;
  appState.queue = shuffleArray(pool);
  appState.currentIndex = 0;
  appState.runResults = [];
  appState.view = 'practice';
  appState.showReadingDrawer = false;
  prepareQuestionState();
  renderApp();
}

/* جهت متن: اگر بیرون از پرانتزها حرف فارسی باشد راست‌چین */
const textDir = t => /[\u0600-\u06FF]/.test(String(t).replace(/\([^)]*\)/g, '')) ? 'rtl' : 'ltr';

function prepareQuestionState() {
  const q = appState.queue[appState.currentIndex];
  appState.selectedOptionIndex = null;
  appState.isAnswered = false;
  appState.lastAnswerCorrect = false;
  appState.scrambledSelectedIndices = [];

  if (q && q.type === 'scrambled') {
    const allWords = [
      ...q.tokens.map((word, idx) => ({ word, originalIndex: idx, isDistractor: false })),
      ...(q.distractors || []).map((word, idx) => ({ word, originalIndex: -1 - idx, isDistractor: true }))
    ];
    appState.scrambledTokens = shuffleArray(allWords);
  } else {
    appState.scrambledTokens = [];
  }

  // جابه‌جا کردن گزینه‌ها (به جز True/False)
  if (q && q.type === 'mcq' && !q.options.includes('True')) {
    const correct = q.options[q.correctIndex];
    const options = shuffleArray(q.options);
    appState.queue[appState.currentIndex] = { ...q, options, correctIndex: options.indexOf(correct) };
  }
}

function selectMcqOption(idx) {
  if (appState.isAnswered) return;
  appState.selectedOptionIndex = idx;
  renderApp();
}

function toggleScrambledToken(poolIdx) {
  if (appState.isAnswered) return;
  const pos = appState.scrambledSelectedIndices.indexOf(poolIdx);
  if (pos === -1) {
    appState.scrambledSelectedIndices.push(poolIdx);
  } else {
    appState.scrambledSelectedIndices.splice(pos, 1);
  }
  renderApp();
}

function clearScrambledSelection() {
  if (appState.isAnswered) return;
  appState.scrambledSelectedIndices = [];
  renderApp();
}

function checkCurrentAnswer() {
  if (appState.isAnswered) return;
  const q = appState.queue[appState.currentIndex];
  if (!q) return;

  let isCorrect = false;

  if (q.type === 'mcq') {
    if (appState.selectedOptionIndex === null) return;
    isCorrect = appState.selectedOptionIndex === q.correctIndex;
  } else if (q.type === 'scrambled') {
    if (appState.scrambledSelectedIndices.length === 0) return;
    const chosenWords = appState.scrambledSelectedIndices.map(i => appState.scrambledTokens[i].word);
    isCorrect =
      chosenWords.length === q.tokens.length &&
      chosenWords.every((w, i) => w === q.tokens[i]);
  }

  appState.isAnswered = true;
  appState.lastAnswerCorrect = isCorrect;
  appState.runResults.push({ questionId: q.id, isCorrect });

  const progress = loadProgress();
  const prevRecord = progress.answered[q.id];
  if (isCorrect) {
    if (!prevRecord || !prevRecord.correct) {
      progress.xp += 10;
    }
    progress.answered[q.id] = { correct: true, updatedAt: Date.now() };
    progress.wrongIds = progress.wrongIds.filter(id => id !== q.id);
  } else {
    progress.answered[q.id] = { correct: prevRecord ? prevRecord.correct : false, updatedAt: Date.now() };
    if (!progress.wrongIds.includes(q.id)) {
      progress.wrongIds.push(q.id);
    }
  }
  saveProgress(progress);
  renderApp();
}

function nextQuestion() {
  if (appState.currentIndex + 1 < appState.queue.length) {
    appState.currentIndex += 1;
    prepareQuestionState();
    renderApp();
  } else {
    appState.view = 'summary';
    renderApp();
  }
}

function toggleReadingDrawer() {
  appState.showReadingDrawer = !appState.showReadingDrawer;
  renderApp();
}

/* =====================================================================
   ۷. توابع مودال بازنشانی
   ===================================================================== */
function openResetModal() {
  const modal = document.getElementById('reset-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeResetModal() {
  const modal = document.getElementById('reset-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function confirmResetProgress() {
  saveProgress({ xp: 0, answered: {}, wrongIds: [] });
  closeResetModal();
  renderApp();
}

/* =====================================================================
   ۸. رندر رابط کاربری (کاملاً موبایل‌فرست و بدون نیاز به Desktop Site)
   ===================================================================== */
function getSessionStats(levelId, sessionNumber) {
  const data = getSessionData(levelId, sessionNumber);
  const progress = loadProgress();
  const total = data.questions.length;
  const solved = data.questions.filter(q => progress.answered[q.id]?.correct).length;
  const wrongSet = new Set(progress.wrongIds);
  const wrongCount = data.questions.filter(q => wrongSet.has(q.id)).length;
  return { total, solved, wrongCount, percent: total ? Math.round((solved / total) * 100) : 0 };
}

function renderHomeView() {
  const currentLevel = BALOOT_CURRICULUM.find(l => l.id === appState.selectedLevelId) || BALOOT_CURRICULUM[0];
  const progress = loadProgress();
  const totalSolvedGlobal = Object.values(progress.answered).filter(r => r && r.correct).length;

  return `
    <div class="space-y-4 animate-card">
      <!-- کارت خلاصه عملکرد -->
      <div class="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm flex items-center justify-between gap-3">
        <div>
          <p class="text-xs text-stone-500 mb-0.5">پیشرفت کل شما</p>
          <p class="text-base sm:text-lg font-extrabold text-stone-900">
            ${totalSolvedGlobal.toLocaleString('fa-IR')} تمرین حل‌شده
          </p>
        </div>
        <div class="text-left">
          <span class="inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full bg-baloot-100 text-baloot-700 border border-baloot-200">
            ${progress.wrongIds.length.toLocaleString('fa-IR')} سؤال نیازمند مرور
          </span>
        </div>
      </div>

      <!-- تب انتخاب سطح -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        ${BALOOT_CURRICULUM.map(lvl => {
          const active = lvl.id === currentLevel.id;
          return `
            <button
              onclick="selectLevel('${lvl.id}')"
              class="p-3 rounded-2xl border text-right transition flex flex-col justify-between ${
                active
                  ? 'bg-baloot-600 text-white border-baloot-600 shadow-sm'
                  : 'bg-white text-stone-800 border-stone-200 hover:border-baloot-500'
              }"
            >
              <div class="flex items-center justify-between w-full mb-1">
                <span class="font-en text-xs font-bold px-2 py-0.5 rounded-lg ${
                  active ? 'bg-white/20 text-white' : lvl.badgeColor
                }">${lvl.code}</span>
                <span class="text-[11px] ${active ? 'text-baloot-100' : 'text-stone-400'}">${lvl.sessions.length.toLocaleString('fa-IR')} جلسه</span>
              </div>
              <span class="font-en text-sm font-bold block">${lvl.title}</span>
            </button>
          `;
        }).join('')}
      </div>

      <!-- لیست جلسات سطح انتخاب‌شده -->
      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-sm font-bold text-stone-800">جلسات ${currentLevel.title}</h2>
        </div>

        <div class="grid grid-cols-1 gap-2.5">
          ${currentLevel.sessions.map(sess => {
            const stats = getSessionStats(currentLevel.id, sess.number);
            return `
              <button
                onclick="openSession('${currentLevel.id}', ${sess.number})"
                class="w-full bg-white hover:bg-baloot-50/50 border border-stone-200 rounded-2xl p-3.5 text-right transition flex items-center justify-between gap-3 shadow-sm"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-10 h-10 rounded-xl bg-stone-100 text-stone-800 font-bold text-sm flex items-center justify-center shrink-0">
                    ${sess.number.toLocaleString('fa-IR')}
                  </div>
                  <div class="min-w-0">
                    <p class="text-xs sm:text-sm font-bold text-stone-900 truncate">${sess.topic}</p>
                    <p class="text-[11px] text-stone-500 mt-0.5">
                      ${stats.solved.toLocaleString('fa-IR')} از ${stats.total.toLocaleString('fa-IR')} تمرین تکمیل شده
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-xs font-bold px-2.5 py-1 rounded-xl ${
                    stats.percent === 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : stats.percent > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-stone-100 text-stone-500'
                  }">
                    ${stats.percent.toLocaleString('fa-IR')}٪
                  </span>
                  <svg class="w-4 h-4 text-stone-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderSessionIntroView() {
  const data = getSessionData(appState.selectedLevelId, appState.selectedSessionNumber);
  const stats = getSessionStats(appState.selectedLevelId, appState.selectedSessionNumber);

  return `
    <div class="space-y-4 animate-card">
      <button onclick="navigateToHome()" class="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 py-1">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        بازگشت به لیست جلسات
      </button>

      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-sm space-y-4">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="font-en text-xs font-bold px-2.5 py-1 rounded-lg bg-baloot-100 text-baloot-700">
              ${data.levelTitle} • Session ${data.sessionNumber}
            </span>
            <h2 class="text-base sm:text-lg font-extrabold text-stone-900 mt-2">${data.topic}</h2>
          </div>
          <div class="text-left shrink-0">
            <span class="text-xs font-bold text-baloot-700">${stats.percent.toLocaleString('fa-IR')}٪</span>
          </div>
        </div>

        <div class="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
          <div class="h-full bg-baloot-600 rounded-full transition-all" style="width: ${stats.percent}%"></div>
        </div>

        <div class="grid grid-cols-2 gap-2.5 text-center">
          <div class="bg-stone-50 rounded-xl p-3 border border-stone-200/70">
            <p class="text-lg font-extrabold text-stone-900">${stats.total.toLocaleString('fa-IR')}</p>
            <p class="text-[11px] text-stone-500">تعداد کل تمرین‌ها</p>
          </div>
          <div class="bg-stone-50 rounded-xl p-3 border border-stone-200/70">
            <p class="text-lg font-extrabold text-rose-600">${stats.wrongCount.toLocaleString('fa-IR')}</p>
            <p class="text-[11px] text-stone-500">نیازمند تکرار</p>
          </div>
        </div>

        <div class="space-y-2.5 pt-1">
          <button
            onclick="startPracticeRun('mixed')"
            class="w-full py-3.5 px-4 rounded-2xl bg-baloot-600 hover:bg-baloot-700 text-white font-bold text-sm shadow-sm transition"
          >
            شروع تمرین ترکیبی و رندوم (${stats.total.toLocaleString('fa-IR')} سؤال)
          </button>

          ${stats.wrongCount > 0 ? `
            <button
              onclick="startPracticeRun('wrong')"
              class="w-full py-3 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm transition"
            >
              تمرین فقط سؤال‌های غلط‌زده‌شده (${stats.wrongCount.toLocaleString('fa-IR')} سؤال)
            </button>
          ` : ''}
        </div>
      </div>

      ${data.reading ? `
        <div class="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-stone-700">متن خواندنی این جلسه</span>
            <span class="font-en text-xs font-semibold text-baloot-700">${data.reading.title}</span>
          </div>
          <div class="ltr-box space-y-2.5 text-sm text-stone-700 leading-relaxed bg-stone-50 p-3.5 rounded-xl border border-stone-200/70">
            ${data.reading.paragraphs.map(p => `<p>${p}</p>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderPracticeView() {
  const data = getSessionData(appState.selectedLevelId, appState.selectedSessionNumber);
  const q = appState.queue[appState.currentIndex];
  if (!q) return renderSessionIntroView();

  const progressPercent = Math.round(((appState.currentIndex + (appState.isAnswered ? 1 : 0)) / appState.queue.length) * 100);

  let questionBodyHtml = '';

  if (q.type === 'mcq') {
    questionBodyHtml = `
      <div dir="${textDir(q.prompt)}" class="text-base sm:text-lg font-semibold text-stone-900 leading-relaxed bg-stone-50 p-4 rounded-2xl border border-stone-200/80">
        ${q.prompt}
      </div>

      <div class="space-y-2.5 mt-4">
        ${q.options.map((opt, idx) => {
          let btnClass = 'bg-white border-stone-200 text-stone-800 hover:border-baloot-500';
          if (appState.isAnswered) {
            if (idx === q.correctIndex) {
              btnClass = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold';
            } else if (idx === appState.selectedOptionIndex) {
              btnClass = 'bg-rose-50 border-rose-500 text-rose-900';
            } else {
              btnClass = 'bg-stone-50 border-stone-200 text-stone-400';
            }
          } else if (idx === appState.selectedOptionIndex) {
            btnClass = 'bg-baloot-50 border-baloot-600 text-baloot-900 font-semibold';
          }

          return `
            <button
              onclick="selectMcqOption(${idx})"
              ${appState.isAnswered ? 'disabled' : ''}
              dir="${textDir(opt)}" class="w-full p-3.5 rounded-2xl border-2 text-start text-sm sm:text-base transition flex items-center justify-between gap-3 ${btnClass}"
            >
              <span>${opt}</span>
              <span class="w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                appState.isAnswered && idx === q.correctIndex
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : idx === appState.selectedOptionIndex
                  ? 'border-baloot-600 bg-baloot-600 text-white'
                  : 'border-stone-300 text-stone-500'
              }">
                ${String.fromCharCode(65 + idx)}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  } else if (q.type === 'scrambled') {
    const selectedChips = appState.scrambledSelectedIndices.map(poolIdx => ({
      poolIdx,
      word: appState.scrambledTokens[poolIdx].word
    }));

    questionBodyHtml = `
      <p dir="${textDir(q.instruction || 'کلمات')}" class="text-xs sm:text-sm font-bold text-stone-700 mb-3">${q.instruction || 'کلمات را به ترتیب صحیح بچینید:'}</p>

      <!-- باکس پاسخ ساخته‌شده -->
      <div class="ltr-box min-h-[72px] p-3 rounded-2xl bg-stone-50 border-2 border-dashed border-stone-300 flex flex-wrap items-center gap-2">
        ${
          selectedChips.length === 0
            ? '<span class="text-xs text-stone-400">روی کلمه‌های پایین بزنید تا جمله اینجا ساخته شود...</span>'
            : selectedChips
                .map(
                  item => `
                    <button
                      onclick="toggleScrambledToken(${item.poolIdx})"
                      ${appState.isAnswered ? 'disabled' : ''}
                      class="token-chip px-3 py-1.5 rounded-xl bg-baloot-600 text-white text-sm font-medium shadow-sm"
                    >
                      ${item.word}
                    </button>
                  `
                )
                .join('')
        }
      </div>

      <!-- بانک کلمات به‌هم‌ریخته -->
      <div class="ltr-box mt-4 flex flex-wrap gap-2">
        ${appState.scrambledTokens
          .map((tok, poolIdx) => {
            const isUsed = appState.scrambledSelectedIndices.includes(poolIdx);
            return `
              <button
                onclick="toggleScrambledToken(${poolIdx})"
                ${appState.isAnswered || isUsed ? 'disabled' : ''}
                class="token-chip px-3.5 py-2 rounded-xl border text-sm font-medium ${
                  isUsed
                    ? 'bg-stone-100 border-stone-200 text-stone-300'
                    : 'bg-white border-stone-300 text-stone-800 hover:border-baloot-600 shadow-xs'
                }"
              >
                ${tok.word}
              </button>
            `;
          })
          .join('')}
      </div>

      ${!appState.isAnswered && selectedChips.length > 0 ? `
        <div class="mt-3 flex justify-end">
          <button onclick="clearScrambledSelection()" class="text-xs text-stone-500 hover:text-rose-600 font-medium px-2 py-1">
            پاک کردن چینش
          </button>
        </div>
      ` : ''}
    `;
  }

  const canSubmit =
    q.type === 'mcq'
      ? appState.selectedOptionIndex !== null
      : appState.scrambledSelectedIndices.length > 0;

  return `
    <div class="space-y-4 animate-card">
      <!-- نوار بالایی پیشرفت -->
      <div class="flex items-center justify-between gap-2">
        <button onclick="openSession('${appState.selectedLevelId}', ${appState.selectedSessionNumber})" class="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div class="flex-1 h-2.5 bg-stone-200 rounded-full overflow-hidden">
          <div class="h-full bg-baloot-600 rounded-full transition-all duration-300" style="width: ${progressPercent}%"></div>
        </div>

        <span class="text-xs font-bold text-stone-700 shrink-0">
          ${(appState.currentIndex + 1).toLocaleString('fa-IR')} / ${appState.queue.length.toLocaleString('fa-IR')}
        </span>

        ${data.reading ? `
          <button onclick="toggleReadingDrawer()" class="px-2.5 py-1.5 rounded-xl bg-baloot-100 text-baloot-700 text-xs font-bold shrink-0">
            متن جلسه
          </button>
        ` : ''}
      </div>

      ${appState.showReadingDrawer && data.reading ? `
        <div class="bg-white rounded-2xl p-4 border border-baloot-200 shadow-sm space-y-2 animate-card">
          <div class="flex items-center justify-between">
            <span class="font-en text-xs font-bold text-baloot-700">${data.reading.title}</span>
            <button onclick="toggleReadingDrawer()" class="text-xs text-stone-500">بستن</button>
          </div>
          <div class="ltr-box text-xs sm:text-sm text-stone-700 space-y-2 leading-relaxed">
            ${data.reading.paragraphs.map(p => `<p>${p}</p>`).join('')}
          </div>
        </div>
      ` : ''}

      <!-- کارت اصلی سؤال -->
      <div class="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-sm">
        ${questionBodyHtml}

        <!-- بازخورد بعد از ثبت پاسخ -->
        ${appState.isAnswered ? `
          <div class="mt-4 p-3.5 rounded-2xl border ${
            appState.lastAnswerCorrect
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          } animate-card">
            <p class="text-xs sm:text-sm font-extrabold mb-1">
              ${appState.lastAnswerCorrect ? 'آفرین! پاسخ کاملاً درست است.' : 'پاسخ نادرست بود.'}
            </p>
            ${
              !appState.lastAnswerCorrect && q.type === 'scrambled'
                ? `<p class="ltr-box text-xs sm:text-sm font-semibold text-stone-800 bg-white/80 p-2 rounded-xl mb-1.5">Correct: ${q.tokens.join(' ')}</p>`
                : ''
            }
            ${q.hint ? `<p dir="${textDir(q.hint)}" class="text-xs leading-relaxed opacity-90">${q.hint}</p>` : ''}
          </div>
        ` : ''}

        <!-- دکمه اقدام پایین کارت -->
        <div class="mt-5">
          ${
            !appState.isAnswered
              ? `
                <button
                  onclick="checkCurrentAnswer()"
                  ${canSubmit ? '' : 'disabled'}
                  class="w-full py-3.5 rounded-2xl font-bold text-sm transition ${
                    canSubmit
                      ? 'bg-baloot-600 hover:bg-baloot-700 text-white shadow-sm'
                      : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                  }"
                >
                  بررسی پاسخ
                </button>
              `
              : `
                <button
                  onclick="nextQuestion()"
                  class="w-full py-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm shadow-sm transition"
                >
                  ${appState.currentIndex + 1 < appState.queue.length ? 'سؤال بعدی' : 'مشاهده نتیجه نهایی'}
                </button>
              `
          }
        </div>
      </div>
    </div>
  `;
}

function renderSummaryView() {
  const total = appState.runResults.length;
  const correctCount = appState.runResults.filter(r => r.isCorrect).length;
  const wrongCount = total - correctCount;
  const percent = total ? Math.round((correctCount / total) * 100) : 0;

  return `
    <div class="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm text-center space-y-4 animate-card">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-baloot-100 text-baloot-700 flex items-center justify-center text-2xl font-extrabold">
        ${percent.toLocaleString('fa-IR')}٪
      </div>

      <div>
        <h2 class="text-lg font-extrabold text-stone-900">پایان نوبت تمرین!</h2>
        <p class="text-xs sm:text-sm text-stone-500 mt-1">
          شما به ${correctCount.toLocaleString('fa-IR')} سؤال از ${total.toLocaleString('fa-IR')} سؤال پاسخ درست دادید.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
          <p class="text-lg font-extrabold text-emerald-700">${correctCount.toLocaleString('fa-IR')}</p>
          <p class="text-[11px] text-emerald-800">پاسخ درست</p>
        </div>
        <div class="bg-rose-50 border border-rose-200 rounded-xl p-3">
          <p class="text-lg font-extrabold text-rose-700">${wrongCount.toLocaleString('fa-IR')}</p>
          <p class="text-[11px] text-rose-800">پاسخ غلط</p>
        </div>
      </div>

      <div class="space-y-2.5 pt-2">
        ${wrongCount > 0 ? `
          <button
            onclick="startPracticeRun('wrong')"
            class="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition"
          >
            مرور و اصلاح غلط‌های همین جلسه
          </button>
        ` : ''}

        <button
          onclick="startPracticeRun('mixed')"
          class="w-full py-3 rounded-2xl bg-baloot-600 hover:bg-baloot-700 text-white font-bold text-sm transition"
        >
          تکرار مجدد با چینش رندوم جدید
        </button>

        <button
          onclick="navigateToHome()"
          class="w-full py-3 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs sm:text-sm transition"
        >
          بازگشت به صفحه اصلی
        </button>
      </div>
    </div>
  `;
}

function renderApp() {
  const container = document.getElementById('app-main');
  if (!container) return;

  if (appState.view === 'home') {
    container.innerHTML = renderHomeView();
  } else if (appState.view === 'session_intro') {
    container.innerHTML = renderSessionIntroView();
  } else if (appState.view === 'practice') {
    container.innerHTML = renderPracticeView();
  } else if (appState.view === 'summary') {
    container.innerHTML = renderSummaryView();
  }
}

/* شروع برنامه */
window.onload = async function () {
  setupWebAppManifest();
  updateHeaderXP();
  try {
    await loadCurriculum();
    renderApp();
  } catch (err) {
    console.error(err);
    document.getElementById('app-main').textContent = 'بارگذاری سؤال‌ها ناموفق بود. صفحه را دوباره باز کنید.';
  }
};
