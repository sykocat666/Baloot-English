/* بارگذاری سطوح و سؤال‌ها از پوشه data */
let BALOOT_CURRICULUM = [];

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function loadCurriculum() {
  const levels = await fetchJson('data/levels.json');
  BALOOT_CURRICULUM = await Promise.all(
    levels.map(async level => ({ ...level, ...(await fetchJson('data/' + level.file)) }))
  );
}

function getSessionData(levelId, sessionNumber) {
  const level = BALOOT_CURRICULUM.find(l => l.id === levelId);
  const session = level?.sessions.find(s => s.number === sessionNumber);
  const reading = session?.reading || null;

  return {
    sessionId: `${levelId}_s${String(sessionNumber).padStart(2, '0')}`,
    levelId,
    levelCode: level?.code || '',
    levelTitle: level?.title || levelId,
    sessionNumber,
    topic: session?.topic || `جلسه ${sessionNumber}`,
    reading,
    // سؤال‌های وابسته به متن تا وقتی ریدینگ نداریم نمایش داده نمی‌شوند
    questions: (session?.questions || []).filter(q => reading || !q.needsReading)
  };
}
