(function () {
  "use strict";

  var MONTHS_RU = [
    "", "янв", "фев", "мар", "апр", "мая", "июн",
    "июл", "авг", "сен", "окт", "ноя", "дек"
  ];
  var CURRENCY_ORDER = ["BYN", "EUR", "CZK", "PLN"];

  function formatAmount(n) {
    var fixed = Number(n).toFixed(2);
    var parts = fixed.split(".");
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
    return intPart + "," + parts[1];
  }

  function formatMoney(amount, currency) {
    return formatAmount(amount) + "\u00a0" + currency;
  }

  function shortDate(iso) {
    var parts = iso.split("-");
    var day = String(Number(parts[2]));
    var month = MONTHS_RU[Number(parts[1])];
    return day + "\u00a0" + month;
  }

  function longDate(iso) {
    var parts = iso.split("-");
    var day = String(Number(parts[2]));
    var month = MONTHS_RU[Number(parts[1])];
    return day + " " + month + " " + parts[0];
  }

  function currencyKey(map) {
    var keys = Object.keys(map);
    keys.sort(function (a, b) {
      var ia = CURRENCY_ORDER.indexOf(a);
      var ib = CURRENCY_ORDER.indexOf(b);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
    return keys;
  }

  function renderMoneyStack(map) {
    var keys = currencyKey(map);
    if (!keys.length) return "";
    return keys
      .map(function (c) {
        return '<span class="exp-amt">' + formatMoney(map[c], c) + "</span>";
      })
      .join("");
  }

  function addAmount(map, currency, amount) {
    map[currency] = (map[currency] || 0) + amount;
  }

  function scoreTotals(map) {
    var s = 0;
    Object.keys(map).forEach(function (c) {
      s += map[c];
    });
    return s;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function buildModel(operations) {
    var datesSet = {};
    var catsSet = {};
    var byCatDay = {};
    var byCat = {};
    var byDay = {};
    var grand = {};
    var opsByKey = {};

    operations.forEach(function (op, idx) {
      var cat = op.category || "Без категории";
      var day = op.date;
      datesSet[day] = true;
      catsSet[cat] = true;

      if (!byCatDay[cat]) byCatDay[cat] = {};
      if (!byCatDay[cat][day]) byCatDay[cat][day] = {};
      addAmount(byCatDay[cat][day], op.currency, op.amount);

      if (!byCat[cat]) byCat[cat] = {};
      addAmount(byCat[cat], op.currency, op.amount);

      if (!byDay[day]) byDay[day] = {};
      addAmount(byDay[day], op.currency, op.amount);

      addAmount(grand, op.currency, op.amount);

      var key = cat + "\0" + day;
      if (!opsByKey[key]) opsByKey[key] = [];
      opsByKey[key].push(Object.assign({ _i: idx }, op));
    });

    var dates = Object.keys(datesSet).sort();
    var categories = Object.keys(catsSet).sort(function (a, b) {
      var sa = scoreTotals(byCat[a] || {});
      var sb = scoreTotals(byCat[b] || {});
      if (sb !== sa) return sb - sa;
      return a.localeCompare(b, "ru");
    });

    Object.keys(grand).forEach(function (c) {
      grand[c] = round2(grand[c]);
    });

    return {
      dates: dates,
      categories: categories,
      byCatDay: byCatDay,
      byCat: byCat,
      byDay: byDay,
      grand: grand,
      opsByKey: opsByKey,
      operations: operations
    };
  }

  function opsForCategory(model, cat) {
    return model.operations.filter(function (op) {
      return (op.category || "Без категории") === cat;
    });
  }

  function opsForDay(model, day) {
    return model.operations.filter(function (op) {
      return op.date === day;
    });
  }

  function fillHeader(model) {
    var rangeEl = document.getElementById("exp-range");
    var countEl = document.getElementById("exp-count");
    var totalsEl = document.getElementById("exp-totals");

    if (model.dates.length) {
      rangeEl.textContent =
        shortDate(model.dates[0]) + " — " + shortDate(model.dates[model.dates.length - 1]);
    }

    countEl.textContent =
      model.operations.length +
      "\u00a0" +
      (model.operations.length === 1
        ? "операция"
        : model.operations.length < 5
          ? "операции"
          : "операций");

    totalsEl.innerHTML = currencyKey(model.grand)
      .map(function (c) {
        return (
          '<p><span class="progress-label">' +
          c +
          "</span> <strong>" +
          formatAmount(model.grand[c]) +
          "</strong></p>"
        );
      })
      .join("");
  }

  function buildTable(model) {
    var thead = document.getElementById("exp-thead");
    var tbody = document.getElementById("exp-tbody");
    var tfoot = document.getElementById("exp-tfoot");

    var headRow = "<tr><th scope=\"col\" class=\"exp-sticky\">Категория</th>";
    model.dates.forEach(function (d) {
      headRow +=
        '<th scope="col" class="exp-day" data-day="' +
        d +
        '"><button type="button" class="exp-th-btn" data-kind="day" data-day="' +
        d +
        '">' +
        shortDate(d) +
        "</button></th>";
    });
    headRow +=
      '<th scope="col" class="exp-total-col"><button type="button" class="exp-th-btn" data-kind="grand">Итого</button></th></tr>';
    thead.innerHTML = headRow;

    tbody.innerHTML = model.categories
      .map(function (cat) {
        var row =
          '<tr><th scope="row" class="exp-sticky">' +
          '<button type="button" class="exp-cat-btn" data-kind="category" data-cat="' +
          escapeAttr(cat) +
          '">' +
          escapeHtml(cat) +
          "</button></th>";

        model.dates.forEach(function (d) {
          var cell = (model.byCatDay[cat] && model.byCatDay[cat][d]) || null;
          if (!cell || !Object.keys(cell).length) {
            row += '<td class="exp-empty" aria-hidden="true"></td>';
          } else {
            row +=
              '<td class="exp-cell">' +
              '<button type="button" class="exp-cell-btn" data-kind="cell" data-cat="' +
              escapeAttr(cat) +
              '" data-day="' +
              d +
              '">' +
              renderMoneyStack(cell) +
              "</button></td>";
          }
        });

        row +=
          '<td class="exp-cell exp-total-col">' +
          '<button type="button" class="exp-cell-btn" data-kind="category" data-cat="' +
          escapeAttr(cat) +
          '">' +
          renderMoneyStack(model.byCat[cat] || {}) +
          "</button></td></tr>";
        return row;
      })
      .join("");

    var foot =
      '<tr class="exp-foot-row"><th scope="row" class="exp-sticky">' +
      '<button type="button" class="exp-cat-btn" data-kind="grand">Итого</button></th>';
    model.dates.forEach(function (d) {
      foot +=
        '<td class="exp-cell exp-total-col">' +
        '<button type="button" class="exp-cell-btn" data-kind="day" data-day="' +
        d +
        '">' +
        renderMoneyStack(model.byDay[d] || {}) +
        "</button></td>";
    });
    foot +=
      '<td class="exp-cell exp-total-col">' +
      '<button type="button" class="exp-cell-btn" data-kind="grand">' +
      renderMoneyStack(model.grand) +
      "</button></td></tr>";
    tfoot.innerHTML = foot;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(s) {
    return escapeHtml(s);
  }

  function openSheet(title, subtitle, ops) {
    var sheet = document.getElementById("exp-sheet");
    var titleEl = document.getElementById("exp-sheet-title");
    var subEl = document.getElementById("exp-sheet-sub");
    var listEl = document.getElementById("exp-sheet-list");

    titleEl.textContent = title;
    subEl.textContent = subtitle || "";
    subEl.hidden = !subtitle;

    if (!ops.length) {
      listEl.innerHTML = '<li class="exp-op-empty">Нет операций</li>';
    } else {
      var sorted = ops.slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return (a._i || 0) - (b._i || 0);
      });

      listEl.innerHTML = sorted
        .map(function (op) {
          var comment = (op.comment || "").trim();
          var payee = (op.payee || "").trim();
          var account = (op.account || "").trim();
          var html = '<li class="exp-op">';
          html +=
            '<div class="exp-op-top"><span class="exp-op-amount">' +
            formatMoney(op.amount, op.currency) +
            "</span>";
          if (payee) {
            html += '<span class="exp-op-payee">' + escapeHtml(payee) + "</span>";
          }
          html += "</div>";
          if (comment) {
            html += '<p class="exp-op-comment">' + escapeHtml(comment) + "</p>";
          }
          if (account) {
            html += '<p class="exp-op-account">' + escapeHtml(account) + "</p>";
          }
          html += "</li>";
          return html;
        })
        .join("");
    }

    sheet.hidden = false;
    document.body.classList.add("exp-sheet-open");
    requestAnimationFrame(function () {
      sheet.classList.add("is-open");
    });
  }

  function closeSheet() {
    var sheet = document.getElementById("exp-sheet");
    sheet.classList.remove("is-open");
    document.body.classList.remove("exp-sheet-open");
    setTimeout(function () {
      if (!sheet.classList.contains("is-open")) sheet.hidden = true;
    }, 220);
  }

  function wireSheet(model) {
    var table = document.getElementById("exp-table");
    table.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-kind]");
      if (!btn) return;
      var kind = btn.getAttribute("data-kind");
      var cat = btn.getAttribute("data-cat");
      var day = btn.getAttribute("data-day");

      if (kind === "cell") {
        var key = cat + "\0" + day;
        openSheet(cat, longDate(day), model.opsByKey[key] || []);
      } else if (kind === "category") {
        openSheet(cat, "Все дни", opsForCategory(model, cat));
      } else if (kind === "day") {
        openSheet(shortDate(day), longDate(day), opsForDay(model, day));
      } else if (kind === "grand") {
        openSheet("Итого", "Все операции", model.operations.slice());
      }
    });

    document.getElementById("exp-sheet-close").addEventListener("click", closeSheet);
    document.getElementById("exp-sheet-backdrop").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeSheet();
    });
  }

  function init(data) {
    var ops = data.operations || [];
    var model = buildModel(ops);
    fillHeader(model);
    buildTable(model);
    wireSheet(model);

    var expected = { BYN: 3263.01, EUR: 1529.18, CZK: 2096.0, PLN: 460.0 };
    Object.keys(expected).forEach(function (c) {
      if (Math.abs((model.grand[c] || 0) - expected[c]) > 0.001) {
        console.warn("Expense total mismatch", c, model.grand[c], expected[c]);
      }
    });
  }

  var EXPENSES_VERSION = "20261220a";

  fetch("expenses.json?v=" + EXPENSES_VERSION, { cache: "no-cache" })
    .then(function (r) {
      if (!r.ok) throw new Error("expenses.json " + r.status);
      return r.json();
    })
    .then(init)
    .catch(function (err) {
      document.getElementById("exp-count").textContent = "Не удалось загрузить";
      console.error(err);
    });
})();
