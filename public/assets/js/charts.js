/* 轻量 SVG 图表：柱状、组合（柱+线）、环形、迷你趋势 */
(function (w) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  function niceMax(v) {
    if (!v || v <= 0) return 1000;
    var exp = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / exp;
    var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * exp;
  }

  function fmtAxis(v) {
    if (Math.abs(v) >= 10000) {
      var wv = v / 10000;
      return (wv >= 100 ? wv.toFixed(0) : wv.toFixed(1).replace(/\.0$/, '')) + '万';
    }
    return String(Math.round(v));
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /**
   * 组合图：柱（回款）+ 折线（收入）
   * @param {HTMLElement} host
   * @param {{labels:string[], bars:number[], line:number[], barName:string, lineName:string}} opt
   */
  function combo(host, opt) {
    if (!host) return;
    var labels = opt.labels || [];
    var bars = opt.bars || [];
    var line = opt.line || [];
    var W = 720, H = 260;
    var padL = 48, padR = 14, padT = 22, padB = 34;
    var innerW = W - padL - padR;
    var innerH = H - padT - padB;
    var maxV = niceMax(Math.max.apply(null, bars.concat(line, [1])) * 1.15);
    var n = labels.length || 1;
    var slot = innerW / n;
    var barW = Math.min(30, slot * 0.34);

    var g = [];
    // 网格与 y 轴
    for (var i = 0; i <= 4; i++) {
      var y = padT + (innerH / 4) * i;
      var val = maxV - (maxV / 4) * i;
      g.push('<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#eae5d8" stroke-width="1" stroke-dasharray="' + (i === 4 ? '0' : '3 4') + '"/>');
      g.push('<text x="' + (padL - 9) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10.5" fill="#98a09a" font-family="var(--font)">' + fmtAxis(val) + '</text>');
    }

    // 柱
    var pts = [];
    bars.forEach(function (v, idx) {
      var cx = padL + slot * idx + slot / 2;
      var h = maxV ? (v / maxV) * innerH : 0;
      var x = cx - barW / 2;
      var y = padT + innerH - h;
      g.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(h, 1).toFixed(1) + '" rx="4" fill="url(#barGrad)"><title>' + esc(labels[idx]) + ' ' + (opt.barName || '') + '：' + fmtAxis(v) + '</title></rect>');
      pts.push([cx, padT + innerH - (maxV ? (line[idx] / maxV) * innerH : 0)]);
    });

    // 折线
    if (line.length) {
      var d = pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      var areaD = d + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + (padT + innerH) + ' L' + pts[0][0].toFixed(1) + ',' + (padT + innerH) + ' Z';
      g.push('<path d="' + areaD + '" fill="url(#lineGrad)" opacity=".5"/>');
      g.push('<path d="' + d + '" fill="none" stroke="#b0884c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
      pts.forEach(function (p, i) {
        g.push('<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" fill="#fff" stroke="#b0884c" stroke-width="2"><title>' + esc(labels[i]) + ' ' + (opt.lineName || '') + '：' + fmtAxis(line[i]) + '</title></circle>');
      });
    }

    // x 轴标签
    labels.forEach(function (lb, idx) {
      var cx = padL + slot * idx + slot / 2;
      g.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" fill="#8b948d" font-family="var(--font)">' + esc(lb) + '</text>');
    });

    host.innerHTML = '<svg class="chart-box" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.aria || '趋势图') + '" style="width:100%;height:auto;display:block">' +
      '<defs>' +
      '<linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f5847"/><stop offset="1" stop-color="#6b8f78"/></linearGradient>' +
      '<linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8c08c" stop-opacity=".55"/><stop offset="1" stop-color="#d8c08c" stop-opacity="0"/></linearGradient>' +
      '</defs>' + g.join('') + '</svg>';
  }

  /**
   * 环形图
   * @param {HTMLElement} host
   * @param {{items:{label:string,value:number,color:string}[], centerLabel:string, centerValue:string}} opt
   */
  function donut(host, opt) {
    if (!host) return;
    var items = (opt.items || []).filter(function (i) { return i.value > 0; });
    var total = items.reduce(function (s, i) { return s + i.value; }, 0);
    var W = 220, H = 220, cx = 110, cy = 110, R = 84, r = 58;
    var g = [];
    var angle = -Math.PI / 2;
    if (!total) {
      g.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="#eee9dd" stroke-width="' + (R - r) + '"/>');
    } else {
      items.forEach(function (it) {
        var sweep = (it.value / total) * Math.PI * 2;
        var a1 = angle;
        var a2 = angle + sweep;
        var large = sweep > Math.PI ? 1 : 0;
        var x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
        var x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
        var x3 = cx + r * Math.cos(a2), y3 = cy + r * Math.sin(a2);
        var x4 = cx + r * Math.cos(a1), y4 = cy + r * Math.sin(a1);
        g.push('<path d="M' + x1.toFixed(1) + ',' + y1.toFixed(1) +
          ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' + x2.toFixed(1) + ',' + y2.toFixed(1) +
          ' L' + x3.toFixed(1) + ',' + y3.toFixed(1) +
          ' A' + r + ',' + r + ' 0 ' + large + ' 0 ' + x4.toFixed(1) + ',' + y4.toFixed(1) + ' Z" fill="' + it.color + '" opacity=".92"><title>' + esc(it.label) + '：' + fmtAxis(it.value) + '</title></path>');
        angle = a2;
      });
    }
    g.push('<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="20" font-weight="700" fill="#14342b" font-family="var(--font)">' + esc(opt.centerValue || '') + '</text>');
    g.push('<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="10.5" fill="#98a09a" font-family="var(--font)">' + esc(opt.centerLabel || '') + '</text>');
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.aria || '占比图') + '" style="width:100%;max-width:220px;height:auto;display:block;margin:0 auto">' + g.join('') + '</svg>';
  }

  /** 迷你柱（表格内趋势） */
  function spark(values, color) {
    var max = Math.max.apply(null, values.concat([1]));
    var bars = values.map(function (v, i) {
      var h = Math.max(2, Math.round((v / max) * 24));
      return '<rect x="' + (i * 6) + '" y="' + (26 - h) + '" width="4" height="' + h + '" rx="1.5" fill="' + (color || '#3c6b55') + '" opacity="' + (0.35 + (i / values.length) * 0.65).toFixed(2) + '"/>';
    }).join('');
    return '<svg width="' + (values.length * 6) + '" height="28" viewBox="0 0 ' + (values.length * 6) + ' 28" aria-hidden="true">' + bars + '</svg>';
  }

  w.Charts = { combo: combo, donut: donut, spark: spark, fmtAxis: fmtAxis };
})(window);
