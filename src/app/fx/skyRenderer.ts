/**
 * El atardecer pintado en la GPU: cielo, sol, nubes iluminadas desde abajo, montes con bruma, gaviotas
 * y el agua, que refleja todo eso, se ondula y brilla en el camino del sol.
 * Toma los colores, el horizonte y el sol de la escena CSS que hay debajo (la que se ve sin WebGL),
 * así sigue igual el reparto de la portada en móvil y ordenador, y el sol que baja con el scroll.
 */

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;    // tamaño en px CSS
uniform float uPx;    // px del lienzo por px CSS
uniform float uHz;    // altura del horizonte desde arriba
uniform vec3 uSun;    // centro y radio del sol
uniform float uT;
uniform float uSc;    // cuánto se ha bajado por la página (0..1)
uniform float uBirds;
uniform vec3 k1, k2, k3, k4, ksun, ksea, kdeep;
out vec4 o;

float h11(float n) { return fract(sin(n) * 43758.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < OCT; i++) { s += a * vn(p); p = m * p; a *= .5; }
  return s;
}
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h11(i), h11(i + 1.), f); }
float ridge(float x) {
  float s = 0., a = .5;
  for (int i = 0; i < OCT; i++) { s += a * (1. - abs(n1(x) * 2. - 1.)); x *= 2.07; a *= .5; }
  return s;
}
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }

vec3 grad(float t) {
  vec3 c = mix(k1, k2, smoothstep(0., .42, t));
  c = mix(c, k3, smoothstep(.42, .78, t));
  return mix(c, k4, smoothstep(.78, 1., t));
}

// Nubes alargadas, que van a la deriva y cambian de forma despacio.
float clouds(vec2 p) {
  float t = p.y / uHz;
  float band = smoothstep(.06, .3, t) * (1. - smoothstep(.6, .9, t));
  if (band < .001) return 0.;
  vec2 q = vec2(p.x / 430. + uT * .011, p.y / 58.);
  float w = fbm(q * .55 + vec2(uT * .006, 3.));
  float d = fbm(q + vec2(w * 1.4, w * .5));
  return smoothstep(.5, .8, d) * band;
}

vec3 sky(vec2 p, bool birds) {
  bool refl = !birds;
  float t = clamp(p.y / uHz, 0., 1.);
  vec3 c = grad(t);
  // Esquina de arriba a la izquierda más oscura: deja leer el logo.
  float diag = 1. - smoothstep(0., .55, p.x / uRes.x * .85 + t * .5);
  c = mix(c, k1, diag * .5);

  vec2 sd = p - uSun.xy;
  float r = uSun.z;
  float d = length(sd * vec2(1., 1.2)) / r;
  vec3 glow = mix(k4, ksun, .55);
  c += glow * (exp(-d * 1.25) * (refl ? .3 : .5) + exp(-d * .33) * .2);
  // Bruma caliente sobre el horizonte, más fuerte bajo el sol.
  float hz = exp(-(uHz - p.y) / (uHz * .07));
  float under = exp(-abs(p.x - uSun.x) / (uRes.x * .33));
  c = mix(c, mix(k4, ksun, .45 * under), hz * (.35 + .3 * under));

  // El sol: arriba más claro, abajo más rojo, y tiembla un poco cerca del agua por el calor.
  float heat = smoothstep(r * .6, 0., uHz - p.y) * sin(p.y * .55 + uT * 4.) * 1.3;
  float ds = length(p + vec2(heat, 0.) - uSun.xy) / r;
  float edge = 1. - smoothstep(1. - 1.8 / r, 1., ds);
  if (edge > 0. && !refl) {
    float v = (p.y - uSun.y) / r;
    vec3 sc = mix(ksun * 1.06, mix(ksun, k4, .8), smoothstep(-.7, .95, v));
    sc += .07 * (1. - ds * ds);
    c = mix(c, sc, edge);
  }

  // Nubes: oscuras por arriba, encendidas por el borde que mira al sol.
  // En el móvil el reflejo va sin nubes y su luz no se calcula con una segunda muestra: cuesta la mitad.
  float cd = (LOWQ && refl) ? 0. : clouds(p);
  if (cd > .002) {
    vec2 dir = normalize(uSun.xy - p + vec2(.001));
    float lit = LOWQ ? .35 + .4 * smoothstep(.2, .9, cd) * (1. - t) : clamp((cd - clouds(p + dir * 9.)) * 2.4 + .1, 0., 1.);
    float prox = exp(-length(sd) / (r * 2.6));
    vec3 dark = mix(mix(k1, k2, .5), k3, .3 * t) * .8;
    vec3 cc = mix(dark, mix(k4, ksun, .65), clamp(lit * .85 + prox * .9, 0., 1.));
    c = mix(c, cc, cd * .88);
  }

  // Montes: una sierra lejana con bruma y otra más cerca a los lados, con el borde tocado por el sol.
  float x = p.x;
  float far = uHz - uHz * (.025 + .09 * pow(ridge(x * .0042 + 3.1), 1.7));
  float side = smoothstep(.05, .45, abs(x - uSun.x) / uRes.x);
  float near = uHz - uHz * (.01 + .07 * ridge(x * .0068 + 11.) * side);
  float mf = smoothstep(far - 1., far + 1., p.y);
  vec3 farC = mix(mix(k2, k4, .55), k3, .25);
  farC = mix(farC, mix(k4, ksun, .3), clamp((p.y - far) / max(uHz - far, 1.), 0., 1.) * .45);
  farC += mix(k4, ksun, .6) * .5 * exp(-max(p.y - far, 0.) / 2.) * under;
  c = mix(c, farC, mf);
  float mn = smoothstep(near - 1., near + 1., p.y);
  vec3 nearC = mix(k1, k3, .3) * .88;
  nearC += mix(k4, ksun, .5) * .3 * exp(-max(p.y - near, 0.) / 1.8) * under;
  c = mix(c, nearC, mn);

  // Gaviotas que cruzan despacio batiendo las alas.
  if (birds && uBirds > 0.) {
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float bx = (fract(uT * (.011 + .004 * fi) + fi * .29) * 1.4 - .2) * uRes.x;
      float by = uHz * (.16 + .1 * fi) + sin(uT * .5 + fi * 2.3) * uHz * .025;
      float s = (8. - fi * 1.4) * clamp(uRes.x / 1400., .7, 1.15);
      vec2 q = (p - vec2(bx, by)) / s;
      if (abs(q.x) > 3. || abs(q.y) > 2.) continue;
      q.x = abs(q.x);
      float fl = sin(uT * 6.5 + fi * 1.7);
      vec2 e = vec2(1., -.15 - .45 * fl);
      float dd = min(seg(q, vec2(0.), e), seg(q, e, vec2(1.9, .25 - .55 * fl))) * s - .7;
      c = mix(c, mix(k1, vec3(0.), .45), (1. - smoothstep(0., 1., dd)) * .85);
    }
  }
  return c;
}

vec3 sea(vec2 p) {
  float dy = p.y - uHz;
  float H2 = max(uRes.y - uHz, 1.);
  // Distancia al punto de agua que se ve en este pixel (perspectiva) y lo que mide un pixel allí.
  float k = 1. / (dy / uRes.y * 3. + .006);
  float fp = k * k * 3. / uRes.y;
  vec2 w = vec2((p.x - uSun.x) / uRes.y * k * .9, k);

  // Olas: varias familias casi paralelas a la orilla, que vienen hacia nosotros.
  vec2 g = vec2(0.);
  for (int i = 0; i < WAVES; i++) {
    float fi = float(i);
    float f = 1.7 * pow(1.62, fi);
    float an = (h11(fi * 7.1) - .5) * .9;
    vec2 dir = vec2(sin(an), cos(an));
    float a = .055 / f * clamp(1.4 - f * fp * .55, 0., 1.);
    float ph = dot(dir, w) * f - uT * sqrt(f) * 1.25 + fi * 1.9;
    g += dir * f * a * cos(ph);
  }
  // Rizos finos de viento.
  vec2 nq = w * vec2(5., 2.2) + vec2(0., -uT * 1.4);
  float e = .05;
  float n0 = vn(nq);
  g += vec2(vn(nq + vec2(e, 0.)) - n0, vn(nq + vec2(0., e)) - n0) / e * .012 * clamp(1. - fp * 3., 0., 1.);
  float calm = 1. / (1. + k * .05);
  vec2 n = g * (.55 + .45 * calm);

  // Reflejo del cielo (con sol, nubes y montes) movido por las olas.
  float ry = uHz - dy * .94 - n.y * (6. + dy * .9);
  float rx = p.x + n.x * (10. + dy * .35);
  vec3 refl = sky(vec2(rx, clamp(ry, 0., uHz - .5)), false);
  refl = mix(refl, refl * vec3(.92, .96, 1.), .3);

  float fres = mix(.95, .3, smoothstep(0., H2 * .85, dy));
  vec3 deepC = mix(mix(ksea, k4, .12), kdeep, smoothstep(0., H2 * .8, dy));
  vec3 c = mix(deepC, refl, fres);
  // Las caras de las olas que miran al cielo brillan un poco y las otras se oscurecen: se ve el oleaje.
  float sl = clamp(-n.y * 3.2 + n.x * .8, -1., 1.);
  c *= 1. + sl * (.16 - .06 * fres);
  c += mix(k3, ksun, .4) * max(sl, 0.) * .05 * (1. - smoothstep(0., H2, dy) * .5);

  // Camino del sol: destellos que bailan sobre las crestas.
  float vis = clamp((uHz - (uSun.y - uSun.z)) / uSun.z, 0., 1.);
  float cx = abs(p.x - uSun.x + n.x * dy * .7);
  float wid = uSun.z * (.42 + dy / uRes.y * .9);
  float path = exp(-cx * cx / (wid * wid));
  // Destellos con tamaño casi fijo en pantalla: más anchos que altos, como en el agua de verdad.
  vec2 gq = vec2((p.x - uSun.x) / (2.6 + dy * .045) + n.x * 9., log(dy + 1.) * 34. - uT * 2.2 + n.y * 6.);
  float sp = smoothstep(.62, .93, vn(gq) * .65 + vn(gq * 2.3 + 7.) * .35 + clamp(length(n), 0., .25));
  sp *= .45 + .55 * smoothstep(.25, .7, vn(vec2(gq.x * .15, gq.y * .08 + uT * .3)));
  float near = 1. - smoothstep(0., H2, dy);
  c += mix(ksun, vec3(1.), .3) * path * (sp * 1.3 + .1 * near) * (.35 + .65 * near) * vis;
  // Línea de luz justo en el horizonte.
  c += mix(k4, ksun, .6) * exp(-dy / 1.6) * .3;
  return c;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uPx - gl_FragCoord.y) / uPx;
  vec3 c = p.y < uHz ? sky(p, true) : sea(p);
  c = mix(c, kdeep, uSc * .55);
  c += (h21(gl_FragCoord.xy + fract(uT)) - .5) / 255.;
  o = vec4(clamp(c, 0., 1.), 1.);
}`

const NAMES = ['k1', 'k2', 'k3', 'k4', 'ksun', 'ksea', 'kdeep'] as const
const VARS: Record<(typeof NAMES)[number], string> = {
  k1: '--k1', k2: '--k2', k3: '--k3', k4: '--k4', ksun: '--ksun', ksea: '--ksea', kdeep: '--deep',
}

let probe: CanvasRenderingContext2D | null = null
/** Cualquier color CSS a [r,g,b] de 0 a 1. */
function rgb(css: string): number[] {
  probe ??= document.createElement('canvas').getContext('2d')
  if (!probe) return [0, 0, 0]
  probe.fillStyle = '#000'
  probe.fillStyle = css.trim() || '#000'
  const s = probe.fillStyle as string
  if (s.startsWith('#')) return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255)
  const m = s.match(/[\d.]+/g) ?? ['0', '0', '0']
  return m.slice(0, 3).map((v) => +v / 255)
}

export function startSky(cv: HTMLCanvasElement, host: HTMLElement, calm: boolean) {
  const ctx = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!ctx) return null
  const gl: WebGL2RenderingContext = ctx
  const coarse = matchMedia('(pointer: coarse)').matches
  const low = coarse
  const sh =(type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  let prog: WebGLProgram
  try {
    prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
    // En el móvil, menos capas de ruido y de olas: se nota poco y cuesta mucho menos.
    const q = low ? '#define OCT 3\n#define WAVES 4\nconst bool LOWQ = true;\n' : '#define OCT 5\n#define WAVES 6\nconst bool LOWQ = false;\n'
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG.replace('precision highp float;\n', 'precision highp float;\n' + q)))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link')
  } catch (e) {
    console.warn('Cielo WebGL desactivado:', e)
    return null
  }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)
  const u = {
    res: U('uRes'), px: U('uPx'), hz: U('uHz'), sun: U('uSun'), t: U('uT'), sc: U('uSc'), birds: U('uBirds'),
    ...Object.fromEntries(NAMES.map((n) => [n, U(n)])),
  } as Record<string, WebGLUniformLocation | null>

  // El cielo es suave: en el móvil se pinta a menos resolución y el navegador lo escala sin que se note.
  const quality = coarse ? 0.45 : 0.8
  // Colores actuales y hacia dónde van (al cambiar de sabor se funden en algo más de un segundo).
  const cur: Record<string, number[]> = {}
  const want: Record<string, number[]> = {}
  let scene: Element | null = null
  const stage = host.closest<HTMLElement>('.stage')
  const root = document.documentElement

  let w = 0, h = 0, px = 1
  const resize = () => {
    const r = cv.getBoundingClientRect()
    w = Math.max(1, r.width)
    h = Math.max(1, r.height)
    px = Math.min(devicePixelRatio || 1, 1.5) * quality
    cv.width = Math.round(w * px)
    cv.height = Math.round(h * px)
    gl.viewport(0, 0, cv.width, cv.height)
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(cv)

  let visible = true
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
  io.observe(cv)

  let raf = 0
  let last = performance.now()
  let t = 20
  let dead = false
  let lastKey = ''

  function frame(now: number) {
    if (dead) return
    raf = requestAnimationFrame(frame)
    // En el móvil, 30 imágenes por segundo bastan para un agua tranquila.
    if (coarse && now - last < 30) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    // La portada no se pinta mientras el aviso de edad la tapa; la puerta sí.
    if (!visible || document.hidden || (stage && !root.matches('.adulto, .entrando'))) return

    const on = host.querySelector('.scene.on')
    if (!on) return
    if (on !== scene) {
      const first = !scene
      scene = on
      const cs = getComputedStyle(on)
      for (const n of NAMES) {
        want[n] = rgb(cs.getPropertyValue(VARS[n]))
        if (first) cur[n] = [...want[n]]
      }
    }
    const f = Math.min(1, dt * 3.2)
    for (const n of NAMES) cur[n] = cur[n].map((v, i) => v + (want[n][i] - v) * f)

    const cr = cv.getBoundingClientRect()
    const sea = on.querySelector('.sea')?.getBoundingClientRect()
    const sun = on.querySelector('.sun')?.getBoundingClientRect()
    if (!sea || !sun) return
    if (!calm) t += dt
    else {
      // En calma no hay nada que mover: solo se repinta si cambia algo (tamaño, sabor, scroll).
      const key = [w, h, sea.top - cr.top, sun.top - cr.top, sun.left - cr.left, stage?.style.getPropertyValue('--sc'), ...NAMES.map((n) => cur[n].map((v) => v.toFixed(3)).join())].join('|')
      if (key === lastKey) return
      lastKey = key
    }

    gl.uniform2f(u.res, w, h)
    gl.uniform1f(u.px, px)
    gl.uniform1f(u.hz, sea.top - cr.top)
    gl.uniform3f(u.sun, sun.left + sun.width / 2 - cr.left, sun.top + sun.height / 2 - cr.top, sun.width / 2)
    gl.uniform1f(u.t, t)
    gl.uniform1f(u.sc, stage ? parseFloat(stage.style.getPropertyValue('--sc') || '0') : 0)
    gl.uniform1f(u.birds, calm ? 0 : 1)
    for (const n of NAMES) gl.uniform3fv(u[n], cur[n])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  raf = requestAnimationFrame(frame)

  return () => {
    dead = true
    cancelAnimationFrame(raf)
    ro.disconnect()
    io.disconnect()
    gl.deleteBuffer(buf)
    gl.deleteProgram(prog)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
