// Happy New Year 2027 greetings + cracker sparkle celebration once on page load.
(function () {
  'use strict';

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var WISHES = [
    '\u2728 Happy New Year 2027 \u2728',
    '\u2728 Peace, Balance & Stillness \u2728',
    '\u2728 New Beginnings, New Joy \u2728'
  ];

  function showWishes() {
    WISHES.forEach(function (text, index) {
      window.setTimeout(function () {
        var el = document.createElement('div');
        el.className = 'newyear-greeting';
        el.setAttribute('role', 'status');
        el.textContent = text;
        document.body.appendChild(el);
        window.setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 1400);
      }, index * 1350);
    });
  }

  function launchSparkles() {
    var canvas = document.createElement('canvas');
    canvas.className = 'newyear-sparkles';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0;
    var h = 0;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    var COLORS = ['#c8a35a', '#f3d9a4', '#fffaf0', '#e3b2a8', '#d98c3f', '#a12020'];
    var particles = [];
    var rings = [];
    var start = performance.now();
    var DURATION = 4200;

    var bursts = [
      { at: 100,  x: 0.20, y: 0.28, n: 46 },
      { at: 380,  x: 0.80, y: 0.26, n: 46 },
      { at: 760,  x: 0.50, y: 0.18, n: 62 },
      { at: 1350, x: 0.32, y: 0.40, n: 40 },
      { at: 1750, x: 0.68, y: 0.38, n: 40 },
      { at: 2300, x: 0.50, y: 0.26, n: 52 }
    ];
    var fired = [false, false, false, false, false, false];

    function burst(x, y, count) {
      rings.push({ x: x, y: y, r: 8, max: 90 + Math.random() * 40, life: 0 });
      for (var i = 0; i < count; i++) {
        var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        var speed = 2.0 + Math.random() * 5.6;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 1.3 + Math.random() * 2.6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          life: 0,
          maxLife: 55 + Math.random() * 50,
          kind: Math.random() < 0.28 ? 'star' : (Math.random() < 0.22 ? 'confetti' : 'dot'),
          spin: Math.random() * Math.PI * 2,
          spinSpeed: (Math.random() - 0.5) * 0.2,
          twinkle: Math.random() * Math.PI * 2
        });
      }
    }

    function drawStar(x, y, r, color, alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2);
      ctx.quadraticCurveTo(x, y, x + r * 2, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 2);
      ctx.quadraticCurveTo(x, y, x - r * 2, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 2);
      ctx.closePath();
      ctx.fill();
    }

    function frame(now) {
      var elapsed = now - start;
      ctx.clearRect(0, 0, w, h);

      for (var b = 0; b < bursts.length; b++) {
        if (!fired[b] && elapsed >= bursts[b].at) {
          fired[b] = true;
          burst(w * bursts[b].x, h * bursts[b].y, bursts[b].n);
        }
      }

      for (var r = rings.length - 1; r >= 0; r--) {
        var ring = rings[r];
        ring.life += 1;
        ring.r += (ring.max - ring.r) * 0.09;
        var ra = Math.max(0, 1 - ring.life / 34);
        if (ra <= 0) {
          rings.splice(r, 1);
          continue;
        }
        ctx.globalAlpha = ra * 0.45;
        ctx.strokeStyle = '#c8a35a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.055;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.spin += p.spinSpeed;
        var t = p.life / p.maxLife;
        if (t >= 1) {
          particles.splice(i, 1);
          continue;
        }
        var alpha = Math.max(0, 1 - t) * (0.65 + 0.35 * Math.abs(Math.sin(p.twinkle + p.life * 0.25)));
        if (p.kind === 'star') {
          drawStar(p.x, p.y, p.size, p.color, alpha);
        } else if (p.kind === 'confetti') {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.spin);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
          ctx.restore();
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (elapsed < DURATION || particles.length || rings.length) {
        window.requestAnimationFrame(frame);
      } else if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    }

    window.requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
  }

  function init() {
    showWishes();
    if (!REDUCED) launchSparkles();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
