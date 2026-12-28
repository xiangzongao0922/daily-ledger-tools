(function () {
  "use strict";

  var IDS = ["income", "housing", "food", "commute", "fun"];
  var CATS = [
    { id: "housing", name: "住房开销", color: "#C84B31" },
    { id: "food", name: "餐饮日常", color: "#D4A054" },
    { id: "commute", name: "通勤与出行", color: "#6E8B74" },
    { id: "fun", name: "购物娱乐与其他", color: "#C4B49A" }
  ];
  var PRESETS = {
    rent: { income: 96000, housing: 21600, food: 18000, commute: 4800, fun: 12000, best: "租下离公司近一点的房子" },
    steady: { income: 144000, housing: 36000, food: 24000, commute: 7200, fun: 21600, best: "给家里添了一台新冰箱" },
    taste: { income: 120000, housing: 30000, food: 28800, commute: 8400, fun: 42000, best: "和朋友去了一趟海边" }
  };
  var MAX = 99990000;
  var mode = "year";
  var activePreset = "";
  var lastResult = null;

  function $(id) { return document.getElementById(id); }

  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function formatMoney(n) {
    var neg = n < 0;
    var v = Math.abs(round2(n));
    var parts = v.toFixed(2).split(".");
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var dec = parts[1] === "00" ? "" : parts[1].replace(/0$/, "");
    return (neg ? "-" : "") + intPart + (dec ? "." + dec : "");
  }

  function formatInput(n) {
    var v = round2(n);
    if (Math.abs(v - Math.round(v)) < 0.001) return String(Math.round(v));
    return String(v);
  }

  function parseAmount(raw) {
    var s = String(raw == null ? "" : raw).replace(/^\s+|\s+$/g, "");
    if (s === "") return { empty: true, ok: true, value: 0 };
    if (!/^\d+(\.\d{0,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) {
      return { empty: false, ok: false, value: 0 };
    }
    var n = Number(s);
    if (!isFinite(n) || n < 0 || n > MAX) return { empty: false, ok: false, value: 0 };
    return { empty: false, ok: true, value: n };
  }

  function setErr(id, show) {
    var el = $(id + "Err");
    if (!el) return;
    if (show) el.className = "err show";
    else el.className = "err";
  }

  function annualFactor() {
    return mode === "month" ? 12 : 1;
  }

  function readAll() {
    var data = {};
    var any = false;
    var bad = false;
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i];
      var parsed = parseAmount($(id).value);
      setErr(id, !parsed.ok);
      if (!parsed.ok) bad = true;
      if (!parsed.empty) any = true;
      data[id] = parsed.ok ? round2(parsed.value * annualFactor()) : 0;
    }
    data.best = String($("best").value || "").replace(/^\s+|\s+$/g, "").slice(0, 24);
    data.any = any;
    data.bad = bad;
    return data;
  }

  function pct(part, total) {
    if (!(total > 0)) return 0;
    return part / total * 100;
  }

  function personaOf(rate, income, expense) {
    if (income <= 0 && expense > 0) {
      return {
        name: "收支待补全",
        desc: "收入还是 0，储蓄率暂时算不出来。补上全年税后收入后，人设会按储蓄率更新。"
      };
    }
    if (rate >= 30) {
      return {
        name: "稳健攒钱大师",
        desc: "这一年留下的比例比较高。账面上，收入里有三成及以上没有花出去，节奏偏稳。"
      };
    }
    if (rate >= 10) {
      return {
        name: "现金流平衡派",
        desc: "收入和开销大体平衡，同时还留下了一部分。属于边过日子、边留余地的一年。"
      };
    }
    if (rate >= 0) {
      return {
        name: "人间烟火体验派",
        desc: "这一年大部分收入用在了生活开销上，留下的比例不高。账单更像一份生活记录。"
      };
    }
    return {
      name: "月光预警员",
      desc: "这一年支出高于收入，出现了透支差额。先把结构看清楚，明年可以从弹性开销里慢慢调整。"
    };
  }

  function compute() {
    var data = readAll();
    if (data.bad || !data.any) {
      lastResult = null;
      renderEmpty(data.bad);
      return null;
    }
    var expense = round2(data.housing + data.food + data.commute + data.fun);
    var net = round2(data.income - expense);
    var rate = data.income > 0 ? net / data.income * 100 : null;
    var daily = expense / 365;
    var shares = [];
    var top = 0;
    for (var i = 0; i < CATS.length; i++) {
      var amount = data[CATS[i].id];
      if (amount > top) top = amount;
      shares.push({
        id: CATS[i].id,
        name: CATS[i].name,
        color: CATS[i].color,
        amount: amount,
        share: pct(amount, expense)
      });
    }
    var tops = [];
    if (expense > 0) {
      for (var j = 0; j < shares.length; j++) {
        if (Math.abs(shares[j].amount - top) < 0.001 && top > 0) tops.push(shares[j].name);
      }
    }
    var persona = personaOf(rate == null ? 0 : rate, data.income, expense);
    var flex = data.fun;
    var extra = round2(flex * 0.1);
    var result = {
      income: data.income,
      expense: expense,
      net: net,
      rate: rate,
      daily: daily,
      shares: shares,
      tops: tops,
      persona: persona,
      best: data.best,
      flex: flex,
      extra: extra
    };
    lastResult = result;
    render(result);
    return result;
  }

  function renderEmpty(bad) {
    $("rateText").textContent = "—";
    $("personaHero").textContent = bad ? "有金额格式不对，改好后再计算" : "填好收入和开销，马上出年度账单";
    $("expenseText").textContent = "—";
    $("netLabel").textContent = "全年净攒下";
    $("netText").textContent = "—";
    $("netText").className = "v";
    $("dailyText").textContent = "—";
    $("topText").textContent = "—";
    $("bar").innerHTML = "";
    $("legend").innerHTML = "";
    $("topNote").textContent = "填好四项开销后，这里会标出各自占比。";
    $("personaTag").textContent = "待揭晓";
    $("personaDesc").textContent = "储蓄率和支出结构出来后，会给出一个客观的年度标签，方便你回看这一年怎么过的。";
    $("nextTip").textContent = "明年省钱小账：填好开销后，会估算「购物娱乐与其他」若明年减少 10%，大约能多留多少。";
    $("genBtn").disabled = true;
  }

  function render(r) {
    if (r.rate == null) {
      $("rateText").innerHTML = "—";
    } else {
      $("rateText").innerHTML = formatMoney(round2(r.rate)) + "<small>%</small>";
    }
    $("personaHero").textContent = r.persona.name;
    $("expenseText").textContent = formatMoney(r.expense) + " 元";
    if (r.net < 0) {
      $("netLabel").textContent = "透支差额";
      $("netText").textContent = formatMoney(Math.abs(r.net)) + " 元";
      $("netText").className = "v neg";
    } else {
      $("netLabel").textContent = "全年净攒下";
      $("netText").textContent = formatMoney(r.net) + " 元";
      $("netText").className = "v pos";
    }
    $("dailyText").textContent = formatMoney(round2(r.daily)) + " 元/天";
    $("topText").textContent = r.tops.length ? r.tops.join("、") : "暂无";

    var bar = $("bar");
    bar.innerHTML = "";
    var legend = $("legend");
    legend.innerHTML = "";
    for (var i = 0; i < r.shares.length; i++) {
      var s = r.shares[i];
      if (s.share > 0) {
        var seg = document.createElement("div");
        seg.className = "seg";
        seg.style.width = s.share + "%";
        seg.style.background = s.color;
        bar.appendChild(seg);
      }
      var row = document.createElement("div");
      row.className = "leg";
      var sw = document.createElement("span");
      sw.className = "sw";
      sw.style.background = s.color;
      var nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = s.name;
      var pc = document.createElement("span");
      pc.className = "pc";
      pc.textContent = (r.expense > 0 ? round2(s.share).toFixed(1) : "0.0") + "%";
      var amt = document.createElement("span");
      amt.className = "amt";
      amt.textContent = formatMoney(s.amount);
      row.appendChild(sw);
      row.appendChild(nm);
      row.appendChild(pc);
      row.appendChild(amt);
      legend.appendChild(row);
    }
    if (r.expense > 0 && r.tops.length) {
      $("topNote").innerHTML = "最大头支出是 <b>" + escapeHtml(r.tops.join("、")) + "</b>。";
    } else {
      $("topNote").textContent = "四项开销都是 0，暂时没有支出结构。";
    }
    $("personaTag").textContent = r.persona.name;
    $("personaDesc").textContent = r.persona.desc;
    if (r.flex > 0) {
      $("nextTip").innerHTML = "明年省钱小账：若明年「购物娱乐与其他」这类非刚需开销减少 10%，大约可多留 <span class=\"amber\">" + formatMoney(r.extra) + " 元</span>。这是按今年这项开销估算的，仅供参考。";
    } else {
      $("nextTip").textContent = "明年省钱小账：「购物娱乐与其他」目前是 0，这项弹性开销暂时没有可对照的减少空间。";
    }
    $("genBtn").disabled = false;
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function markPreset(name) {
    activePreset = name || "";
    var buttons = $("presets").querySelectorAll(".preset");
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var key = btn.getAttribute("data-preset");
      if (key && key === activePreset) btn.className = "preset on";
      else if (btn.id === "clearBtn") btn.className = "preset clear";
      else btn.className = "preset";
    }
  }

  function fillAnnual(preset) {
    var factor = annualFactor();
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i];
      $(id).value = formatInput(preset[id] / factor);
      setErr(id, false);
    }
    $("best").value = preset.best || "";
  }

  function applyPreset(name) {
    var preset = PRESETS[name];
    if (!preset) return;
    fillAnnual(preset);
    markPreset(name);
    compute();
  }

  function clearAll() {
    for (var i = 0; i < IDS.length; i++) {
      $(IDS[i]).value = "";
      setErr(IDS[i], false);
    }
    $("best").value = "";
    markPreset("");
    compute();
  }

  function switchMode(next) {
    if (next === mode) return;
    var snapshot = [];
    for (var i = 0; i < IDS.length; i++) {
      snapshot.push({ id: IDS[i], parsed: parseAmount($(IDS[i]).value) });
    }
    mode = next;
    var buttons = $("mode").querySelectorAll("button");
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].className = buttons[b].getAttribute("data-mode") === mode ? "on" : "";
    }
    $("incomeLabel").textContent = mode === "month" ? "2026 月均税后收入" : "2026 全年税后收入";
    var labels = document.querySelectorAll(".cat-label");
    var names = ["住房开销", "餐饮日常", "通勤与出行", "购物娱乐与其他"];
    for (var k = 0; k < labels.length; k++) {
      labels[k].textContent = (mode === "month" ? "月均" : "") + names[k];
    }
    $("modeTip").textContent = mode === "month"
      ? "当前按月填写。计算时会把月均金额 ×12，换算成全年。"
      : "当前按全年金额填写。切换到按月时，会把已填金额换算成月均，方便对照。";
    for (var j = 0; j < snapshot.length; j++) {
      var item = snapshot[j];
      if (!item.parsed.ok || item.parsed.empty) continue;
      var annual = mode === "month" ? item.parsed.value : item.parsed.value * 12;
      var shown = mode === "month" ? annual / 12 : annual;
      $(item.id).value = formatInput(shown);
    }
    compute();
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    var lines = [];
    var line = "";
    for (var i = 0; i < text.length; i++) {
      var test = line + text.charAt(i);
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = text.charAt(i);
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawCard(r) {
    var canvas = $("cardCanvas");
    var ctx = canvas.getContext("2d");
    var W = 1080;
    var H = 1440;
    canvas.width = W;
    canvas.height = H;
    ctx.fillStyle = "#FAF8F4";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#C84B31";
    ctx.beginPath();
    ctx.arc(96, 108, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8A847C";
    ctx.font = "32px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("小账本研究所 · 年度存档", 122, 120);

    ctx.fillStyle = "#1F2328";
    ctx.font = "bold 72px \"Songti SC\", \"Noto Serif CJK SC\", serif";
    ctx.fillText("我的 2026 年度账单", 80, 220);

    roundRect(ctx, 64, 270, 952, 280, 36);
    ctx.fillStyle = "#1F2328";
    ctx.fill();
    ctx.fillStyle = "#D9CBB8";
    ctx.font = "32px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.fillText("年度储蓄率", 108, 340);
    ctx.fillStyle = "#FAF8F4";
    ctx.font = "bold 108px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    var rateLabel = r.rate == null ? "—" : formatMoney(round2(r.rate)) + "%";
    ctx.fillText(rateLabel, 108, 460);
    ctx.fillStyle = "#F0C27A";
    ctx.font = "bold 44px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.fillText(r.persona.name, 108, 520);

    var boxes = [
      { label: "全年总支出", value: formatMoney(r.expense) + " 元", color: "#1F2328" },
      { label: r.net < 0 ? "透支差额" : "全年净攒下", value: formatMoney(Math.abs(r.net)) + " 元", color: r.net < 0 ? "#C84B31" : "#2D6A4F" },
      { label: "日均花销", value: formatMoney(round2(r.daily)) + " 元", color: "#1F2328" }
    ];
    for (var i = 0; i < boxes.length; i++) {
      var x = 64 + i * 324;
      roundRect(ctx, x, 580, 304, 180, 28);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#ECE6DB";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#8A847C";
      ctx.font = "28px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
      ctx.fillText(boxes[i].label, x + 24, 640);
      ctx.fillStyle = boxes[i].color;
      ctx.font = "bold 40px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
      ctx.fillText(boxes[i].value, x + 24, 710);
    }

    roundRect(ctx, 64, 792, 952, 300, 28);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#ECE6DB";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#1F2328";
    ctx.font = "bold 36px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.fillText("支出结构", 100, 856);

    var barX = 100;
    var barY = 884;
    var barW = 880;
    var barH = 28;
    roundRect(ctx, barX, barY, barW, barH, 14);
    ctx.fillStyle = "#F3EFE7";
    ctx.fill();
    var cursor = barX;
    ctx.save();
    roundRect(ctx, barX, barY, barW, barH, 14);
    ctx.clip();
    for (var s = 0; s < r.shares.length; s++) {
      var w = r.expense > 0 ? barW * r.shares[s].amount / r.expense : 0;
      if (w > 0) {
        ctx.fillStyle = r.shares[s].color;
        ctx.fillRect(cursor, barY, w + 0.5, barH);
        cursor += w;
      }
    }
    ctx.restore();

    for (var g = 0; g < r.shares.length; g++) {
      var col = g % 2;
      var row = Math.floor(g / 2);
      var lx = 100 + col * 450;
      var ly = 970 + row * 52;
      ctx.fillStyle = r.shares[g].color;
      roundRect(ctx, lx, ly - 18, 22, 22, 6);
      ctx.fill();
      ctx.fillStyle = "#5C5751";
      ctx.font = "28px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
      var shareText = r.shares[g].name + "  " + (r.expense > 0 ? round2(r.shares[g].share).toFixed(1) : "0.0") + "%";
      ctx.fillText(shareText, lx + 34, ly);
    }

    roundRect(ctx, 64, 1120, 952, 190, 28);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#ECE6DB";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#8A847C";
    ctx.font = "28px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.fillText("2026 最值的一笔花销", 100, 1180);
    ctx.fillStyle = "#1F2328";
    ctx.font = "bold 40px \"Songti SC\", \"Noto Serif CJK SC\", serif";
    var best = r.best ? r.best : "这一年，把账记清楚本身就值得";
    var lines = wrapText(ctx, best, 860);
    for (var li = 0; li < lines.length && li < 2; li++) {
      ctx.fillText(lines[li], 100, 1240 + li * 50);
    }

    ctx.fillStyle = "#A39C92";
    ctx.font = "28px \"PingFang SC\", \"Noto Sans CJK SC\", sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("小账本研究所 · 2026年度存档", W / 2, 1376);
    ctx.textAlign = "left";
    return canvas.toDataURL("image/png");
  }

  function openCard() {
    var result = compute();
    if (!result) return;
    var url = drawCard(result);
    $("cardImg").src = url;
    $("mask").className = "mask show";
  }

  function closeCard() {
    $("mask").className = "mask";
  }

  function bind() {
    var presetButtons = $("presets").querySelectorAll("[data-preset]");
    for (var i = 0; i < presetButtons.length; i++) {
      presetButtons[i].addEventListener("click", function (ev) {
        applyPreset(ev.currentTarget.getAttribute("data-preset"));
      });
    }
    $("clearBtn").addEventListener("click", clearAll);
    var modeButtons = $("mode").querySelectorAll("button");
    for (var m = 0; m < modeButtons.length; m++) {
      modeButtons[m].addEventListener("click", function (ev) {
        switchMode(ev.currentTarget.getAttribute("data-mode"));
      });
    }
    for (var k = 0; k < IDS.length; k++) {
      $(IDS[k]).addEventListener("input", function () {
        markPreset("");
        compute();
      });
    }
    $("best").addEventListener("input", function () {
      markPreset("");
      compute();
    });
    $("genBtn").addEventListener("click", openCard);
    $("closeBtn").addEventListener("click", closeCard);
    $("mask").addEventListener("click", function (ev) {
      if (ev.target === $("mask")) closeCard();
    });
    renderEmpty(false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
