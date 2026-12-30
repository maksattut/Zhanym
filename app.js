(() => {
"use strict";
const C = window.CARD, $ = id => document.getElementById(id), root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const N = C.songs.length, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

/* ───────── Свет: картинка сцены разложена на слои, у каждого огня свой ───────── */
const cv = $("view"), gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
if (!gl) document.body.style.background = "#0d1733 url(img/preview.jpg) center/cover";

const COVER = `
uniform vec2 uRes,uPar;uniform vec4 uView;
vec2 toImg(vec2 s){return uView.xy+(s-.5)*uView.zw;}`;
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D tMoon,tGeo,tL1,tL2,tL3,tL4,tL5,tTree,tHouse,tMask,tFrost;
uniform float uT,uFrost,uMax[8],uI[8];uniform vec3 uFlash;out vec4 o;${COVER}
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 dec(vec3 c,float m){return pow(c,vec3(2.2))*m;}
vec3 scene(vec2 u,float l){
  vec3 c=dec(textureLod(tMoon,u,l).rgb,uMax[0]);
  c*=1.+uFlash*9.;
  c*=uI[0];
  float k=max(l-1.,0.);
  c+=dec(textureLod(tL1,u,k).rgb,uMax[1])*uI[1]+dec(textureLod(tL2,u,k).rgb,uMax[2])*uI[2]
    +dec(textureLod(tL3,u,k).rgb,uMax[3])*uI[3]+dec(textureLod(tL4,u,k).rgb,uMax[4])*uI[4]
    +dec(textureLod(tL5,u,k).rgb,uMax[5])*uI[5]+dec(textureLod(tTree,u,k).rgb,uMax[6])*uI[6]
    +dec(textureLod(tHouse,u,k).rgb,uMax[7])*uI[7];
  return c;}
vec3 cur(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 aces(vec3 x){x*=1.9;float p=max(x.r,max(x.g,max(x.b,1e-4)));
  vec3 r=mix(x/p,vec3(1.,.93,.8),smoothstep(1.5,16.,p)*.85);
  return pow(mix(cur(x),cur(vec3(p))*r,.7),vec3(1./2.2));}
void main(){
  vec2 s=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes;
  vec2 u=toImg(s);float d=textureLod(tGeo,u,2.).r;u+=uPar*(d-.3);
  vec2 g=texture(tGeo,u).rg;
  vec3 c=scene(u,0.);
  // небо: градиент, звёзды, дымка над лесом
  float sky=g.g;
  if(sky>.01){
    float y=clamp(u.y/.36,0.,1.);
    c*=mix(1.,mix(.34,1.25,y*y),sky);
    vec2 q=u*vec2(.8,1.)*150.,id=floor(q);float r=h(id);
    vec2 f=fract(q)-.5-(vec2(h(id+7.),h(id+13.))-.5)*.7;
    float st=step(.86,r)*pow(h(id+3.),5.)*1.6+step(.86,r)*.09;
    st*=.72+.28*sin(uT*(1.+3.*h(id+5.))+r*60.);
    c+=sky*st*exp(-dot(f,f)*70.)*mix(vec3(.7,.82,1.),vec3(1.,.86,.7),h(id+9.))*(1.-y*.7);
    c+=sky*uFlash*.05;
  }
  // морозная дымка
  float fog=(1.-sky)*smoothstep(.5,.05,g.r)*.5;
  c=mix(c,c*.6+vec3(.022,.036,.078)*(uI[0])*(1.+uFlash*5.),fog);
  c=aces(c);
  // иней на стекле
  if(uFrost>.001){
    float asp=uRes.x/uRes.y;vec2 fu=s*vec2(asp,1.)*1.55;
    float fr=texture(tFrost,fu).r,m=texture(tMask,s).a;
    vec2 e=vec2(2.5)/uRes;
    float mx=texture(tMask,s+vec2(e.x,0)).a-texture(tMask,s-vec2(e.x,0)).a,my=texture(tMask,s+vec2(0,e.y)).a-texture(tMask,s-vec2(0,e.y)).a;
    float edge=distance(s*vec2(asp,1.),vec2(asp,1.)*.5);
    float melt=smoothstep(0.,.35,uFrost*1.7-(1.-fr)*.7-(.75-edge)*.35);
    m*=melt;
    vec2 jit=(vec2(texture(tFrost,fu*1.7).r,texture(tFrost,fu*1.7+.37).r)-.5)*.03;
    vec3 b=(aces(scene(u+jit,4.6))+aces(scene(u-jit*1.6+.012,5.2)))*.5;
    vec3 ice=mix(b*.5+vec3(.27,.35,.50),vec3(.86,.92,1.),pow(fr,1.2)*.72);
    c*=mix(1.,.8,melt);
    c=mix(c,ice,m*.985);
    c+=clamp(-(mx*.6+my)*.55,-.08,.16)*vec3(.75,.85,1.)*melt;
  }
  vec2 v=s-.5;c*=1.-dot(v,v)*.42;
  c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.014;
  o=vec4(c,1);}`;
// Снег: каждая снежинка сама знает, каким фонарём она освещена
const SVS = `#version 300 es
precision highp float;uniform float uT,uDpr,uI[8],uMax[8];uniform sampler2D tL1,tL2,tL3,tL4,tL5,tTree,tHouse;out vec4 vC;${COVER}
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
vec3 dec(sampler2D t,vec2 u,float m,float i){return i<.01?vec3(0):pow(textureLod(t,u,3.).rgb,vec3(2.2))*m*i;}
void main(){float i=float(gl_VertexID),z=pow(h(i+.7),2.2);
  float sp=mix(.028,.12,z);vec2 p=vec2(h(i),fract(h(i+3.3)+uT*sp));
  p.x=fract(p.x+sin(uT*.35+i)*.018*(1.+z)+uT*.006*(1.+z*2.))*1.1-.05;p.y=p.y*1.1-.05;
  p+=uPar*z*3.;
  vec2 u=toImg(p);
  vec3 l=dec(tL1,u,uMax[1],uI[1])+dec(tL2,u,uMax[2],uI[2])+dec(tL3,u,uMax[3],uI[3])+dec(tL4,u,uMax[4],uI[4])+dec(tL5,u,uMax[5],uI[5])+dec(tTree,u,uMax[6],uI[6])+dec(tHouse,u,uMax[7],uI[7]);
  float near=smoothstep(.72,1.,z);
  vC=vec4(vec3(.52,.62,.86)*.8+min(l*3.,vec3(1.)),mix(.75,.2,near));
  gl_PointSize=(mix(1.6,4.6,z)+near*15.)*uDpr;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}`;
const SFS = `#version 300 es
precision mediump float;in vec4 vC;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;float a=vC.a*smoothstep(1.,.15,r);o=vec4(vC.rgb*a,a);}`;
// Салют: разлёт считается формулой, деревья его закрывают
const TR = 14, SP = 110;
const BVS = `#version 300 es
precision highp float;uniform float uAge,uSeed,uDpr,uHeart;uniform vec2 uC;uniform vec3 uCol;out vec4 vC;out vec2 vU;${COVER}
float h(float n){return fract(sin(n*78.233+uSeed)*43758.5453);}
void main(){int k=gl_VertexID%${TR};float i=float(gl_VertexID/${TR}),q=float(k)/${TR}.;
  float a=i/${SP}.*6.28318,t=max(uAge-q*.42*min(1.,uAge),0.);vec2 v;
  if(uHeart>.5){v=vec2(16.*pow(sin(a),3.),-(13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a)))/16.*.155*(.96+.08*h(i));}
  else{float z=h(i)*2.-1.;v=vec2(cos(a*7.),sin(a*7.))*sqrt(1.-z*z)*.175*(.85+.25*h(i+9.));}
  vec2 p=uC+v*(1.-exp(-2.6*t))+vec2(0,.021*t*t);
  vU=p;vec2 s=(p-uView.xy)/uView.zw+.5;
  float life=mix(1.9,2.8,h(i+4.)),f=smoothstep(life,life*.35,uAge)*(1.-q)*(1.-q);
  if(uAge>1.2)f*=.55+.45*step(.4,fract(h(i+2.)*9.+uAge*7.));
  vC=vec4(mix(uCol,vec3(1.,.95,.86),exp(-uAge*4.))*f,1);
  gl_PointSize=mix(3.4,1.5,q)*uDpr;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0,1);}`;
const BFS = `#version 300 es
precision highp float;in vec4 vC;in vec2 vU;uniform sampler2D tGeo;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(vC.rgb*smoothstep(1.,.1,r)*texture(tGeo,vU).g*1.3,0);}`;

const prog = (v, f) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
    gl.attachShader(p, x);
  }
  gl.linkProgram(p);
  const loc = {}; return { p, u: n => loc[n] !== undefined ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)) };
};
const NAMES = ["tMoon", "tGeo", "tL1", "tL2", "tL3", "tL4", "tL5", "tTree", "tHouse", "tMask", "tFrost"];
let P, PS, PB, meta, maskTex, maskDirty = true;
const mask = document.createElement("canvas"), mx = mask.getContext("2d");

async function picture(src) {
  const r = await fetch(src); if (!r.ok) throw Error(src);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
}
function texture(unit, img, repeat) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
  if (img !== mask) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return t;
}

/* ───────── Кадр ───────── */
const S = { lit: Array(8).fill(0), goal: [1, 0, 0, 0, 0, 0, 0, 0], at: Array(8).fill(-9), frost: 1, melting: false, zoom: 1, px: 0, py: 0, tx: 0, ty: 0 };
let W, H, D, view = [.5, .5, 1, 1], bursts = [], nextBurst = 1e9, showUntil = 0;
function size() {
  D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  if (!root.classList.contains("open") && !S.melting) drawFrost();
}
function drawFrost() {
  const k = Math.min(1.5, 1100 / Math.max(W, H)); mask.width = W * k; mask.height = H * k; mx.setTransform(k, 0, 0, k, 0, 0);
  mx.globalCompositeOperation = "source-over"; mx.fillStyle = "#fff"; mx.fillRect(0, 0, W, H);
  // надпись, выведенная пальцем по инею
  mx.globalCompositeOperation = "destination-out"; mx.textAlign = "center"; mx.lineJoin = "round";
  let f = Math.min(W * .2, H * .15, 130); mx.font = `${f}px Marck`;
  const a = C.to + ",", b = "сотри иней", w = Math.max(mx.measureText(a).width, mx.measureText(b).width);
  if (w > W * .8) { f *= W * .8 / w; mx.font = `${f}px Marck`; }
  mx.lineWidth = f * .06; mx.shadowColor = "#000"; mx.shadowBlur = f * .03 * k;
  const y = H * .33;
  for (const [t, dy] of [[a, 0], [b, f * 1.1]]) { mx.fillText(t, W / 2, y + dy); mx.strokeText(t, W / 2, y + dy); }
  mx.shadowBlur = 0; maskDirty = true;
}
function frameView() {
  const A = .8, a = W / H; let w = 1, h = 1, cy = .5;
  if (a < A) w = a / A; else { h = A / a; cy = mix(.5, .475, clamp((a - A) / .9, 0, 1)); }
  const z = S.zoom, fy = Math.min(.8, cy + h * .3);
  view = [.5 + (.5 - .5) / z, fy + (cy - fy) / z, w / z, h / z];
}
const lampEls = [];
function place() {
  meta.heads.slice(0, N).forEach((p, i) => {
    const d = Math.min(1, 8 / p[2]) - .3, x = p[0] - S.px * d, y = p[1] - S.py * d;
    lampEls[i].style.transform = `translate(${((x - view[0]) / view[2] + .5) * W}px,${((y - view[1]) / view[3] + .5) * H}px)`;
  });
}
const COLS = [[1, .62, .25], [1, .35, .42], [.55, .75, 1], [1, .85, .5], [.95, .5, .8]];
let burstN = 0;
function boom(now) {
  const heart = burstN % 3 === 0, col = heart ? [1, .28, .36] : COLS[burstN % COLS.length];
  const hw = view[2] * .3;
  bursts.push({ t: now, seed: Math.random() * 50, heart, col, c: [heart ? .5 + (Math.random() - .5) * hw * .5 : .5 + (Math.random() * 2 - 1) * hw, Math.max(view[1] - view[3] * .5 + .1, 0) + .05 + Math.random() * .1] });
  burstN++;
}
let last = 0, t0 = performance.now();
function frame(ms) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const now = (ms - t0) / 1000, dt = Math.min(.05, now - last); last = now;
  // огни
  const I = S.lit.map((v, i) => {
    S.lit[i] = v += (S.goal[i] - v) * (1 - Math.exp(-dt * (i > 5 ? 1.3 : 2.4)));
    if (!i) return v;
    const age = now - S.at[i], fl = still ? 1 : 1 + .055 * Math.sin(now * 7.3 + i * 5) * Math.sin(now * 3.1 + i) + .03 * Math.sin(now * 17 + i * 9);
    const spark = age < 1.1 && !still ? .55 + .75 * Math.abs(Math.sin(age * 23) * Math.sin(age * 9)) : 1;
    return v * (i > 5 ? 1 : fl * spark);
  });
  const count = S.goal.slice(1, 6).reduce((a, b) => a + b, 0);
  // глаз привыкает к свету: чем больше огней, тем мягче каждый
  const eye = 1 - .085 * S.lit.slice(1, 6).reduce((a, b) => a + b, 0); for (let i = 0; i < 8; i++) I[i] *= i ? (i < 6 ? eye : .8) : (1 + eye) / 2;
  S.zoom += (1 + count * .02 - S.zoom) * (1 - Math.exp(-dt * .6));
  if (S.melting) S.frost = Math.max(0, S.frost - dt / (still ? .3 : 3));
  if (!still) {
    S.px += (S.tx + Math.sin(now * .23) * .006 - S.px) * dt * 1.6; S.py += (S.ty + Math.sin(now * .17) * .0025 - S.py) * dt * 1.6;
  }
  frameView(); place();
  // салют
  if (now > nextBurst && now < showUntil) { boom(now); nextBurst = now + .55 + Math.random() * 1.1; }
  bursts = bursts.filter(b => now - b.t < 3);
  const F = [0, 0, 0]; for (const b of bursts) { const e = Math.exp(-(now - b.t) * 2.8) * .16; b.col.forEach((c, i) => F[i] += c * e); }

  gl.viewport(0, 0, cv.width, cv.height);
  if (maskDirty && S.frost > 0) { gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask); maskDirty = false; }
  const common = q => { gl.useProgram(q.p); gl.uniform2f(q.u("uRes"), cv.width, cv.height); gl.uniform2f(q.u("uPar"), S.px, S.py); gl.uniform4fv(q.u("uView"), view); gl.uniform1f(q.u("uT"), now); gl.uniform1fv(q.u("uI"), I); gl.uniform1fv(q.u("uMax"), meta.max); gl.uniform1f(q.u("uDpr"), D); };
  gl.disable(gl.BLEND); common(P);
  gl.uniform1f(P.u("uFrost"), S.frost); gl.uniform3fv(P.u("uFlash"), F); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const b of bursts) {
    common(PB); gl.uniform1f(PB.u("uAge"), now - b.t); gl.uniform1f(PB.u("uSeed"), b.seed); gl.uniform1f(PB.u("uHeart"), b.heart ? 1 : 0);
    gl.uniform2fv(PB.u("uC"), b.c); gl.uniform3fv(PB.u("uCol"), b.col); gl.drawArrays(gl.POINTS, 0, TR * SP);
  }
  if (S.frost < .6 && !still) { common(PS); gl.drawArrays(gl.POINTS, 0, W > 900 ? 620 : 360); }
}

/* ───────── Тексты ───────── */
let done = false, sayT;
function say(a, b) {
  clearTimeout(sayT); document.body.classList.add("swap");
  sayT = setTimeout(() => { $("head").textContent = a; $("sub").textContent = b || ""; document.body.classList.remove("swap"); }, still ? 0 : 450);
}
const plural = (n, a) => a[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 1 : 2];
const NY = new Date(C.year, 0, 1);
function countdown() {
  const m = Math.ceil((NY - Date.now()) / 60000);
  if (m <= 0) return `${C.year}-й уже наступил`;
  const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), k = m % 60, r = [];
  if (d) r.push(d + " " + plural(d, ["день", "дня", "дней"]));
  if (h) r.push(h + " " + plural(h, ["час", "часа", "часов"]));
  if (!d && k) r.push(k + " " + plural(k, ["минута", "минуты", "минут"]));
  return `До ${C.year}-го ${r.join(" ")}`;
}

/* ───────── Плейлист ───────── */
const au = $("audio"), EXT = ["mp3", "m4a", "mp4"]; let cur = -1, want = false, tries = 0, first = true;
function left() { return N - S.goal.slice(1, N + 1).filter(Boolean).length; }
function refresh() {
  const nx = S.goal.slice(1, N + 1).indexOf(0);
  lampEls.forEach((e, i) => { e.classList.toggle("next", i === nx); });
  [...$("list").children].forEach((li, i) => { const b = li.firstChild; b.classList.toggle("lit", !!S.goal[i + 1]); i === cur ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
}
function light(i) {
  if (!S.goal[i + 1]) { S.goal[i + 1] = 1; S.at[i + 1] = last; }
  refresh();
  if (!left() && !done) setTimeout(finale, still ? 0 : 3800);
}
function choose(i) {
  i = (i + N) % N; const s = C.songs[i];
  if (i !== cur) { cur = i; tries = 0; if (i || au.error || !first) au.src = s.file; first = false; $("fill").style.width = 0; }
  $("title").textContent = s.title; $("artist").textContent = s.artist;
  light(i);
  if (!done) { const n = left(); say(s.line, n ? `${plural(n, ["Остался", "Осталось", "Осталось"])} ${n} ${plural(n, ["огонёк", "огонька", "огоньков"])}` : ""); }
  if ("mediaSession" in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist });
  start();
}
function start() { want = true; const p = au.play(); if (p) p.then(() => want = false).catch(() => {}); }
function toggle() { if (au.paused) start(); else { want = false; au.pause(); } }
function icon() {
  $("playIcon").setAttribute("d", au.paused ? "M7 4v16l13-8z" : "M6 4h4v16H6zM14 4h4v16h-4z");
  $("play").setAttribute("aria-label", au.paused ? "Включить" : "Пауза");
}
// Телефон разрешает звук только после касания: если браузер отказал, включаем при следующем
for (const e of ["pointerup", "touchend", "click", "keydown"]) addEventListener(e, () => { if (want && cur >= 0 && au.paused && !au.error) start(); }, true);
au.addEventListener("play", icon); au.addEventListener("pause", icon);
au.addEventListener("ended", () => choose(cur + 1));
au.addEventListener("timeupdate", () => { if (au.duration) $("fill").style.width = au.currentTime / au.duration * 100 + "%"; });
au.addEventListener("error", () => {
  if (cur < 0) return; const base = C.songs[cur].file.replace(/\.\w+$/, ""), rest = EXT.filter(e => !C.songs[cur].file.endsWith("." + e));
  if (tries < rest.length) { au.src = `${base}.${rest[tries++]}`; start(); }
  else { want = false; $("artist").textContent = `Добавь файл ${C.songs[cur].file}`; icon(); }
});
let drag = false; const seek = e => { const r = $("bar").getBoundingClientRect(); if (au.duration) au.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * au.duration; };
$("bar").addEventListener("pointerdown", e => { drag = true; $("bar").setPointerCapture(e.pointerId); seek(e); });
$("bar").addEventListener("pointermove", e => drag && seek(e)); $("bar").addEventListener("pointerup", () => drag = false);
$("play").onclick = toggle; $("prev").onclick = () => choose(cur - 1); $("next").onclick = () => choose(cur + 1);
$("listBtn").onclick = () => { const l = $("list"); l.hidden = !l.hidden; $("listBtn").setAttribute("aria-expanded", String(!l.hidden)); };
C.songs.forEach((s, i) => {
  const b = document.createElement("button"); b.className = "lamp"; b.setAttribute("aria-label", `${["Фонарь", "Ёлка", "Дом"][Math.max(0, i - 4)]}: ${s.title}`); b.onclick = () => choose(i); $("lamps").append(b); lampEls.push(b);
  const li = document.createElement("li"), q = document.createElement("button"), t = document.createElement("span"), a = document.createElement("small");
  t.textContent = s.title; a.textContent = s.artist; t.append(a); q.append(t); q.onclick = () => choose(i); li.append(q); $("list").append(li);
});

au.preload = "auto"; au.src = C.songs[0].file; // первая песня грузится заранее

/* ───────── Финал ───────── */
function finale() {
  done = true; S.goal.fill(1);
  setTimeout(() => {
    document.body.classList.add("done"); say(`С Новым годом, ${C.to === "Любимая" ? C.to.toLowerCase() : C.to}`, countdown());
    if (!still) { nextBurst = last + .4; showUntil = last + 45; }
    setTimeout(() => $("openLetter").hidden = false, 1800);
  }, still ? 0 : 1700);
  let was = Date.now() >= NY;
  setInterval(() => { $("sub").textContent = countdown(); if (!was && Date.now() >= NY) { was = true; if (!still) { nextBurst = last; showUntil = last + 120; } } }, 1000);
}
const para = t => { const p = document.createElement("p"); p.textContent = t; $("paper").append(p); };
para(C.to + ","); C.letter.forEach(para); para(C.from);
$("openLetter").onclick = () => $("letter").showModal();
$("closeLetter").onclick = () => { $("letter").close(); if (!still) { nextBurst = last; showUntil = last + 30; } };
$("letter").onclick = e => { if (e.target === $("letter") && (e.offsetY < 0 || e.clientY < $("letter").getBoundingClientRect().top)) $("letter").close(); };

/* ───────── Окно ───────── */
let from = null; const cells = new Set(), gw = 12, gh = 18;
function wipe(x, y) {
  const r = clamp(Math.min(W, H) * .13, 38, 85); mx.globalCompositeOperation = "destination-out"; mx.lineCap = "round";
  from = from || [x, y];
  const R = r * 1.15, st = Math.ceil(Math.hypot(x - from[0], y - from[1]) / (r * .16)) || 1;
  for (let i = 1; i <= st; i++) {
    const cx = mix(from[0], x, i / st), cy = mix(from[1], y, i / st), g = mx.createRadialGradient(cx, cy, r * .3, cx, cy, R);
    g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(.6, "rgba(0,0,0,.28)"); g.addColorStop(1, "rgba(0,0,0,0)");
    mx.fillStyle = g; mx.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  const n = Math.ceil(Math.hypot(x - from[0], y - from[1]) / 20) + 1;
  for (let i = 0; i <= n; i++) { const cx = mix(from[0], x, i / n), cy = mix(from[1], y, i / n);
    for (let a = 0; a < gw; a++) for (let b = 0; b < gh; b++) if (Math.hypot((a + .5) / gw * W - cx, (b + .5) / gh * H - cy) < r * .75) cells.add(a * 100 + b); }
  from = [x, y]; maskDirty = true;
  if (cells.size > gw * gh * .33) melt();
}
function melt() {
  if (S.melting) return; S.melting = true; $("melt").hidden = true;
  $("head").textContent = C.songs[0].line;
  setTimeout(() => document.body.classList.add("open"), still ? 0 : 1500);
  setTimeout(() => choose(0), still ? 0 : 700);
  want = true;
}
const G = $("glass");
G.addEventListener("pointerdown", e => { if (e.target !== G || !meta) return; try { G.setPointerCapture(e.pointerId); } catch (_) {} from = null; wipe(e.clientX, e.clientY); });
G.addEventListener("pointermove", e => { if (from && (e.buttons || e.pointerType === "touch")) for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) wipe(p.clientX, p.clientY); });
for (const e of ["pointerup", "pointercancel"]) G.addEventListener(e, () => from = null);
$("melt").onclick = melt;
addEventListener("pointermove", e => { if (e.pointerType === "mouse") { S.tx = (e.clientX / W - .5) * .024; S.ty = (e.clientY / H - .5) * .01; } });
addEventListener("resize", size);

/* ───────── Запуск ───────── */
(async () => {
  if (!gl) { $("loading").textContent = ""; $("melt").hidden = false; return; }
  try {
    const [m, ...im] = await Promise.all([fetch("img/scene.json").then(r => r.json()), ...["moon", "geo", "l1", "l2", "l3", "l4", "l5", "tree", "house", "frost"].map(n => picture(`img/${n}.webp`)), document.fonts.load("80px Marck", "Любимая"), document.fonts.load("80px Marck", ",")]);
    P = prog(VS, FS); PS = prog(SVS, SFS); PB = prog(BVS, BFS);
    im.slice(0, 9).forEach((x, i) => texture(i, x)); texture(10, im[9], true);
    meta = m; size(); maskTex = texture(9, mask);
    for (const q of [P, PS, PB]) { gl.useProgram(q.p); NAMES.forEach((n, i) => gl.uniform1i(q.u(n), i)); }
    gl.bindVertexArray(gl.createVertexArray()); S.lit[0] = 1;
    requestAnimationFrame(frame); document.body.classList.add("ready"); refresh();
    setTimeout(() => { if (!S.melting) $("melt").hidden = false; }, 7000);
  } catch (e) { console.error(e); $("loading").textContent = "Не загрузилось. Обнови страницу"; }
})();
})();
