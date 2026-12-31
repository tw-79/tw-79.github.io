// Simulated live run for the RunBeacon case study. Every number here is invented.
// It follows the rules of the real system: the watch uploads every 10 seconds, heart rate
// trails location by a few seconds, a failed upload is kept and resent, and the page
// reports "Signal lost" after 90 seconds without data.
(function () {
  var root = document.getElementById("live-demo");
  if (!root) return;
  var $ = function (s) { return root.querySelector(s); };

  var MILE = 1609.344, TARGET = 4 * MILE;
  var HR_MAX = 188, HR_REST = 56;
  var UPLOAD_EVERY = 10, HR_DELAY = 6, STALE = 90, DROP_FOR = 120;
  var ZONES = ["Very easy", "Easy", "Moderate", "Hard", "Very hard"];

  // Small repeatable random generator, so every visitor sees the same run.
  var seed = 20261004;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  function build() {
    var run = [], d = 0, t = 0, p = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    while (d < TARGET + 40) {
      var warm = Math.min(1, 0.78 + 0.22 * t / 90);
      var v = (2.96 + 0.13 * Math.sin(t / 140 + p[0]) + 0.07 * Math.sin(t / 37 + p[1]) - 0.00005 * t) * warm;
      d += v;
      var a = d / (TARGET + 40) * 2 * Math.PI;
      var r = 1 + 0.2 * Math.sin(2 * a + p[2]) + 0.11 * Math.sin(3 * a + 1.3) + 0.06 * Math.sin(5 * a + 0.4);
      run.push({ x: r * Math.cos(a), y: r * Math.sin(a), d: d, v: v, hr: null });
      t++;
    }
    for (var i = 0; i < run.length; i += 5) {
      var effort = 149 + 11 * (i / run.length) + (run[i].v - 2.96) * 20;
      run[i].hr = Math.round(HR_REST + (effort - HR_REST) * (1 - Math.exp(-i / 70)) + (rnd() - 0.5) * 3);
    }
    var xs = run.map(function (s) { return s.x; }), ys = run.map(function (s) { return s.y; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var k = Math.min(268 / (x1 - x0), 188 / (y1 - y0));
    run.forEach(function (s) {
      s.px = 150 + (s.x - (x0 + x1) / 2) * k;
      s.py = 110 - (s.y - (y0 + y1) / 2) * k;
    });
    return run;
  }

  var run = build(), N = run.length;
  var S;            // simulation state
  var raf = 0, lastFrame = 0, playing = false;

  function reset() {
    S = { now: 0, nextUpload: UPLOAD_EVERY, loc: -1, hr: -1, seq: 0, downUntil: -1,
          ended: false, log: [], sentTotal: 0 };
  }

  function clock(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x;
  }
  function pace(secPerMile) {
    var s = Math.round(secPerMile);
    return Math.floor(s / 60) + "’" + (s % 60 < 10 ? "0" : "") + (s % 60) + "”";
  }
  function zone(hr) {
    var z = 0;
    [0.5, 0.6, 0.7, 0.8, 0.9].forEach(function (f) { if (hr >= HR_REST + f * (HR_MAX - HR_REST)) z++; });
    return z;
  }

  // One upload attempt at run time T (whole seconds).
  function upload(T, force) {
    S.seq++;
    var lastLoc = Math.min(T, N - 1);
    var lastHr = Math.min(T - HR_DELAY, N - 1);
    if (force) lastHr = N - 1;
    var locs = lastLoc - S.loc, hrs = 0;
    for (var i = S.hr + 1; i <= lastHr; i++) if (run[i].hr != null) hrs++;
    var line;
    if (!force && T <= S.downUntil) {
      line = "#" + S.seq + "  no signal · " + locs + " samples kept";
    } else {
      var backlog = locs > UPLOAD_EVERY + 1;
      S.loc = lastLoc;
      S.hr = Math.max(S.hr, lastHr);
      S.sentTotal += locs;
      line = "#" + S.seq + "  " + locs + " locations · " + hrs + " heart rates · OK" + (backlog ? " · backlog cleared" : "");
    }
    S.log.push(line);
    if (S.log.length > 4) S.log.shift();
  }

  function step(seconds) {
    for (var k = 0; k < seconds && !S.ended; k++) {
      S.now++;
      if (S.now >= N - 1) {
        upload(N - 1, true);
        S.log.push("final · run closed");
        if (S.log.length > 4) S.log.shift();
        S.ended = true;
      } else if (S.now >= S.nextUpload) {
        upload(S.now, false);
        S.nextUpload += UPLOAD_EVERY;
      }
    }
  }

  function miles() {
    var out = [], k = 1, tPrev = 0;
    for (var i = 1; i <= S.loc; i++) {
      while (run[i].d >= k * MILE) {
        var a = run[i - 1], b = run[i];
        var tk = i - 1 + (k * MILE - a.d) / (b.d - a.d);
        var sum = 0, n = 0;
        for (var j = Math.floor(tPrev); j <= i && j <= S.hr; j++) if (run[j].hr != null) { sum += run[j].hr; n++; }
        out.push({ n: k, secs: tk - tPrev, hr: n ? Math.round(sum / n) : null });
        tPrev = tk; k++;
      }
    }
    return out;
  }

  function line(points, w, h, lo, hi, flip) {
    if (points.length < 2) return "";
    return points.map(function (p, i) {
      var y = (p[1] - lo) / (hi - lo);
      if (!flip) y = 1 - y;
      return (i ? "L" : "M") + (p[0] / (N - 1) * w).toFixed(1) + " " + (4 + y * (h - 8)).toFixed(1);
    }).join("");
  }

  function render() {
    var started = S.loc >= 0, cur = started ? run[S.loc] : null;
    var age = started ? S.now - S.loc : 0;
    var waiting = Math.max(0, Math.min(S.now, N - 1) - S.loc);
    var state = !started ? (playing ? "Waiting for the first upload" : "Not started")
      : S.ended ? "Ended" : age > STALE ? "Signal lost" : "Live";
    root.dataset.state = S.ended ? "ended" : !started ? "idle" : age > STALE ? "lost" : "live";
    $(".ld-state").textContent = state;

    var hrIdx = -1, hrSum = 0, hrN = 0, hrPts = [];
    for (var i = 0; i <= S.hr; i += 5) if (run[i].hr != null) { hrIdx = i; hrSum += run[i].hr; hrN++; hrPts.push([i, run[i].hr]); }
    var hrNow = hrIdx >= 0 ? run[hrIdx].hr : null;

    $(".ld-hr").textContent = hrNow != null ? hrNow : "—";
    $(".ld-zone").textContent = hrNow != null ? (zone(hrNow) ? ZONES[zone(hrNow) - 1] + " effort" : "Below zone 1") : "bpm";
    var avgPace = started && cur.d > 60 ? S.loc / (cur.d / MILE) : null;
    var back = started ? run[Math.max(0, S.loc - 60)] : null;
    var nowPace = started && S.loc > 10 ? MILE / ((cur.d - back.d) / (S.loc - Math.max(0, S.loc - 60))) : null;
    $(".ld-pace").textContent = nowPace ? pace(nowPace) : "—";
    $(".ld-dist").textContent = started ? (cur.d / MILE).toFixed(2) : "—";
    $(".ld-avgpace").textContent = avgPace ? "avg " + pace(avgPace) + " per mile" : "miles";
    $(".ld-time").textContent = started ? clock(S.loc) : "—";
    $(".ld-age").textContent = !started ? "elapsed" : S.ended ? "run ended" : "updated " + Math.round(age) + " s ago";
    $(".ld-avghr").textContent = hrN ? Math.round(hrSum / hrN) : "—";
    var eta = "—", etaNote = "after the first mile";
    if (started && cur.d >= TARGET) { eta = clock(S.loc); etaNote = "target distance done"; }
    else if (started && cur.d > MILE && avgPace) { eta = clock(S.loc + (TARGET - cur.d) / MILE * avgPace); etaNote = "at average pace"; }
    $(".ld-eta").textContent = eta;
    $(".ld-etanote").textContent = etaNote;

    // The watch's own screen: heart rate, time, distance in km, then how much it has sent and still holds.
    var on = playing || S.now > 0, wNow = Math.min(S.now, N - 1), wHr = null;
    for (var w = wNow - HR_DELAY; on && w >= 0; w--) if (run[w].hr != null) { wHr = run[w].hr; break; }
    $(".ld-whr b").textContent = wHr != null ? wHr : "--";
    $(".ld-wtime").textContent = clock(on ? wNow : 0);
    $(".ld-wdist").textContent = (on ? run[wNow].d / 1000 : 0).toFixed(2) + " km";
    $(".ld-wsent").textContent = !S.sentTotal ? "Nothing sent yet"
      : "Sent " + S.sentTotal + (S.ended ? " · run ended" : " · " + Math.round(age) + " s ago");
    var noSignal = !S.ended && S.now <= S.downUntil;
    $(".ld-wpend").textContent = noSignal ? waiting + " waiting · no signal" : waiting ? waiting + " waiting" : "";
    root.dataset.signal = noSignal ? "down" : "up";
    $(".ld-log").textContent = S.log.join("\n");

    var d = "";
    for (var j = 0; j <= S.loc; j += 2) d += (j ? "L" : "M") + run[j].px.toFixed(1) + " " + run[j].py.toFixed(1);
    $(".ld-path").setAttribute("d", d);
    var dot = $(".ld-dot"), marks = "";
    if (started) { dot.setAttribute("cx", cur.px); dot.setAttribute("cy", cur.py); }
    dot.style.display = started && !S.ended ? "" : "none";
    for (var m = 1, q = 0; started && m * MILE <= cur.d; m++) {
      while (run[q].d < m * MILE) q++;
      marks += '<circle cx="' + run[q].px.toFixed(1) + '" cy="' + run[q].py.toFixed(1) + '" r="2.6"/>';
    }
    $(".ld-marks").innerHTML = marks;
    var sd = $(".ld-startdot");
    sd.setAttribute("cx", run[0].px); sd.setAttribute("cy", run[0].py);
    sd.style.display = started ? "" : "none";

    var ms = miles();
    $(".ld-miles").innerHTML = ms.length ? ms.slice().reverse().map(function (x) {
      return "<li><span>Mile " + x.n + "</span><b>" + clock(x.secs) + "</b><em>" + (x.hr != null ? x.hr + " bpm" : "—") + "</em></li>";
    }).join("") : '<li class="ld-empty">Each finished mile appears here with its time and average heart rate.</li>';

    $(".ld-hrline").setAttribute("d", line(hrPts, 300, 64, 90, 175, false));
    var pp = [];
    for (var s = 30; s <= S.loc; s += 10) pp.push([s, MILE / ((run[s].d - run[s - 30].d) / 30)]);
    $(".ld-paceline").setAttribute("d", line(pp, 300, 64, 470, 640, true));

    $(".ld-play").textContent = S.ended ? "Run it again" : playing ? "Pause" : S.now ? "Resume" : "Start the run";
    $(".ld-drop").disabled = !playing || S.ended || S.now <= S.downUntil;
  }

  function frame(ts) {
    if (!playing) return;
    var dt = Math.min(0.25, (ts - lastFrame) / 1000);
    lastFrame = ts;
    S.carry = (S.carry || 0) + dt * Number($(".ld-speed").value);
    var whole = Math.floor(S.carry);
    if (whole) { S.carry -= whole; step(whole); render(); }
    if (S.ended) { playing = false; render(); return; }
    raf = requestAnimationFrame(frame);
  }

  $(".ld-play").addEventListener("click", function () {
    if (S.ended) reset();
    playing = !playing;
    if (playing) { lastFrame = performance.now(); raf = requestAnimationFrame(frame); }
    else cancelAnimationFrame(raf);
    render();
  });
  $(".ld-drop").addEventListener("click", function () {
    S.downUntil = S.now + DROP_FOR;
    render();
  });

  reset();
  render();
  root.classList.add("ready");
})();

// One square per wait between uploads, in the order the legend lists them.
(function () {
  var box = document.querySelector(".rb-waffle");
  if (!box) return;
  var html = "";
  box.dataset.cells.split(",").forEach(function (n, k) {
    for (var i = 0; i < Number(n); i++) html += '<i class="w' + k + '"></i>';
  });
  box.innerHTML = html;
})();
