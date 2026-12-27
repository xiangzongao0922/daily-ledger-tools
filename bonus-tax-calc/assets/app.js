(function () {
  "use strict";

  // 按月换算后的综合所得税率表：上限（元）、税率、速算扣除数
  var MONTHLY = [
    [3000, 0.03, 0],
    [12000, 0.10, 210],
    [25000, 0.20, 1410],
    [35000, 0.25, 2660],
    [55000, 0.30, 4410],
    [80000, 0.35, 7160],
    [Infinity, 0.45, 15160]
  ];
  // 综合所得年度税率表
  var ANNUAL = [
    [36000, 0.03, 0],
    [144000, 0.10, 2520],
    [300000, 0.20, 16920],
    [420000, 0.25, 31920],
    [660000, 0.30, 52920],
    [960000, 0.35, 85920],
    [Infinity, 0.45, 181920]
  ];
  // 单独计税盲区：上一档上限、盲区上沿（到手恢复到上一档上限水平的金额）
  var BLINDS = [
    [36000, 38566.67],
    [144000, 160500],
    [300000, 318333.33],
    [420000, 447500],
    [660000, 706538.46],
    [960000, 1120000]
  ];

  function $(id) { return document.getElementById(id); }

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function money(n) {
    var v = round2(n);
    var neg = v < 0;
    v = Math.abs(v);
    var parts = v.toFixed(2).split(".");
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var dec = parts[1] === "00" ? "" : "." + parts[1].replace(/0$/, "");
    return (neg ? "-" : "") + int + dec;
  }

  function pct(r) { return Math.round(r * 100) + "%"; }

  function parseAmount(raw) {
    var s = String(raw == null ? "" : raw).replace(/[,，\s]/g, "");
    if (s === "") return { ok: true, value: 0, empty: true };
    if (!/^\d+(\.\d{0,2})?$/.test(s)) return { ok: false };
    var n = Number(s);
    if (!isFinite(n) || n < 0 || n > 1000000000) return { ok: false };
    return { ok: true, value: n, empty: false };
  }

  function bracket(table, amount) {
    for (var i = 0; i < table.length; i++) {
      if (amount <= table[i][0]) return table[i];
    }
    return table[table.length - 1];
  }

  function annualTax(taxable) {
    if (taxable <= 0) return { tax: 0, rate: 0 };
    var b = bracket(ANNUAL, taxable);
    var tax = taxable * b[1] - b[2];
    if (tax < 0) tax = 0;
    return { tax: round2(tax), rate: b[1] };
  }

  function bonusSeparateTax(bonus) {
    if (bonus <= 0) return { tax: 0, rate: 0 };
    var b = bracket(MONTHLY, bonus / 12);
    var tax = bonus * b[1] - b[2];
    if (tax < 0) tax = 0;
    return { tax: round2(tax), rate: b[1] };
  }

  function findBlind(bonus) {
    for (var i = 0; i < BLINDS.length; i++) {
      if (bonus > BLINDS[i][0] && bonus <= BLINDS[i][1] + 0.001) return BLINDS[i];
    }
    return null;
  }

  function setText(id, text) { $(id).textContent = text; }

  function render() {
    var bp = parseAmount($("bonus").value);
    var tp = parseAmount($("taxable").value);
    $("bonusErr").className = bp.ok ? "err" : "err show";
    $("taxErr").className = tp.ok ? "err" : "err show";
    if (!bp.ok || !tp.ok) {
      setText("vV", "请先改正输入");
      setText("vS", "");
      $("alert").className = "alert";
      return;
    }
    var bonus = bp.value;
    var taxable = tp.value;

    var sepB = bonusSeparateTax(bonus);
    var comp = annualTax(taxable);
    var sepTotal = round2(sepB.tax + comp.tax);
    var combinedBase = round2(taxable + bonus);
    var comb = annualTax(combinedBase);

    $("sepTax").innerHTML = money(sepTotal) + "<small>元</small>";
    $("combTax").innerHTML = money(comb.tax) + "<small>元</small>";
    setText("sepBonusTax", money(sepB.tax) + " 元");
    setText("sepRate", bonus > 0 ? pct(sepB.rate) : "—");
    setText("sepCompTax", money(comp.tax) + " 元");
    setText("combBase", money(combinedBase) + " 元");
    setText("combRate", combinedBase > 0 ? pct(comb.rate) : "—");
    setText("combOnly", money(comp.tax) + " 元");

    var diff = round2(Math.abs(sepTotal - comb.tax));
    var sepWins = sepTotal < comb.tax - 0.001;
    var combWins = comb.tax < sepTotal - 0.001;
    $("cardSep").className = sepWins ? "optcard win" : "optcard";
    $("cardComb").className = combWins ? "optcard win" : "optcard";
    $("winSep").className = sepWins ? "badge" : "badge hidden";
    $("winComb").className = combWins ? "badge" : "badge hidden";

    var verdict = $("verdict");
    if (bonus === 0) {
      verdict.className = "verdict tie";
      setText("vK", "对比结果");
      setText("vV", "年终奖为 0，两种算法一样");
      setText("vS", "综合所得个税 " + money(comp.tax) + " 元。");
    } else if (sepWins) {
      verdict.className = "verdict";
      setText("vK", "更省税的选择");
      setText("vV", "单独计税，少交 " + money(diff) + " 元");
      setText("vS", "单独计税合计 " + money(sepTotal) + " 元，合并计税 " + money(comb.tax) + " 元。");
    } else if (combWins) {
      verdict.className = "verdict";
      setText("vK", "更省税的选择");
      setText("vV", "合并计税，少交 " + money(diff) + " 元");
      setText("vS", "合并计税 " + money(comb.tax) + " 元，单独计税合计 " + money(sepTotal) + " 元。");
    } else {
      verdict.className = "verdict tie";
      setText("vK", "对比结果");
      setText("vV", "两种算法税额相同");
      setText("vS", "都是 " + money(sepTotal) + " 元。");
    }

    var blind = findBlind(bonus);
    var alert = $("alert");
    if (blind) {
      var edge = blind[0];
      var edgeAfter = round2(edge - bonusSeparateTax(edge).tax);
      var nowAfter = round2(bonus - sepB.tax);
      var lost = round2(edgeAfter - nowAfter);
      var text = "这笔年终奖落在单独计税盲区 " + money(edge) + " 元以上至 " + money(blind[1]) + " 元。";
      text += "若按单独计税，奖金发 " + money(edge) + " 元时，奖金到手约 <b>" + money(edgeAfter) + " 元</b>；";
      text += "现在发 " + money(bonus) + " 元，奖金到手约 <b>" + money(nowAfter) + " 元</b>";
      if (lost > 0) text += "，反而少拿约 <b>" + money(lost) + " 元</b>";
      text += "。";
      if (combWins) text += " 按你填的综合所得，合并计税更省，可以优先看合并这一边。";
      else if (sepWins) text += " 即便如此，按你填的综合所得，单独计税的合计税额仍更低。";
      $("alertText").innerHTML = text;
      alert.className = "alert show";
    } else {
      alert.className = "alert";
    }

    var pills = $("bonusPills").getElementsByTagName("button");
    for (var i = 0; i < pills.length; i++) {
      var on = Number(pills[i].getAttribute("data-v")) === bonus && bp.ok;
      pills[i].className = on ? "pill on" : "pill";
    }
  }

  function estimate() {
    var ids = ["estIncome", "estSocial", "estExtra", "estOther"];
    var vals = [];
    for (var i = 0; i < ids.length; i++) {
      var p = parseAmount($(ids[i]).value);
      if (!p.ok) {
        $("estOut").innerHTML = "估算里有金额格式不对";
        return null;
      }
      vals.push(p.value);
    }
    var result = round2(vals[0] - 60000 - vals[1] - vals[2] - vals[3]);
    if (result < 0) result = 0;
    $("estOut").innerHTML = "估算应纳税所得额：<b>" + money(result) + " 元</b>（收入 − 6万 − 五险一金 − 专项附加 − 其他扣除）";
    return result;
  }

  $("bonus").addEventListener("input", render);
  $("taxable").addEventListener("input", render);
  $("bonusPills").addEventListener("click", function (e) {
    var el = e.target;
    while (el && el !== this && !(el.classList && el.classList.contains("pill"))) el = el.parentNode;
    if (!el || el === this) return;
    $("bonus").value = el.getAttribute("data-v");
    render();
  });
  $("estToggle").addEventListener("click", function () {
    var box = $("est");
    var open = box.className.indexOf("show") >= 0;
    box.className = open ? "est" : "est show";
    $("estToggle").textContent = open ? "不会算？展开简易估算" : "收起简易估算";
  });
  ["estIncome", "estSocial", "estExtra", "estOther"].forEach(function (id) {
    $(id).addEventListener("input", estimate);
  });
  $("estUse").addEventListener("click", function () {
    var v = estimate();
    if (v == null) return;
    $("taxable").value = String(v);
    render();
  });

  render();
}());
