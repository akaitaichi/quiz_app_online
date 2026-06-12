'use strict';

/* ====== 状態 ====== */
const state = {
  title: '',
  questions: [],   // 読み込んだ生の問題
  order: [],       // 出題順（シャッフル済み）
  index: 0,        // order内の現在位置
  useFlash: true,
  results: [],     // { question, isCorrect, userAnswer }
  flashTimer: null,
};

/* ====== DOM ====== */
const screens = {
  start: document.getElementById('screen-start'),
  flash: document.getElementById('screen-flash'),
  quiz: document.getElementById('screen-quiz'),
  summary: document.getElementById('screen-summary'),
};

const el = {
  fileInput: document.getElementById('file-input'),
  fileName: document.getElementById('file-name'),
  loadInfo: document.getElementById('load-info'),
  loadError: document.getElementById('load-error'),
  optionsBlock: document.getElementById('options-block'),
  flashToggle: document.getElementById('flash-toggle'),
  startBtn: document.getElementById('start-btn'),

  flashContent: document.getElementById('flash-content'),
  flashBarFill: document.getElementById('flash-bar-fill'),

  progress: document.getElementById('progress'),
  questionText: document.getElementById('question-text'),
  choices: document.getElementById('choices'),
  fillForm: document.getElementById('fill-form'),
  fillInput: document.getElementById('fill-input'),
  submitBtn: document.getElementById('submit-btn'),
  result: document.getElementById('result'),
  resultJudge: document.getElementById('result-judge'),
  resultAnswer: document.getElementById('result-answer'),
  nextBtn: document.getElementById('next-btn'),

  statCorrect: document.getElementById('stat-correct'),
  statRate: document.getElementById('stat-rate'),
  wrongList: document.getElementById('wrong-list'),
  retryBtn: document.getElementById('retry-btn'),
  homeBtn: document.getElementById('home-btn'),
};

/* ====== 画面切替 ====== */
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove('is-active'));
  screens[name].classList.add('is-active');
  window.scrollTo(0, 0);
}

/* ====== ユーティリティ ====== */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 解答比較用に正規化（前後空白除去・全角空白・大文字小文字を吸収）
function normalize(str) {
  return String(str)
    .trim()
    .replace(/　/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// flash表示時間(ms)を文字数から算出：2〜10秒（従来の倍）
function flashDuration(text) {
  const len = String(text).length;
  // 約20文字/秒で読む想定、下限1秒・上限5秒 → 倍にして 2〜10秒
  const sec = Math.min(5, Math.max(1, Math.ceil(len / 20))) * 2;
  return sec * 1000;
}

/* ====== JSON検証 ====== */
function validateData(data) {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('JSONのルートはオブジェクトである必要があります。');
  }
  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error('"questions" 配列が存在しないか空です。');
  }

  data.questions.forEach((q, i) => {
    const where = `問題 ${i + 1}`;
    if (typeof q !== 'object' || q === null) {
      throw new Error(`${where}: 問題がオブジェクトではありません。`);
    }
    if (q.type !== 'choice' && q.type !== 'fill_blank') {
      throw new Error(`${where}: "type" は "choice" か "fill_blank" を指定してください。`);
    }
    if (typeof q.question !== 'string' || q.question.trim() === '') {
      throw new Error(`${where}: "question" が不足しています。`);
    }
    if (q.answer === undefined || q.answer === null || String(q.answer).trim() === '') {
      throw new Error(`${where}: "answer" が不足しています。`);
    }
    if (typeof q.flash !== 'string' || q.flash.trim() === '') {
      throw new Error(`${where}: "flash" が不足しています。`);
    }
    if (q.type === 'choice') {
      if (!Array.isArray(q.choices) || q.choices.length < 2) {
        throw new Error(`${where}: choice問題には2つ以上の "choices" が必要です。`);
      }
      const match = q.choices.some((c) => normalize(c) === normalize(q.answer));
      if (!match) {
        throw new Error(`${where}: "answer" が "choices" に含まれていません。`);
      }
    }
    if (q.acceptable_answers !== undefined && !Array.isArray(q.acceptable_answers)) {
      throw new Error(`${where}: "acceptable_answers" は配列で指定してください。`);
    }
  });
}

/* ====== ファイル読み込み ====== */
el.fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  el.loadError.hidden = true;
  el.loadInfo.hidden = true;
  el.optionsBlock.hidden = true;
  el.startBtn.disabled = true;

  if (!file) {
    el.fileName.textContent = '選択されていません';
    return;
  }
  el.fileName.textContent = file.name;

  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(reader.result);
    } catch (err) {
      showLoadError('JSONの形式が不正です。ファイルの内容を確認してください。\n' + err.message);
      return;
    }
    try {
      validateData(data);
    } catch (err) {
      showLoadError(err.message);
      return;
    }

    // OK
    state.title = typeof data.title === 'string' ? data.title : '';
    state.questions = data.questions;
    el.loadInfo.hidden = false;
    el.loadInfo.textContent =
      (state.title ? `「${state.title}」 ` : '') + `${state.questions.length} 問を読み込みました。`;
    el.optionsBlock.hidden = false;
    el.startBtn.disabled = false;
  };
  reader.onerror = () => showLoadError('ファイルの読み込みに失敗しました。');
  reader.readAsText(file);
});

function showLoadError(msg) {
  state.questions = [];
  el.startBtn.disabled = true;
  el.loadError.hidden = false;
  el.loadError.textContent = 'エラー: ' + msg;
}

/* ====== 演習開始 ====== */
el.startBtn.addEventListener('click', () => {
  if (state.questions.length === 0) return;
  state.useFlash = el.flashToggle.checked;
  state.order = shuffle(state.questions.map((_, i) => i));
  state.index = 0;
  state.results = [];
  goToQuestion();
});

function currentQuestion() {
  return state.questions[state.order[state.index]];
}

// 問題へ（flashありなら先にflash）
function goToQuestion() {
  if (state.index >= state.order.length) {
    showSummary();
    return;
  }
  if (state.useFlash) {
    showFlash();
  } else {
    renderQuestion();
  }
}

/* ====== flash ====== */
function showFlash() {
  const q = currentQuestion();
  el.flashContent.textContent = q.flash;
  showScreen('flash');

  const duration = flashDuration(q.flash);
  // バーアニメーション
  const fill = el.flashBarFill;
  fill.style.transition = 'none';
  fill.style.transform = 'scaleX(1)';
  // 強制リフロー後にアニメ開始
  void fill.offsetWidth;
  fill.style.transition = `transform ${duration}ms linear`;
  fill.style.transform = 'scaleX(0)';

  clearTimeout(state.flashTimer);
  state.flashTimer = setTimeout(renderQuestion, duration);
}

/* ====== 問題表示 ====== */
function renderQuestion() {
  const q = currentQuestion();
  showScreen('quiz');

  el.progress.textContent = `${state.index + 1} / ${state.order.length}`;
  el.questionText.textContent = q.question;

  el.result.hidden = true;
  el.resultJudge.className = 'result-judge';
  el.submitBtn.hidden = false;
  el.submitBtn.disabled = false;

  state.selectedChoice = null;

  if (q.type === 'choice') {
    el.fillForm.hidden = true;
    el.choices.hidden = false;
    el.choices.innerHTML = '';
    // 選択肢もシャッフル
    shuffle(q.choices).forEach((choice) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = choice;
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        el.choices.querySelectorAll('.choice-btn').forEach((b) =>
          b.classList.remove('selected'));
        btn.classList.add('selected');
        state.selectedChoice = choice;
      });
      el.choices.appendChild(btn);
    });
  } else {
    el.choices.hidden = true;
    el.fillForm.hidden = false;
    el.fillInput.value = '';
    el.fillInput.disabled = false;
    setTimeout(() => el.fillInput.focus(), 50);
  }
}

/* ====== 採点 ====== */
function isCorrect(q, userAnswer) {
  const candidates = [q.answer];
  if (Array.isArray(q.acceptable_answers)) {
    candidates.push(...q.acceptable_answers);
  }
  const u = normalize(userAnswer);
  return candidates.some((c) => normalize(c) === u);
}

function grade() {
  const q = currentQuestion();
  let userAnswer;

  if (q.type === 'choice') {
    if (state.selectedChoice === null) {
      // 未選択：選択を促す
      el.choices.classList.remove('shake');
      void el.choices.offsetWidth;
      el.choices.classList.add('shake');
      return;
    }
    userAnswer = state.selectedChoice;
  } else {
    userAnswer = el.fillInput.value;
    if (userAnswer.trim() === '') {
      el.fillInput.focus();
      return;
    }
  }

  const correct = isCorrect(q, userAnswer);
  state.results.push({ question: q, isCorrect: correct, userAnswer });

  // 表示ロック
  el.submitBtn.hidden = true;
  if (q.type === 'choice') {
    el.choices.querySelectorAll('.choice-btn').forEach((b) => {
      b.disabled = true;
      if (normalize(b.textContent) === normalize(q.answer)) {
        b.classList.add('correct');
      } else if (b.textContent === userAnswer) {
        b.classList.add('wrong');
      }
    });
  } else {
    el.fillInput.disabled = true;
  }

  el.resultJudge.textContent = correct ? '正解' : '不正解';
  el.resultJudge.classList.add(correct ? 'ok' : 'ng');
  el.resultAnswer.textContent = q.answer;
  el.result.hidden = false;
}

el.submitBtn.addEventListener('click', grade);

el.fillForm.addEventListener('submit', (e) => {
  e.preventDefault();
  grade();
});

el.nextBtn.addEventListener('click', () => {
  state.index++;
  goToQuestion();
});

/* ====== 結果 ====== */
function showSummary() {
  const total = state.results.length;
  const correctCount = state.results.filter((r) => r.isCorrect).length;
  const rate = total === 0 ? 0 : Math.round((correctCount / total) * 100);

  el.statCorrect.textContent = `${correctCount} / ${total}`;
  el.statRate.textContent = `${rate}%`;

  const wrong = state.results.filter((r) => !r.isCorrect);
  el.wrongList.innerHTML = '';
  if (wrong.length === 0) {
    const li = document.createElement('li');
    li.style.borderLeftColor = 'var(--correct)';
    li.innerHTML = '<p class="empty-note">全問正解です！おめでとうございます。</p>';
    el.wrongList.appendChild(li);
  } else {
    wrong.forEach((r) => {
      const li = document.createElement('li');

      const qp = document.createElement('p');
      qp.className = 'wrong-q';
      qp.textContent = r.question.question;

      const ap = document.createElement('p');
      ap.className = 'wrong-ans';
      ap.innerHTML =
        `あなたの解答: <span class="wrong-your">${escapeHtml(r.userAnswer)}</span>　` +
        `正解: <b>${escapeHtml(r.question.answer)}</b>`;

      li.appendChild(qp);
      li.appendChild(ap);
      el.wrongList.appendChild(li);
    });
  }

  showScreen('summary');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ====== 再挑戦 / ホーム ====== */
el.retryBtn.addEventListener('click', () => {
  state.order = shuffle(state.questions.map((_, i) => i));
  state.index = 0;
  state.results = [];
  goToQuestion();
});

el.homeBtn.addEventListener('click', () => {
  clearTimeout(state.flashTimer);
  showScreen('start');
});
