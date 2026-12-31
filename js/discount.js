// New Year offer: 10% off all class fees, valid 1 January - 31 January 2027.
// While the offer period is active, price cells show the original price
// struck through with the discounted (10% off) price as the offer.
(function () {
  'use strict';

  var START = new Date(2027, 0, 1, 0, 0, 0);
  var END = new Date(2027, 0, 31, 23, 59, 59);
  var RATE = 0.9; // 10% discount
  var CURRENCY_RE = /^\s*(\u20B9|\u20AC)\s*([\d,]+(?:\.\d+)?)\s*$/;
  var ANY_PRICE_RE = /^(\u20B9|\u20AC)\s*[\d,]+(\.\d+)?$/;

  function isOfferPeriod() {
    var now = new Date();
    return now >= START && now <= END;
  }

  function parsePrice(text) {
    var match = CURRENCY_RE.exec(text);
    if (!match) return null;
    return { currency: match[1], value: parseFloat(match[2].replace(/,/g, '')) };
  }

  function formatINR(value) {
    var s = String(Math.round(value));
    return '\u20B9' + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatEUR(value) {
    var s = value.toFixed(2);
    if (s.indexOf('.') !== -1) {
      s = s.replace(/0+$/, '').replace(/\.$/, '');
    }
    return '\u20AC' + s;
  }

  function discountedText(parsed) {
    var newValue = parsed.value * RATE;
    return parsed.currency === '\u20B9' ? formatINR(newValue) : formatEUR(newValue);
  }

  function collectTargets() {
    var targets = [];
    var nodes = document.querySelectorAll('.amount');
    for (var i = 0; i < nodes.length; i++) targets.push(nodes[i]);
    if (targets.length === 0) {
      var all = document.querySelectorAll('td, th, div, p, span');
      for (var j = 0; j < all.length; j++) {
        var t = (all[j].textContent || '').trim();
        if (ANY_PRICE_RE.test(t)) targets.push(all[j]);
      }
    }
    return targets;
  }

  function apply() {
    if (!isOfferPeriod()) return;
    var targets = collectTargets();
    for (var i = 0; i < targets.length; i++) {
      var el = targets[i];
      var text = (el.textContent || '').trim();
      var parsed = parsePrice(text);
      if (!parsed) continue;
      var newText = discountedText(parsed);
      // Strike the old price and show the discounted price as the offer.
      el.innerHTML = '<s>' + text + '</s> <span class="price-discount">' + newText + '</span>';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
