export function calculate(expression) {
  const source = expression.trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '.');
  if (source.length > 160) throw new RangeError('Expression limit');
  const scanner = /\s*((?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?|[()+*/%\-])/gy;
  const tokens = [];
  while (scanner.lastIndex < source.length) {
    const token = scanner.exec(source);
    if (!token) throw new SyntaxError('Unknown token');
    tokens.push(token[1]);
  }
  let cursor = 0;
  const accept = (value) => {
    if (tokens[cursor] !== value) return false;
    cursor++;
    return true;
  };
  function factor() {
    if (accept('-')) return -factor();
    if (accept('+')) return factor();
    let value;
    if (accept('(')) {
      value = sum();
      if (!accept(')')) throw new SyntaxError('Missing parenthesis');
    } else {
      const number = tokens[cursor++];
      if (!number || !/^[\d.]/.test(number)) throw new SyntaxError('Missing number');
      value = Number(number);
    }
    if (accept('%')) value /= 100;
    return value;
  }
  function product() {
    let value = factor();
    while (tokens[cursor] === '*' || tokens[cursor] === '/') {
      const op = tokens[cursor++];
      const next = factor();
      if (op === '/' && next === 0) throw new RangeError('Division by zero');
      value = op === '*' ? value * next : value / next;
    }
    return value;
  }
  function sum() {
    let value = product();
    while (tokens[cursor] === '+' || tokens[cursor] === '-') {
      const op = tokens[cursor++];
      const next = product();
      value = op === '+' ? value + next : value - next;
    }
    return value;
  }
  const answer = sum();
  if (cursor < tokens.length) throw new SyntaxError('Unexpected token');
  if (!Number.isFinite(answer)) throw new RangeError('Result out of range');
  return String(Number(answer.toPrecision(12)));
}

export function localDate(date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function calendarCells(year, month) {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => localDate(new Date(year, month, 1 + index - offset, 12)));
}

export function filePathIncludes(entries, startId, targetId) {
  const seen = new Set();
  for (let current = startId; current && current !== 'root'; current = entries.get(current)?.parentId) {
    if (current === targetId) return true;
    if (seen.has(current)) throw new Error('Invalid ancestry');
    seen.add(current);
  }
  return false;
}

export function cleanFileName(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.trim().normalize('NFC');
  return cleaned && cleaned.length <= 100 && !/[\/\\\p{Cc}]/u.test(cleaned) && !['.', '..'].includes(cleaned) ? cleaned : '';
}

export function remainingTime(timer, now = Date.now()) {
  if (timer.endsAt === null) return timer.remaining;
  return Math.max(0, Math.min(timer.remaining, timer.endsAt - Math.max(timer.startedAt, now)));
}
