// src/format.js
var EMPTY = "\u2014";
var P_VALUE_NAMES = /* @__PURE__ */ new Set(["p_value", "p.value", "p-value", "pvalue", "pr(>|t|)", "pr(>|z|)", "pr(>chisq)", "p>|t|", "p>|z|"]);
function isPValueName(name) {
  return typeof name === "string" && P_VALUE_NAMES.has(asciiLower(name));
}
function asciiLower(value) {
  return value.replace(/[A-Z]/g, (c) => c.toLowerCase());
}
function asciiCapitalize(value) {
  return /^[a-z]/.test(value) ? value[0].toUpperCase() + value.slice(1) : value;
}
var isNumber = (value) => typeof value === "number" && Number.isFinite(value);
function decompose(x) {
  const [mantissa, exponent] = Math.abs(x).toExponential().split("e");
  const digits = mantissa.replace(".", "").replace(/0+$/, "") || "0";
  return { digits, exp: Number(exponent) };
}
function increment(digits) {
  const out = digits.split("");
  let i = out.length - 1;
  while (i >= 0) {
    if (out[i] === "9") {
      out[i] = "0";
      i -= 1;
    } else {
      out[i] = String(Number(out[i]) + 1);
      return out.join("");
    }
  }
  return "1" + out.join("");
}
function fixedDigits(x, places) {
  let whole;
  if (x === 0) {
    whole = "0";
  } else {
    const { digits, exp: exp2 } = decompose(x);
    const keep = exp2 + 1 + places;
    if (keep < 0) {
      whole = "0";
    } else if (keep === 0) {
      whole = digits[0] >= "5" ? "1" : "0";
    } else {
      let head = digits.length >= keep ? digits.slice(0, keep) : digits + "0".repeat(keep - digits.length);
      if (digits.length > keep && digits[keep] >= "5") head = increment(head);
      whole = head.replace(/^0+(?=\d)/, "");
    }
  }
  if (places === 0) return whole;
  whole = whole.padStart(places + 1, "0");
  return whole.slice(0, -places) + "." + whole.slice(-places);
}
function group(integer) {
  if (integer.length < 5) return integer;
  let out = "";
  for (let i = 0; i < integer.length; i++) {
    if (i > 0 && (integer.length - i) % 3 === 0) out += ",";
    out += integer[i];
  }
  return out;
}
function signed(x, body) {
  return x < 0 && /[1-9]/.test(body) ? "-" + body : body;
}
function formatFixed(x, places = 3) {
  if (!isNumber(x)) return EMPTY;
  const [integer, fraction] = fixedDigits(x, places).split(".");
  const body = fraction === void 0 ? group(integer) : group(integer) + "." + fraction;
  return signed(x, body);
}
function formatScientific(x, significant = 3) {
  if (!isNumber(x)) return EMPTY;
  if (x === 0) return "0." + "0".repeat(significant - 1) + "e+0";
  let { digits, exp: exp2 } = decompose(x);
  let head = digits.length >= significant ? digits.slice(0, significant) : digits + "0".repeat(significant - digits.length);
  if (digits.length > significant && digits[significant] >= "5") head = increment(head);
  if (head.length > significant) {
    head = head.slice(0, significant);
    exp2 += 1;
  }
  const mantissa = significant > 1 ? head[0] + "." + head.slice(1) : head;
  return (x < 0 ? "-" : "") + mantissa + "e" + (exp2 < 0 ? "-" : "+") + Math.abs(exp2);
}
var DATA_PLACES = 3;
var RESULT_PLACES = 2;
function formatNumber(x, decimal = false, places = DATA_PLACES) {
  if (!isNumber(x)) return EMPTY;
  if (!decimal && Number.isInteger(x)) return formatFixed(x, 0);
  return formatFixed(x, places);
}
function formatExact(x) {
  if (!isNumber(x)) return EMPTY;
  if (x === 0) return "0";
  const { digits, exp: exp2 } = decompose(x);
  return formatFixed(x, Math.max(0, digits.length - exp2 - 1));
}
function dropsDigits(x, text2) {
  if (!isNumber(x)) return false;
  const plain = text2.replace(/,/g, "");
  return !/^-?\d+(\.\d+)?$/.test(plain) || Number(plain) !== x;
}
function formatPValue(p) {
  if (!isNumber(p)) return formatValue(p);
  return p < 1e-3 ? "< 0.001" : formatFixed(p, 3);
}
function formatPercent(x) {
  if (!isNumber(x)) return formatValue(x);
  const percent = x * 100;
  return isNumber(percent) ? formatFixed(percent, 1).replace(/\.0$/, "") + "%" : EMPTY;
}
function formatValue(value, decimal = false, places = DATA_PLACES) {
  if (value === null || value === void 0) return EMPTY;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return formatNumber(value, decimal, places);
  if (typeof value === "string") return value;
  return EMPTY;
}
var LN2_HI = [0.6931471803691238, -0.6931471803691238];
var LN2_LO = [19082149292705877e-26, -19082149292705877e-26];
var INV_LN2 = 1.4426950408889634;
var P1 = 0.16666666666666602;
var P2 = -0.0027777777777015593;
var P3 = 6613756321437934e-20;
var P4 = -16533902205465252e-22;
var P5 = 41381367970572385e-24;
function pow2(k) {
  let result = 1;
  let base = k < 0 ? 0.5 : 2;
  let n = Math.abs(k);
  while (n > 0) {
    if (n % 2 === 1) result *= base;
    base *= base;
    n = Math.floor(n / 2);
  }
  return result;
}
function exp(x) {
  if (!isNumber(x)) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  const sign = x < 0 ? 1 : 0;
  const size = Math.abs(x);
  let hi = 0;
  let lo = 0;
  let k = 0;
  if (size > 0.5 * LN2_HI[0]) {
    if (size < 1.5 * LN2_HI[0]) {
      hi = x - LN2_HI[sign];
      lo = LN2_LO[sign];
      k = 1 - sign - sign;
    } else {
      k = Math.trunc(INV_LN2 * x + (sign ? -0.5 : 0.5));
      hi = x - k * LN2_HI[0];
      lo = k * LN2_LO[0];
    }
    x = hi - lo;
  } else if (size < 3725290298461914e-24) {
    return 1 + x;
  }
  const t = x * x;
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - (x * c / (c - 2) - x);
  const y = 1 - (lo - x * c / (2 - c) - hi);
  return k >= -1021 ? y * pow2(k) : y * pow2(k + 1e3) * pow2(-1e3);
}

// src/render.js
var ROW_LIMIT = 25;
var FEATURE_LIMIT = 10;
var WIDE_TEXT = 24;
var KINDS = /* @__PURE__ */ new Set(["model", "table", "test", "code_snippet", "dag", "tree", "image", "vega-lite", "page"]);
var COLUMN_LABELS = {
  term: "Term",
  estimate: "Estimate",
  std_error: "Std. error",
  statistic: "Statistic",
  p_value: "p-value",
  conf_low: "CI lower",
  conf_high: "CI upper",
  group: "Group",
  variance: "Variance",
  std_dev: "Std. dev.",
  correlation: "Correlation",
  feature: "Feature",
  importance: "Importance",
  edf: "EDF",
  ref_df: "Ref. df",
  df: "df",
  rhat: "R-hat",
  ess_bulk: "Bulk ESS",
  ess_tail: "Tail ESS",
  parameter: "Parameter",
  prior: "Prior",
  source: "Source"
};
var BAYESIAN_LABELS = { estimate: "Posterior mean", std_error: "Posterior SD", conf_low: "Interval lower", conf_high: "Interval upper" };
var METRIC_LABELS = {
  nobs: "Observations",
  df_resid: "Residual df",
  df_model: "Model df",
  aic: "AIC",
  bic: "BIC",
  rsquared: "R\xB2",
  "r.squared": "R\xB2",
  rsquared_adj: "Adjusted R\xB2",
  "adj.r.squared": "Adjusted R\xB2",
  pseudo_rsquared: "Pseudo R\xB2",
  sigma: "Residual SD",
  llf: "Log likelihood",
  log_likelihood: "Log likelihood",
  deviance: "Deviance",
  "null.deviance": "Null deviance",
  dispersion: "Dispersion",
  converged: "Converged",
  reml: "REML",
  confidence_level: "Confidence level",
  interval_method: "Interval method",
  vcov_type: "Standard errors",
  n_estimators: "Trees",
  max_depth: "Maximum depth",
  learning_rate: "Learning rate",
  n_features: "Features",
  importance_type: "Importance type",
  objective: "Objective",
  n_events: "Events",
  concordance: "Concordance",
  theta: "Theta",
  command: "Command",
  chains: "Chains",
  draws: "Draws",
  warmup: "Warmup",
  sampler: "Sampler",
  divergent_transitions: "Divergent transitions",
  max_treedepth_hits: "Max treedepth hits",
  bayes_r2: "Bayes R\xB2",
  elpd_loo: "ELPD (LOO)",
  elpd_loo_se: "ELPD (LOO) SE",
  looic: "LOOIC",
  p_loo: "p (LOO)",
  waic: "WAIC",
  rhat_max: "Max R-hat",
  acceptance_rate: "Acceptance rate",
  efficiency_min: "Efficiency (min)",
  efficiency_avg: "Efficiency (avg)",
  efficiency_max: "Efficiency (max)",
  dic: "DIC",
  log_marginal_likelihood: "Log marginal likelihood"
};
var INTERVAL_METHODS = { "wald-t": "Wald t", "wald-normal": "Wald normal", profile: "Profile likelihood", bootstrap: "Bootstrap" };
var MODEL_TYPES = {
  linear: "Linear model",
  glm: "Generalized linear model",
  mixed: "Mixed model",
  survival: "Survival model",
  ordinal: "Ordinal model",
  multinomial: "Multinomial model",
  additive: "Additive model",
  fixed_effects: "Fixed-effects model",
  quantile: "Quantile regression",
  linear_ml: "Linear model",
  tree_ensemble: "Tree ensemble model"
};
var ALTERNATIVES = { "two.sided": "Two-sided", less: "One-sided (less)", greater: "One-sided (greater)" };
var COEFFICIENT_COLUMNS = /* @__PURE__ */ new Set([
  "term",
  "estimate",
  "std_error",
  "statistic",
  "p_value",
  "conf_low",
  "conf_high",
  "df",
  "rhat",
  "ess_bulk",
  "ess_tail",
  "ratio_estimate",
  "ratio_std_error",
  "ratio_conf_low",
  "ratio_conf_high"
]);
var RHAT_LIMIT = 1.01;
var WHOLE_COLUMNS = /* @__PURE__ */ new Set(["ess_bulk", "ess_tail"]);
var ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var list = (value) => Array.isArray(value) ? value : [];
var text = (value) => typeof value === "string" && value !== "" ? value : null;
function safeUrl(value) {
  return typeof value === "string" && /^https?:\/\/[^\x00-\x20\x7f"'<>\\`]+$/i.test(value) ? value : null;
}
function scriptJson(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}
function render(doc) {
  if (!isObject(doc)) return "";
  tips = { prefix: tipPrefix(doc), count: 0 };
  bayesian = doc.kind === "model" && isObject(doc.data) && isObject(doc.data.model) && doc.data.model.inference === "bayesian";
  let kind = KINDS.has(doc.kind) ? doc.kind : "page";
  let body = null;
  if (kind === "model") body = renderModel(doc);
  else if (kind === "table") body = renderTableKind(doc);
  else if (kind === "test") body = renderTest(doc);
  else if (kind === "code_snippet") body = renderSnippet(doc);
  else if (kind === "dag") body = renderDag(doc);
  else if (kind === "tree") body = renderTree(doc);
  else if (kind === "image") body = renderImage(doc);
  else if (kind === "vega-lite") body = renderChart(doc);
  if (body === null) {
    kind = "page";
    body = renderPage(doc);
  }
  let open = `<figure class="fw-embed fw-embed--${kind}" data-fw-embed-kind="${kind}"`;
  if (text(doc.key) !== null) open += ` data-fw-embed-key="${escapeHtml(doc.key)}"`;
  if (Number.isInteger(doc.version)) open += ` data-fw-embed-version="${doc.version}"`;
  const caption = renderCaption(doc, kind);
  const inner = [`<div class="fw-embed__body">`, body, "</div>"];
  const captions = caption === null ? [] : [caption];
  if (kind === "page") return [open + ">", ...inner, ...captions, "</figure>", ""].join("\n");
  const about = kind === "dag" ? renderAbout({ ...doc, description: null }) : renderAbout(doc);
  return [open + ">", ...captions, ...inner, ...about, "</figure>", ""].join("\n");
}
function renderCaption(doc, kind) {
  const parts = [];
  if (kind !== "page" && text(doc.title) !== null) parts.push(`<span class="fw-embed__title">${escapeHtml(doc.title)}</span>`);
  if (!(isObject(doc.display) && doc.display.credit === false)) {
    const attribution = isObject(doc.attribution) ? doc.attribution : {};
    const credit = escapeHtml(text(attribution.text) ?? "Framework");
    const href = safeUrl(attribution.url) ?? safeUrl(doc.url);
    parts.push(href === null ? `<span class="fw-embed__credit">${credit}</span>` : `<a class="fw-embed__credit" href="${escapeHtml(href)}" target="_blank" rel="noopener">${credit}</a>`);
  }
  if (parts.length === 0) return null;
  return ['<figcaption class="fw-embed__caption">', ...parts, "</figcaption>"].join("\n");
}
function renderAbout(doc) {
  const parts = [];
  if (text(doc.description) !== null) parts.push(`<span class="fw-embed__description">${escapeHtml(doc.description)}</span>`);
  const author = isObject(doc.author) ? doc.author : {};
  if (text(author.name) !== null) {
    const href = safeUrl(author.url);
    const name = escapeHtml(author.name);
    parts.push(`<span class="fw-embed__author">${href === null ? name : `<a href="${escapeHtml(href)}">${name}</a>`}</span>`);
  }
  return parts.length === 0 ? [] : ['<div class="fw-embed__about">', ...parts, "</div>"];
}
var tips = { prefix: "fw-embed-tip-", count: 0 };
var bayesian = false;
function tipPrefix(doc) {
  const key = text(doc.key);
  if (key === null || !/^[A-Za-z0-9_-]+$/.test(key)) return "fw-embed-tip-";
  return `fw-embed-tip-${key}-${Number.isInteger(doc.version) ? doc.version : 0}-`;
}
function tip(label, blocks) {
  const id = `${tips.prefix}${++tips.count}`;
  return `<button type="button" class="fw-embed__term" popovertarget="${id}">${escapeHtml(label)}</button><span class="fw-embed__tip" id="${id}" popover="">${blocks.join("")}</span>`;
}
function tipBlock(name, label, detail) {
  let html = `<span class="fw-embed__tip-name">${escapeHtml(name)}</span>`;
  if (label !== null) html += `<span class="fw-embed__tip-label">${escapeHtml(label)}</span>`;
  if (detail !== "") html += `<span class="fw-embed__tip-detail">${escapeHtml(detail)}</span>`;
  return `<span class="fw-embed__tip-block">${html}</span>`;
}
function count(x) {
  return formatNumber(x);
}
function plural(n, one, many) {
  return `${count(n)} ${n === 1 ? one : many}`;
}
function summaryDetail(type, summary, levels, level, reference) {
  const sentences = [];
  const s = isObject(summary) ? summary : {};
  const stat = (x) => formatValue(x, false, RESULT_PLACES);
  if (level !== null) {
    if (reference !== null && reference !== level) sentences.push(`Compared with ${reference}.`);
    const top = list(s.top).find((entry) => isObject(entry) && isLevel(entry.value, level) && Number.isInteger(entry.count));
    if (top !== void 0 && Number.isInteger(s.count)) sentences.push(`${count(top.count)} of ${plural(s.count, "row", "rows")}.`);
    return sentences.join(" ");
  }
  if (type === "number") {
    const parts = [];
    if (isNumber(s.mean)) parts.push(`mean ${stat(s.mean)}`);
    if (isNumber(s.sd)) parts.push(`SD ${stat(s.sd)}`);
    if (isNumber(s.min) && isNumber(s.max)) {
      const decimal = !Number.isInteger(s.min) || !Number.isInteger(s.max);
      parts.push(`range ${formatValue(s.min, decimal, RESULT_PLACES)} to ${formatValue(s.max, decimal, RESULT_PLACES)}`);
    }
    if (parts.length > 0) sentences.push(asciiCapitalize(parts.join(", ")) + ".");
  } else if (type === "date" || type === "datetime") {
    if (typeof s.min === "string" && typeof s.max === "string") sentences.push(`From ${s.min} to ${s.max}.`);
  } else {
    if (levels.length > 0) sentences.push(`${plural(levels.length, "level", "levels")}${reference !== null ? `, compared with ${reference}` : ""}.`);
    else if (Number.isInteger(s.distinct)) sentences.push(`${plural(s.distinct, "distinct value", "distinct values")}.`);
    const top = list(s.top).filter((entry) => isObject(entry) && Number.isInteger(entry.count)).slice(0, 3);
    if (top.length > 0) sentences.push(`Most common: ${top.map((entry) => `${formatValue(entry.value)} (${count(entry.count)})`).join(", ")}.`);
  }
  if (Number.isInteger(s.count)) {
    const missing = Number.isInteger(s.missing) && s.missing > 0 ? `, ${count(s.missing)} missing` : "";
    sentences.push(`${plural(s.count, "row", "rows")}${missing}.`);
  }
  return sentences.join(" ");
}
function isLevel(value, level) {
  if (typeof value === "string") return value === level;
  if (typeof value === "boolean") return asciiLower(level) === String(value);
  return Number.isInteger(value) && String(value) === level;
}
function modelVariables(doc) {
  const variables = /* @__PURE__ */ new Map();
  for (const variable of list(doc.data?.variables)) {
    if (isObject(variable) && text(variable.name) !== null && !variables.has(variable.name)) variables.set(variable.name, variable);
  }
  return variables;
}
function termCell(label, doc) {
  const entry = list(doc.data?.terms).find((term) => isObject(term) && term.term === label);
  if (entry === void 0) return escapeHtml(label);
  const variables = modelVariables(doc);
  const blocks = [];
  for (const part of list(entry.parts)) {
    const variable = isObject(part) ? variables.get(part.variable) : void 0;
    if (variable === void 0) return escapeHtml(label);
    const level = text(part.level);
    const levels = list(variable.levels).filter((value) => typeof value === "string");
    const name = level === null ? variable.name : `${variable.name} = ${level}`;
    const variableLabel = text(variable.label);
    blocks.push(tipBlock(
      name,
      variableLabel === variable.name ? null : variableLabel,
      summaryDetail(variable.type, variable.summary, levels, level, text(variable.reference))
    ));
  }
  return blocks.length === 0 ? escapeHtml(label) : tip(label, blocks);
}
function columnHeader(column) {
  const label = columnLabel(column, false);
  const detail = summaryDetail(column.type === "number" || column.type === "date" || column.type === "datetime" ? column.type : "string", column.summary, [], null, null);
  const named2 = label !== column.name;
  if (detail === "" && !named2) return escapeHtml(label);
  return tip(label, [tipBlock(column.name, named2 ? label : null, detail)]);
}
function usableTables(data) {
  return list(data.tables).filter((table) => isObject(table) && Array.isArray(table.rows) && Array.isArray(table.columns) && table.columns.length > 0 && table.columns.every((column) => isObject(column) && text(column.name) !== null));
}
function usableMetrics(data) {
  return list(data.metrics).filter((metric) => isObject(metric) && text(metric.name) !== null);
}
function hidden(data, name) {
  return isObject(data.display) && data.display[name] === false;
}
function details(label, blocks) {
  if (blocks.length === 0) return [];
  return [`<details class="fw-embed__details">`, `<summary>${label}</summary>`, ...blocks, "</details>"];
}
function isCoefficientTable(table, index) {
  return (table.role === "coefficients" || (table.role === null || table.role === void 0) && index === 0) && columnIndex(table, "term") >= 0 && columnIndex(table, "estimate") >= 0;
}
function isCommand(metric) {
  return metric.name === "command" && text(metric.value) !== null;
}
function renderModel(doc) {
  const data = doc.data;
  if (!isObject(data)) return null;
  const tables = usableTables(data);
  const metrics = usableMetrics(data);
  let formula = text(data.formula);
  if (tables.length === 0 && metrics.length === 0 && formula === null) return null;
  const command = metrics.find(isCommand);
  if (formula === null && command !== void 0) formula = command.value;
  const stats = metrics.filter((metric) => !isCommand(metric));
  const model = isObject(data.model) ? data.model : {};
  const parts = [];
  const meta = modelMeta(model);
  if (meta !== null) parts.push(`<p class="fw-embed__meta">${metaHtml(meta, text(model.response))}</p>`);
  if (formula !== null) parts.push(`<p class="fw-embed__formula"><code>${escapeHtml(formula)}</code></p>`);
  let level = null;
  for (const metric of metrics) if (metric.name === "confidence_level" && isNumber(metric.value)) {
    level = metric.value;
    break;
  }
  const coefficients = tables.map((table, index) => isCoefficientTable(table, index));
  const importance = coefficients.includes(true) ? -1 : tables.findIndex((table) => table.role === "importance");
  const visible = [];
  const rest = [];
  tables.forEach((table, index) => {
    if (coefficients[index]) {
      visible.push(renderCoefficients(table, model, level, doc));
    } else if (index === importance) {
      const continued = !hidden(data, "details") && shownRows(table, FEATURE_LIMIT, ROW_LIMIT).length > 0;
      visible.push(renderTable(table, true, true, doc, RESULT_PLACES, 0, FEATURE_LIMIT, continued ? "Model details" : null));
      if (continued) rest.push(renderTable(table, true, true, doc, RESULT_PLACES, FEATURE_LIMIT, ROW_LIMIT, null));
    } else if (table.role === "random_effects") {
      visible.push(bayesian && columnIndex(table, "term") >= 0 && columnIndex(table, "estimate") >= 0 ? coefficientTable(table, doc, "random-effects", posteriorColumns(table, level, "Posterior mean", false)) : renderTable(table, true, true, doc, RESULT_PLACES, 0, ROW_LIMIT, null));
    } else {
      rest.push(renderTable(table, true, true, doc, RESULT_PLACES, 0, ROW_LIMIT, null));
    }
  });
  if (stats.length > 0) rest.push(renderMetrics(stats));
  if (visible.length === 0) return [...parts, ...rest].join("\n");
  if (bayesian) visible.push(...samplingWarnings(tables, metrics));
  if (hidden(data, "details")) return visible.join("\n");
  return [...visible, ...details("Model details", [...parts, ...rest])].join("\n");
}
function renderTableKind(doc) {
  const data = doc.data;
  if (!isObject(data)) return null;
  const tables = usableTables(data).map(cutTable);
  if (tables.length === 0) return null;
  const parts = tables.map((table) => renderTable(table, tables.length > 1, false, doc, DATA_PLACES, 0, ROW_LIMIT, null));
  const metrics = usableMetrics(data);
  if (metrics.length > 0) parts.push(renderMetrics(metrics));
  return parts.join("\n");
}
function intervalText(low, high) {
  const a = isNumber(low) ? formatNumber(low, true, RESULT_PLACES) : "-\u221E";
  const b = isNumber(high) ? formatNumber(high, true, RESULT_PLACES) : "\u221E";
  const full = (x, text2) => isNumber(x) ? formatExact(x) : text2;
  return titled(`${a} to ${b}`, dropsDigits(low, a) || dropsDigits(high, b) ? `${full(low, a)} to ${full(high, b)}` : null);
}
function pieces(value) {
  return typeof value === "string" ? { text: value, title: value } : value;
}
function renderTest(doc) {
  const data = doc.data;
  if (!isObject(data) || !isObject(data.test) || text(data.test.method) === null) return null;
  const test = data.test;
  const result = (value) => shown(value, formatNumber(value, false, RESULT_PLACES));
  const main = [];
  if (isObject(test.statistic) && text(test.statistic.name) !== null) main.push([test.statistic.name, result(test.statistic.value), true]);
  if (isNumber(test.p_value)) main.push(["p-value", shown(test.p_value, formatPValue(test.p_value)), true]);
  const estimates = named(test.estimates);
  const interval = isObject(test.conf_int) && isNumber(test.conf_int.level) ? test.conf_int : null;
  const ci = interval === null ? null : `${formatPercent(interval.level)} CI`;
  if (estimates.length === 1 && interval !== null) {
    const estimate = result(estimates[0].value);
    const range = intervalText(interval.low, interval.high);
    const rounded = typeof estimate !== "string" || typeof range !== "string";
    const text2 = `${pieces(estimate).text} (${pieces(range).text})`;
    main.push([`${asciiCapitalize(estimates[0].name)} (${ci})`, titled(text2, rounded ? `${pieces(estimate).title} (${pieces(range).title})` : null), true]);
  } else {
    for (const entry of estimates) main.push([asciiCapitalize(entry.name), result(entry.value), true]);
    if (interval !== null) main.push([ci, intervalText(interval.low, interval.high), true]);
  }
  const extra = [];
  if (typeof test.alternative === "string" && Object.hasOwn(ALTERNATIVES, test.alternative)) extra.push(["Alternative", ALTERNATIVES[test.alternative], false]);
  for (const entry of named(test.parameters)) extra.push([entry.name, result(entry.value), true]);
  for (const entry of named(test.null_value)) extra.push([`Null value: ${entry.name}`, result(entry.value), true]);
  const rest = [];
  if (extra.length > 0) rest.push(renderPairs(extra));
  for (const table of usableTables(data)) rest.push(renderTable(table, true, true, doc, RESULT_PLACES, 0, ROW_LIMIT, null));
  const metrics = usableMetrics(data);
  if (metrics.length > 0) rest.push(renderMetrics(metrics));
  const parts = [`<p class="fw-embed__method">${escapeHtml(test.method)}</p>`];
  if (main.length > 0) parts.push(renderPairs(main));
  return [...parts, ...hidden(data, "details") ? [] : details("Test details", rest)].join("\n");
}
function named(value) {
  return list(value).filter((entry) => isObject(entry) && text(entry.name) !== null);
}
var FAMILY_NAMES = { gaussian: "Gaussian", tweedie: "Tweedie", poisson: "Poisson" };
var LINK_NAMES = { sqrt: "square-root", cloglog: "complementary log-log" };
function familyName(family) {
  const key = asciiLower(family);
  return Object.hasOwn(FAMILY_NAMES, key) ? FAMILY_NAMES[key] : family;
}
function linkName(link) {
  const key = asciiLower(link);
  return Object.hasOwn(LINK_NAMES, key) ? LINK_NAMES[key] : link;
}
function familyLink(family, link) {
  if (family !== null && link !== null) return `${familyName(family)} family, ${linkName(link)} link`;
  if (family !== null) return `${familyName(family)} family`;
  if (link !== null) return `${linkName(link)} link`;
  return null;
}
function modelName(model) {
  const lower = (value) => text(value) === null ? null : asciiLower(value);
  const type = lower(model.type);
  const family = lower(model.family);
  const link = lower(model.link);
  const withLink = (name, implied) => link === null || link === implied ? name : `${name} (${linkName(link)} link)`;
  if (type === "linear") return "Ordinary least squares regression";
  if (type === "glm") {
    if (family === "gaussian" && (link === null || link === "identity")) return "Ordinary least squares regression";
    if (family === "binomial") {
      if (link === null || link === "logit") return "Logistic regression";
      if (link === "probit") return "Probit regression";
      if (link === "cloglog") return "Complementary log-log regression";
      return `Binomial regression (${linkName(link)} link)`;
    }
    if (family === "poisson") return withLink("Poisson regression", "log");
    if (family === "negative binomial") return withLink("Negative binomial regression", "log");
    if (family === "gamma") return link === null ? "Gamma regression" : `Gamma regression (${linkName(link)} link)`;
    if (family !== null && family.startsWith("quasi")) {
      const rest = family.slice(5).replace(/^[- ]+/, "");
      return rest === "" ? "Quasi-likelihood regression" : `Quasi-${rest === "poisson" ? "Poisson" : rest} regression`;
    }
    return null;
  }
  if (type === "mixed") {
    if (family === null || family === "gaussian") return withLink("Linear mixed model", "identity");
    if (family === "binomial") {
      if (link === null || link === "logit") return "Logistic mixed model";
      if (link === "probit") return "Probit mixed model";
      return `Binomial mixed model (${linkName(link)} link)`;
    }
    if (family === "poisson") return withLink("Poisson mixed model", "log");
    if (family === "negative binomial") return withLink("Negative binomial mixed model", "log");
    if (family === "gamma") return link === null ? "Gamma mixed model" : `Gamma mixed model (${linkName(link)} link)`;
    return null;
  }
  if (type === "survival") return text(model.exponentiate) === "Hazard ratio" ? "Cox proportional hazards model" : "Parametric survival model";
  if (type === "ordinal") {
    if (link === null || link === "logit") return "Ordinal logistic regression";
    if (link === "probit") return "Ordinal probit regression";
    return `Ordinal regression (${linkName(link)} link)`;
  }
  if (type === "multinomial") return "Multinomial logistic regression";
  if (type === "additive") {
    const detail = family === null || family === "gaussian" ? null : familyLink(family, link);
    return detail === null ? "Generalized additive model" : `Generalized additive model (${detail})`;
  }
  if (type === "fixed_effects") {
    if (family === "poisson") return "Fixed-effects Poisson regression";
    if (family === "binomial" && (link === null || link === "logit")) return "Fixed-effects logistic regression";
    return "Fixed-effects regression";
  }
  if (type === "quantile") return "Quantile regression";
  if (type === "linear_ml") return "Linear model";
  if (type === "tree_ensemble") return "Tree ensemble model";
  return null;
}
function metaHtml(meta, response) {
  if (response === null || !meta.endsWith(response)) return `<span>${escapeHtml(meta)}</span>`;
  return `<span>${escapeHtml(meta.slice(0, meta.length - response.length))}</span><code class="fw-embed__var">${escapeHtml(response)}</code>`;
}
function modelMeta(model) {
  const parts = [];
  const name = modelName(model);
  if (name !== null) {
    parts.push(name);
  } else {
    if (text(model.type) !== null && model.type !== "other") parts.push(Object.hasOwn(MODEL_TYPES, model.type) ? MODEL_TYPES[model.type] : model.type);
    const detail = familyLink(text(model.family), text(model.link));
    if (detail !== null) parts.push(detail);
  }
  if (model.inference === "bayesian") {
    if (parts.length === 0) parts.push("Bayesian model");
    else parts[0] = `Bayesian ${/^(Poisson|Cox)\b/.test(parts[0]) ? parts[0] : asciiLower(parts[0].slice(0, 1)) + parts[0].slice(1)}`;
  }
  if (text(model.response) !== null) parts.push(`Outcome: ${model.response}`);
  return parts.length > 0 ? asciiCapitalize(parts.join(" \xB7 ")) : null;
}
function columnIndex(table, name) {
  return table.columns.findIndex((column) => column.name === name);
}
function cell(row, index) {
  return Array.isArray(row) && index >= 0 && index < row.length ? row[index] : null;
}
function tableSlice(table) {
  if (!isObject(table.slice)) return null;
  const first = table.slice.first ?? 0;
  const last = table.slice.last ?? 0;
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last < 0 || first + last !== table.rows.length) return null;
  return { first, last };
}
function cutCounts(first, last, limit) {
  if (first + last <= limit) return [first, last];
  const keepFirst = last === 0 ? limit : Math.min(first, Math.max(Math.ceil(limit / 2), limit - last));
  return [keepFirst, Math.min(last, limit - keepFirst)];
}
function cutTable(table) {
  const slice = tableSlice(table);
  if (slice === null || table.rows.length <= ROW_LIMIT) return table;
  const [first, last] = cutCounts(slice.first, slice.last, ROW_LIMIT);
  return { ...table, rows: [...table.rows.slice(0, first), ...last > 0 ? table.rows.slice(table.rows.length - last) : []], slice: { first, last } };
}
function shownRows(table, start, end) {
  return table.rows.slice(start, end).filter((row) => Array.isArray(row));
}
function isDecimalColumn(rows, index) {
  return rows.some((row) => isNumber(cell(row, index)) && !Number.isInteger(cell(row, index)));
}
function formatCell(value, column, decimal, places) {
  if (isNumber(value) && isPValueName(column.name)) return shown(value, formatPValue(value));
  if (isNumber(value) && WHOLE_COLUMNS.has(column.name)) return shown(value, formatNumber(Math.round(value)));
  if (isNumber(value) && column.name === "rhat") return shown(value, formatValue(value, true, RESULT_PLACES));
  return shown(value, formatValue(value, decimal, places));
}
function columnLabel(column, modelLabels) {
  if (text(column.label) !== null) return column.label;
  if (modelLabels && bayesian && Object.hasOwn(BAYESIAN_LABELS, column.name)) return BAYESIAN_LABELS[column.name];
  if (modelLabels && Object.hasOwn(COLUMN_LABELS, column.name)) return COLUMN_LABELS[column.name];
  return column.name;
}
function th(label, numeric) {
  return `<th scope="col"${numeric ? ' class="fw-embed__num"' : ""}>${escapeHtml(label)}</th>`;
}
function td(value, numeric) {
  const { text: text2, title } = typeof value === "string" ? { text: value, title: null } : value;
  return `<td${numeric ? ' class="fw-embed__num"' : ""}${title === null ? "" : ` title="${escapeHtml(title)}"`}>${escapeHtml(text2)}</td>`;
}
function titled(text2, title) {
  return title === null ? text2 : { text: text2, title };
}
function shown(x, text2) {
  return titled(text2, dropsDigits(x, text2) ? formatExact(x) : null);
}
function shownRange(a, b, format) {
  const low = format(a);
  const high = format(b);
  const full = (x, text2) => isNumber(x) ? formatExact(x) : text2;
  return titled(`${low} to ${high}`, dropsDigits(a, low) || dropsDigits(b, high) ? `${full(a, low)} to ${full(b, high)}` : null);
}
function openTable(table, showCaption, modifier) {
  const title = text(table.title) ?? "Table";
  const lines = [
    `<div class="fw-embed__scroll" role="region" tabindex="0" aria-label="${escapeHtml(title)}">`,
    `<table class="fw-embed__table${modifier ? " fw-embed__table--" + modifier : ""}">`
  ];
  if (showCaption) lines.push(`<caption>${escapeHtml(title)}</caption>`);
  return lines;
}
function numberSpan(count2) {
  return `<span class="fw-embed__num">${escapeHtml(formatNumber(count2))}</span>`;
}
function tableNotes(table, rows, start, doc, rest) {
  const notes = [];
  const total = Number.isInteger(table.row_count) ? table.row_count : table.rows.length;
  const columnTotal = Number.isInteger(table.column_count) ? table.column_count : table.columns.length;
  const href = safeUrl(doc.url);
  const link = href === null ? "" : ` <a href="${escapeHtml(href)}">View full table</a>`;
  const slice = tableSlice(table);
  if (slice !== null && start === 0 && total > rows.length) {
    const of = ` of ${numberSpan(total)} rows`;
    const shown2 = rows.length === 0 ? null : slice.first > 0 && slice.last > 0 ? `the first ${numberSpan(slice.first)} and last ${numberSpan(slice.last)}${of}` : slice.last > 0 ? `the last ${numberSpan(slice.last)}${of}` : `the first ${numberSpan(rows.length)}${of}`;
    const columns = rest === null && columnTotal > table.columns.length ? ` and ${numberSpan(table.columns.length)} of ${numberSpan(columnTotal)} columns` : "";
    const summarized = table.columns.filter((column) => isObject(column.summary)).length;
    const rowWord = `${numberSpan(total)} ${total === 1 ? "row" : "rows"}`;
    const profile = summarized === 0 ? `Rows were not published. The table has ${rowWord}.` : summarized < columnTotal ? `Rows were not published. Summaries of ${numberSpan(summarized)} of ${numberSpan(columnTotal)} columns cover all ${rowWord}.` : `Rows were not published. Column summaries cover all ${rowWord}.`;
    notes.push(shown2 === null ? `<p class="fw-embed__note">${profile}${link}</p>` : `<p class="fw-embed__note">Showing ${shown2}${columns}.${link}</p>`);
    if (rest === null && text(table.precision_note) !== null) notes.push(`<p class="fw-embed__note">${escapeHtml(table.precision_note)}</p>`);
    return notes;
  }
  if (start > 0) {
    const last = start + rows.length;
    notes.push(`<p class="fw-embed__note">Showing rows ${numberSpan(start + 1)} to ${numberSpan(last)} of ${numberSpan(total)}.${total > last ? link : ""}</p>`);
  } else {
    const parts = [];
    if (total > rows.length) parts.push(`${numberSpan(rows.length)} of ${numberSpan(total)} rows`);
    if (rest === null && columnTotal > table.columns.length) parts.push(`${numberSpan(table.columns.length)} of ${numberSpan(columnTotal)} columns`);
    if (parts.length > 0) notes.push(`<p class="fw-embed__note">Showing ${parts.join(" and ")}.${rest !== null ? ` The rest are in ${rest}.` : link}</p>`);
  }
  if (rest === null && text(table.precision_note) !== null) notes.push(`<p class="fw-embed__note">${escapeHtml(table.precision_note)}</p>`);
  return notes;
}
function renderTable(table, showCaption, modelLabels, doc, places, start, end, rest) {
  const rows = shownRows(table, start, end);
  const sample = shownRows(table, 0, ROW_LIMIT);
  const columns = table.columns;
  const decimal = columns.map((_, index) => isDecimalColumn(sample, index));
  const lines = openTable(table, showCaption, null);
  lines.push("<thead><tr>" + columns.map((column) => modelLabels ? th(columnLabel(column, true), column.type === "number") : `<th scope="col"${column.type === "number" ? ' class="fw-embed__num"' : ""}>${columnHeader(column)}</th>`).join("") + "</tr></thead>");
  lines.push("<tbody>");
  const slice = tableSlice(table);
  const gap = slice !== null && slice.first > 0 && slice.last > 0 ? slice.first : -1;
  rows.forEach((row, position) => {
    if (start + position === gap) lines.push(`<tr class="fw-embed__gap"><td colspan="${columns.length}" aria-label="Rows not published">\u22EF</td></tr>`);
    lines.push("<tr>" + columns.map((column, index) => td(formatCell(cell(row, index), column, decimal[index], places), column.type === "number")).join("") + "</tr>");
  });
  lines.push("</tbody>", "</table>", "</div>");
  return [...lines, ...tableNotes(table, rows, start, doc, rest)].join("\n");
}
function coefficientTable(table, doc, modifier, columns) {
  const rows = shownRows(table, 0, ROW_LIMIT);
  const term = columnIndex(table, "term");
  const lines = openTable(table, true, modifier);
  lines.push("<thead><tr>" + th(columnLabel(table.columns[term], true), false) + columns.map(([header, numeric]) => th(header, numeric)).join("") + "</tr></thead>", "<tbody>");
  for (const row of rows) {
    lines.push(`<tr><th scope="row">${termCell(formatValue(cell(row, term)), doc)}</th>` + columns.map(([, numeric, value]) => td(value(row), numeric)).join("") + "</tr>");
  }
  lines.push("</tbody>", "</table>", "</div>");
  return [...lines, ...tableNotes(table, rows, 0, doc, null)].join("\n");
}
function extraColumns(table) {
  const rows = shownRows(table, 0, ROW_LIMIT);
  const columns = [];
  table.columns.forEach((column, index) => {
    if (COEFFICIENT_COLUMNS.has(column.name)) return;
    const decimal = isDecimalColumn(rows, index);
    columns.push([columnLabel(column, true), column.type === "number", (row) => formatCell(cell(row, index), column, decimal, RESULT_PLACES)]);
  });
  return columns;
}
function intervalLabel(level) {
  const name = bayesian ? "interval" : "CI";
  return level === null ? name : `${formatPercent(level)} ${name}`;
}
function decimalCell(index) {
  return (row) => shown(cell(row, index), formatValue(cell(row, index), true, RESULT_PLACES));
}
var LOG_SCALES = { "Odds ratio": "Log odds", "Hazard ratio": "Log hazard", "Rate ratio": "Log rate", "Incidence rate ratio": "Log rate", "Time ratio": "Log time" };
function renderCoefficients(table, model, level, doc) {
  let ratio = text(model.exponentiate);
  if (bayesian && columnIndex(table, "ratio_estimate") < 0) ratio = null;
  if (ratio === null) return coefficientTable(table, doc, "coefficients", coefficientColumns(table, level, bayesian ? "Posterior mean" : "Estimate", false));
  const logScale = Object.hasOwn(LOG_SCALES, ratio) ? LOG_SCALES[ratio] : "Coefficient";
  const name = `fw-embed-scale${tips.prefix.slice("fw-embed-tip".length, -1)}`;
  return [
    '<div class="fw-embed__scales">',
    `<div class="fw-embed__switch" role="radiogroup" aria-label="Scale">`,
    `<label><input type="radio" name="${name}" value="ratio" checked=""> ${escapeHtml(ratio)}</label>`,
    `<label><input type="radio" name="${name}" value="model"> ${escapeHtml(logScale)}</label>`,
    "</div>",
    '<div class="fw-embed__scale fw-embed__scale--ratio">',
    coefficientTable(table, doc, "coefficients", coefficientColumns(table, level, ratio, true)),
    "</div>",
    '<div class="fw-embed__scale fw-embed__scale--model">',
    coefficientTable(table, doc, "coefficients", coefficientColumns(table, level, logScale, false)),
    "</div>",
    "</div>"
  ].join("\n");
}
function coefficientColumns(table, level, estimateLabel, exponentiated) {
  const at = (name) => columnIndex(table, name);
  if (bayesian) return posteriorColumns(table, level, estimateLabel, exponentiated);
  const estimate = at("estimate");
  const low = at("conf_low");
  const high = at("conf_high");
  const scaled = (value) => exponentiated && isNumber(value) ? exp(value) : value;
  const text2 = (value) => formatValue(value, true, RESULT_PLACES);
  const columns = extraColumns(table);
  columns.push([estimateLabel, true, (row) => shown(scaled(cell(row, estimate)), text2(scaled(cell(row, estimate))))]);
  if (at("std_error") >= 0) {
    const index = at("std_error");
    columns.push(["Std. error", true, (row) => {
      const se = cell(row, index);
      const b = cell(row, estimate);
      const value = exponentiated && isNumber(se) && isNumber(b) ? exp(b) * se : se;
      return shown(value, formatValue(value, true, RESULT_PLACES));
    }]);
  }
  if (at("statistic") >= 0) columns.push(["Statistic", true, decimalCell(at("statistic"))]);
  if (at("p_value") >= 0) columns.push(["p-value", true, pValueCell(at("p_value"))]);
  if (low >= 0 && high >= 0) {
    columns.push([intervalLabel(level), true, (row) => {
      const a = cell(row, low);
      const b = cell(row, high);
      return a === null && b === null ? EMPTY : shownRange(scaled(a), scaled(b), text2);
    }]);
  }
  return columns;
}
function posteriorColumns(table, level, estimateLabel, exponentiated) {
  const at = (name) => columnIndex(table, exponentiated ? `ratio_${name}` : name);
  const text2 = (value) => formatValue(value, true, RESULT_PLACES);
  const decimal = (index) => (row) => shown(cell(row, index), text2(cell(row, index)));
  const columns = extraColumns(table);
  if (at("estimate") >= 0) columns.push([estimateLabel, true, decimal(at("estimate"))]);
  if (at("std_error") >= 0) columns.push(["Posterior SD", true, decimal(at("std_error"))]);
  const low = at("conf_low");
  const high = at("conf_high");
  if (low >= 0 && high >= 0) {
    columns.push([intervalLabel(level), true, (row) => {
      const a = cell(row, low);
      const b = cell(row, high);
      return a === null && b === null ? EMPTY : shownRange(a, b, text2);
    }]);
  }
  const rhat = columnIndex(table, "rhat");
  if (rhat >= 0) columns.push(["R-hat", true, decimal(rhat)]);
  for (const name of ["ess_bulk", "ess_tail"]) {
    const index = columnIndex(table, name);
    if (index >= 0) columns.push([COLUMN_LABELS[name], true, (row) => isNumber(cell(row, index)) ? shown(cell(row, index), formatNumber(Math.round(cell(row, index)))) : formatValue(cell(row, index))]);
  }
  return columns;
}
function samplingWarnings(tables, metrics) {
  let high = 0;
  for (const table of tables) {
    const index = columnIndex(table, "rhat");
    if (index < 0) continue;
    for (const row of list(table.rows)) if (isNumber(cell(row, index)) && cell(row, index) > RHAT_LIMIT) high += 1;
  }
  const notes = [];
  if (high > 0) notes.push(`R-hat above 1.01 for ${plural(high, "parameter", "parameters")}: the chains may not have converged.`);
  const divergent = metrics.find((metric) => metric.name === "divergent_transitions");
  if (divergent !== void 0 && isNumber(divergent.value) && divergent.value > 0) {
    notes.push(`${plural(divergent.value, "divergent transition", "divergent transitions")}: the posterior may be biased.`);
  }
  return notes.map((note) => `<p class="fw-embed__note fw-embed__warning">${escapeHtml(note)}</p>`);
}
function pValueCell(index) {
  return (row) => isNumber(cell(row, index)) ? shown(cell(row, index), formatPValue(cell(row, index))) : formatValue(cell(row, index));
}
function metricLabel(name) {
  if (bayesian && name === "confidence_level") return "Credible level";
  if (Object.hasOwn(METRIC_LABELS, name)) return METRIC_LABELS[name];
  if (name.startsWith("n_groups.") && name.length > 9) return `Groups: ${name.slice(9)}`;
  return asciiCapitalize(name.replace(/[_.]/g, " "));
}
function metricValue(name, value) {
  if (name === "confidence_level" && isNumber(value)) return formatPercent(value);
  if (name === "interval_method" && typeof value === "string" && Object.hasOwn(INTERVAL_METHODS, value)) return INTERVAL_METHODS[value];
  if (isNumber(value) && isPValueName(name)) return shown(value, formatPValue(value));
  return shown(value, formatValue(value, false, RESULT_PLACES));
}
function renderMetrics(metrics) {
  return renderPairs(metrics.map((metric) => [metricLabel(metric.name), metricValue(metric.name, metric.value), isNumber(metric.value)]));
}
function renderPairs(pairs) {
  return ['<dl class="fw-embed__stats">', ...pairs.map(([term, value, numeric]) => {
    const { text: text2, title } = typeof value === "string" ? { text: value, title: null } : value;
    const tip2 = title === null ? "" : ` title="${escapeHtml(title)}"`;
    if (numeric) return `<div><dt>${escapeHtml(term)}</dt><dd class="fw-embed__num"${tip2}>${escapeHtml(text2)}</dd></div>`;
    const wide = [...text2].length > WIDE_TEXT ? " fw-embed__stat--wide" : "";
    return `<div class="fw-embed__stat--text${wide}"><dt>${escapeHtml(term)}</dt><dd${tip2}>${escapeHtml(text2)}</dd></div>`;
  }), "</dl>"].join("\n");
}
var SNIPPET_LANGUAGES = { r: "R", python: "Python", stata: "Stata" };
var SNIPPET_BLOCKS = { code: "Code", output: "Output", message: "Message", warning: "Warning", error: "Error" };
var SNIPPET_LINKS = { notebook: "Full notebook", model: "Model" };
var known = (names, value) => typeof value === "string" && Object.hasOwn(names, value);
function segmentClasses(classes) {
  return classes.split(" ").filter((token) => /^[a-z0-9-]+$/.test(token)).map((token) => `fw-t-${token}`).join(" ");
}
function snippetLines(block) {
  if (!Array.isArray(block.lines)) return null;
  for (const line of block.lines) {
    if (!Array.isArray(line)) return null;
    for (const segment of line) {
      if (!Array.isArray(segment) || segment.length !== 2 || typeof segment[0] !== "string" || typeof segment[1] !== "string") return null;
    }
  }
  return block.lines;
}
function snippetHtml(block) {
  const lines = snippetLines(block);
  if (lines === null) return typeof block.text === "string" ? block.text.split("\n").map(escapeHtml) : null;
  return lines.map((line) => line.map(([classes, value]) => {
    const names = segmentClasses(classes);
    return names === "" ? escapeHtml(value) : `<span class="${names}">${escapeHtml(value)}</span>`;
  }).join(""));
}
function snippetHead(source, output, shown2) {
  const parts = [
    '<div class="fw-embed__snippet-head">',
    `<span class="fw-embed__lang">${known(SNIPPET_LANGUAGES, source.language) ? SNIPPET_LANGUAGES[source.language] : "Code"}</span>`
  ];
  const file = text(source.file);
  const name = [file === null ? null : file.split("/").pop(), text(source.label)].filter((part) => part !== null && part !== "");
  if (name.length > 0) parts.push(`<span class="fw-embed__source">${escapeHtml(name.join(" \xB7 "))}</span>`);
  const range = list(source.lines);
  if (range.length === 2 && Number.isInteger(range[0]) && Number.isInteger(range[1]) && range[0] >= 1 && range[1] >= range[0]) {
    const label = range[0] === range[1] ? `Line ${count(range[0])}` : `Lines ${count(range[0])}\u2013${count(range[1])}`;
    const href = safeUrl(source.permalink);
    parts.push(href === null ? `<span class="fw-embed__lines">${label}</span>` : `<a class="fw-embed__lines" href="${escapeHtml(href)}" target="_blank" rel="noopener">${label}</a>`);
  }
  if (output) parts.push(`<button type="button" class="fw-embed__copy fw-embed__toggle" data-fw-output hidden>${shown2 ? "Hide output" : "Show output"}</button>`);
  parts.push('<button type="button" class="fw-embed__copy" data-fw-copy hidden>Copy</button>', "</div>");
  return parts.join("\n");
}
function snippetBlock(block, shown2) {
  const html = snippetHtml(block);
  if (html === null) return null;
  if (block.type === "code") return `<pre class="fw-embed__code"><code>${html.join("\n")}</code></pre>`;
  const truncated = isObject(block.truncated) && Number.isInteger(block.truncated.lines) && block.truncated.lines > 0 ? block.truncated.lines : 0;
  const parts = [`<div class="fw-embed__block fw-embed__block--${block.type}"${shown2 ? "" : " hidden"}>`];
  const body = [`<pre class="fw-embed__output"><code>${html.join("\n")}</code></pre>`];
  if (truncated > 0) body.push(`<p class="fw-embed__more">${plural(truncated, "more line", "more lines")} not shown.</p>`);
  if (block.folded === true) {
    parts.push('<details class="fw-embed__fold">', `<summary>${SNIPPET_BLOCKS[block.type]}, ${plural(html.length + truncated, "line", "lines")}</summary>`, ...body, "</details>");
  } else {
    parts.push(...body);
  }
  parts.push("</div>");
  return parts.join("\n");
}
function renderSnippet(doc) {
  const data = doc.data;
  if (!isObject(data) || !isObject(data.snippet)) return null;
  const source = isObject(data.source) ? data.source : {};
  const shown2 = !(isObject(data.display) && data.display.output === false);
  const blocks = [];
  let code = false;
  let output = false;
  for (const block of list(data.snippet.blocks)) {
    if (!isObject(block) || !known(SNIPPET_BLOCKS, block.type)) continue;
    const html = snippetBlock(block, shown2);
    if (html === null) continue;
    code = code || block.type === "code";
    output = output || block.type !== "code";
    blocks.push(html);
  }
  if (!code) return null;
  const parts = ['<div class="fw-embed__snippet">', snippetHead(source, output, shown2), ...blocks];
  const links = list(isObject(data.display) ? data.display.links : null).flatMap((link) => {
    if (!isObject(link) || !known(SNIPPET_LINKS, link.rel)) return [];
    const href = safeUrl(link.url);
    return href === null ? [] : [`<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${SNIPPET_LINKS[link.rel]}</a>`];
  });
  if (links.length > 0) parts.push(`<p class="fw-embed__links">${links.join(" ")}</p>`);
  parts.push("</div>");
  return parts.join("\n");
}
var DAG_ROLES = { exposure: "Exposure", outcome: "Outcome", adjusted: "Adjusted", latent: "Latent", selected: "Selected" };
var DAG_LABEL_CHARS = 32;
var DAG_PATH = /^[MLQZ0-9 .-]{1,400}$/;
var DAG_CODE = { r: "R", python: "Python", stata: "Stata" };
var dagSize = (value) => Number.isInteger(value) && value >= 0 && value <= 1e5;
var dagPath = (value) => typeof value === "string" && DAG_PATH.test(value);
function dagShown(label) {
  const points = Array.from(label);
  return points.length > DAG_LABEL_CHARS ? points.slice(0, DAG_LABEL_CHARS - 1).join("").replace(/ +$/, "") + "\u2026" : label;
}
function dagNodes(graph) {
  return list(graph.nodes).flatMap((node) => {
    if (!isObject(node) || text(node.name) === null || ![node.x, node.y, node.width, node.height].every(dagSize)) return [];
    const roles = Object.keys(DAG_ROLES).filter((role) => list(node.roles).includes(role));
    return [{ name: node.name, label: text(node.label) ?? node.name, roles, x: node.x, y: node.y, width: node.width, height: node.height }];
  });
}
function dagSvg(doc, graph, nodes) {
  const label = text(doc.alt) ?? text(doc.title) ?? "Causal diagram";
  const lines = [`<svg class="fw-embed__dag-graph" viewBox="0 0 ${graph.width} ${graph.height}" width="${graph.width}" height="${graph.height}" style="min-width: ${Math.floor(graph.width * 3 / 4)}px" role="img" aria-label="${escapeHtml(label)}">`];
  for (const edge of list(graph.edges)) {
    if (!isObject(edge) || !dagPath(edge.path)) continue;
    lines.push(`<path class="fw-embed__dag-edge${edge.type === "<->" ? " fw-embed__dag-edge--bidirected" : ""}" d="${edge.path}"/>`);
    for (const head of list(edge.heads)) {
      if (dagPath(head)) lines.push(`<path class="fw-embed__dag-head" d="${head}"/>`);
    }
  }
  for (const node of nodes) {
    const shown2 = dagShown(node.label);
    const classes = ["fw-embed__dag-node", ...node.roles.map((role) => `fw-embed__dag-node--${role}`)].join(" ");
    lines.push(`<g class="${classes}">${shown2 === node.label ? "" : `<title>${escapeHtml(node.label)}</title>`}<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="6"/><text x="${node.x + Math.floor(node.width / 2)}" y="${node.y + Math.floor(node.height / 2)}">${escapeHtml(shown2)}</text></g>`);
  }
  lines.push("</svg>");
  return lines.join("\n");
}
function dagNames(names, labels) {
  return names.map((name) => `<code class="fw-embed__var">${escapeHtml(labels.get(name) ?? name)}</code>`).join(", ");
}
var dagNameList = (value) => Array.isArray(value) && value.every((name) => typeof name === "string") ? value : null;
function dagAnalysisLabel(sets, implications) {
  if (sets && implications) return "Adjustment sets and testable implications";
  return implications ? "Testable implications" : "Causal adjustment sets";
}
function dagAnalysis(analysis, labels) {
  if (!isObject(analysis)) return { blocks: [], label: dagAnalysisLabel(false, false) };
  const blocks = [];
  let hasSets = false;
  const exposures = dagNameList(analysis.exposures) ?? [];
  const outcomes = dagNameList(analysis.outcomes) ?? [];
  if (exposures.length > 0 && outcomes.length > 0 && Array.isArray(analysis.adjustment_sets)) {
    const sets = analysis.adjustment_sets.map(dagNameList).filter((set) => set !== null);
    const effect = analysis.effect === "direct" ? "direct" : "total";
    hasSets = true;
    blocks.push(`<p class="fw-embed__note">Minimal sufficient adjustment sets for the ${effect} effect of ${dagNames(exposures, labels)} on ${dagNames(outcomes, labels)}:</p>`);
    if (sets.length === 0) blocks.push('<p class="fw-embed__dag-result">No set of observed variables identifies the effect.</p>');
    else if (sets.length === 1 && sets[0].length === 0) blocks.push('<p class="fw-embed__dag-result">No adjustment is needed.</p>');
    else blocks.push('<ul class="fw-embed__dag-list">', ...sets.map((set) => `<li>{ ${dagNames(set, labels)} }</li>`), "</ul>");
  }
  const implications = list(analysis.implications).filter((entry) => isObject(entry) && typeof entry.x === "string" && typeof entry.y === "string" && dagNameList(entry.given) !== null);
  if (implications.length > 0) {
    blocks.push(
      '<p class="fw-embed__note">Testable implications:</p>',
      '<ul class="fw-embed__dag-list">',
      ...implications.map((entry) => `<li>${dagNames([entry.x], labels)} \u2AEB ${dagNames([entry.y], labels)}${entry.given.length > 0 ? ` | ${dagNames(entry.given, labels)}` : ""}</li>`),
      "</ul>"
    );
  }
  return { blocks, label: dagAnalysisLabel(hasSets, implications.length > 0) };
}
function dagCode(label, block) {
  if (!isObject(block)) return null;
  const html = snippetHtml(block);
  if (html === null) return null;
  return [
    '<div class="fw-embed__snippet">',
    '<div class="fw-embed__snippet-head">',
    `<span class="fw-embed__lang">${label}</span>`,
    '<button type="button" class="fw-embed__copy" data-fw-copy hidden>Copy</button>',
    "</div>",
    `<pre class="fw-embed__code"><code>${html.join("\n")}</code></pre>`,
    "</div>"
  ].join("\n");
}
function renderDag(doc) {
  const data = doc.data;
  if (!isObject(data) || !isObject(data.dag)) return null;
  const graph = data.dag;
  if (!dagSize(graph.width) || !dagSize(graph.height) || graph.width === 0 || graph.height === 0) return null;
  const nodes = dagNodes(graph);
  if (nodes.length === 0) return null;
  const labels = new Map(nodes.map((node) => [node.name, node.label]));
  const parts = ['<div class="fw-embed__dag">', dagSvg(doc, graph, nodes)];
  const roles = Object.keys(DAG_ROLES).filter((role) => nodes.some((node) => node.roles.includes(role)));
  if (roles.length > 0 && !hidden(data, "legend")) {
    parts.push(`<p class="fw-embed__dag-legend">${roles.map((role) => `<span class="fw-embed__dag-key fw-embed__dag-key--${role}">${DAG_ROLES[role]}</span>`).join(" ")}</p>`);
  }
  parts.push("</div>");
  const language = isObject(data.code) && known(DAG_CODE, data.code.language) ? DAG_CODE[data.code.language] : null;
  const code = language === null ? null : dagCode(language, data.code);
  const dagitty = dagCode("DAGitty", data.dagitty);
  const description = text(doc.description) === null ? [] : [`<p class="fw-embed__note">${escapeHtml(doc.description)}</p>`];
  const analysis = dagAnalysis(data.analysis, labels);
  parts.push(
    ...details("Description", description),
    ...details(analysis.label, analysis.blocks),
    ...details("DAGitty specification", dagitty === null ? [] : [dagitty]),
    ...details(`${language} code`, code === null ? [] : [code])
  );
  return parts.join("\n");
}
var TREE_DEPTH = 32;
var TREE_ROWS = 5e3;
var TREE_NAMES = 48;
var TREE_COUNT_CAP = 1e4;
var TREE_MARKER = 2;
var TREE_CLIP_ROWS = 15;
var TREE_SOURCES = { global: "global excludes file", "info/exclude": ".git/info/exclude" };
var treeLength = (value) => Array.from(value).length;
var treeCountValid = (value) => Number.isInteger(value) && value >= 0;
function treeCount(count2) {
  if (count2 >= TREE_COUNT_CAP) return "10,000+ files";
  return `${String(count2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")} ${count2 === 1 ? "file" : "files"}`;
}
var treeIgnored = (value) => isObject(value) && text(value.rule) !== null ? value : null;
function treeSource(ignored) {
  const source = text(ignored.source);
  const parts = source === null ? [] : [known(TREE_SOURCES, source) ? TREE_SOURCES[source] : source];
  if (Number.isInteger(ignored.line) && ignored.line > 0 && ignored.line <= 1e6) parts.push(`line ${ignored.line}`);
  return parts.length === 0 ? null : parts.join(" ");
}
function treeNodes(children, data) {
  const showIgnored = !hidden(data, "ignored");
  return list(children).flatMap((node) => {
    if (!isObject(node)) return [];
    const ignored = showIgnored ? treeIgnored(node.ignored) : null;
    const hiddenCount = treeCountValid(node.hidden) ? node.hidden : null;
    const shared = { note: text(node.note), highlight: node.highlight === true, hidden: hiddenCount };
    if (node.type === "file") {
      return text(node.name) === null ? [] : [{ ...shared, type: "file", name: node.name, ignored: null, private: false }];
    }
    if (node.type === "ignored") {
      if (!showIgnored) return [];
      const name = text(node.name) ?? (ignored === null ? null : text(ignored.rule.replace(/\/+$/, "")));
      return name === null ? [] : [{ ...shared, type: "group", name, ignored, private: false }];
    }
    if (node.type !== "dir" || text(node.name) === null) return [];
    const isPrivate = node.private === true;
    if (!showIgnored && treeIgnored(node.ignored) !== null && !isPrivate) return [];
    const stub = hiddenCount !== null || isPrivate || ignored !== null || node.depth === true;
    return [{ ...shared, type: "dir", name: node.name, ignored, private: isPrivate, stub, open: node.open === true, children: stub ? [] : node.children }];
  });
}
function treeBadge(node) {
  const parts = [];
  if (node.private) parts.push("private");
  if (node.type === "group" || node.ignored !== null) parts.push("ignored");
  if (node.ignored !== null) parts.push(escapeHtml(node.ignored.rule));
  if (node.hidden !== null) parts.push(treeCount(node.hidden));
  if (parts.length === 0) return "";
  const source = node.ignored === null ? null : treeSource(node.ignored);
  return `<span class="fw-embed__tree-badge"${source === null ? "" : ` title="${escapeHtml(source)}"`}># ${parts.join(" \xB7 ")}</span>`;
}
function treeRow(tag, node, guide, data) {
  const stub = node.type === "group" || node.type === "dir" && node.stub;
  const classes = ["fw-embed__tree-row", `fw-embed__tree-row--${node.type}`];
  if (stub) classes.push("fw-embed__tree-row--stub");
  if (node.highlight) classes.push("fw-embed__tree-row--highlight");
  const label = node.type === "dir" ? node.name + "/" : node.name;
  const note = node.note === null || hidden(data, "notes") ? "" : `<span class="fw-embed__tree-note"># ${escapeHtml(node.note)}</span>`;
  return `<${tag} class="${classes.join(" ")}"><span class="fw-embed__tree-name"><span class="fw-embed__tree-guide" aria-hidden="true">${guide}</span>${escapeHtml(label)}</span>${stub ? treeBadge(node) : ""}${note}</${tag}>`;
}
function treeRows(nodes, prefix, depth, data, state, out, visible) {
  nodes.forEach((node, index) => {
    if (state.rows >= TREE_ROWS) return;
    state.rows += 1;
    if (visible) state.visible += 1;
    const last = index === nodes.length - 1;
    const children = node.type === "dir" && !node.stub && depth < TREE_DEPTH ? treeNodes(node.children, data) : [];
    if (children.length === 0) {
      const guide2 = prefix + (last ? "\u2514\u2500\u2500 " : "\u251C\u2500\u2500 ");
      state.width = Math.max(state.width, treeLength(guide2) + treeLength(node.name) + (node.type === "dir" ? 1 : 0));
      out.push(treeRow("div", node, guide2, data));
      return;
    }
    const guide = prefix + (last ? "\u2514\u2500\u2500 " : "\u251C\u2500\u2500 ");
    state.width = Math.max(state.width, treeLength(guide) + treeLength(node.name) + 1 + TREE_MARKER);
    out.push(`<details class="fw-embed__tree-dir"${node.open ? " open" : ""}>`, treeRow("summary", node, guide, data));
    treeRows(children, prefix + (last ? "    " : "\u2502   "), depth + 1, data, state, out, visible && node.open);
    out.push("</details>");
  });
}
function renderTree(doc) {
  const data = doc.data;
  if (!isObject(data) || !isObject(data.tree) || text(data.tree.root) === null) return null;
  const tree = data.tree;
  const base = text(tree.base) === null ? [] : tree.base.split("/").filter((part) => part !== "");
  if (base.length > 0 && base[base.length - 1] === tree.root) base.pop();
  const crumb = base.length === 0 ? "" : base.join("/") + "/";
  const state = { rows: 0, visible: 1, width: treeLength(crumb) + treeLength(tree.root) + 1 };
  const rows = [];
  treeRows(treeNodes(tree.children, data), "", 1, data, state, rows, true);
  const clip = state.visible > TREE_CLIP_ROWS && !(isObject(data.display) && data.display.full === true);
  return [
    '<div class="fw-embed__tree-panel">',
    `<div class="fw-embed__tree"${clip ? " data-fw-embed-clip" : ""} style="--fw-embed-tree-names: ${Math.min(state.width, TREE_NAMES)}ch">`,
    `<div class="fw-embed__tree-row fw-embed__tree-row--root"><span class="fw-embed__tree-name">${crumb === "" ? "" : `<span class="fw-embed__tree-crumb">${escapeHtml(crumb)}</span>`}${escapeHtml(tree.root)}/</span></div>`,
    ...rows,
    "</div>",
    ...clip ? ['<button type="button" class="fw-embed__more" hidden aria-expanded="false">Show more</button>'] : [],
    "</div>"
  ].join("\n");
}
function renderImage(doc) {
  return imageMedia(doc.image, text(doc.alt) ?? text(doc.title) ?? "");
}
function imageMedia(value, alt) {
  const image = isObject(value) ? value : null;
  const src = image === null ? null : safeUrl(image.url);
  if (src === null) return null;
  const type = text(image.content_type);
  const vector = type !== null && asciiLower(type).startsWith("image/svg+xml");
  const light = safeUrl(image.light_url);
  const dark = safeUrl(image.dark_url);
  const themed = light !== null && dark !== null && !dark.endsWith(",");
  let tag = `<img class="fw-embed__img${vector ? " fw-embed__img--vector" : ""}" src="${escapeHtml(themed ? light : src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"`;
  if (Number.isInteger(image.width) && image.width > 0 && Number.isInteger(image.height) && image.height > 0) {
    tag += ` width="${image.width}" height="${image.height}"`;
    if (vector) tag += ` style="max-width: min(100%, calc(80vh * ${image.width} / ${image.height}))"`;
  }
  if (!themed) return `<div class="fw-embed__media">${tag}></div>`;
  return `<div class="fw-embed__media fw-embed__media--themed"><picture data-fw-embed-themed><source srcset="${escapeHtml(dark)}" media="not all">${tag}></picture></div>`;
}
function renderChart(doc) {
  if (!isObject(doc.spec)) return null;
  const alt = text(doc.alt) ?? text(doc.title) ?? "Chart";
  const href = safeUrl(doc.url);
  const fallback = imageMedia(doc.image, alt) ?? `<p class="fw-embed__fallback">${escapeHtml(alt)}${href === null ? "" : ` <a href="${escapeHtml(href)}">View chart</a>`}</p>`;
  return [
    '<div class="fw-embed__chart" data-fw-embed-chart>',
    `<script type="application/json">${scriptJson(doc.spec)}<\/script>`,
    fallback,
    "</div>"
  ].join("\n");
}
function renderPage(doc) {
  const title = escapeHtml(text(doc.title) ?? "Untitled");
  const href = safeUrl(doc.url);
  const lines = [
    '<div class="fw-embed__card">',
    href === null ? `<span class="fw-embed__card-title">${title}</span>` : `<a class="fw-embed__card-title" href="${escapeHtml(href)}">${title}</a>`
  ];
  if (text(doc.description) !== null) lines.push(`<p class="fw-embed__card-description">${escapeHtml(doc.description)}</p>`);
  const author = isObject(doc.author) ? doc.author : {};
  if (text(author.name) !== null) {
    const authorHref = safeUrl(author.url);
    const name = escapeHtml(author.name);
    lines.push(`<p class="fw-embed__author">${authorHref === null ? name : `<a href="${escapeHtml(authorHref)}">${name}</a>`}</p>`);
  }
  lines.push("</div>");
  return lines.join("\n");
}

// src/url.js
var DEFAULT_HOSTS = Object.freeze(["framework.pub"]);
var URL_PATTERN = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i;
var AUTHORITY_PATTERN = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*)(?::([0-9]{1,5}))?$/i;
var DEFAULT_PORTS = { http: "80", https: "443" };
var KEY = "([A-Za-z0-9_-]{1,64})";
var NAME = "([A-Za-z0-9_.-]{1,200})";
var VERSION = "([1-9][0-9]{0,8})";
var PATHS = [
  ["embed", new RegExp(`^/api/embed/v1/artifacts/${KEY}(?:/versions/${VERSION})?$`)],
  ["key", new RegExp(`^/d/${KEY}(?:/versions/${VERSION})?/?$`)],
  ["path", new RegExp(`^/@${NAME}/${NAME}/${NAME}(?:/versions/${VERSION})?/?$`)],
  // A public artifact's short link, framework.pub/go/abcd
  ["go", /^\/go\/([A-Za-z0-9-]{1,80})\/?$/]
];
function parse(url) {
  if (typeof url !== "string" || url.length === 0 || url.length > 2048 || /[^\x21-\x7e]|\\/.test(url)) return null;
  const parts = URL_PATTERN.exec(url);
  if (!parts) return null;
  const scheme = parts[1].toLowerCase();
  if (scheme !== "https" && scheme !== "http") return null;
  const authority = AUTHORITY_PATTERN.exec(parts[2]);
  if (!authority) return null;
  const host = authority[1].toLowerCase();
  if (/(^|\.)(\d+|0x[0-9a-f]*)$/.test(host)) return null;
  let port = authority[2] ?? null;
  if (port !== null) {
    const number = Number(port);
    if (number < 1 || number > 65535) return null;
    port = String(number) === DEFAULT_PORTS[scheme] ? null : String(number);
  }
  return { scheme, host, port, path: parts[3] || "/", query: parts[4] ?? "" };
}
function parseAllowed(entry) {
  if (typeof entry !== "string") return null;
  if (!entry.includes("://")) entry = "https://" + entry;
  const parsed = parse(entry);
  return parsed && parsed.path === "/" && parsed.query === "" ? parsed : null;
}
function originOf(parsed) {
  return `${parsed.scheme}://${parsed.host}${parsed.port === null ? "" : ":" + parsed.port}`;
}
function allowedOrigin(url, hosts = DEFAULT_HOSTS) {
  const parsed = parse(url);
  if (!parsed) return null;
  for (const entry of hosts) {
    const allowed = parseAllowed(entry);
    if (allowed && allowed.scheme === parsed.scheme && allowed.host === parsed.host && allowed.port === parsed.port) return originOf(parsed);
  }
  return null;
}
function isAllowedUrl(url, hosts = DEFAULT_HOSTS) {
  return allowedOrigin(url, hosts) !== null;
}
function optionOf(query) {
  return query.slice(1).split("&").includes("output=none") ? "?output=none" : "";
}
function matchArtifactUrl(url, hosts = DEFAULT_HOSTS) {
  const origin = allowedOrigin(url, hosts);
  if (!origin) return null;
  const { path, query } = parse(url);
  const option = optionOf(query);
  for (const [type, pattern] of PATHS) {
    const m = pattern.exec(path);
    if (!m) continue;
    if (type === "go") {
      return { type, origin, url: origin + path + option, handle: null, project: null, slug: null, key: null, version: null };
    }
    if (type === "path") {
      if ([m[1], m[2], m[3]].some((part) => part === "." || part === "..")) return null;
      return { type, origin, url: origin + path + option, handle: m[1], project: m[2], slug: m[3], key: null, version: m[4] ? Number(m[4]) : null };
    }
    return { type, origin, url: origin + path + option, handle: null, project: null, slug: null, key: m[1], version: m[2] ? Number(m[2]) : null };
  }
  return null;
}
function embedRequestUrl(url, hosts = DEFAULT_HOSTS) {
  const match = matchArtifactUrl(url, hosts);
  if (!match) return null;
  if (match.type === "embed") return match.url;
  return `${match.origin}/api/embed/v1/resolve?url=${encodeURIComponent(match.url)}`;
}

// src/chart-colors.js
var NAMED_GREYS = Object.freeze({
  black: 0,
  dimgray: 105,
  dimgrey: 105,
  gray: 128,
  grey: 128,
  darkgray: 169,
  darkgrey: 169,
  silver: 192,
  lightgray: 211,
  lightgrey: 211,
  gainsboro: 220,
  whitesmoke: 245,
  white: 255
});
var MARK_TYPES = [
  "mark",
  "arc",
  "area",
  "bar",
  "circle",
  "geoshape",
  "image",
  "line",
  "point",
  "rect",
  "rule",
  "square",
  "text",
  "tick",
  "trail",
  "boxplot",
  "errorband",
  "errorbar"
];
var COLOR_PROPERTIES = ["color", "fill", "stroke"];
var SKIP = /* @__PURE__ */ new Set(["data", "datasets", "config", "usermeta", "params", "transform", "projection", "resolve"]);
function channel(text2, max) {
  const number = parseFloat(text2);
  if (!Number.isFinite(number)) return null;
  return text2.trim().endsWith("%") ? number / 100 * max : number;
}
function alphaOf(text2) {
  if (text2 === void 0) return 1;
  const alpha = channel(text2, 1);
  return alpha === null ? null : Math.min(1, Math.max(0, alpha));
}
function greyLevel(value) {
  if (typeof value !== "string") return null;
  const text2 = value.trim().toLowerCase();
  if (Object.hasOwn(NAMED_GREYS, text2)) return { level: NAMED_GREYS[text2], alpha: 1 };
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(text2);
  if (hex) {
    const digits = hex[1].length <= 4 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g);
    const [r, g, b, a] = digits.map((pair) => parseInt(pair, 16));
    return r === g && g === b ? { level: r, alpha: a === void 0 ? 1 : a / 255 } : null;
  }
  const fn = /^(rgba?|hsla?)\(\s*([^,\s/]+)[\s,]+([^,\s/]+)[\s,]+([^,\s/]+)(?:\s*[,/]\s*([^,\s/)]+))?\s*\)$/.exec(text2);
  if (!fn) return null;
  const alpha = alphaOf(fn[5]);
  if (alpha === null) return null;
  if (fn[1].startsWith("rgb")) {
    const [r, g, b] = [fn[2], fn[3], fn[4]].map((part) => channel(part, 255));
    return r !== null && r === g && g === b ? { level: Math.min(255, Math.max(0, r)), alpha } : null;
  }
  const saturation = channel(fn[3], 100);
  const lightness = channel(fn[4], 100);
  return saturation === 0 && lightness !== null ? { level: Math.min(255, Math.max(0, lightness / 100 * 255)), alpha } : null;
}
function rgbaOf(foreground) {
  if (Array.isArray(foreground)) return [foreground[0], foreground[1], foreground[2], foreground[3] ?? 1];
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(String(foreground ?? "").trim());
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), alphaOf(rgb[4]) ?? 1];
  const hex = /^#([\da-f]{6})$/i.exec(String(foreground ?? "").trim());
  if (hex) return [...hex[1].match(/../g).map((pair) => parseInt(pair, 16)), 1];
  return null;
}
var round3 = (n) => Math.round(n * 1e3) / 1e3;
function darkGrey(value, foreground, background = null) {
  const grey = greyLevel(value);
  const fg = rgbaOf(foreground);
  if (grey === null || fg === null) return value;
  const share = 1 - grey.level / 255;
  const bg = background === null || background === void 0 ? null : rgbaOf(background);
  if (bg === null || bg[3] === 0) return `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, ${round3(share * grey.alpha * fg[3])})`;
  const [r, g, b] = [0, 1, 2].map((i) => {
    const text2 = bg[i] + (fg[i] - bg[i]) * fg[3];
    return Math.round(bg[i] + (text2 - bg[i]) * share);
  });
  return `rgba(${r}, ${g}, ${b}, ${round3(grey.alpha)})`;
}
function mapProperties(node, colors) {
  if (!node || typeof node !== "object" || Array.isArray(node)) return;
  for (const [key, item] of Object.entries(node)) {
    if (COLOR_PROPERTIES.includes(key) && typeof item === "string") node[key] = darkGrey(item, colors.foreground, colors.background);
    else if (item && typeof item === "object" && !Array.isArray(item) && key !== "tooltip") mapProperties(item, colors);
  }
}
function mapEncoding(encoding, colors) {
  if (!encoding || typeof encoding !== "object") return;
  for (const name of COLOR_PROPERTIES) {
    const definition = encoding[name];
    if (!definition || typeof definition !== "object") continue;
    if (typeof definition.value === "string") definition.value = darkGrey(definition.value, colors.foreground, colors.background);
    for (const condition of [definition.condition].flat()) {
      if (condition && typeof condition === "object" && typeof condition.value === "string") condition.value = darkGrey(condition.value, colors.foreground, colors.background);
    }
  }
}
function mapView(node, colors, depth) {
  if (depth > 64 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((item) => mapView(item, colors, depth + 1));
    return;
  }
  for (const [key, item] of Object.entries(node)) {
    if (SKIP.has(key)) continue;
    if (key === "mark") mapProperties(item, colors);
    else if (key === "encoding") mapEncoding(item, colors);
    else mapView(item, colors, depth + 1);
  }
}
function darkLiteralColors(spec, foreground, options = {}) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec) || rgbaOf(foreground) === null) return spec;
  const colors = { foreground, background: options.background ?? null };
  const copy = JSON.parse(JSON.stringify(spec));
  mapView(copy, colors, 0);
  if (options.config !== false && copy.config && typeof copy.config === "object") {
    for (const type of MARK_TYPES) mapProperties(copy.config[type], colors);
    for (const style of Object.values(copy.config.style ?? {})) mapProperties(style, colors);
  }
  return copy;
}

// src/chart-fit.js
var FIT = Object.freeze({
  // Room for the y axis, its title, and Vega's padding, until the first drawing measures it.
  overhead: 70,
  // Vega-Lite's default space between facet panels.
  spacing: 20,
  // A wrapped facet drops columns, keeping its order, rather than draw panels narrower than this.
  minPanel: 120,
  // Panel height to width: about square, as ggplot draws three panels in a 10 by 3.5 inch figure.
  aspect: 0.9,
  // Panel heights. The maximum is Vega-Lite's default height, so a wide figure draws no taller than before.
  minHeight: 140,
  maxHeight: 300,
  // Smallest panel width a correction may set.
  floor: 40
});
var CONCAT = ["vconcat", "hconcat", "concat"];
function isObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isVegaLite(spec) {
  const schema = typeof spec.$schema === "string" ? spec.$schema : "";
  return !schema.includes("/vega/");
}
function sizable(value) {
  return value === void 0 || value === "container";
}
function fieldOf(def) {
  return isObject2(def) && typeof def.field === "string" && !/[.[\]\\]/.test(def.field) ? def.field : null;
}
function rowsOf(data, datasets) {
  if (!isObject2(data)) return null;
  if (Array.isArray(data.values)) return data.values;
  if (typeof data.name === "string" && Array.isArray(datasets?.[data.name])) return datasets[data.name];
  return null;
}
function distinct(rows, field) {
  if (!rows || !field) return null;
  const seen = /* @__PURE__ */ new Set();
  for (const row of rows) if (isObject2(row) && row[field] !== void 0 && row[field] !== null) seen.add(String(row[field]));
  return seen.size || null;
}
function facetLayout(spec) {
  if (!isObject2(spec) || !isVegaLite(spec)) return null;
  const found = [];
  let blocked = false;
  const visit = (node, data, filtered2) => {
    if (!isObject2(node) || blocked) return;
    if ("repeat" in node) {
      blocked = true;
      return;
    }
    const own = node.data !== void 0;
    const rows2 = own ? rowsOf(node.data, spec.datasets) : data;
    const changed = (own ? false : filtered2) || Array.isArray(node.transform) && node.transform.length > 0;
    for (const key of CONCAT) if (Array.isArray(node[key])) node[key].forEach((child) => visit(child, rows2, changed));
    if (isObject2(node.facet) && isObject2(node.spec)) {
      found.push({ view: node, panel: node.spec, def: node.facet, columns: node.columns, rows: rows2, filtered: changed });
      return;
    }
    const encoding = isObject2(node.encoding) ? node.encoding : {};
    if ((encoding.facet || encoding.column || encoding.row) && ("mark" in node || "layer" in node)) {
      const def2 = encoding.facet ?? { ...encoding.row ? { row: encoding.row } : {}, ...encoding.column ? { column: encoding.column } : {} };
      found.push({ view: node, panel: node, def: def2, columns: encoding.facet?.columns ?? node.columns, rows: rows2, filtered: changed, encoded: true });
    }
  };
  visit(spec, void 0, false);
  if (blocked || found.length !== 1) return null;
  const { view, panel, def, rows, filtered } = found[0];
  if (!sizable(panel.width) || panel.height !== void 0 && typeof panel.height !== "number" && panel.height !== "container") return null;
  const grid = "row" in def || "column" in def;
  const wrapField = grid ? null : fieldOf(def);
  const columnField = grid ? fieldOf(def.column) : null;
  const count2 = filtered ? null : distinct(rows, wrapField ?? columnField);
  let columns;
  if (grid) {
    if (!def.column) columns = 1;
    else if (count2) columns = count2;
    else return null;
  } else {
    const declared = Number.isInteger(found[0].columns) && found[0].columns > 0 ? found[0].columns : null;
    columns = Math.min(declared ?? count2 ?? Infinity, count2 ?? Infinity);
    if (!Number.isFinite(columns)) return null;
  }
  const spacing = typeof view.spacing === "number" ? view.spacing : isObject2(view.spacing) && typeof view.spacing.column === "number" ? view.spacing.column : typeof spec.config?.facet?.spacing === "number" ? spec.config.facet.spacing : FIT.spacing;
  return { view, panel, wrap: !grid, columns, count: count2, spacing, encoded: !!found[0].encoded };
}
function fitPlan(layout, width, overhead = FIT.overhead) {
  let columns = layout.columns;
  const panelAt = (n) => Math.floor((width - overhead - layout.spacing * (n - 1)) / n);
  if (layout.wrap) while (columns > 1 && panelAt(columns) < FIT.minPanel) columns -= 1;
  const panel = Math.max(FIT.floor, panelAt(columns));
  return { columns, panel, height: heightFor(panel) };
}
function heightFor(panel) {
  return Math.round(Math.min(FIT.maxHeight, Math.max(FIT.minHeight, panel * FIT.aspect)));
}
function copyPath(spec, target) {
  let copy = null;
  const walk = (node) => {
    if (node === target) {
      copy = { ...node };
      return copy;
    }
    if (Array.isArray(node)) {
      let changed = false;
      const out2 = node.map((item) => {
        const next = walk(item);
        if (next !== item) changed = true;
        return next;
      });
      return changed ? out2 : node;
    }
    if (!isObject2(node)) return node;
    let out = node;
    for (const key of [...CONCAT, "spec"]) {
      if (node[key] === void 0) continue;
      const next = walk(node[key]);
      if (next !== node[key]) {
        if (out === node) out = { ...node };
        out[key] = next;
      }
    }
    return out;
  };
  const root = walk(spec);
  return { root, copy };
}
function fittedSpec(spec, layout, plan) {
  const { root, copy: view } = copyPath(spec, layout.view);
  if (!view) return spec;
  let panel = view;
  if (layout.panel !== layout.view) {
    panel = { ...layout.panel };
    view.spec = panel;
  }
  panel.width = plan.panel;
  if (panel.height === void 0 || panel.height === "container") panel.height = plan.height;
  if (layout.wrap && plan.columns !== layout.columns) {
    if (layout.encoded && isObject2(view.encoding?.facet)) view.encoding = { ...view.encoding, facet: { ...view.encoding.facet, columns: plan.columns } };
    else view.columns = plan.columns;
  }
  if (layout.encoded && isObject2(panel.autosize) && panel.autosize.type === "fit") delete panel.autosize;
  return root;
}
function drawnWidth(result) {
  const host = result?.view?.container?.() ?? null;
  const node = host?.querySelector?.("svg, canvas");
  const width = node?.getBoundingClientRect?.().width;
  return Number.isFinite(width) && width > 0 ? width : null;
}
async function fitChart(vegaEmbed, element, spec, options, width) {
  const layout = Number.isFinite(width) && width > 0 ? facetLayout(spec) : null;
  if (!layout) return vegaEmbed(element, spec, options);
  let result = null;
  try {
    let plan = fitPlan(layout, width);
    result = await vegaEmbed(element, fittedSpec(spec, layout, plan), options);
    for (let pass = 0; pass < 2; pass += 1) {
      const drawn2 = drawnWidth(result);
      if (drawn2 === null || drawn2 <= width + 0.5 && (pass > 0 || drawn2 >= width - 4)) break;
      const overhead = drawn2 - plan.panel * plan.columns - layout.spacing * (plan.columns - 1);
      const next = pass === 0 ? fitPlan(layout, width, overhead) : fitPlan({ ...layout, columns: plan.columns, wrap: false }, width, overhead);
      if (next.columns === plan.columns && next.panel === plan.panel) break;
      plan = next;
      result.finalize?.();
      element.textContent = "";
      result = await vegaEmbed(element, fittedSpec(spec, layout, plan), options);
    }
    result.fitted = plan;
    return result;
  } catch (error) {
    result?.finalize?.();
    element.textContent = "";
    return vegaEmbed(element, spec, options);
  }
}

// src/browser.js
var DEFAULT_VEGA_SCRIPTS = Object.freeze([
  { src: "https://cdn.jsdelivr.net/npm/vega@6.2.0/build/vega.min.js", integrity: "sha384-0Wc8+KeboSkAq/fK81pd4uFbWKu4ouB+y4KWCYxlC69hRWol7vnc6zZSruXOtc0F" },
  { src: "https://cdn.jsdelivr.net/npm/vega-lite@6.4.3/build/vega-lite.min.js", integrity: "sha384-9/70gNCfOu6G7xXvkdreMfuqAEsoaGJVXV2BN/JLRXkSmcGvnMqtsRx8HZtUWAvI" },
  { src: "https://cdn.jsdelivr.net/npm/vega-embed@7.1.0/build/vega-embed.min.js", integrity: "sha384-giTAWqsEDsWuWzWKi6NCvjgwi160SClnTYYXWPLuy/DnaQTqmk4soinrpxcCS4dx" }
]);
var config = {
  hosts: [...DEFAULT_HOSTS],
  vegaScripts: [...DEFAULT_VEGA_SCRIPTS],
  vegaEmbed: null,
  vegaInterpreter: null,
  vegaOptions: {}
};
function configure(options = {}) {
  if (Array.isArray(options.hosts)) config.hosts = [...options.hosts];
  if (Array.isArray(options.vegaScripts)) config.vegaScripts = options.vegaScripts.map((s) => typeof s === "string" ? { src: s } : s);
  if (typeof options.vegaEmbed === "function" || options.vegaEmbed === null) config.vegaEmbed = options.vegaEmbed;
  if (typeof options.vegaInterpreter === "object" || options.vegaInterpreter === null) config.vegaInterpreter = options.vegaInterpreter;
  if (options.vegaOptions && typeof options.vegaOptions === "object") config.vegaOptions = { ...options.vegaOptions };
  return { ...config, hosts: [...config.hosts], vegaScripts: [...config.vegaScripts] };
}
var EmbedError = class extends Error {
  constructor(code, message) {
    super(message);
    this.name = "EmbedError";
    this.code = code;
  }
};
function isDocument(doc) {
  return doc?.schema === "framework.embed/v1" && typeof doc.kind === "string" && doc.kind.trim() !== "" && typeof doc.url === "string" && doc.url.trim() !== "";
}
async function fetchEmbed(url, options = {}) {
  const hosts = options.hosts ?? config.hosts;
  const target = embedRequestUrl(url, hosts);
  if (target === null) throw new EmbedError("not_allowed", "The URL is not a Framework artifact on an allowed host.");
  const request = options.fetch ?? globalThis.fetch;
  const response = await request(target, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "strict-origin-when-cross-origin",
    headers: { Accept: "application/json" },
    signal: options.signal
  });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new EmbedError("http", `The embed request failed with status ${response.status}.`);
  const doc = await response.json();
  if (!isDocument(doc)) throw new EmbedError("invalid", "The response is not a framework.embed/v1 document.");
  return doc;
}
function mount(element, doc, options = {}) {
  const html = render(doc);
  teardown(element);
  element.innerHTML = html;
  enhanceCharts(element, options);
  enhanceTips(element);
  enhanceCopy(element);
  enhanceOutput(element);
  enhanceTrees(element);
  enhanceImages(element);
  enhanceScales(element);
  enhanceThemes(element);
  return element.firstElementChild;
}
function enhanceCopy(root = document) {
  if (typeof document === "undefined") return;
  for (const button of root.querySelectorAll("[data-fw-copy]:not([data-fw-copy-ready])")) {
    const snippet = button.closest(".fw-embed__snippet");
    if (!snippet) continue;
    button.setAttribute("data-fw-copy-ready", "");
    button.hidden = false;
    let timer = null;
    button.addEventListener("click", async () => {
      const code = [...snippet.querySelectorAll(".fw-embed__code")].map((pre) => pre.textContent).join("\n");
      try {
        await navigator.clipboard.writeText(code);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Copy failed";
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = "Copy";
      }, 2e3);
    });
  }
}
function enhanceOutput(root = document) {
  if (typeof document === "undefined") return;
  for (const button of root.querySelectorAll("[data-fw-output]:not([data-fw-output-ready])")) {
    const snippet = button.closest(".fw-embed__snippet");
    if (!snippet) continue;
    button.setAttribute("data-fw-output-ready", "");
    button.hidden = false;
    const blocks = [...snippet.querySelectorAll(".fw-embed__block")];
    const sync = () => {
      const shown2 = blocks.some((block) => !block.hidden);
      button.textContent = shown2 ? "Hide output" : "Show output";
    };
    sync();
    button.addEventListener("click", () => {
      const show2 = blocks.every((block) => block.hidden);
      for (const block of blocks) block.hidden = !show2;
      sync();
    });
  }
}
function enhanceTrees(root = document) {
  if (typeof document === "undefined") return;
  for (const tree of root.querySelectorAll(".fw-embed__tree[data-fw-embed-clip]:not([data-fw-embed-clip-ready])")) {
    const button = tree.nextElementSibling;
    if (!button || !button.classList.contains("fw-embed__more")) continue;
    tree.setAttribute("data-fw-embed-clip-ready", "");
    tree.classList.add("fw-embed__tree--clipped");
    button.hidden = false;
    button.addEventListener("click", () => {
      const clipped = tree.classList.toggle("fw-embed__tree--clipped");
      button.textContent = clipped ? "Show more" : "Show less";
      button.setAttribute("aria-expanded", String(!clipped));
    });
  }
}
var scaleSerial = 0;
function enhanceScales(root = document) {
  if (typeof document === "undefined") return;
  for (const scales of root.querySelectorAll(".fw-embed__scales")) {
    const inputs = [...scales.querySelectorAll('input[type="radio"]')];
    const name = inputs[0]?.name ?? "";
    if (name === "") continue;
    const owner = [...document.querySelectorAll('input[type="radio"]')].find((input) => input.name === name)?.closest(".fw-embed__scales");
    if (owner && owner !== scales) {
      const renamed = `${name}-r${++scaleSerial}`;
      for (const input of inputs) input.name = renamed;
    }
    for (const group2 of owner && owner !== scales ? [owner, scales] : [scales]) {
      const radios = [...group2.querySelectorAll('input[type="radio"]')];
      if (radios.length > 0 && !radios.some((input) => input.checked)) radios[0].checked = true;
    }
  }
}
var tipsWatched = false;
var tipSerial = 0;
function placeTip(tip2) {
  const button = tip2.previousElementSibling;
  if (!button || typeof tip2.getBoundingClientRect !== "function") return;
  tip2.setAttribute("data-fw-embed-placed", "");
  const anchor = button.getBoundingClientRect();
  const box = tip2.getBoundingClientRect();
  const gap = 6;
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  let top = anchor.bottom + gap;
  if (top + box.height > height - 8 && anchor.top - gap - box.height >= 8) top = anchor.top - gap - box.height;
  const left = Math.max(8, Math.min(anchor.left, width - box.width - 8));
  tip2.style.top = `${Math.round(top)}px`;
  tip2.style.left = `${Math.round(left)}px`;
}
function isOpen(tip2) {
  try {
    return tip2.matches(":popover-open");
  } catch {
    return false;
  }
}
function show(tip2) {
  if (typeof tip2.showPopover === "function" && !isOpen(tip2)) {
    try {
      tip2.showPopover();
    } catch {
    }
  }
}
function hide(tip2) {
  if (typeof tip2.hidePopover === "function" && isOpen(tip2)) {
    try {
      tip2.hidePopover();
    } catch {
    }
  }
}
function enhanceTips(root = document) {
  if (typeof document === "undefined") return;
  for (const button of root.querySelectorAll(".fw-embed__term[popovertarget]")) {
    const tip2 = button.nextElementSibling;
    if (!tip2 || !tip2.classList.contains("fw-embed__tip")) continue;
    if (document.getElementById(tip2.id) !== tip2) {
      tip2.id = `fw-embed-tip-r${++tipSerial}`;
      button.setAttribute("popovertarget", tip2.id);
    }
  }
  if (tipsWatched) return;
  tipsWatched = true;
  let timer = null;
  let hovered = null;
  const later = (fn) => {
    clearTimeout(timer);
    timer = setTimeout(fn, 120);
  };
  document.addEventListener("toggle", (event) => {
    const tip2 = event.target;
    if (tip2 instanceof Element && tip2.classList.contains("fw-embed__tip") && event.newState === "open") placeTip(tip2);
  }, true);
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    const button = event.target.closest(".fw-embed__term");
    const tip2 = event.target.closest(".fw-embed__tip") ?? button?.nextElementSibling;
    if (!tip2 || !tip2.classList.contains("fw-embed__tip")) return;
    hovered = tip2;
    later(() => {
      if (hovered === tip2) show(tip2);
    });
  });
  document.addEventListener("pointerout", (event) => {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    const from = event.target.closest(".fw-embed__term, .fw-embed__tip");
    if (!from) return;
    const to = event.relatedTarget instanceof Element ? event.relatedTarget.closest(".fw-embed__term, .fw-embed__tip") : null;
    const tip2 = from.classList.contains("fw-embed__tip") ? from : from.nextElementSibling;
    if (to === from || to === tip2 || to === tip2?.previousElementSibling) return;
    hovered = null;
    later(() => {
      if (hovered !== tip2 && tip2 && !tip2.hasAttribute("data-fw-embed-pinned")) hide(tip2);
    });
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest(".fw-embed__term");
    if (!button) return;
    const tip2 = button.nextElementSibling;
    if (!tip2 || !tip2.classList.contains("fw-embed__tip")) return;
    if (isOpen(tip2) && !tip2.hasAttribute("data-fw-embed-pinned")) {
      event.preventDefault();
      tip2.setAttribute("data-fw-embed-pinned", "");
      return;
    }
    if (isOpen(tip2)) tip2.removeAttribute("data-fw-embed-pinned");
    else tip2.setAttribute("data-fw-embed-pinned", "");
  }, true);
  document.addEventListener("toggle", (event) => {
    if (event.target instanceof Element && event.target.classList.contains("fw-embed__tip") && event.newState === "closed") event.target.removeAttribute("data-fw-embed-pinned");
  }, true);
  window.addEventListener("scroll", () => {
    for (const tip2 of document.querySelectorAll(".fw-embed__tip[data-fw-embed-placed]")) if (isOpen(tip2)) placeTip(tip2);
  }, { passive: true, capture: true });
  window.addEventListener("resize", () => {
    for (const tip2 of document.querySelectorAll(".fw-embed__tip")) hide(tip2);
  });
}
var vegaPromise = null;
function loadScript(entry) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = entry.src;
    script.async = false;
    if (entry.integrity) {
      script.integrity = entry.integrity;
      script.crossOrigin = "anonymous";
    }
    script.onload = () => resolve();
    script.onerror = () => reject(new EmbedError("vega", `Could not load ${entry.src}.`));
    document.head.append(script);
  });
}
function loadVegaEmbed() {
  if (config.vegaEmbed) return Promise.resolve(config.vegaEmbed);
  if (typeof window !== "undefined" && typeof window.vegaEmbed === "function") return Promise.resolve(window.vegaEmbed);
  vegaPromise ?? (vegaPromise = config.vegaScripts.reduce((chain, entry) => chain.then(() => loadScript(entry)), Promise.resolve()).then(() => {
    if (typeof window.vegaEmbed !== "function") throw new EmbedError("vega", "vega-embed did not load.");
    return window.vegaEmbed;
  }).catch((error) => {
    vegaPromise = null;
    throw error;
  }));
  return vegaPromise;
}
function parseColor(value) {
  if (typeof value !== "string" || value === "") return null;
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(value.trim());
  if (rgb) {
    const alpha = rgb[4] === void 0 ? 1 : rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), alpha];
  }
  if (value.trim() === "transparent") return [0, 0, 0, 0];
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return a === 0 ? [0, 0, 0, 0] : [r, g, b, Math.round(a / 255 * 1e3) / 1e3];
  } catch {
    return null;
  }
}
function luminance([r, g, b]) {
  const channel2 = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel2(r) + 0.7152 * channel2(g) + 0.0722 * channel2(b);
}
function styleOf(element) {
  return typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
}
function pageBackground(element) {
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    const color = parseColor(styleOf(node)?.backgroundColor);
    if (color && color[3] >= 0.5) return color;
  }
  return null;
}
function prefersDark(element) {
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    const theme = node.getAttribute("data-theme");
    if (theme === "dark" || theme === "light") return theme === "dark";
    if (node.classList.contains("dark")) return true;
    if (node.classList.contains("light")) return false;
  }
  const background = pageBackground(element);
  if (background) return luminance(background) < 0.2;
  const scheme = (styleOf(element)?.colorScheme ?? "").trim().split(/\s+/);
  if (scheme.length === 1 && (scheme[0] === "dark" || scheme[0] === "light")) return scheme[0] === "dark";
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}
var refuse = () => Promise.reject(new EmbedError("blocked", "Framework charts load no external resources."));
var blockingLoader = Object.freeze({ load: refuse, sanitize: refuse, http: refuse, file: refuse, options: Object.freeze({}) });
function referencesUrl(value, depth = 0) {
  if (depth > 64 || value === null || typeof value !== "object") return depth > 64;
  if (Array.isArray(value)) return value.some((item) => referencesUrl(item, depth + 1));
  for (const [key, item] of Object.entries(value)) {
    if (key === "url" && typeof item === "string") return true;
    if (referencesUrl(item, depth + 1)) return true;
  }
  return false;
}
function chartSpec(spec) {
  if (spec === null || typeof spec !== "object" || Array.isArray(spec) || referencesUrl(spec)) return null;
  const copy = JSON.parse(JSON.stringify(spec));
  delete copy.usermeta;
  return copy;
}
function tooltipText(value) {
  if (value === null || value === void 0) return "";
  if (typeof value !== "object") return String(value);
  return Object.entries(value).map(([key, item]) => `${key}: ${item !== null && typeof item === "object" ? JSON.stringify(item) : String(item)}`).join("\n");
}
var tooltips = /* @__PURE__ */ new WeakMap();
function removeTooltip(owner) {
  tooltips.get(owner)?.remove();
  tooltips.delete(owner);
}
function textTooltip(owner = null) {
  let own = null;
  return (handler, event, item, value) => {
    let tip2 = owner ? tooltips.get(owner) ?? null : own;
    const text2 = tooltipText(value);
    if (text2 === "") {
      if (tip2) tip2.hidden = true;
      return;
    }
    if (!tip2 || !tip2.isConnected) {
      tip2 = document.createElement("div");
      tip2.className = "fw-embed__tooltip";
      tip2.setAttribute("role", "tooltip");
      document.body.append(tip2);
      if (owner) tooltips.set(owner, tip2);
      else own = tip2;
    }
    tip2.textContent = text2;
    tip2.hidden = false;
    const x = (event?.clientX ?? 0) + 12;
    const y = (event?.clientY ?? 0) + 12;
    const width = document.documentElement.clientWidth || window.innerWidth || 0;
    const height = document.documentElement.clientHeight || window.innerHeight || 0;
    tip2.style.left = "0px";
    tip2.style.top = "0px";
    const box = tip2.getBoundingClientRect();
    let left = x;
    let top = y;
    if (width > 0 && left + box.width > width - 8) left = Math.max(8, Math.min(x - 24 - box.width, width - box.width - 8));
    if (height > 0 && top + box.height > height - 8) top = Math.max(8, Math.min(y - 24 - box.height, height - box.height - 8));
    tip2.style.left = `${Math.round(left)}px`;
    tip2.style.top = `${Math.round(top)}px`;
  };
}
var COMPOSITE = ["facet", "repeat", "concat", "hconcat", "vconcat"];
function isVegaLite2(spec) {
  const schema = typeof spec.$schema === "string" ? spec.$schema : "";
  if (schema.includes("/vega-lite/")) return true;
  if (schema.includes("/vega/")) return false;
  return "mark" in spec || "layer" in spec;
}
function responsiveSpec(spec) {
  if (!isVegaLite2(spec) || spec.width !== void 0 || COMPOSITE.some((key) => key in spec)) return spec;
  const encoding = spec.encoding ?? {};
  if (encoding.row || encoding.column || encoding.facet) return spec;
  return { ...spec, width: "container", autosize: spec.autosize ?? { type: "fit", contains: "padding" } };
}
function rgba(color) {
  return color === null ? null : `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.round(color[3] * 1e3) / 1e3})`;
}
var DARK_CATEGORY = Object.freeze(["#8AB4F8", "#FDBA74", "#F28B82", "#81C995", "#FDD663", "#C58AF9", "#78D9EC", "#FF8BCB", "#E8EAED", "#A8C7FA"]);
function chartTheme(container) {
  const figure = container.closest(".fw-embed") ?? container;
  const style = styleOf(figure);
  const font = style?.fontFamily || "sans-serif";
  const fgColor = parseColor(style?.color) ?? [0, 0, 0, 1];
  let muted = null;
  let border = null;
  if (style) {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;color:var(--fw-embed-muted);border:1px solid var(--fw-embed-border)";
    figure.append(probe);
    const probeStyle = styleOf(probe);
    muted = parseColor(probeStyle?.color);
    border = parseColor(probeStyle?.borderTopColor);
    probe.remove();
  }
  if (muted === null || muted[3] === 1 && muted.slice(0, 3).join() === fgColor.slice(0, 3).join()) muted = [...fgColor.slice(0, 3), 0.64];
  if (border === null || border.slice(0, 3).join() === fgColor.slice(0, 3).join() && border[3] === 1) border = [...fgColor.slice(0, 3), 0.16];
  const fg = rgba(fgColor);
  const mutedColor = rgba(muted);
  const borderColor = rgba(border);
  const dark = prefersDark(container);
  const background = pageBackground(container);
  return {
    dark,
    // The page's background as an opaque color, for literal greys on a dark page; null when none is found.
    background: background ? `rgb(${background[0]}, ${background[1]}, ${background[2]})` : null,
    config: {
      background: "transparent",
      font,
      title: { color: fg, subtitleColor: mutedColor, font },
      style: { "guide-label": { fill: mutedColor, font }, "guide-title": { fill: fg, font } },
      axis: { labelColor: mutedColor, titleColor: fg, gridColor: borderColor, domainColor: borderColor, tickColor: borderColor, labelFont: font, titleFont: font },
      legend: { labelColor: mutedColor, titleColor: fg, labelFont: font, titleFont: font },
      header: { labelColor: mutedColor, titleColor: fg, labelFont: font, titleFont: font },
      view: { stroke: borderColor },
      ...dark ? { range: { category: [...DARK_CATEGORY] } } : {}
    }
  };
}
function themedSpec(spec, theme) {
  return responsiveSpec(theme.dark ? darkLiteralColors(spec, theme.config.title.color, { background: theme.background ?? null }) : spec);
}
function chartOptions(container, theme = chartTheme(container)) {
  return {
    renderer: "svg",
    ...theme.dark ? { theme: "dark" } : {},
    config: theme.config,
    ...config.vegaOptions,
    actions: false,
    ast: true,
    ...config.vegaInterpreter ? { expr: config.vegaInterpreter } : {},
    loader: blockingLoader,
    tooltip: textTooltip(container)
  };
}
var drawn = /* @__PURE__ */ new WeakMap();
var waiting = /* @__PURE__ */ new WeakMap();
var themeObserver = null;
var themeScheduled = false;
function themeKey(theme) {
  return JSON.stringify(theme);
}
var themedPictures = /* @__PURE__ */ new WeakSet();
function applyPictureTheme(picture) {
  const source = picture.querySelector("source");
  if (!source) return;
  const media = prefersDark(picture) ? "screen" : "not all";
  if (source.media !== media) source.media = media;
}
function enhanceImages(root = document) {
  if (typeof document === "undefined") return 0;
  const pictures = [...root.querySelectorAll("picture[data-fw-embed-themed]")];
  for (const picture of pictures) {
    themedPictures.add(picture);
    applyPictureTheme(picture);
  }
  if (pictures.length > 0) watchThemes();
  return pictures.length;
}
var themedEmbeds = /* @__PURE__ */ new WeakSet();
function applyEmbedTheme(figure) {
  const theme = prefersDark(figure) ? "dark" : "light";
  if (figure.getAttribute("data-fw-embed-theme") !== theme) figure.setAttribute("data-fw-embed-theme", theme);
}
function enhanceThemes(root = document) {
  if (typeof document === "undefined") return 0;
  const figures = [...root.querySelectorAll(".fw-embed")];
  if (root instanceof Element && root.classList.contains("fw-embed")) figures.unshift(root);
  for (const figure of figures) {
    themedEmbeds.add(figure);
    applyEmbedTheme(figure);
  }
  if (figures.length > 0) watchThemes();
  return figures.length;
}
function recheckThemes() {
  themeScheduled = false;
  for (const figure of document.querySelectorAll(".fw-embed")) {
    if (themedEmbeds.has(figure)) applyEmbedTheme(figure);
  }
  for (const picture of document.querySelectorAll("picture[data-fw-embed-themed]")) {
    if (themedPictures.has(picture)) applyPictureTheme(picture);
  }
  for (const container of document.querySelectorAll("[data-fw-embed-chart]")) {
    const state = drawn.get(container);
    if (state?.key && themeKey(chartTheme(container)) !== state.key) drawChart(container);
  }
}
function scheduleThemeCheck() {
  if (themeScheduled) return;
  themeScheduled = true;
  (typeof requestAnimationFrame === "function" ? requestAnimationFrame : setTimeout)(recheckThemes);
}
function watchThemes() {
  if (themeObserver || typeof MutationObserver !== "function") return;
  themeObserver = new MutationObserver(scheduleThemeCheck);
  const options = { attributes: true, attributeFilter: ["class", "data-theme", "style"] };
  themeObserver.observe(document.documentElement, options);
  if (document.body) themeObserver.observe(document.body, options);
  if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", scheduleThemeCheck);
}
var resizeObserver = null;
var resizeTimers = /* @__PURE__ */ new Map();
function resized(container) {
  resizeTimers.delete(container);
  const state = drawn.get(container);
  if (!container.isConnected || !state) {
    resizeObserver?.unobserve(container);
    return;
  }
  const view = container.querySelector(".fw-embed__chart-view");
  if (Number.isFinite(state.width) && view && Math.abs(view.clientWidth - state.width) >= 1) drawChart(container);
}
function watchSize(container) {
  if (typeof ResizeObserver !== "function") return;
  resizeObserver ?? (resizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      clearTimeout(resizeTimers.get(target));
      resizeTimers.set(target, setTimeout(() => resized(target), 250));
    }
  }));
  resizeObserver.observe(container);
}
function disposeChart(container) {
  const state = drawn.get(container);
  drawn.delete(container);
  waiting.get(container)?.unobserve(container);
  waiting.delete(container);
  resizeObserver?.unobserve(container);
  clearTimeout(resizeTimers.get(container));
  resizeTimers.delete(container);
  state?.result?.finalize?.();
  removeTooltip(container);
  container.querySelector(".fw-embed__chart-view")?.remove();
  container.querySelector(".fw-embed__fallback")?.classList.remove("fw-embed__sr-only");
  delete container.dataset.fwEmbedChartState;
}
function teardown(root) {
  if (root.matches?.("[data-fw-embed-chart-state]")) disposeChart(root);
  for (const chart of root.querySelectorAll("[data-fw-embed-chart-state]")) disposeChart(chart);
}
var removalObserver;
function watchRemovals() {
  if (removalObserver || typeof MutationObserver !== "function") return;
  removalObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.removedNodes) {
        if (node.nodeType === 1 && !node.isConnected) teardown(node);
      }
    }
  });
  removalObserver.observe(document, { childList: true, subtree: true });
}
async function drawChart(container) {
  const previous = drawn.get(container);
  const pending = { result: previous?.result };
  drawn.set(container, pending);
  if (!previous) container.dataset.fwEmbedChartState = "loading";
  try {
    const script = container.querySelector('script[type="application/json"]');
    const spec = chartSpec(JSON.parse(script?.textContent ?? "null"));
    if (spec === null) throw new EmbedError("blocked", "The chart has no usable inline specification.");
    const vegaEmbed = await loadVegaEmbed();
    if (drawn.get(container) !== pending) return;
    const theme = chartTheme(container);
    const old = container.querySelector(".fw-embed__chart-view");
    const view = document.createElement("div");
    view.className = "fw-embed__chart-view";
    if (old) view.style.minHeight = `${old.offsetHeight}px`;
    pending.result?.finalize?.();
    pending.result = null;
    if (tooltips.has(container)) tooltips.get(container).hidden = true;
    old?.remove();
    container.prepend(view);
    const width = view.clientWidth;
    const result = await fitChart(vegaEmbed, view, themedSpec(spec, theme), chartOptions(container, theme), width);
    view.style.minHeight = "";
    if (drawn.get(container) !== pending) {
      result?.finalize?.();
      return;
    }
    drawn.set(container, { key: themeKey(theme), result, width: result?.fitted ? width : null });
    if (result?.fitted) watchSize(container);
    container.querySelector(".fw-embed__fallback")?.classList.add("fw-embed__sr-only");
    container.dataset.fwEmbedChartState = "ready";
    watchThemes();
  } catch (error) {
    if (drawn.get(container) !== pending) return;
    disposeChart(container);
    container.dataset.fwEmbedChartState = "error";
  }
}
function enhanceCharts(root = document, options = {}) {
  const charts = [...root.querySelectorAll("[data-fw-embed-chart]:not([data-fw-embed-chart-state])")];
  if (charts.length === 0) return 0;
  watchRemovals();
  const lazy = options.lazy !== false && typeof IntersectionObserver === "function";
  if (!lazy) {
    charts.forEach(drawChart);
    return charts.length;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || waiting.get(entry.target) !== observer) continue;
      waiting.delete(entry.target);
      observer.unobserve(entry.target);
      drawChart(entry.target);
    }
  }, { rootMargin: "200px" });
  for (const chart of charts) {
    chart.dataset.fwEmbedChartState = "waiting";
    waiting.set(chart, observer);
    observer.observe(chart);
  }
  return charts.length;
}
var Base = typeof HTMLElement === "undefined" ? class {
} : HTMLElement;
var FrameworkArtifactElement = class extends Base {
  static get observedAttributes() {
    return ["src"];
  }
  connectedCallback() {
    this._connected = true;
    if (this.getAttribute("data-fw-embed-state") === "ready" && this._source === this.getAttribute("src")) {
      enhanceCharts(this);
      enhanceImages(this);
      enhanceThemes(this);
      return;
    }
    if (document.readyState === "loading" && !this.storedDocument()) {
      if (!this._waiting) {
        this._waiting = true;
        document.addEventListener("DOMContentLoaded", () => {
          this._waiting = false;
          if (this.isConnected && this.getAttribute("data-fw-embed-state") !== "ready") this.load();
        }, { once: true });
      }
      return;
    }
    this.load();
  }
  disconnectedCallback() {
    this._connected = false;
    queueMicrotask(() => {
      if (this.isConnected) return;
      this._request?.abort();
      this._request = null;
      teardown(this);
    });
  }
  // An upgrade reports existing attributes before connectedCallback, which loads them; later changes load here.
  attributeChangedCallback(name, previous, next) {
    if (previous === next) return;
    if (this._connected && this.isConnected && !this._waiting) this.load();
    else this.resetSource();
  }
  resetSource() {
    this._request?.abort();
    this._request = null;
    if (this._fallback) {
      teardown(this);
      this.replaceChildren(...this._fallback);
      this._fallback = null;
    }
    this.removeAttribute("data-fw-embed-state");
  }
  // A stored document in a direct <script type="application/json"> child, if any.
  storedDocument() {
    const script = [...this.children].find((child) => child.tagName === "SCRIPT" && child.getAttribute("type") === "application/json");
    if (!script) return null;
    try {
      const doc = JSON.parse(script.textContent);
      return isDocument(doc) ? doc : null;
    } catch {
      return null;
    }
  }
  async load() {
    this.resetSource();
    const stored = this.storedDocument();
    if (stored) {
      this.show(stored);
      return;
    }
    const src = this.getAttribute("src");
    if (src === null) return;
    this.setAttribute("data-fw-embed-state", "loading");
    const request = new AbortController();
    this._request = request;
    try {
      const doc = await fetchEmbed(src, { signal: request.signal });
      if (this._request !== request) return;
      if (doc === null) {
        this.setAttribute("data-fw-embed-state", "gone");
        return;
      }
      this.show(doc);
    } catch (error) {
      if (this._request !== request) return;
      this.setAttribute("data-fw-embed-state", "error");
      this.dispatchEvent(new CustomEvent("framework-embed:error", { detail: { error } }));
    } finally {
      if (this._request === request) this._request = null;
    }
  }
  show(doc) {
    this._source = this.getAttribute("src");
    this._fallback = [...this.childNodes].filter((node) => !node.matches?.('script[type="application/json"]'));
    mount(this, doc);
    this.setAttribute("data-fw-embed-state", "ready");
    this.dispatchEvent(new CustomEvent("framework-embed:load", { detail: { doc } }));
  }
};
function defineElement(name = "framework-artifact") {
  if (typeof customElements === "undefined" || customElements.get(name)) return false;
  customElements.define(name, class extends FrameworkArtifactElement {
  });
  return true;
}
var printing = false;
function expandDetailsForPrint() {
  if (printing || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  printing = true;
  let opened = [];
  window.addEventListener("beforeprint", () => {
    opened = [...document.querySelectorAll("details.fw-embed__details:not([open]), details.fw-embed__fold:not([open])")];
    for (const details2 of opened) details2.open = true;
  });
  window.addEventListener("afterprint", () => {
    for (const details2 of opened) details2.open = false;
    opened = [];
  });
}
export {
  DATA_PLACES,
  DEFAULT_HOSTS,
  DEFAULT_VEGA_SCRIPTS,
  EmbedError,
  FEATURE_LIMIT,
  FIT,
  FrameworkArtifactElement,
  RESULT_PLACES,
  ROW_LIMIT,
  allowedOrigin,
  blockingLoader,
  chartOptions,
  chartSpec,
  chartTheme,
  configure,
  darkGrey,
  darkLiteralColors,
  defineElement,
  embedRequestUrl,
  enhanceCharts,
  enhanceCopy,
  enhanceImages,
  enhanceOutput,
  enhanceScales,
  enhanceThemes,
  enhanceTips,
  enhanceTrees,
  escapeHtml,
  expandDetailsForPrint,
  facetLayout,
  fetchEmbed,
  fitChart,
  fitPlan,
  fittedSpec,
  formatFixed,
  formatNumber,
  formatPValue,
  formatPercent,
  formatScientific,
  formatValue,
  greyLevel,
  heightFor,
  isAllowedUrl,
  loadVegaEmbed,
  matchArtifactUrl,
  mount,
  pageBackground,
  parseColor,
  prefersDark,
  referencesUrl,
  render,
  responsiveSpec,
  safeUrl,
  scriptJson,
  textTooltip,
  themedSpec
};
