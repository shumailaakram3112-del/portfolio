'use strict';

/* ==========================================================================
   SCIENTIFIC CALCULATOR
   A self-contained expression engine (tokenizer -> parser -> evaluator)
   plus a thin UI layer. No eval() is used anywhere.
   ========================================================================== */

/* ==========================================================================
   1. TOKENIZER
   Converts a raw expression string (e.g. "2+sin(30)*√4") into a flat
   list of tokens the parser can consume.
   ========================================================================== */

const FUNCTION_NAMES = new Set(['sin', 'cos', 'tan', 'log', 'ln']);

function tokenize(source) {
  const tokens = [];
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];

    if (ch === ' ') { i++; continue; }

    // Numbers: digits with at most one decimal point.
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dotSeen = false;
      while (j < n && (/[0-9]/.test(source[j]) || (source[j] === '.' && !dotSeen))) {
        if (source[j] === '.') dotSeen = true;
        j++;
      }
      const raw = source.slice(i, j);
      if (raw === '.' || raw === '') throw new SyntaxError('Malformed number');
      tokens.push({ type: 'NUMBER', value: parseFloat(raw) });
      i = j;
      continue;
    }

    // Words: function names (sin, cos, ...) or the constant "e".
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Z]/.test(source[j])) j++;
      const word = source.slice(i, j);
      if (word === 'e') {
        tokens.push({ type: 'CONST', value: Math.E });
      } else if (FUNCTION_NAMES.has(word)) {
        tokens.push({ type: 'FUNC', value: word });
      } else {
        throw new SyntaxError(`Unknown identifier "${word}"`);
      }
      i = j;
      continue;
    }

    switch (ch) {
      case 'π': tokens.push({ type: 'CONST', value: Math.PI }); i++; continue;
      case '√': tokens.push({ type: 'FUNC', value: '√' }); i++; continue;
      case '(': tokens.push({ type: 'LPAREN' }); i++; continue;
      case ')': tokens.push({ type: 'RPAREN' }); i++; continue;
      case '!': tokens.push({ type: 'BANG' }); i++; continue;
      case '²': tokens.push({ type: 'SQUARE' }); i++; continue;
      case '³': tokens.push({ type: 'CUBE' }); i++; continue;
      case '+': case '-': case '*': case '/': case '%': case '^':
        tokens.push({ type: 'OP', value: ch }); i++; continue;
      default:
        throw new SyntaxError(`Unexpected character "${ch}"`);
    }
  }

  return tokens;
}

/* ==========================================================================
   2. PARSER (recursive descent)
   Builds an Abstract Syntax Tree honoring standard precedence:
   ( ) function-calls  >  ! ² ³ (postfix)  >  unary +/-  >  ^ (right-assoc)
   >  * / %  >  + -
   ========================================================================== */

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek() { return this.tokens[this.pos]; }
  advance() { return this.tokens[this.pos++]; }

  expect(type) {
    const t = this.advance();
    if (!t || t.type !== type) {
      throw new SyntaxError(`Expected ${type}${t ? ` but got ${t.type}` : ' but reached end of input'}`);
    }
    return t;
  }

  parse() {
    if (this.tokens.length === 0) throw new SyntaxError('Empty expression');
    const ast = this.parseExpression();
    if (this.pos !== this.tokens.length) {
      throw new SyntaxError('Unexpected trailing input');
    }
    return ast;
  }

  // expression := term (('+' | '-') term)*
  parseExpression() {
    let left = this.parseTerm();
    while (this.peek() && this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance().value;
      const right = this.parseTerm();
      left = { type: op === '+' ? 'Add' : 'Sub', left, right };
    }
    return left;
  }

  // term := power (('*' | '/' | '%') power)*
  parseTerm() {
    let left = this.parsePower();
    while (this.peek() && this.peek().type === 'OP' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.advance().value;
      const right = this.parsePower();
      const type = op === '*' ? 'Mul' : op === '/' ? 'Div' : 'Mod';
      left = { type, left, right };
    }
    return left;
  }

  // power := unary ('^' power)?     -- right-associative
  parsePower() {
    const left = this.parseUnary();
    if (this.peek() && this.peek().type === 'OP' && this.peek().value === '^') {
      this.advance();
      const right = this.parsePower();
      return { type: 'Pow', left, right };
    }
    return left;
  }

  // unary := ('-' | '+') unary | postfix
  parseUnary() {
    const t = this.peek();
    if (t && t.type === 'OP' && (t.value === '-' || t.value === '+')) {
      this.advance();
      const operand = this.parseUnary();
      return t.value === '-' ? { type: 'Neg', operand } : operand;
    }
    return this.parsePostfix();
  }

  // postfix := primary ('!' | '²' | '³')*
  parsePostfix() {
    let node = this.parsePrimary();
    while (this.peek() && ['BANG', 'SQUARE', 'CUBE'].includes(this.peek().type)) {
      const t = this.advance();
      if (t.type === 'BANG') node = { type: 'Factorial', operand: node };
      else if (t.type === 'SQUARE') node = { type: 'Pow', left: node, right: { type: 'Number', value: 2 } };
      else node = { type: 'Pow', left: node, right: { type: 'Number', value: 3 } };
    }
    return node;
  }

  // primary := NUMBER | CONST | FUNC '(' expression ')' | '(' expression ')'
  parsePrimary() {
    const t = this.peek();
    if (!t) throw new SyntaxError('Unexpected end of expression');

    if (t.type === 'NUMBER') { this.advance(); return { type: 'Number', value: t.value }; }
    if (t.type === 'CONST') { this.advance(); return { type: 'Number', value: t.value }; }

    if (t.type === 'FUNC') {
      this.advance();
      this.expect('LPAREN');
      const arg = this.parseExpression();
      this.expect('RPAREN');
      return { type: 'Call', name: t.value, arg };
    }

    if (t.type === 'LPAREN') {
      this.advance();
      const expr = this.parseExpression();
      this.expect('RPAREN');
      return expr;
    }

    throw new SyntaxError(`Unexpected token near "${t.value ?? t.type}"`);
  }
}

/* ==========================================================================
   3. EVALUATOR
   Walks the AST and produces a numeric result. Angle-sensitive functions
   respect the current DEG/RAD mode.
   ========================================================================== */

function toRadians(value, angleMode) {
  return angleMode === 'DEG' ? (value * Math.PI) / 180 : value;
}

function factorial(n) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Factorial needs a non-negative number');
  if (Math.abs(n - Math.round(n)) > 1e-9) throw new RangeError('Factorial needs an integer');
  n = Math.round(n);
  if (n > 170) throw new RangeError('Factorial overflow');
  let result = 1;
  for (let k = 2; k <= n; k++) result *= k;
  return result;
}

function applyFunction(name, x, angleMode) {
  switch (name) {
    case 'sin': return Math.sin(toRadians(x, angleMode));
    case 'cos': return Math.cos(toRadians(x, angleMode));
    case 'tan': {
      const rad = toRadians(x, angleMode);
      if (Math.abs(Math.cos(rad)) < 1e-12) throw new RangeError('tan is undefined here');
      return Math.tan(rad);
    }
    case 'log': if (x <= 0) throw new RangeError('log needs a positive number'); return Math.log10(x);
    case 'ln': if (x <= 0) throw new RangeError('ln needs a positive number'); return Math.log(x);
    case '√': if (x < 0) throw new RangeError('Cannot take √ of a negative number'); return Math.sqrt(x);
    default: throw new Error(`Unknown function "${name}"`);
  }
}

function evaluate(node, angleMode) {
  switch (node.type) {
    case 'Number': return node.value;
    case 'Neg': return -evaluate(node.operand, angleMode);
    case 'Add': return evaluate(node.left, angleMode) + evaluate(node.right, angleMode);
    case 'Sub': return evaluate(node.left, angleMode) - evaluate(node.right, angleMode);
    case 'Mul': return evaluate(node.left, angleMode) * evaluate(node.right, angleMode);
    case 'Div': {
      const r = evaluate(node.right, angleMode);
      if (r === 0) throw new RangeError('Division by zero');
      return evaluate(node.left, angleMode) / r;
    }
    case 'Mod': {
      const r = evaluate(node.right, angleMode);
      if (r === 0) throw new RangeError('Division by zero');
      return evaluate(node.left, angleMode) % r;
    }
    case 'Pow': return Math.pow(evaluate(node.left, angleMode), evaluate(node.right, angleMode));
    case 'Factorial': return factorial(evaluate(node.operand, angleMode));
    case 'Call': return applyFunction(node.name, evaluate(node.arg, angleMode), angleMode);
    default: throw new Error('Malformed expression tree');
  }
}

/** Tokenize -> parse -> evaluate a raw expression string in one call. */
function runExpression(source, angleMode) {
  const tokens = tokenize(source);
  const ast = new Parser(tokens).parse();
  const value = evaluate(ast, angleMode);
  if (!Number.isFinite(value)) throw new RangeError('Result is not a finite number');
  return value;
}

/** Appends the missing closing parentheses so partial input can still preview. */
function autoCloseParens(source) {
  let depth = 0;
  for (const ch of source) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
  }
  return depth > 0 ? source + ')'.repeat(depth) : source;
}

/* ==========================================================================
   4. NUMBER FORMATTING
   ========================================================================== */

function formatNumber(value) {
  if (Object.is(value, -0)) value = 0;

  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }

  // Cap decimal places so results stay readable (also trims floating point
  // noise, e.g. 0.1 + 0.2, and any trailing zeros the rounding leaves behind).
  const MAX_DECIMALS = 8;
  const rounded = parseFloat(value.toFixed(MAX_DECIMALS));
  return rounded.toString();
}

/** Adds thousands separators to the integer part of a display string only. */
function withThousandsSeparators(numStr) {
  if (numStr.includes('e') || numStr === 'Error') return numStr;
  const negative = numStr.startsWith('-');
  const unsigned = negative ? numStr.slice(1) : numStr;
  const [intPart, fracPart] = unsigned.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (negative ? '-' : '') + grouped + (fracPart !== undefined ? '.' + fracPart : '');
}

/** Converts the internal parser-friendly expression into a pretty display string. */
function prettifyExpression(expr) {
  return expr.replace(/\*/g, '×').replace(/\//g, '÷');
}

/* ==========================================================================
   5. CALCULATOR STATE + UI CONTROLLER
   ========================================================================== */

const state = {
  expression: '',        // raw, parser-friendly string currently being built
  lastResult: '0',        // most recent computed value, as a plain numeric string
  justEvaluated: false,   // true right after "=" was pressed
  angleMode: localStorage.getItem('sciCalcAngleMode') || 'DEG',
  memory: null,            // number | null
  history: loadHistory(),  // [{ expression, result }]
};

// ---- DOM references ------------------------------------------------------
const el = {
  calculator: document.getElementById('calculator'),
  expression: document.getElementById('expressionDisplay'),
  result: document.getElementById('resultDisplay'),
  error: document.getElementById('errorMsg'),
  pad: document.getElementById('pad'),
  angleToggle: document.getElementById('angleToggle'),
  memoryIndicator: document.getElementById('memoryIndicator'),
  historyToggle: document.getElementById('historyToggle'),
  historyPanel: document.getElementById('historyPanel'),
  historyList: document.getElementById('historyList'),
  clearHistory: document.getElementById('clearHistory'),
  copyBtn: document.getElementById('copyBtn'),
};

/* ---- persistence --------------------------------------------------------- */

function loadHistory() {
  try {
    const raw = localStorage.getItem('sciCalcHistory');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  localStorage.setItem('sciCalcHistory', JSON.stringify(state.history.slice(0, 50)));
}

/* ---- character classification helpers ------------------------------------ */

const RE_DIGIT_OR_DOT = /[0-9.]/;
const RE_CLOSED_VALUE_END = /[)!²³πe]/; // chars that terminate a "complete value"
const RE_NEW_VALUE_START = /[(0-9a-zA-Z√πe]/; // chars that begin a new value

function lastChar(str) { return str.length ? str[str.length - 1] : ''; }

/** Decides whether an implicit "×" should be inserted between two tokens
 *  (e.g. "2π" -> "2×π", "2(" -> "2×(", ")5" -> ")×5"). */
function needsImplicitMultiply(prevChar, nextText) {
  if (!prevChar) return false;
  const nextChar = nextText[0];
  const prevIsDigit = RE_DIGIT_OR_DOT.test(prevChar);
  const prevIsClosedValue = RE_CLOSED_VALUE_END.test(prevChar);
  const nextStartsNewValue = RE_NEW_VALUE_START.test(nextChar);
  const nextIsDigit = RE_DIGIT_OR_DOT.test(nextChar);

  if (prevIsDigit) return nextStartsNewValue && !nextIsDigit; // "25" stays one number
  if (prevIsClosedValue) return nextStartsNewValue;           // anything after ) ! ² ³ π e
  return false;
}

/* ---- expression building --------------------------------------------------
   All button/keyboard input funnels through appendToken() so implicit
   multiplication and the "continue after =" behavior stay consistent. */

function appendToken(text, { isOperator = false, isPostfix = false } = {}) {
  clearError();

  if (state.justEvaluated) {
    if (isOperator || isPostfix) {
      // Continue chaining calculations from the previous result.
      state.expression = state.lastResult;
    } else {
      // Any other input starts a brand-new expression.
      state.expression = '';
    }
    state.justEvaluated = false;
  }

  if (isOperator) {
    appendOperator(text);
  } else if (isPostfix) {
    appendPostfix(text);
  } else {
    appendValue(text);
  }

  refreshDisplay();
}

function appendValue(text) {
  const prev = lastChar(state.expression);

  if (needsImplicitMultiply(prev, text)) {
    state.expression += '*';
  }

  if (text === '.') {
    const trailingNumber = (state.expression.match(/[0-9.]*$/) || [''])[0];
    if (trailingNumber.includes('.')) return; // already has a decimal point
    if (trailingNumber === '') state.expression += '0';
  }

  if (text === ')') {
    const opens = (state.expression.match(/\(/g) || []).length;
    const closes = (state.expression.match(/\)/g) || []).length;
    const prevIsOperatorOrOpen = /[+\-*/%^(]/.test(prev);
    if (opens <= closes || prevIsOperatorOrOpen || prev === '') return; // nothing to close
  }

  state.expression += text;
}

function appendOperator(op) {
  const expr = state.expression;

  if (expr === '') {
    if (op === '-') state.expression = '-'; // allow a leading negative sign
    return;
  }

  const prev = lastChar(expr);

  if (/[+\-*/%^]/.test(prev)) {
    // Two operators in a row: allow "5*-3" (negative literal) but otherwise
    // replace the previous operator with the newly pressed one.
    if (op === '-' && prev !== '-') state.expression += op;
    else state.expression = expr.slice(0, -1) + op;
    return;
  }

  if (prev === '(') {
    if (op === '-') state.expression += op; // negative number right after "("
    return;
  }

  state.expression += op;
}

function appendPostfix(symbol) {
  const prev = lastChar(state.expression);
  if (!prev || !/[0-9)πe]/.test(prev)) return; // postfix needs a value to act on
  state.expression += symbol;
}

function backspace() {
  clearError();
  if (state.justEvaluated) {
    resetAll();
    return;
  }
  state.expression = state.expression.slice(0, -1);
  refreshDisplay();
}

function clearEntry() {
  clearError();
  // Removes the number currently being typed; if there isn't one, clears all.
  const trimmed = state.expression.replace(/[0-9.]*$/, '');
  state.expression = trimmed === state.expression ? '' : trimmed;
  state.justEvaluated = false;
  refreshDisplay();
}

function resetAll() {
  clearError();
  state.expression = '';
  state.justEvaluated = false;
  refreshDisplay();
}

/* ---- evaluation ------------------------------------------------------------ */

function tryEvaluate(source) {
  if (!source) return null;
  try {
    const value = runExpression(autoCloseParens(source), state.angleMode);
    return formatNumber(value);
  } catch {
    return null;
  }
}

function calculateResult() {
  if (!state.expression) return;
  clearError();

  try {
    const closedExpr = autoCloseParens(state.expression);
    const value = runExpression(closedExpr, state.angleMode);
    const formatted = formatNumber(value);

    addHistoryEntry(closedExpr, formatted);

    state.lastResult = formatted;
    state.expression = closedExpr;
    state.justEvaluated = true;
    refreshDisplay();
  } catch (err) {
    showError(err.message || 'Invalid expression');
  }
}

/* ---- display ---------------------------------------------------------------- */

function refreshDisplay() {
  el.expression.textContent = prettifyExpression(state.expression) || ' ';

  let resultText;
  if (state.expression === '') {
    resultText = state.justEvaluated ? state.lastResult : '0';
  } else {
    const preview = tryEvaluate(state.expression);
    resultText = preview !== null ? preview : state.lastResult;
  }

  el.result.textContent = withThousandsSeparators(resultText);
  el.result.classList.remove('pulse');
  // Force reflow so the pulse animation can replay on repeated results.
  void el.result.offsetWidth;
  el.result.classList.add('pulse');
  // Keep the tail (decimal digits) visible instead of the scrolled-in start.
  el.result.scrollLeft = el.result.scrollWidth;

  el.memoryIndicator.classList.toggle('visible', state.memory !== null);
}

function showError(message) {
  el.error.textContent = message;
}

function clearError() {
  el.error.textContent = '';
}

function getDisplayedValue() {
  const raw = el.result.textContent.replace(/,/g, '');
  const value = parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
}

/* ---- history ----------------------------------------------------------------- */

function addHistoryEntry(expression, result) {
  state.history.unshift({ expression: prettifyExpression(expression), result });
  state.history = state.history.slice(0, 50);
  saveHistory();
  renderHistory();
}

function renderHistory() {
  el.historyList.innerHTML = '';

  if (state.history.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = 'No calculations yet';
    el.historyList.appendChild(empty);
    return;
  }

  for (const entry of state.history) {
    const item = document.createElement('li');
    item.className = 'history-item';
    item.innerHTML = `
      <div class="h-expr">${entry.expression} =</div>
      <div class="h-result">${withThousandsSeparators(entry.result)}</div>
    `;
    item.addEventListener('click', () => {
      state.expression = entry.result;
      state.justEvaluated = false;
      refreshDisplay();
      el.historyPanel.classList.remove('open');
    });
    el.historyList.appendChild(item);
  }
}

/* ---- memory -------------------------------------------------------------------- */

function memoryClear() { state.memory = null; refreshDisplay(); }
function memoryRecall() {
  if (state.memory === null) return;
  appendToken(formatNumber(state.memory));
}
function memoryAdd() {
  state.memory = (state.memory ?? 0) + getDisplayedValue();
  refreshDisplay();
}
function memorySubtract() {
  state.memory = (state.memory ?? 0) - getDisplayedValue();
  refreshDisplay();
}
function memoryStore() {
  state.memory = getDisplayedValue();
  refreshDisplay();
}

/* ---- copy result ----------------------------------------------------------------- */

async function copyResult() {
  const text = el.result.textContent.replace(/,/g, '');
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard API unavailable (e.g. insecure context) — fail silently in UI.
  }
  el.copyBtn.classList.add('copied');
  setTimeout(() => el.copyBtn.classList.remove('copied'), 900);
}

/* ==========================================================================
   6. EVENT WIRING
   ========================================================================== */

el.pad.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;

  triggerRipple(btn);

  if (btn.dataset.num !== undefined) appendToken(btn.dataset.num);
  else if (btn.dataset.insert !== undefined) appendToken(btn.dataset.insert);
  else if (btn.dataset.op !== undefined) appendToken(btn.dataset.op, { isOperator: true });
  else if (btn.dataset.postfix !== undefined) appendToken(btn.dataset.postfix, { isPostfix: true });
  else if (btn.dataset.action !== undefined) handleAction(btn.dataset.action);
});

function handleAction(action) {
  switch (action) {
    case 'ac': resetAll(); break;
    case 'ce': clearEntry(); break;
    case 'backspace': backspace(); break;
    case 'equals': calculateResult(); break;
    case 'mc': memoryClear(); break;
    case 'mr': memoryRecall(); break;
    case 'mplus': memoryAdd(); break;
    case 'mminus': memorySubtract(); break;
    case 'ms': memoryStore(); break;
  }
}

function triggerRipple(btn) {
  btn.classList.remove('rippling');
  void btn.offsetWidth;
  btn.classList.add('rippling');
}

// ---- angle mode toggle ----
el.angleToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.angle-btn');
  if (!btn) return;
  state.angleMode = btn.dataset.mode;
  localStorage.setItem('sciCalcAngleMode', state.angleMode);
  for (const b of el.angleToggle.querySelectorAll('.angle-btn')) {
    const active = b === btn;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }
  refreshDisplay();
});

// ---- history panel ----
el.historyToggle.addEventListener('click', () => {
  el.historyPanel.classList.toggle('open');
  el.historyToggle.classList.toggle('active');
});

el.clearHistory.addEventListener('click', () => {
  state.history = [];
  saveHistory();
  renderHistory();
});

// ---- copy ----
el.copyBtn.addEventListener('click', copyResult);

/* ---- keyboard support -------------------------------------------------------- */

const KEY_TO_NUM = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.']);
const KEY_TO_OP = { '+': '+', '-': '-', '*': '*', '/': '/', '%': '%', '^': '^' };

function findButtonForKey(e) {
  if (KEY_TO_NUM.has(e.key)) return el.pad.querySelector(`[data-num="${CSS.escape(e.key)}"]`);
  if (KEY_TO_OP[e.key]) return el.pad.querySelector(`[data-op="${CSS.escape(KEY_TO_OP[e.key])}"]`);
  if (e.key === '(') return el.pad.querySelector('[data-insert="("]');
  if (e.key === ')') return el.pad.querySelector('[data-insert=")"]');
  if (e.key === 'Enter' || e.key === '=') return el.pad.querySelector('[data-action="equals"]');
  if (e.key === 'Backspace') return el.pad.querySelector('[data-action="backspace"]');
  if (e.key === 'Delete') return el.pad.querySelector('[data-action="ce"]');
  if (e.key === 'Escape') return el.pad.querySelector('[data-action="ac"]');
  return null;
}

window.addEventListener('keydown', (e) => {
  const btn = findButtonForKey(e);
  if (!btn) return;
  e.preventDefault();
  btn.classList.add('key-active');
  btn.click();
});

window.addEventListener('keyup', (e) => {
  const btn = findButtonForKey(e);
  if (btn) btn.classList.remove('key-active');
});

/* ==========================================================================
   7. INITIALIZATION
   ========================================================================== */

(function init() {
  // Reflect persisted angle mode in the toggle UI.
  for (const b of el.angleToggle.querySelectorAll('.angle-btn')) {
    const active = b.dataset.mode === state.angleMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }
  renderHistory();
  refreshDisplay();
})();
