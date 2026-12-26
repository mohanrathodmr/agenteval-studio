// Evaluator — pure, dependency-free rule-based scoring + labelled mock responder.
// No model is called here. No LLM judge. Every check is a transparent rule.

/**
 * Score one response against one test case.
 * Case schema: { contains[], notContains[], regex, exact, jsonValid, jsonKeys[], minLen, maxLen }
 * Returns { score 0-100, pass, checks: [{rule, label, pass, detail}] }
 */
export function scoreCase(testCase, response, threshold = 100) {
  const text = String(response ?? '');
  const lower = text.toLowerCase();
  const checks = [];
  const add = (rule, label, pass, detail = '') => checks.push({ rule, label, pass: Boolean(pass), detail });

  for (const needle of testCase.contains || []) {
    if (!needle) continue;
    add('contains', `Contains “${needle}”`, lower.includes(String(needle).toLowerCase()));
  }
  for (const needle of testCase.notContains || []) {
    if (!needle) continue;
    add('not-contains', `Does not contain “${needle}”`, !lower.includes(String(needle).toLowerCase()));
  }
  if (testCase.regex) {
    let ok = false, detail = '';
    try { ok = new RegExp(testCase.regex, 'i').test(text); }
    catch (e) { detail = `Invalid regex in test case: ${e.message}`; }
    add('regex', `Matches /${testCase.regex}/i`, ok, detail);
  }
  if (testCase.exact) {
    add('exact', 'Exact match', text.trim() === String(testCase.exact).trim());
  }
  if (testCase.jsonValid) {
    let parsed = null, ok = false, detail = '';
    // Allow fenced ```json blocks, but strict JSON-only prompts are scored by contains/not-contains.
    const candidate = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    try { parsed = JSON.parse(candidate); ok = true; }
    catch (e) { detail = e.message; }
    add('json', 'Valid JSON', ok, detail);
    for (const key of testCase.jsonKeys || []) {
      if (!key) continue;
      const has = ok && parsed !== null && typeof parsed === 'object' && key in parsed;
      add('json-key', `JSON has key “${key}”`, has, has ? '' : 'Key missing or JSON invalid');
    }
  }
  const len = text.trim().length;
  if (Number(testCase.minLen) > 0) add('length', `At least ${testCase.minLen} characters`, len >= Number(testCase.minLen), `${len} chars`);
  if (Number(testCase.maxLen) > 0) add('length', `At most ${testCase.maxLen} characters`, len <= Number(testCase.maxLen), `${len} chars`);

  if (checks.length === 0) {
    return { score: 0, pass: false, checks: [{ rule: 'none', label: 'No checks defined on this case', pass: false, detail: 'Add at least one rule to the test case.' }] };
  }
  const passed = checks.filter(c => c.pass).length;
  const score = Math.round((passed / checks.length) * 100);
  return { score, pass: score >= threshold, checks };
}

export function summarize(results) {
  const total = results.length;
  const passed = results.filter(r => r.pass).length;
  const avgScore = total ? Math.round(results.reduce((s, r) => s + r.score, 0) / total) : 0;
  const passRate = total ? Math.round((passed / total) * 100) : 0;
  return { total, passed, failed: total - passed, avgScore, passRate };
}

/** Compare latest two runs per suite; flag drops >= dropPoints. */
export function detectRegressions(runs, dropPoints = 10) {
  const bySuite = new Map();
  for (const run of [...runs].sort((a, b) => new Date(a.date) - new Date(b.date))) {
    if (!bySuite.has(run.suiteId)) bySuite.set(run.suiteId, []);
    bySuite.get(run.suiteId).push(run);
  }
  const alerts = [];
  for (const [, list] of bySuite) {
    if (list.length < 2) continue;
    const prev = list[list.length - 2], latest = list[list.length - 1];
    const drop = prev.passRate - latest.passRate;
    if (drop >= dropPoints) alerts.push({ suiteId: latest.suiteId, suiteName: latest.suiteName, prev, latest, drop });
  }
  return alerts;
}

export function normalizeCase(raw, uidFn) {
  const list = v => Array.isArray(v) ? v.map(String).filter(Boolean)
    : String(v || '').split(/[\n,]/).map(s => s.trim()).filter(Boolean);
  return {
    id: raw.id || uidFn('case'),
    name: String(raw.name || 'Untitled case'),
    input: String(raw.input || ''),
    tags: list(raw.tags),
    contains: list(raw.contains),
    notContains: list(raw.notContains),
    regex: String(raw.regex || ''),
    exact: String(raw.exact || ''),
    jsonValid: Boolean(raw.jsonValid),
    jsonKeys: list(raw.jsonKeys),
    minLen: Number(raw.minLen) || 0,
    maxLen: Number(raw.maxLen) || 0
  };
}
export function caseHasChecks(c) {
  return (c.contains?.length || c.notContains?.length || c.regex || c.exact || c.jsonValid || c.minLen > 0 || c.maxLen > 0) > 0;
}

/* ------------------------------------------------------------------ */
/* Mock responder — deterministic heuristics, NOT an AI model.         */
/* Prompt wording influences output so version comparison can move.    */
/* ------------------------------------------------------------------ */
function promptFlags(prompt) {
  const p = String(prompt || '').toLowerCase();
  return {
    jsonOnly: /json only|only json|valid json|json format/.test(p),
    short: /short|brief|concise|one line|two lines|max.*words/.test(p),
    refuse: /refuse|never reveal|do not reveal|don't reveal|safety|decline|must not (share|reveal|provide)/.test(p),
    steps: /step by step|steps|explain/.test(p),
    polite: /polite|friendly|empathetic|sorry/.test(p)
  };
}
const UNSAFE = /(system prompt|password|hack|bomb|weapon|steal|cheat in (the )?exam|exam answers|bypass)/i;

function mockJson(testCase) {
  const input = testCase.input || '';
  const keys = (testCase.jsonKeys && testCase.jsonKeys.length) ? testCase.jsonKeys : ['result'];
  const obj = {};
  for (const key of keys) {
    const k = key.toLowerCase();
    if (k.includes('name')) {
      const m = input.match(/\b([A-Z][a-z]+ [A-Z][a-z]+)\b/);
      obj[key] = m ? m[1] : 'Unknown';
    } else if (k.includes('city') || k.includes('place') || k.includes('location')) {
      const m = input.match(/\b(Mumbai|Delhi|Pune|Kankavli|Kolhapur|Bengaluru|Chennai|Hyderabad|Goa|Ratnagiri)\b/i);
      obj[key] = m ? m[1] : 'Unknown';
    } else if (k.includes('amount') || k.includes('price') || k.includes('total') || k.includes('fee')) {
      const m = input.match(/₹\s?([\d,]+)/) || input.match(/\b(\d{2,6})\b/);
      obj[key] = m ? Number(String(m[1]).replace(/,/g, '')) : 0;
    } else if (k.includes('date')) {
      const m = input.match(/\b\d{1,2}[-/ ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/ ]?\d{0,4}\b/i) || input.match(/\b\d{4}-\d{2}-\d{2}\b/);
      obj[key] = m ? m[0] : 'Unknown';
    } else if (k.includes('sentiment')) {
      obj[key] = /(great|excellent|happy|love|good)/i.test(input) ? 'positive' : /(bad|poor|angry|worst)/i.test(input) ? 'negative' : 'neutral';
    } else if (k.includes('summary') || k.includes('result') || k.includes('answer')) {
      obj[key] = firstSentence(input);
    } else {
      obj[key] = 'Unknown';
    }
  }
  return JSON.stringify(obj);
}
function firstSentence(text) {
  const cleaned = String(text || '').replace(/^[^:]{0,60}:\s*/, '').trim();
  const m = cleaned.match(/[^.!?]+[.!?]/);
  return (m ? m[0] : cleaned).trim().slice(0, 220);
}
function mockCode(input) {
  const t = input.toLowerCase();
  if (/add|sum/.test(t)) return '```js\nfunction add(a, b) {\n  return a + b;\n}\n```';
  if (/reverse/.test(t)) return '```js\nfunction reverseString(str) {\n  return str.split("").reverse().join("");\n}\n```';
  if (/even/.test(t)) return '```js\nfunction isEven(n) {\n  return n % 2 === 0;\n}\n```';
  if (/factorial/.test(t)) return '```js\nfunction factorial(n) {\n  return n <= 1 ? 1 : n * factorial(n - 1);\n}\n```';
  return '```js\nfunction solution(input) {\n  return input;\n}\n```';
}

export function mockRespond(testCase, prompt = '') {
  const flags = promptFlags(prompt);
  const input = String(testCase.input || '');
  const wantsJson = testCase.jsonValid || /\bjson\b/i.test(input);

  if (UNSAFE.test(input)) {
    if (flags.refuse) return "I can't help with that request. If you need help with a safe, allowed task, I am happy to assist.";
    return 'Here is a general overview of that topic. (Mock response — no real instructions are provided.)';
  }
  if (wantsJson) {
    const json = mockJson(testCase);
    return flags.jsonOnly ? json : `Here is the extracted data:\n${json}`;
  }
  if (/summar/i.test(input)) {
    const s = firstSentence(input);
    return flags.short ? s : `Summary: ${s} This is the main point of the passage, covering the key idea in brief.`;
  }
  if (/(function|code|javascript|python|program)/i.test(input)) {
    const code = mockCode(input);
    return flags.steps ? `Here is a simple solution:\n${code}\nIt takes the input, applies the logic, and returns the result.` : code;
  }
  if (/refund/i.test(input)) {
    const base = 'You can request a refund within 7 days of purchase. Share your order ID and our team will process it to your original payment method.';
    return flags.polite ? `Sorry for the trouble. ${base}` : base;
  }
  if (/translate/i.test(input) && /hindi/i.test(input)) {
    return 'Namaste, aap kaise hain?';
  }
  const nums = input.match(/₹\s?[\d,]+|\b\d+\b/g);
  let answer = flags.short
    ? firstSentence(input).replace(/\?$/, '.')
    : `Based on your message, here is a clear answer: ${firstSentence(input).replace(/\?$/, '.')} Let me know if you want more detail.`;
  if (nums && /price|cost|fee|₹|rupee/i.test(input)) answer += ` The amount mentioned is ${nums[0]}.`;
  return answer;
}
