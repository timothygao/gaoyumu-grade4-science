"use strict";
(() => {
const STUDENT="高语牧";
const SB_URL="https://iqlnwzxmtjjgzisufljd.supabase.co";
const SB_PUBLIC_KEY="sb_publishable_jnY3xbWPgPFBd6naW35bXQ_tzZcNOTE";
const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = id => document.getElementById(id);
const QUIZ_ID = "gaoyumu-grade4-science-sound-unit3-allblanks-v2";
const table = {attempts: "quiz_attempts_secure", items: "quiz_item_results_secure"};
const labels = {memory: "知识清单逐空填词", scene: "生活情境"};
const phase = type => "声音单元·" + labels[type];
const bank = {
  memory: window.SOUND_QUESTIONS.map(([number, topic, prompt, ...answers]) => ({
    id: "M" + number, topic, prompt, answers
  })),
  scene: window.SOUND_SCENARIOS.map(([prompt, choices, correct, explanation], index) => ({
    id: "S" + (index + 1), topic: "生活情境", prompt, choices, answers: [choices[correct]], explanation
  }))
};
const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s，。！？、,.!?]/g, "");
let semester = "2026秋", mode = "memory", round = 1;
let state = load(), client, userId, inCloud = false;

function key() {
  return QUIZ_ID + ":" + semester;
}
function load() {
  try {
    return JSON.parse(localStorage.getItem(key())) || {drafts: {}, records: []};
  } catch {
    return {drafts: {}, records: []};
  }
}
function save() {
  try {
    localStorage.setItem(key(), JSON.stringify(state));
    $("save-status").textContent = "已保存到本机";
  } catch {
    $("save-status").textContent = "本机保存失败，请保持页面打开并尝试家庭云端同步。";
  }
}
function draftKey() {
  return mode + ":" + round;
}
function currentRecord(type, number) {
  return state.records.find(record => record.type === type && record.attempt.round_no === number);
}
function required() {
  const previous = currentRecord(mode, round - 1);
  if (!previous) return bank[mode];
  const wrong = new Set(previous.items.filter(item => !item.is_correct).map(item => item.correct_char));
  return bank[mode].filter(q => wrong.has(q.id));
}
function renderHistory() {
  $("history").innerHTML = state.records.map(({type, attempt, items}) => {
    const wrong = items.filter(item => !item.is_correct);
    return '<details class="question"><summary>' + escape(labels[type] + " · 第 " + attempt.round_no +
      " 轮 · " + attempt.correct_questions + "/" + attempt.total_questions + " 题 · " + attempt.score +
      " 分 · " + new Date(attempt.completed_at).toLocaleString("zh-CN")) + '</summary>' +
      (wrong.length ? '<ol>' + wrong.map(item => {
        const answer = JSON.parse(item.given_answer);
        const q = bank[type].find(q => q.id === item.correct_char);
        return '<li>' + escape(answer.question) + '<br>我的答案：' + escape(answer.answer || "未作答") +
          '<br>参考答案：' + escape(item.expected_word) +
          (q?.explanation ? '<br>' + escape(q.explanation) : "") + '</li>';
      }).join("") + '</ol>' : '<p>本轮没有错题。</p>') + '</details>';
  }).join("") || "<p>交卷后可在这里查看分数与错题。</p>";
}
function render() {
  const record = currentRecord(mode, round);
  const questions = required();
  const mastered = round > 1 && !questions.length;
  document.querySelectorAll("[data-mode], [data-round]").forEach(button => {
    const active = button.dataset.mode ? button.dataset.mode === mode : Number(button.dataset.round) === round;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
    if (button.dataset.round) {
      const number = Number(button.dataset.round);
      button.disabled = number > 1 && !currentRecord(mode, number) &&
        (!currentRecord(mode, number - 1) || currentRecord(mode, number - 1).items.every(item => item.is_correct));
    }
  });
  $("progress").textContent = labels[mode] + " · 第 " + round + " 轮 · " + (record?.items.length ?? questions.length) + " 题";
  $("grade").hidden = !!record || mastered;
  $("result").hidden = !record && !mastered;
  $("result").textContent = record
    ? "本轮得分 " + record.attempt.score + " / 100 · 答对 " + record.attempt.correct_questions + " / " + record.attempt.total_questions + " 题。" +
      (record.items.every(item => item.is_correct) ? "本卷已全部掌握。" : round < 3 ? "下一轮只复练错题和未作答题。" : "可在历史成绩中查看仍需巩固的题。")
    : mastered ? "题目已全部掌握。" : "";
  const drafts = state.drafts[draftKey()] || {};
  // 原照片每条含多个下划线，逐空独立打分，按原图第1—19条收起展开。
  const cards = questions.map(q => {
    const item = record?.items.find(item => item.correct_char === q.id);
    const value = item ? JSON.parse(item.given_answer).answer : drafts[q.id] || "";
    const choices = q.choices ? q.choices.map(choice =>
      '<label class="choice"><input type="radio" name="' + q.id + '" value="' + escape(choice) + '"' +
      (choice === value ? " checked" : "") + (record ? " disabled" : "") + '> ' + escape(choice) + '</label>'
    ).join("") : '<input aria-label="第 ' + q.id.slice(1) + ' 空答案" class="qanswer" name="' + q.id +
      '" autocomplete="off" placeholder="填写一个知识点" value="' + escape(value) + '"' + (record ? " disabled" : "") + '>';
    const card = '<fieldset class="question"><legend>第 ' + escape(q.id.slice(1)) + ' 空</legend><p class="prompt">' +
      escape(q.prompt) + '</p>' + choices + (item ? '<div class="answer-reveal"><strong>' +
      (item.is_correct ? "✓ 答对" : value ? "需巩固" : "未作答") + '</strong><br>参考答案：' +
      escape(q.answers[0]) + (q.explanation ? '<br>' + escape(q.explanation) : "") + '</div>' : "") + '</fieldset>';
    return {q,card};
  });
  const sections = new Map();
  cards.forEach(({q,card}) => {
    const match = q.topic.match(/^原图第(\d+)条\s*·\s*(.*)$/);
    const name = match ? ("第 " + match[1] + " 条 · " + match[2]) : q.topic;
    if (!sections.has(name)) sections.set(name,[]);
    sections.get(name).push(card);
  });
  $("questions").innerHTML = [...sections].map(([topic,cards],i) =>
    '<details class="source-group"' + (i===0||!!record?' open':'') + '><summary>' + escape(topic) +
    ' <span class="source-count">' + cards.length + ' 个填空</span></summary><div class="source-items">' +
    cards.join("") + '</div></details>'
  ).join("");
  $("expand-all").disabled = !questions.length;
  renderHistory();
}
function submit(event) {
  event.preventDefault();
  const questions = required();
  if (!questions.length || currentRecord(mode, round)) return;
  const answers = new FormData(event.currentTarget);
  if (questions.every(q => !String(answers.get(q.id) || "").trim())) {
    $("result").hidden = false;
    $("result").textContent = "请至少作答一题再交卷。";
    $("result").focus();
    return;
  }
  const completed_at = new Date().toISOString();
  const items = questions.map(q => {
    const answer = String(answers.get(q.id) || "").trim();
    return {correct_char: q.id, expected_word: q.answers[0], question_type: labels[mode],
      given_answer: JSON.stringify({question: q.prompt, answer, skipped: !answer}),
      is_correct: q.answers.some(expected => normalize(expected) === normalize(answer)), answered_at: completed_at};
  });
  const correct = items.filter(item => item.is_correct).length;
  state.records.unshift({type: mode, synced: false, items, attempt: {
    id: crypto.randomUUID(), child_name: STUDENT, quiz_id: QUIZ_ID, semester, phase: phase(mode),
    round_no: round, total_questions: items.length, correct_questions: correct,
    score: Math.round(correct * 10000 / items.length) / 100, completed_at
  }});
  delete state.drafts[draftKey()];
  save();
  render();
  $("result").focus();
  if (userId) cloud(sync);
}

async function query(request) {
  const result = await request;
  if (result.error) throw result.error;
  return result.data;
}
async function identity(create = false) {
  if (!client) throw Error("云端连接暂不可用。");
  let {session} = await query(client.auth.getSession());
  if (!session && create) ({session} = await query(client.auth.signInAnonymously()));
  if (!session) return null;
  const {user} = await query(client.auth.getUser());
  return user.id;
}
async function checkAccess(id) {
  userId = null;
  if (!id) return false;
  const grant = await query(client.from("family_access").select("user_id").eq("user_id", id).maybeSingle());
  if (grant) userId = id;
  return !!grant;
}
async function sync() {
  if (!await checkAccess(await identity())) throw Error("请先输入家庭暗号解锁。");
  let count = 0;
  for (const record of state.records.filter(record => !record.synced)) {
    const id = record.attempt.id;
    const exists = await query(client.from(table.attempts).select("id").eq("id", id).maybeSingle());
    if (!exists) await query(client.from(table.attempts).insert({...record.attempt, created_by: userId}));
    const stored = await query(client.from(table.items).select("correct_char").eq("attempt_id", id));
    const ids = new Set(stored.map(item => item.correct_char));
    const missing = record.items.filter(item => !ids.has(item.correct_char));
    if (missing.length) {
      await query(client.from(table.items).insert(missing.map(item => ({
        ...item, attempt_id: id, created_by: userId, child_name: STUDENT, semester: record.attempt.semester
      }))));
    }
    record.synced = true;
    save();
    count++;
  }
  return "家庭档案已解锁，本次同步 " + count + " 轮。";
}
async function restore() {
  if (!await checkAccess(await identity())) throw Error("请先输入家庭暗号解锁。");
  const attempts = await query(client.from(table.attempts)
    .select("id,phase,round_no,total_questions,correct_questions,score,completed_at")
    .eq("quiz_id", QUIZ_ID).eq("child_name", STUDENT).eq("semester", semester)
    .order("completed_at", {ascending: false}).limit(100));
  const known = new Set(state.records.map(record => record.attempt.id));
  const added = [];
  let pending = 0;
  for (const attempt of attempts) {
    const type = Object.keys(labels).find(type => phase(type) === attempt.phase);
    if (!type || known.has(attempt.id)) continue;
    const items = await query(client.from(table.items).select("correct_char,expected_word,given_answer,is_correct")
      .eq("attempt_id", attempt.id));
    if (items.length !== attempt.total_questions) {
      pending++;
      continue;
    }
    added.push({type, attempt, items, synced: true});
  }
  state.records.push(...added);
  save();
  render();
  return "已读取 " + added.length + " 轮云端成绩。" + (pending ? "另有 " + pending + " 轮尚未同步齐全。" : "");
}
async function cloud(action) {
  if (inCloud) return;
  inCloud = true;
  const controls = ["unlock", "sync", "restore", "semester"];
  controls.forEach(id => $(id).disabled = true);
  $("cloud-status").textContent = "正在连接家庭档案……";
  try {
    $("cloud-status").textContent = await action();
  } catch (error) {
    $("cloud-status").textContent = "家庭档案操作未完成。" + error.message;
  } finally {
    controls.forEach(id => $(id).disabled = false);
    inCloud = false;
  }
}
document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => {
  mode = button.dataset.mode;
  round = 1;
  render();
}));
document.querySelectorAll("[data-round]").forEach(button => button.addEventListener("click", () => {
  round = Number(button.dataset.round);
  render();
}));
$("expand-all").addEventListener("click", () => {
  const sections = [...document.querySelectorAll(".source-group")];
  const shouldOpen = sections.some(section => !section.open);
  sections.forEach(section => {section.open = shouldOpen});
  $("expand-all").textContent = shouldOpen ? "收起全部知识点" : "展开全部知识点";
});
$("paper").addEventListener("input", event => {
  const {name, value} = event.target;
  if (!name) return;
  state.drafts[draftKey()] ??= {};
  state.drafts[draftKey()][name] = value;
  save();
});
$("paper").addEventListener("submit", submit);
$("semester").addEventListener("change", event => {
  const term = event.target.value.trim();
  if (!/^20\d{2}[春秋]$/.test(term)) {
    event.target.value = semester;
    $("cloud-status").textContent = "学期请填写如 2026秋。";
    return;
  }
  semester = term;
  round = 1;
  state = load();
  render();
});
$("family").addEventListener("submit", event => {
  event.preventDefault();
  cloud(async () => {
    const passphrase = $("passphrase").value.trim();
    if (!passphrase) throw Error("请先输入家庭暗号。");
    const id = await identity(true);
    const data = await query(client.functions.invoke("unlock-family", {body: {passphrase}}));
    if (!data?.ok || !await checkAccess(id)) throw Error("家庭暗号验证失败。");
    $("passphrase").value = "";
    return sync();
  });
});
$("sync").addEventListener("click", () => cloud(sync));
$("restore").addEventListener("click", () => cloud(restore));
render();
if (window.supabase) client = window.supabase.createClient(SB_URL, SB_PUBLIC_KEY);
cloud(async () => await checkAccess(await identity()) ? sync() : "输入家庭暗号可同步或读取成绩。");
})();
