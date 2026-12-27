"use strict";
const $ = (id) => document.getElementById(id),
  floor = Math.floor;
const keys = {
  M: ["MAIN", 440, 380, 550],
  S: ["SUB", 420, 380, 500],
  D: ["DIV", 2780, 2400, 4500],
  A: ["AP係数", 237, 160, 310],
  T: ["意思係数", 140, 100, 200],
  C: ["クリ係数", 200, 150, 250],
  H: ["DH係数", 550, 450, 650],
  V: ["SS係数", 130, 100, 160],
  N: ["不屈係数", 112, 80, 160],
};
const fields = {
  damage: {
    pot: ["威力", 490],
    wd: ["武器性能", 152],
    ap: ["メイン", 5646],
    det: ["意思力", 2350],
    crit: ["クリ", 3399],
    dh: ["DH", 1872],
    job: ["JOB", 115],
    trait: ["特性 %", 130],
    ten: ["不屈 (0=無効)", 0],
  },
  speed: {
    ss: ["スキル/スペル速度", 420],
    base: ["基本秒数", 2.5],
    gcd: ["表示秒数", 2.5],
  },
  rate: {
    crit: ["クリ", 3399],
    dh: ["DH", 1872],
    total: ["総ヒット数", 1000],
    cr: ["クリ回数", 264],
    dr: ["DH回数", 287],
  },
};
const labels = ["通常", "クリ", "DH", "クリダイ"],
  storeKey = "weld.damage.v1";
let rows = [],
  edit = -1;
function num(v, min = 0, max = 99999) {
  if (!Number.isInteger(v) || v < min || v > max)
    throw Error(min + "〜" + max + "の整数を入力してください。");
  return v;
}
function read(id, min = 0, max = 99999) {
  return num($(id).valueAsNumber, min, max);
}
function calc(r, p) {
  const { M, S, D, A, T, C, H, V, N } = p;
  if (r.mode === "speed")
    return {
      gcd: floor(
        (Math.round(r.base * 100) * (1000 - floor((V * (r.ss - S)) / D))) /
          1000,
      ),
    };
  const c = floor((C * (r.crit - S)) / D),
    cr = Math.max(0, Math.min(1, (50 + c) / 1000)),
    dr = Math.max(0, Math.min(1, floor((H * (r.dh - S)) / D) / 1000));
  if (r.mode === "rate") return { cr, dr };
  const a = 100 + Math.trunc((A * (r.ap - M)) / M),
    w = r.wd + floor((M * r.job) / 1000),
    t = 1000 + floor((T * (r.det - M)) / D),
    n = r.ten ? 1000 + floor((N * (r.ten - S)) / D) : 1000;
  let b =
    p.order === "cast"
      ? floor(
          (floor((floor((a * t) / 1000) * floor((r.pot * w) / 100)) / 100) *
            n) /
            1000,
        )
      : floor(
          (floor((floor((floor((r.pot * a) / 100) * t) / 1000) * n) / 1000) *
            w) /
            100,
        );
  b = floor((b * r.trait) / 100) + (r.pot < 100 ? 1 : 0);
  const k = floor((b * (1400 + c)) / 1000),
    mid = [b, k, floor(b * 1.25), floor(k * 1.25)];
  return {
    mid,
    cr,
    dr,
    avg: Math.round(
      (b * (1 - cr) + k * cr) * (1 - dr) +
        (mid[2] * (1 - cr) + mid[3] * cr) * dr,
    ),
    lo: mid.map((x) => floor((x * 95) / 100)),
    hi: mid.map((x) => floor((x * 105) / 100)),
  };
}
function fits(r, p, tol) {
  if (r.mode === "speed" && r.ss < p.S) return false;
  if (r.mode !== "speed" && (r.crit < p.S || r.dh < p.S)) return false;
  if (
    r.mode === "damage" &&
    (r.det < p.M || r.ap < p.M || (r.ten && r.ten < p.S))
  )
    return false;
  const x = calc(r, p);
  if (r.mode === "speed") return x.gcd === Math.round(r.gcd * 100);
  if (r.mode === "rate")
    return ["cr", "dr"].every(
      (k) =>
        (r[k] - r.total * x[k]) ** 2 <= 3.84146 * r.total * x[k] * (1 - x[k]),
    );
  return r.hits.every(
    (h, j) => !h || (h.min >= x.lo[j] - tol && h.max <= x.hi[j] + tol),
  );
}
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const table = (hs, rs) =>
  "<table><thead><tr>" +
  hs.map((h) => "<th>" + h + "</th>").join("") +
  "</tr></thead><tbody>" +
  rs
    .map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table>";
const input = (id, label, value, step = 1) =>
  "<label>" +
  label +
  '<input type="number" step="' +
  step +
  '" id="' +
  id +
  '" value="' +
  value +
  '"></label>';
$("params").innerHTML = Object.entries(keys)
  .map(([k, [l, v]]) => input(k, l, v))
  .join("");
const options = Object.entries(keys)
  .map(([k, v]) => '<option value="' + k + '">' + v[0] + "</option>")
  .join("");
$("ranges").innerHTML =
  [0, 1]
    .map(
      (i) =>
        '<div class="row"><label>探索対象 ' +
        (i + 1) +
        '<select id="key' +
        i +
        '">' +
        (i ? '<option value="">なし</option>' : "") +
        options +
        "</select></label>" +
        input("low" + i, "下限", 0) +
        input("high" + i, "上限", 0) +
        "</div>",
    )
    .join("") + input("tol", "ダメージ許容差（±）", 0);
function range(i, k) {
  $("key" + i).value = k;
  for (const [id, j] of [
    ["low", 2],
    ["high", 3],
  ]) {
    const el = $(id + i);
    el.disabled = !k;
    el.value = k ? keys[k][j] : "";
  }
}
range(0, "D");
range(1, "");
for (let i of [0, 1])
  $("key" + i).onchange = () => range(i, $("key" + i).value);
function params() {
  const p = { order: $("order").value };
  for (let k in keys)
    p[k] = read(
      k,
      k === "D" ? 500 : k === "M" ? 100 : 1,
      k === "D" ? 20000 : 2000,
    );
  return p;
}
function form(r) {
  const m = $("mode").value;
  $("stats").innerHTML = Object.entries(fields[m])
    .map(([k, [label, d]]) =>
      input(k, label, r?.[k] ?? d, ["base", "gcd"].includes(k) ? 0.01 : 1),
    )
    .join("");
  $("hits").innerHTML =
    m === "damage"
      ? '<p>ダメージを空白・改行・カンマで区切って貼り付けます。桁区切りなし。1種類だけでも可。</p><div class="grid" style="grid-template-columns:1fr 1fr">' +
        labels
          .map(
            (l, j) =>
              "<label>" +
              l +
              '<textarea id="h' +
              j +
              '" rows="2" placeholder="例  40123 40900">' +
              (r?.hits[j]?.raw || "") +
              "</textarea></label>",
          )
          .join("") +
        "</div>"
      : "";
  $("note").value = r?.note || "";
  $("add").textContent = edit < 0 ? "記録に追加" : "変更を保存";
  $("cancel").hidden = edit < 0;
  $("error").textContent = "";
  preview();
}
function hits(raw) {
  if (typeof raw !== "string" || raw.length > 200000)
    throw Error("入力が長すぎます。");
  if (!raw.trim()) return null;
  const v = raw
    .normalize("NFKC")
    .trim()
    .split(/[\s,、;]+/);
  let min = Infinity,
    max = 0;
  for (const s of v) {
    if (!/^\d+$/.test(s))
      throw Error("ダメージは整数だけを貼り付けてください。");
    const n = num(+s, 1, 999999999);
    min = Math.min(min, n);
    max = Math.max(max, n);
  }
  return { min, max, count: v.length, raw };
}
function check(r, strict = true) {
  if (
    !Object.hasOwn(fields, r.mode) ||
    typeof r.note !== "string" ||
    r.note.length > 60
  )
    throw Error("記録形式を確認してください。");
  const o = { mode: r.mode, note: r.note };
  for (const k in fields[r.mode]) {
    if (["base", "gcd"].includes(k)) {
      num(+(r[k] * 100).toFixed(8), 1, 6000);
      o[k] = r[k];
    } else
      o[k] = num(
        r[k],
        ["ten", "wd", "cr", "dr", "dh", "crit"].includes(k) ? 0 : 1,
        {
          pot: 10000,
          wd: 1000,
          trait: 500,
          job: 300,
          total: 1000000,
          cr: 1000000,
          dr: 1000000,
        }[k] || 30000,
      );
  }
  if (o.mode === "rate" && Math.max(o.cr, o.dr) > o.total)
    throw Error("発動回数が総数を超えています。");
  if (o.mode === "damage") {
    o.hits = labels.map((_, i) => hits(r.hits[i]?.raw ?? ""));
    if (strict && !o.hits.some(Boolean))
      throw Error("実測ダメージを入力してください。");
  }
  return o;
}
function current(strict) {
  const mode = $("mode").value,
    r = { mode, note: $("note").value };
  for (const k in fields[mode]) r[k] = $(k).valueAsNumber;
  if (mode === "damage")
    r.hits = labels.map((_, i) => ({ raw: $("h" + i).value }));
  return check(r, strict);
}
const pct = (v) => (v * 100).toFixed(1) + "%";
function preview() {
  try {
    const r = current(false),
      p = params();
    $("preview").innerHTML = (p.order === "both" ? ["cast", "phys"] : [p.order])
      .map((order) => {
        const x = calc(r, { ...p, order });
        if (r.mode === "speed")
          return (
            "<p>基準値での予測 <strong>" +
            (x.gcd / 100).toFixed(2) +
            " 秒</strong></p>"
          );
        const rates = "クリ率 " + pct(x.cr) + "　DH率 " + pct(x.dr);
        if (r.mode === "rate") return "<p>" + rates + "</p>";
        return (
          "<h3>" +
          (order === "cast" ? "魔法系" : "物理系") +
          "の理論値　期待値 <strong>" +
          x.avg +
          "</strong></h3><small>" +
          rates +
          "</small>" +
          table(
            ["判定", "下限", "中央", "上限", "実測数"],
            labels.map((l, j) => [
              l,
              x.lo[j],
              x.mid[j],
              x.hi[j],
              r.hits[j]?.count || 0,
            ]),
          )
        );
      })
      .filter((v, i, a) => a.indexOf(v) === i)
      .join("");
  } catch (e) {
    $("preview").textContent = e.message;
  }
}
function render() {
  $("count").textContent = "検証記録　" + rows.length + " 件";
  $("records").innerHTML = rows.length
    ? table(
        ["条件", "実測", "操作"],
        rows.map((r, i) => [
          "#" +
            (i + 1) +
            " " +
            esc(r.note) +
            "<br>" +
            (r.mode === "speed"
              ? "SS " + r.ss + " / " + r.base + "秒"
              : r.mode === "damage"
                ? "威力 " + r.pot + " / メイン " + r.ap
                : "クリ " + r.crit + " / DH " + r.dh),
          r.mode === "speed"
            ? r.gcd.toFixed(2) + "秒"
            : r.mode === "rate"
              ? r.cr + "・" + r.dr + " / " + r.total
              : r.hits
                  .map((h, j) =>
                    h
                      ? labels[j] +
                        " " +
                        h.min +
                        "〜" +
                        h.max +
                        " (" +
                        h.count +
                        ")"
                      : "",
                  )
                  .filter(Boolean)
                  .join("<br>"),
          '<button data-edit="' +
            i +
            '">編集</button> <button data-del="' +
            i +
            '">削除</button>',
        ]),
      )
    : "<p>まだ記録がありません。</p>";
  $("results").textContent =
    "記録と探索条件を確認して「候補を絞り込む」を押してください。";
  $("flags").textContent = "";
  preview();
}
function suggest(list) {
  if (list.length < 2) return "";
  const sample =
    list.length <= 200
      ? list
      : Array.from(
          { length: 200 },
          (_, i) => list[Math.round((i * (list.length - 1)) / 199)],
        );
  let best = null,
    score = 0;
  for (const mode of ["speed", "damage", "rate"]) {
    const r = rows.findLast((o) => o.mode === mode);
    if (!r) continue;
    const idx = rows.indexOf(r) + 1;
    for (const k of mode === "speed"
      ? ["ss"]
      : mode === "rate"
        ? ["crit", "dh"]
        : ["ap", "det", "crit", "wd", "ten"]) {
      if (!r[k]) continue;
      for (
        let i = 1;
        i <= (k === "wd" ? 15 : mode === "speed" ? 500 : 100);
        i++
      ) {
        const v = r[k] + i * (mode === "damage" && k !== "wd" ? 5 : 1);
        const values = sample.map((p) => {
          const x = calc({ ...r, [k]: v }, p);
          return x.mid
            ? x.mid[k === "crit" ? 1 : 0]
            : (x.gcd ?? Math.round(x[k === "crit" ? "cr" : "dr"] * 1000));
        });
        const lo = Math.min(...values),
          hi = Math.max(...values);
        if (lo <= 0 || hi === lo) continue;
        const counts = new Map();
        for (const a of values) counts.set(a, 1 + (counts.get(a) || 0));
        const spread =
          1 -
          [...counts.values()].reduce(
            (s, n) => s + (n / values.length) ** 2,
            0,
          );
        const s = mode === "speed" ? 2 + spread : (spread * (hi - lo)) / lo;
        if (s > score) {
          score = s;
          const fmt = (x) =>
            mode === "speed"
              ? (x / 100).toFixed(2) + "秒"
              : mode === "rate"
                ? pct(x / 1000)
                : x;
          best =
            "#" +
            idx +
            " の " +
            fields[mode][k][0] +
            " を " +
            r[k] +
            " → <b>" +
            v +
            "</b> に変更。他の条件は固定。<br>予測" +
            (mode === "speed"
              ? "GCD"
              : mode === "rate"
                ? "発動率"
                : k === "crit"
                  ? "クリ中央値"
                  : "通常中央値") +
            "　" +
            fmt(lo) +
            "〜" +
            fmt(hi);
        }
      }
    }
  }
  return (
    "<h3>次の検証案</h3><p>" +
    (best ||
      "試した範囲では予測が分かれません。別の種類の記録を追加するか、探索対象を減らしてください。") +
    "</p>" +
    (list.length > 200
      ? "<small>候補から200件を抽出して比較しました。</small>"
      : "")
  );
}
function run() {
  const out = $("results");
  $("flags").textContent = "";
  try {
    if (!rows.length) throw Error("先に実測を1件以上追加してください。");
    const p = params(),
      tol = read("tol", 0, 99999),
      a = $("key0").value,
      b = $("key1").value;
    if (a === b) throw Error("別の係数を選択してください。");
    const orders =
      p.order === "both" && rows.some((r) => r.mode === "damage")
        ? ["cast", "phys"]
        : [p.order];
    const bounds = (k, i) => {
      if (!k) return [0, 0];
      const f = (j) =>
        read(
          j + i,
          k === "D" ? 500 : k === "M" ? 100 : 1,
          k === "D" ? 20000 : 2000,
        );
      return [f("low"), f("high")];
    };
    const [l, h] = bounds(a, 0),
      [m, n] = bounds(b, 1),
      total = (h - l + 1) * (n - m + 1) * orders.length;
    if (l > h || m > n || total > 100000 || total * rows.length > 4000000)
      throw Error(
        "上下限を確認し、探索範囲を狭めてください（最大400万件の照合）。",
      );
    const list = [],
      fails = rows.map(() => 0);
    for (const order of orders)
      for (let i = l; i <= h; i++)
        for (let j = m; j <= n; j++) {
          const q = { ...p, order, [a]: i };
          if (b) q[b] = j;
          let ok = true;
          for (let t = 0; t < rows.length; t++)
            if (!fits(rows[t], q, tol)) {
              fails[t]++;
              ok = false;
              break;
            }
          if (ok) list.push(q);
        }
    const summary = [a, b].filter(Boolean).map((k) => {
      const vs = [...new Set(list.map((o) => o[k]))].sort((x, y) => x - y);
      return (
        keys[k][0] +
        "　" +
        (vs.length < 10
          ? vs.join("、")
          : vs[0] + "〜" + vs.at(-1) + "（" + vs.length + "種類）")
      );
    });
    out.innerHTML =
      '<div class="hero"><div class="big">' +
      list.length.toLocaleString() +
      " 候補</div>" +
      (list.length ? summary.join("<br>") : "一致なし") +
      "<br><small>" +
      total.toLocaleString() +
      " 通りを照合</small></div>";
    $("flags").textContent =
      "記録順に除外した候補数　" +
      fails.map((f, i) => "#" + (i + 1) + " " + f + "件").join(" / ");
    if (!list.length) {
      out.insertAdjacentHTML(
        "beforeend",
        "<p>候補がなくなった行を確認し、探索範囲、ロール、特性、ヒット分類、バフの有無を見直してください。</p>",
      );
      return;
    }
    if (list.length === total && total > 1)
      out.insertAdjacentHTML(
        "beforeend",
        '<p class="err">絞り込みなし。選んだ係数がこの実測に影響するか確認してください。</p>',
      );
    if (list.length === 1)
      out.insertAdjacentHTML(
        "beforeend",
        "<p>この探索範囲と仮定での唯一の候補です。別条件でも確かめてください。</p>",
      );
    const dmg = rows.findLast((r) => r.mode === "damage"),
      cols = [a, b].filter(Boolean);
    const names = cols
      .map((k) => keys[k][0])
      .concat(dmg ? ["式", "通常中央", "期待値"] : []);
    const record = (q) =>
      cols
        .map((k) => q[k])
        .concat(
          dmg
            ? [
                q.order === "cast" ? "魔法" : "物理",
                calc(dmg, q).mid[0],
                calc(dmg, q).avg,
              ]
            : [],
        );
    out.insertAdjacentHTML(
      "beforeend",
      suggest(list) +
        "<h3>候補一覧" +
        (dmg ? "　記録 #" + (rows.indexOf(dmg) + 1) + " で比較" : "") +
        '</h3><div class="scroll">' +
        table(
          [...names, ""],
          list
            .slice(0, 60)
            .map((q, i) => [
              ...record(q),
              '<button data-use="' + i + '">採用</button>',
            ]),
        ) +
        '</div><p>先頭60件まで表示。採用すると計算の前提に反映します。</p><button id="csv">全候補をCSV保存</button>',
    );
    $("csv").onclick = () =>
      download(
        "candidates.csv",
        "\ufeff" +
          [names.join(","), ...list.map((q) => record(q).join(","))].join(
            "\r\n",
          ),
        "text/csv",
      );
    out.querySelectorAll("[data-use]").forEach(
      (el) =>
        (el.onclick = () => {
          const q = list[+el.dataset.use];
          cols.forEach((k) => ($(k).value = q[k]));
          $("order").value = q.order;
          update();
          $("params").scrollIntoView();
        }),
    );
  } catch (e) {
    out.textContent = e.message;
  }
}
const ids = [
  "title",
  "order",
  ...Object.keys(keys),
  "key0",
  "low0",
  "high0",
  "key1",
  "low1",
  "high1",
  "tol",
];
function pack() {
  return JSON.stringify({
    version: 1,
    settings: Object.fromEntries(ids.map((k) => [k, $(k).value])),
    rows,
  });
}
function save() {
  try {
    localStorage.setItem(storeKey, pack());
    $("msg").style.color = "#12695f";
    $("msg").textContent = "自動保存済み";
  } catch {
    $("msg").style.color = "#a03920";
    $("msg").textContent = "自動保存不可。JSONで保存してください。";
  }
}
function update() {
  render();
  save();
}
function load(s) {
  const d = JSON.parse(s),
    v = d.settings;
  if (
    d.version !== 1 ||
    !Array.isArray(d.rows) ||
    d.rows.length > 500 ||
    !ids.every((k) => typeof v[k] === "string" && v[k].length <= 60) ||
    !Object.keys(keys).includes(v.key0) ||
    !["", ...Object.keys(keys)].includes(v.key1) ||
    !["phys", "cast", "both"].includes(v.order)
  )
    throw Error();
  const next = d.rows.map((r) => check(r));
  if (next.length) $("mode").value = next.at(-1).mode;
  range(1, v.key1);
  ids.forEach((k) => ($(k).value = v[k]));
  rows = next;
  edit = -1;
  form();
  render();
}
function download(name, s, type = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([s], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function reset() {
  for (const k in keys) $(k).value = keys[k][1];
  $("order").value = "cast";
  $("tol").value = 0;
  range(0, "D");
  range(1, "");
}
$("reset").onclick = () => {
  reset();
  update();
};
$("run").onclick = run;
$("save").onclick = () => download("ff14-damage.json", pack());
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    if (f.size > 32000000) throw Error();
    const s = await f.text();
    if (
      !rows.length ||
      confirm("現在の記録と設定をファイルの内容に置き換えますか？")
    ) {
      load(s);
      save();
    }
  } catch {
    $("msg").textContent = "読込失敗。検証用JSONを確認してください。";
  }
};
$("mode").onchange = () => {
  edit = -1;
  form();
};
$("cancel").onclick = () => {
  edit = -1;
  form();
};
$("add").onclick = () => {
  try {
    const r = current(true);
    if (
      rows.length &&
      rows.every((x) => x.note.startsWith("模擬 ")) &&
      edit < 0 &&
      !confirm(
        "模擬データが残っています。混ぜて検証しますか？ 実測だけで試す場合はキャンセルして「記録を空にする」を押してください。",
      )
    )
      return;
    if (edit < 0 && rows.length >= 500) throw Error("最大500件です。");
    if (edit < 0) rows.push(r);
    else rows[edit] = r;
    edit = -1;
    form(r);
    $("note").value = "";
    if (r.mode === "damage") labels.forEach((_, i) => ($("h" + i).value = ""));
    update();
    run();
  } catch (e) {
    $("error").textContent = e.message;
  }
};
$("records").onclick = (e) => {
  const t = e.target.dataset;
  if (t.edit !== undefined) {
    edit = +t.edit;
    const r = rows[edit];
    $("mode").value = r.mode;
    form(r);
    $("mode").scrollIntoView({ block: "center" });
  }
  if (t.del !== undefined && confirm("この記録を削除しますか？")) {
    rows.splice(+t.del, 1);
    edit = -1;
    form();
    update();
  }
};
$("clear").onclick = () => {
  if (confirm("記録をすべて削除しますか？ 設定は残ります。")) {
    rows = [];
    edit = -1;
    form();
    update();
  }
};
$("sample").onclick = () => {
  if (rows.length && !confirm("現在の記録と設定を模擬データに置き換えますか？"))
    return;
  reset();
  $("title").value = "Lv100 模擬データ（実測ではありません）";
  range(0, "A");
  $("mode").value = "damage";
  edit = -1;
  rows = [5646, 5746, 5846].map((ap, i) => {
    const r = {
      mode: "damage",
      note: "模擬 " + (i + 1),
      ...Object.fromEntries(
        Object.entries(fields.damage).map(([k, v]) => [k, v[1]]),
      ),
      ap,
    };
    const x = calc(r, params());
    r.hits = [{ raw: [x.lo[0] + 28, x.mid[0], x.hi[0] - 34].join(" ") }];
    return check(r);
  });
  form();
  update();
  run();
};
document.addEventListener("input", (e) => {
  if (ids.includes(e.target.id)) {
    if (e.target.id.startsWith("key"))
      range(e.target.id.slice(-1), e.target.value);
    update();
  } else if (e.target.closest("#stats,#hits")) preview();
});
form();
render();
try {
  const s = localStorage.getItem(storeKey);
  if (s) {
    load(s);
    if (rows.length) {
      $("guide").open = false;
      run();
    }
  }
} catch {
  $("msg").textContent = "自動保存データを読み込めませんでした。";
}
