// Pure logic: runs in Apps Script (globals) and Node (module.exports).

var MONTHLY_SUFFIX = '\\s*(?:\\/\\s*mo(?:nth)?\\b|per\\s+month|monthly|(?:\\bmp\\b|(?<=\\d)mp\\b)|a\\s+month)';
var AMOUNT = '\\$\\s*([\\d,]+(?:\\.\\d+)?)';

function toNumber_(s) {
  return parseFloat(String(s).replace(/,/g, ''));
}

function round2_(n) {
  return Math.round(n * 100) / 100;
}

// Extension point: each rule returns an annualized AP number or null.
var AP_RULES = [
  // 1. Amount after an "AP" label, e.g. "AP: $2,400" (monthly suffix still honored).
  function (text) {
    var m = new RegExp('\\bAP\\b\\s*[:=\\-]?\\s*' + AMOUNT + '(' + MONTHLY_SUFFIX + ')?', 'i').exec(text);
    if (!m) return null;
    var n = toNumber_(m[1]);
    return m[2] ? n * 12 : n;
  },
  // 2. First amount followed by a monthly marker -> x12.
  function (text) {
    var m = new RegExp(AMOUNT + MONTHLY_SUFFIX, 'i').exec(text);
    return m ? toNumber_(m[1]) * 12 : null;
  },
  // 3. First $amount, taken as annual.
  function (text) {
    var m = new RegExp(AMOUNT, 'i').exec(text);
    return m ? toNumber_(m[1]) : null;
  }
];

// Extension point: labels that introduce the client name.
var CLIENT_LABELS = ['client', 'name'];

function parseClient_(text) {
  var re = new RegExp('(?:^|[\\n|,;])\\s*(?:' + CLIENT_LABELS.join('|') + ')\\s*[:=]\\s*([^\\n|,;]+)', 'i');
  var m = re.exec(text);
  if (!m) return null;
  var v = m[1].trim();
  return v || null;
}

function parsePolicyPost(text) {
  if (typeof text !== 'string' || !text.trim()) return { ap: null, client: null };
  var ap = null;
  for (var i = 0; i < AP_RULES.length && ap === null; i++) {
    var v = AP_RULES[i](text);
    if (v !== null && isFinite(v)) ap = round2_(v);
  }
  return { ap: ap, client: parseClient_(text) };
}

if (typeof module !== 'undefined') module.exports = { parsePolicyPost: parsePolicyPost };
