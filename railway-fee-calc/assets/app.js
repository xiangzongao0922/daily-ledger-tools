/* 火车票退改签计算器 — 依据国铁集团《铁路客运价格规则》（2026-12-28施行）第43、44条 */
(function () {
  "use strict";

  var state = {
    mode: "change",
    chgScene: "missed",
    missed: "same",
    late: "before",
    refund: "48h",
    after: "far"
  };

  function $(id) { return document.getElementById(id); }

  /* 解析金额：返回“分”的整数；非法返回 null */
  function parseMoney(str) {
    var s = String(str == null ? "" : str).replace(/^\s+|\s+$/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var parts = s.split(".");
    var yuan = parseInt(parts[0], 10);
    var frac = parts.length > 1 ? (parts[1] + "00").slice(0, 2) : "00";
    var cents = yuan * 100 + parseInt(frac, 10);
    if (!(cents > 0) || cents > 10000000) return null;
    return cents;
  }

  /* 第43条（六）、第44条（五）：尾数以0.5元为最小计算单位，
     不足0.5元的尾数舍去；超过0.5元、不足1元的尾数按0.5元计。输入输出均为“分”。 */
  function roundHalfYuan(cents) {
    var whole = Math.floor(cents / 100);
    var tail = cents - whole * 100;
    return tail < 50 ? whole * 100 : whole * 100 + 50;
  }

  function pct(cents, rate) {
    return Math.round(cents * rate / 100);
  }

  /* 退票费：按比例计算并处理尾数后，最低按2元计收；票面价不足2元时按票面价计收 */
  function refundFee(price, rate) {
    if (rate === 0) return { fee: 0, minApplied: false };
    var fee = roundHalfYuan(pct(price, rate));
    var minApplied = false;
    if (fee < 200) {
      fee = price < 200 ? price : 200;
      minApplied = true;
    }
    return { fee: fee, minApplied: minApplied };
  }

  function fmt(cents) {
    var neg = cents < 0;
    var v = Math.abs(cents);
    var yuan = Math.floor(v / 100);
    var rest = v % 100;
    var s = String(yuan);
    if (rest !== 0) s += "." + (rest < 10 ? "0" + rest : String(rest)).replace(/0$/, "");
    return (neg ? "-" : "") + s;
  }

  function line(k, v) {
    return '<div class="r-line"><span>' + k + '</span><span>' + v + '</span></div>';
  }

  function setGroup(containerId, value) {
    var box = $(containerId);
    var btns = box.querySelectorAll(".opt");
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute("data-v") === value) btns[i].classList.add("on");
      else btns[i].classList.remove("on");
    }
  }

  function show(el, on) {
    if (on) el.classList.remove("hidden");
    else el.classList.add("hidden");
  }

  function render() {
    var fareEl = $("fare");
    var price = parseMoney(fareEl.value);
    $("fareErr").classList.toggle("show", price === null);

    var pills = $("pills").querySelectorAll(".pill");
    for (var i = 0; i < pills.length; i++) {
      var pv = parseMoney(pills[i].getAttribute("data-v"));
      pills[i].classList.toggle("on", price !== null && pv === price);
    }

    var tabs = $("tabs").querySelectorAll(".tab");
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].classList.toggle("on", tabs[t].getAttribute("data-mode") === state.mode);
    }
    ["change", "refund", "after"].forEach(function (m) {
      $("panel-" + m).classList.toggle("show", m === state.mode);
    });

    setGroup("chgScene", state.chgScene);
    setGroup("missedSub", state.missed);
    setGroup("lateSub", state.late);
    setGroup("refScene", state.refund);
    setGroup("afterScene", state.after);
    show($("missedSub"), state.chgScene === "missed");
    show($("lateSub"), state.chgScene === "late");

    var needsNew = state.mode === "change" && (
      (state.chgScene === "missed" && state.missed === "next") ||
      (state.chgScene === "late" && (state.late === "mid" || state.late === "near"))
    );
    show($("newFareWrap"), needsNew);

    var newPrice = price;
    var newInvalid = false;
    if (needsNew) {
      var raw = $("newFare").value.replace(/^\s+|\s+$/g, "");
      if (raw !== "") {
        var np = parseMoney(raw);
        if (np === null) newInvalid = true;
        else newPrice = np;
      }
    }
    $("newFareErr").classList.toggle("show", newInvalid);

    var res = $("result");
    var callout = $("rCallout");
    callout.className = "callout hidden";
    callout.innerHTML = "";

    if (price === null || newInvalid) {
      res.classList.remove("free");
      $("rKind").textContent = "手续费";
      $("rRate").textContent = "—";
      $("rFee").textContent = "—";
      $("rLines").innerHTML = line("提示", "请先填写正确的票价");
      $("rNote").textContent = "";
      return;
    }

    var kind = "";
    var rate = 0;
    var fee = 0;
    var lines = "";
    var note = "";
    var isFree = false;

    if (state.mode === "change") {
      kind = "改签手续费";
      var scene = "";
      var basis = "";
      if (state.chgScene === "missed") {
        if (state.missed === "same") {
          scene = "已误车 · 改当天其他车次";
          rate = 0;
          basis = "不收改签费";
        } else {
          scene = "已误车 · 改次日至预售期内车次";
          rate = 40;
        }
      } else if (state.chgScene === "early") {
        scene = "开车前48小时以上";
        rate = 0;
        basis = "不收改签费";
      } else {
        if (state.late === "before") {
          scene = "不足48小时 · 改到当天或更早";
          rate = 0;
          basis = "不收改签费";
        } else if (state.late === "mid") {
          scene = "提前24~48小时 · 往后改";
          rate = 5;
        } else {
          scene = "不足24小时 · 往后改";
          rate = 15;
        }
      }
      var base = Math.min(price, newPrice);
      fee = rate === 0 ? 0 : roundHalfYuan(pct(base, rate));
      isFree = fee === 0;
      lines += line("情形", scene);
      if (rate === 0) {
        lines += line("计算依据", basis);
      } else {
        if (newPrice !== price) {
          lines += line("原票价 / 新票价", fmt(price) + "元 / " + fmt(newPrice) + "元");
        }
        lines += line("计费票价（较低者）", fmt(base) + "元");
        lines += line("计算", fmt(base) + " × " + rate + "% = " + fmt(pct(base, rate)) + "元");
        var rawFee = pct(base, rate);
        if (roundHalfYuan(rawFee) !== rawFee) {
          lines += line("尾数处理后", fmt(fee) + "元");
        }
      }
      note = "改签费按改签前后较低票价计算；尾数以0.5元为最小计算单位（不足0.5元舍去，超过0.5元不足1元按0.5元计）。";
      if (rate === 0) note = "依据第44条：该情形不收改签费。";

      if (state.chgScene === "missed") {
        var nextFee = roundHalfYuan(pct(base, 40));
        if (state.missed === "same") {
          callout.className = "callout";
          callout.innerHTML = "改当天其他车次 <b>0元</b>；若改次日至预售期内车次，按较低票价收40%，需 <b>" +
            fmt(nextFee) + "元</b>。改当天可省 <b>" + fmt(nextFee) + "元</b>。";
        } else {
          callout.className = "callout warn";
          callout.innerHTML = "如果当天还有其他车次能走，改当天其他车次 <b>0元</b>，可比现在少付 <b>" + fmt(nextFee) + "元</b>。";
        }
      }
    } else if (state.mode === "refund") {
      kind = "退票手续费";
      var rScene = "";
      if (state.refund === "8d") { rate = 0; rScene = "开车前8天以上"; }
      else if (state.refund === "48h") { rate = 5; rScene = "开车前48小时以上、不足8天"; }
      else if (state.refund === "24h") { rate = 10; rScene = "开车前24小时以上、不足48小时"; }
      else { rate = 20; rScene = "开车前不足24小时"; }
      var rr = refundFee(price, rate);
      fee = rr.fee;
      isFree = rate === 0;
      lines += line("情形", rScene);
      if (rate === 0) {
        lines += line("计算依据", "不收退票费");
      } else {
        lines += line("计算", fmt(price) + " × " + rate + "% = " + fmt(pct(price, rate)) + "元");
        if (rr.minApplied) lines += line("最低计收", price < 200 ? "票面价不足2元，按票面价计收" : "退票费最低按2元计收");
      }
      lines += line("预计退还", fmt(Math.max(price - fee, 0)) + "元");
      note = rate === 0
        ? "依据第43条：开车前8天以上退票不收退票费。"
        : "退票费尾数以0.5元为最小计算单位；最低按2元计收，票面价不足2元时按票面价计收。";
    } else {
      kind = "改签后再退票 · 退票费";
      var aScene = "";
      if (state.after === "far") { rate = 5; aScene = "不足8天先改到8天后再退"; }
      else { rate = 20; aScene = "改签后乘车日期在春运期间"; }
      var ar = refundFee(price, rate);
      fee = ar.fee;
      isFree = false;
      lines += line("情形", aScene);
      lines += line("计算", fmt(price) + " × " + rate + "% = " + fmt(pct(price, rate)) + "元");
      if (ar.minApplied) lines += line("最低计收", price < 200 ? "票面价不足2元，按票面价计收" : "退票费最低按2元计收");
      lines += line("预计退还", fmt(Math.max(price - fee, 0)) + "元");
      note = "按当前这张车票的票面价计算；退票费最低按2元计收。";
      callout.className = "callout warn";
      callout.innerHTML = state.after === "far"
        ? "先改签到8天以后再退，也<b>不能</b>享受“8天以上免费退票”，仍按 <b>5%</b> 收退票费。"
        : "改签后的车票只要乘车日期在春运期间，不论提前多久退票，都按 <b>20%</b> 收退票费。";
    }

    res.classList.toggle("free", isFree);
    $("rKind").textContent = kind;
    $("rRate").textContent = rate === 0 ? "免费" : rate + "%";
    $("rFee").textContent = fmt(fee);
    $("rLines").innerHTML = lines;
    $("rNote").textContent = note;
  }

  function bindGroup(containerId, key, after) {
    var box = $(containerId);
    box.addEventListener("click", function (e) {
      var el = e.target;
      while (el && el !== box && !(el.classList && el.classList.contains("opt"))) el = el.parentNode;
      if (!el || el === box) return;
      // 只处理直接属于本组的选项
      var owner = el.parentNode;
      if (owner !== box) return;
      state[key] = el.getAttribute("data-v");
      if (after) after();
      render();
    });
  }

  $("tabs").addEventListener("click", function (e) {
    var el = e.target;
    while (el && el !== this && !(el.classList && el.classList.contains("tab"))) el = el.parentNode;
    if (!el || el === this) return;
    state.mode = el.getAttribute("data-mode");
    render();
  });

  bindGroup("chgScene", "chgScene");
  bindGroup("missedSub", "missed");
  bindGroup("lateSub", "late");
  bindGroup("refScene", "refund");
  bindGroup("afterScene", "after");

  $("pills").addEventListener("click", function (e) {
    var el = e.target;
    while (el && el !== this && !(el.classList && el.classList.contains("pill"))) el = el.parentNode;
    if (!el || el === this) return;
    $("fare").value = el.getAttribute("data-v");
    render();
  });

  $("fare").addEventListener("input", render);
  $("newFare").addEventListener("input", render);

  render();
}());
