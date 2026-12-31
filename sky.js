// Pixel stars on a low-res canvas, drawn once per resize. Seeded so the sky is the same every visit.
(function () {
  var c = document.getElementById('sky'), ctx = c.getContext('2d');
  function draw() {
    var w = c.width = Math.ceil(innerWidth / 3), h = c.height = Math.ceil(innerHeight / 3);
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05070f'); g.addColorStop(1, '#0f1733');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var s = 20261115;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    var n = Math.round(w * h / 1500);
    for (var i = 0; i < n; i++) {
      var x = Math.floor(rnd() * w), y = Math.floor(rnd() * h), a = 0.12 + rnd() * 0.4;
      ctx.fillStyle = 'rgba(244,242,226,' + a.toFixed(2) + ')';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  draw();
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(draw, 150); });
})();
