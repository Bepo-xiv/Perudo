'use strict';

/* =========================================================
   Rendu 3D des dés (WebGL2), à partir du modèle, des gravures
   et de l'éclairage préparés dans Blender (blender/dice.py).
   Les éléments HTML gardent les positions et les animations :
   à chaque image, leur pose est lue puis dessinée ici.
   Repère : x à droite, y vers le bas, z vers le joueur ; z = 0
   est le dessus d'un dé posé, le tapis est à z = -taille.
   ========================================================= */

const Dice3D = (() => {
  const M = typeof DIE_MODEL === 'undefined' ? null : DIE_MODEL;
  const DISTANCE = 850;          // de l'œil au-dessus des dés (px)
  const HOP = 6;                 // hauteur = (échelle - 1) × HOP tailles de dé

  const VERTEX = `#version 300 es
  layout(location = 0) in vec3 aPos;
  layout(location = 1) in vec3 aNormal;
  uniform mat3 uRot;
  uniform vec3 uCentre, uEye;
  uniform vec2 uView;
  uniform float uSize;
  uniform bool uGround;
  out vec3 vObj, vObjN, vWorld;
  void main() {
    vec3 p;
    if (uGround) p = vec3(uCentre.xy + aPos.xy * uSize * 4.4, -uSize);
    else p = uCentre + uRot * aPos * uSize;
    vObj = aPos; vObjN = aNormal; vWorld = p;
    float d = uEye.z - p.z;
    float n = 60.0, f = uEye.z * 3.0;
    vec2 s = (uEye.xy - uView * .5) * d + (p.xy - uEye.xy) * uEye.z;
    s /= uView * .5;
    gl_Position = vec4(s.x, -s.y, (f + n) / (f - n) * d - 2.0 * f * n / (f - n), d);
  }`;

  const FRAGMENT = `#version 300 es
  precision highp float;
  in vec3 vObj, vObjN, vWorld;
  out vec4 frag;
  uniform mat3 uRot;
  uniform vec3 uCentre, uEye, uBase, uPip, uBlast;
  uniform vec3 uSH[9];
  uniform vec2 uAtlas;
  uniform float uSize, uRadius, uRange, uSymbol, uDim, uHot, uFlash, uExposure, uShade;
  uniform bool uGround;
  uniform sampler2D uRelief, uPaint, uLight;
  const float PI = 3.14159265;
  const vec3 KEY = normalize(vec3(-2.0, -2.3, 4.6));

  float box(vec3 p) {                       // distance au dé arrondi
    vec3 q = abs(p) - (.5 - uRadius);
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - uRadius;
  }

  vec3 light(vec3 d, float level) {         // reflet du studio, niveau 0 à 2
    float u = atan(d.x, -d.y) / (2.0 * PI) + .5;
    float v = clamp(.5 - asin(clamp(d.z, -1.0, 1.0)) / PI, .006, .994);
    float a = floor(level), b = min(a + 1.0, 2.0);
    vec3 x = textureLod(uLight, vec2(u, (a + v) / 3.0), 0.0).rgb;
    vec3 y = textureLod(uLight, vec2(u, (b + v) / 3.0), 0.0).rgb;
    return mix(x * x, y * y, level - a) * uRange;
  }

  vec3 ambient(vec3 n) {
    return max(vec3(0), uSH[0] * .282095
      + .488603 * (uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x)
      + 1.092548 * (uSH[4] * n.x * n.y + uSH[5] * n.y * n.z + uSH[7] * n.x * n.z)
      + uSH[6] * .315392 * (3.0 * n.z * n.z - 1.0) + uSH[8] * .546274 * (n.x * n.x - n.y * n.y));
  }

  void ground() {
    vec3 p = (vWorld - uCentre) / uSize;
    vec2 e = abs(vObj.xy) * 2.0;
    float edge = 1.0 - smoothstep(.75, 1.0, max(e.x, e.y));
    float ao = 0.0, k = 1.0;                // ombre de contact
    for (int i = 1; i <= 4; i++) {
      float h = .13 * float(i);
      ao += k * max(0.0, h - box((p + vec3(0, 0, h)) * uRot)) ;
      k *= .72;
    }
    float s = 1.0, t = .03;                 // ombre douce de la boîte à lumière
    for (int i = 0; i < 14; i++) {
      float d = box((p + KEY * t) * uRot);
      s = min(s, .5 + .5 * d / (.30 * t));
      if (s < 0.0) break;
      t += clamp(d, .05, .3);
    }
    s = clamp(s, 0.0, 1.0);
    s = s * s * (3.0 - 2.0 * s);
    float shade = 1.0 - (1.0 - clamp(ao * .85, 0.0, .72)) * mix(.42, 1.0, s);
    float glow = uHot * exp(-2.2 * dot(p.xy, p.xy)) * edge;
    float a = shade * edge * .92 * uShade;
    frag = vec4(vec3(.55, 1.0, .16) * glow, max(a * (1.0 - glow), glow * .55));
  }

  void main() {
    if (uGround) { ground(); return; }
    vec3 a = abs(vObjN), n, u, v;           // face du dé sous ce pixel
    float tile;
    if (a.z >= a.x && a.z >= a.y) {
      if (vObjN.z > 0.0) { n = vec3(0,0,1); u = vec3(1,0,0); tile = uSymbol; }
      else { n = vec3(0,0,-1); u = vec3(-1,0,0); tile = 4.0; }
      v = vec3(0,1,0);
    } else if (a.x >= a.y) {
      if (vObjN.x > 0.0) { n = vec3(1,0,0); u = vec3(0,0,-1); tile = 0.0; }
      else { n = vec3(-1,0,0); u = vec3(0,0,1); tile = 3.0; }
      v = vec3(0,1,0);
    } else {
      u = vec3(1,0,0);
      if (vObjN.y < 0.0) { n = vec3(0,-1,0); v = vec3(0,0,1); tile = 1.0; }
      else { n = vec3(0,1,0); v = vec3(0,0,-1); tile = 2.0; }
    }
    vec3 dx = dFdx(vObj), dy = dFdy(vObj);
    vec2 uv = clamp(vec2(dot(vObj, u), dot(vObj, v)) + .5, .01, .99);
    vec2 at = (vec2(mod(tile, uAtlas.x), floor(tile / uAtlas.x)) + uv) / uAtlas;
    vec2 gx = vec2(dot(dx, u), dot(dx, v)) / uAtlas, gy = vec2(dot(dy, u), dot(dy, v)) / uAtlas;
    vec3 r = textureGrad(uRelief, at, gx, gy).rgb;
    float paint = textureGrad(uPaint, at, gx, gy).r;
    vec2 bump = (r.xy * 2.0 - 1.004) * vec2(1, -1);
    vec3 N = normalize(uRot * normalize(normalize(vObjN) + (u * bump.x + v * bump.y) * 1.15));
    vec3 V = normalize(uEye - vWorld);
    float nv = clamp(dot(N, V), 0.0, 1.0);

    float floorAO = mix(.62, 1.0, smoothstep(-1.0, -.35, vWorld.z / uSize));
    float ao = r.b * floorAO;
    vec3 albedo = mix(uBase, uPip, paint);
    vec3 col = albedo * ambient(N) * ao;
    // Résine légèrement translucide : la lumière ressort sur les arêtes.
    col += uBase * uBase * (1.0 - paint) * pow(1.0 - nv, 2.0) * .22 * ambient(vec3(0, 0, 1));
    float fresnel = .034 + .6 * pow(1.0 - nv, 5.0) * mix(1.0, .2, paint);
    col += light(reflect(-V, N), mix(.55, 1.7, paint)) * fresnel * ao * ao;
    col *= uExposure;
    col *= mix(1.0, .62, uDim * (1.0 - smoothstep(.35, .85, N.z)));

    vec3 L = uBlast - vWorld;               // lueur de l'explosion
    float dist = length(L) / 260.0;
    col += uFlash * vec3(1.0, .52, .16) * (albedo * max(dot(N, normalize(L)), 0.0) * 1.6 + fresnel * .8) / (1.0 + dist * dist);
    col += uHot * vec3(.45, 1.0, .10) * (.10 + pow(1.0 - nv, 2.0) * 1.2);

    col = mix(col, 1.0 - exp(-col * 1.25), .55);
    frag = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
  }`;

  let canvas = null;
  let gl = null;
  let loc = null;
  let vaoDie = null;
  let vaoGround = null;
  let images = null;
  let count = 0;
  let source = null;             // () => { slots, size, logo, base, pip, eye, busy }
  let raf = 0;
  let still = 0;
  let last = '';
  let lastTime = 0;
  let blast = null;              // { x, y, start }

  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
  const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

  function program() {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`Dice3D : ${gl.getProgramInfoLog(p)} ${log}`);
    }
    return p;
  }

  function attribute(index, data, type, normalized) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 3, type, normalized, 0, 0);
  }

  function texture(unit, img, mips) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mips ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (!mips) return;
    gl.generateMipmap(gl.TEXTURE_2D);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  function setup() {
    const p = program();
    gl.useProgram(p);
    loc = new Proxy({}, { get: (c, k) => (k in c ? c[k] : (c[k] = gl.getUniformLocation(p, k))) });
    vaoDie = gl.createVertexArray();
    gl.bindVertexArray(vaoDie);
    attribute(0, bytes(M.position), gl.SHORT, true);
    attribute(1, bytes(M.normal), gl.SHORT, true);
    const index = bytes(M.index);
    count = index.byteLength / 2;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    vaoGround = gl.createVertexArray();
    gl.bindVertexArray(vaoGround);
    attribute(0, new Float32Array([-.5, -.5, 0, .5, -.5, 0, -.5, .5, 0, .5, .5, 0]), gl.FLOAT, false);
    images.forEach((img, i) => texture(i, img, i < 2));
    ['uRelief', 'uPaint', 'uLight'].forEach((n, i) => gl.uniform1i(loc[n], i));
    gl.uniform3fv(loc['uSH[0]'], M.sh.flat());
    gl.uniform2f(loc.uAtlas, M.cols, M.rows);
    gl.uniform1f(loc.uRadius, M.radius);
    gl.uniform1f(loc.uRange, M.range);
    // Exposition : une face posée bien à plat garde la couleur choisie.
    const sh = M.sh;
    const top = [0, 1, 2].map((c) => sh[0][c] * .282095 + sh[2][c] * .488603 + sh[6][c] * .630784);
    gl.uniform1f(loc.uExposure, 1.12 / (top[0] * .3 + top[1] * .6 + top[2] * .1));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /* Pose d'un dé, lue sur ses éléments HTML en cours d'animation. */
  function pose(slot, size) {
    const place = slot.firstElementChild;
    const cube = place.querySelector('.cube');
    const m = new DOMMatrix(getComputedStyle(slot).transform);
    const q = new DOMMatrix(getComputedStyle(place).transform)
      .multiply(new DOMMatrix(getComputedStyle(cube).transform));
    const rot = [q.m11, q.m12, q.m13, q.m21, q.m22, q.m23, q.m31, q.m32, q.m33];
    const scale = Math.hypot(m.m11, m.m12);
    // Un dé qui tourne repose sur son coin le plus bas.
    const reach = (Math.abs(rot[2]) + Math.abs(rot[5]) + Math.abs(rot[8])) * (.5 - M.radius) + M.radius;
    const lift = Math.max(0, scale - 1) * HOP;
    return {
      x: slot.offsetLeft + size / 2 + m.m41, y: slot.offsetTop + size / 2 + m.m42,
      z: (reach - 1 + lift) * size, rot,
      settled: cube.classList.contains('settled'), hot: slot.classList.contains('hot'),
    };
  }

  function frame(now) {
    raf = 0;
    if (!gl || gl.isContextLost()) return;
    const s = source();
    const dt = Math.max(0, Math.min(100, now - lastTime));   // l'image peut être datée d'avant le réveil
    lastTime = now;
    const poses = s.slots.map((el) => {
      const p = pose(el, s.size);
      const step = dt / 350;
      const near = (from, to) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));
      el.dim = near(el.dim === undefined ? +p.settled : el.dim, +p.settled);
      el.hot3d = near(el.hot3d || 0, +p.hot);
      p.dim = el.dim;
      p.hot = el.hot3d;
      return p;
    });
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const flash = blast ? Math.exp(-(now - blast.start) / 520) * 5 : 0;
    // Pendant l'explosion, les ombres au sol s'effacent : le nuage est devant.
    const age = blast ? now - blast.start : Infinity;
    const shade = Math.min(1, Math.max(1 - age / 120, (age - 1500) / 700, 0));
    if (age > 2600) blast = null;

    const key = JSON.stringify([poses, s.size, s.logo, s.base, s.eye, w, h, flash, shade]);
    still = key === last && !s.busy ? still + 1 : 0;
    if (key !== last) {
      last = key;
      draw(s, poses, w, h, dpr, flash, shade);
    }
    if (still < 20) raf = requestAnimationFrame(frame);
  }

  function draw(s, poses, w, h, dpr, flash, shade) {
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(loc.uView, w, h);
    gl.uniform3f(loc.uEye, s.eye.x, s.eye.y, DISTANCE);
    gl.uniform3fv(loc.uBase, linear(s.base));
    gl.uniform3fv(loc.uPip, linear(s.pip));
    gl.uniform1f(loc.uSize, s.size);
    gl.uniform1f(loc.uSymbol, 5 + M.faces.indexOf(s.logo));
    gl.uniform1f(loc.uFlash, flash);
    gl.uniform1f(loc.uShade, shade);
    if (blast) gl.uniform3f(loc.uBlast, blast.x, blast.y, 90);
    const seen = poses.map((p) => ({ ...p, x: p.x + s.left, y: p.y + s.top }))
      .filter((p) => p.x < w + s.size * .5 + 8 && p.y < h + s.size * .5 + 8)
      .sort((a, b) => a.z - b.z);
    for (const ground of [true, false]) {
      gl.uniform1i(loc.uGround, ground ? 1 : 0);
      gl.bindVertexArray(ground ? vaoGround : vaoDie);
      gl[ground ? 'disable' : 'enable'](gl.DEPTH_TEST);
      for (const p of seen) {
        gl.uniformMatrix3fv(loc.uRot, false, p.rot);
        gl.uniform3f(loc.uCentre, p.x, p.y, p.z);
        gl.uniform1f(loc.uDim, p.dim);
        gl.uniform1f(loc.uHot, p.hot);
        // En vol, un dé passe devant l'autre au lieu de le traverser.
        if (!ground) gl.clear(gl.DEPTH_BUFFER_BIT);
        if (ground) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        else gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      }
    }
  }

  function wake() {
    still = 0;
    if (gl && images && !raf) {
      lastTime = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  /* Démarre le rendu. onFail est appelé si le téléphone ne peut pas suivre. */
  function start(getScene, onFail) {
    if (!M) return false;
    source = getScene;
    canvas = document.createElement('canvas');
    canvas.className = 'dice3d';
    canvas.setAttribute('aria-hidden', 'true');
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return false;
    document.body.appendChild(canvas);
    const fail = (err) => {
      console.warn(err);
      cancelAnimationFrame(raf);
      canvas.remove();
      gl = null;
      onFail();
    };
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      try { last = ''; setup(); wake(); } catch (err) { fail(err); }
    });
    Promise.all(['relief', 'paint', 'light'].map((n) => {
      const img = new Image();
      img.src = `dice/${n}.png`;
      return img.decode().then(() => img);
    })).then((list) => {
      images = list;
      setup();
      wake();
    }).catch(fail);
    return true;
  }

  return {
    start,
    wake,
    distance: DISTANCE,
    hop: HOP,
    active: () => !!gl,
    has: (logo) => !!M && M.faces.includes(logo),
    flash: (x, y) => { blast = { x, y, start: performance.now() }; wake(); },
  };
})();
