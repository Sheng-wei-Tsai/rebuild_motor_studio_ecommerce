/**
 * The float bowl under a spray can. Two real photographs, and between them a thin film that is worked out on a small
 * grid: grime (d), foam (f), the grime that foam has picked up (l) and how wet the metal is (w). The grid runs on the
 * CPU, WebGL draws it. Nothing here knows about React or the page.
 */
const GW = 176;

export type Sprayer = {
  /** Spray at a point of the photo, 0 to 1. `dt` in seconds. */
  spray(x: number, y: number, radius: number, dt: number, force?: number): void;
  /** Move the film on and draw it. Returns true while something still moves. */
  step(dt: number): boolean;
  /** How much grime is left, 1 to 0. */
  left(): number;
  /** Let go of whatever grime is still there. */
  finish(): void;
  reset(): void;
  resize(width: number): void;
  destroy(): void;
};

const VERT = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}`;
const FRAG = `precision highp float;varying vec2 v;uniform sampler2D dirty,clean,film;uniform vec2 px;uniform float t;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.7));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
// bubbles: how far inside the nearest one (x), and which one it is (y)
vec2 bubbles(vec2 p){vec2 i=floor(p),f=fract(p);float best=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g);float r=.32+.3*h1(i+g+3.);float d=length(g+o-f)/r;if(d<best){best=d;id=h1(i+g+9.);}}return vec2(best,id);}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
void main(){
  vec4 a=texture2D(dirty,v),b=texture2D(clean,v),k=texture2D(film,v);
  float asp=px.x/px.y;vec2 q=vec2(v.x,v.y*asp);
  float n=noise(q*46.)*.6+noise(q*110.)*.4;
  // grime lets go unevenly: thin spots first, specks last
  float d=clamp(smoothstep(.06,.72,k.r+(n-.5)*.62*sin(3.1416*clamp(k.r,0.,1.))),0.,1.);
  vec4 base=mix(b,a,d);
  vec3 c=base.rgb;float al=base.a;
  vec2 e=1.6*px;
  float hx=lum(texture2D(clean,v+vec2(e.x,0.)).rgb)-lum(texture2D(clean,v-vec2(e.x,0.)).rgb);
  float hy=lum(texture2D(clean,v+vec2(0.,e.y)).rgb)-lum(texture2D(clean,v-vec2(0.,e.y)).rgb);
  vec3 N=normalize(vec3(-hx*1.6-(noise(q*30.)-.5)*.22,-hy*1.6-(noise(q*30.+7.)-.5)*.22,1.));
  float wet=k.a*(1.-d*.7);
  c*=1.-.13*wet;
  c+=wet*(.42*pow(max(dot(N,normalize(vec3(-.35,-.55,.76))),0.),26.)+.05)*vec3(.92,.97,1.);
  float f=k.g*2.;
  if(f>.012){
    vec2 s=2.2*px*3.;
    float fx=texture2D(film,v+vec2(s.x,0.)).g-texture2D(film,v-vec2(s.x,0.)).g,fy=texture2D(film,v+vec2(0.,s.y)).g-texture2D(film,v-vec2(0.,s.y)).g;
    vec2 big=bubbles(q*62.+vec2(0.,-t*.25)),fine=bubbles(q*150.+vec2(3.,-t*.4));
    float rim=smoothstep(.62,.98,big.x)*(1.-smoothstep(.98,1.08,big.x));
    float cover=smoothstep(.05,.62,f+(n-.5)*.34);
    // thin foam is a lace of bubbles, thick foam closes up
    float lace=mix(clamp(rim*.8+(1.-smoothstep(.7,1.,fine.x))*.5,0.,1.),1.,smoothstep(.34,.95,f));
    float shade=.80+clamp((fx+fy)*-1.5,-.2,.2)+.09*(1.-smoothstep(0.,1.,fine.x))-.05*rim+.05*fine.y;
    float load=clamp(k.b*2./(f+.05),0.,1.);
    vec3 foam=mix(vec3(.985,.99,1.),vec3(.47,.37,.26),smoothstep(.12,1.,load)*.82)*shade;
    foam+=.30*pow(max(1.-length(fract(q*62.+vec2(0.,-t*.25))-.38)*2.4,0.),5.)*(1.-load);
    c=mix(c,foam,cover*lace*.95);
  }
  gl_FragColor=vec4(c*al,al);
}`;

export function createSprayer(canvas: HTMLCanvasElement, dirtyImage: HTMLImageElement, cleanImage: HTMLImageElement): Sprayer | null {
  const { naturalWidth: iw, naturalHeight: ih } = dirtyImage;
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const GH = Math.round((GW * ih) / iw);
  const count = GW * GH;

  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const texture = (unit: number, name: string, image?: HTMLImageElement) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, value);
    if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  };
  texture(0, "dirty", dirtyImage);
  texture(1, "clean", cleanImage);
  texture(2, "film");
  const uPx = gl.getUniformLocation(program, "px");
  const uT = gl.getUniformLocation(program, "t");

  // where the part is, and how firmly the grime holds: dark sludge holds longer than the light rim
  const probe = document.createElement("canvas");
  probe.width = GW;
  probe.height = GH;
  const pg = probe.getContext("2d", { willReadFrequently: true })!;
  pg.drawImage(dirtyImage, 0, 0, GW, GH);
  const pixels = pg.getImageData(0, 0, GW, GH).data;
  const solid = new Uint8Array(count);
  const hold = new Float32Array(count);
  const grain = new Float32Array(count);
  let total = 0;
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const coarse = Array.from({ length: 64 * 64 }, random);
  const spot = (x: number, y: number) => coarse[(y % 64) * 64 + (x % 64)];
  /** Smooth noise, stretched downwards by its callers: it decides where the foam finds a way down. */
  const smooth = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = (x - ix) ** 2 * (3 - 2 * (x - ix));
    const v = (y - iy) ** 2 * (3 - 2 * (y - iy));
    return (spot(ix, iy) * (1 - u) + spot(ix + 1, iy) * u) * (1 - v) + (spot(ix, iy + 1) * (1 - u) + spot(ix + 1, iy + 1) * u) * v;
  };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x;
    if (pixels[i * 4 + 3] < 100) continue;
    solid[i] = 1;
    total++;
    const light = (pixels[i * 4] * 0.3 + pixels[i * 4 + 1] * 0.59 + pixels[i * 4 + 2] * 0.11) / 255;
    grain[i] = smooth(x / 4.6, y / 26) * 0.7 + smooth(x / 2.1 + 9, y / 11) * 0.3;
    hold[i] = 0.75 + (1 - light) * 0.75 + random() * 0.5;
  }

  const d = new Float32Array(count);
  const f = new Float32Array(count);
  const l = new Float32Array(count);
  const w = new Float32Array(count);
  const bytes = new Uint8Array(count * 4);
  let remaining = total;
  let letGo = false;
  let clock = 0;

  const draw = () => {
    for (let i = 0; i < count; i++) {
      bytes[i * 4] = d[i] * 255;
      bytes[i * 4 + 1] = Math.min(255, f[i] * 127.5);
      bytes[i * 4 + 2] = Math.min(255, l[i] * 127.5);
      bytes[i * 4 + 3] = w[i] * 255;
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.uniform1f(uT, clock);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uPx, 1 / canvas.width, 1 / canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const sprayer: Sprayer = {
    spray(x, y, radius, dt, force = 1) {
      const cx = x * GW;
      const cy = y * GH;
      const r = radius * GW;
      const reach = Math.ceil(r * 1.9);
      for (let gy = Math.max(0, Math.floor(cy - reach)); gy < Math.min(GH, cy + reach); gy++) {
        for (let gx = Math.max(0, Math.floor(cx - reach)); gx < Math.min(GW, cx + reach); gx++) {
          const i = gy * GW + gx;
          if (!solid[i]) continue;
          const far = ((gx - cx) ** 2 + (gy - cy) ** 2) / (r * r);
          // a fine core with a loose speckle round it
          const hit = Math.exp(-far * 1.9) + (Math.random() < 0.05 ? 0.5 * Math.exp(-far * 0.75) : 0);
          if (hit < 0.02) continue;
          f[i] = Math.min(1.7, f[i] + hit * dt * 8.5 * force);
          w[i] = 1;
        }
      }
    },
    step(dt) {
      clock += dt;
      let moving = false;
      remaining = 0;
      const pop = Math.exp(-dt / 1.9);
      const rinse = Math.exp(-dt / 1.1);
      for (let y = GH - 1; y >= 0; y--) {
        for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          if (!solid[i]) continue;
          if (letGo && d[i] > 0) d[i] = Math.max(0, d[i] - dt * 1.6);
          if (f[i] > 0.004) {
            moving = true;
            if (d[i] > 0) {
              const off = Math.min(d[i], (Math.min(1, f[i]) * dt * 3.1) / hold[i]);
              d[i] -= off;
              l[i] = Math.min(1.6, l[i] + off * 0.8);
            }
            // runs down in rivulets once it is thick enough to move
            const loose = f[i] - 0.22 - Math.max(0, grain[i] - 0.3) * 1.5;
            if (loose > 0) {
              const share = Math.min(0.85, loose * dt * 20) / f[i];
              const df = f[i] * Math.min(0.9, share);
              const dl = l[i] * Math.min(0.9, share);
              f[i] -= df;
              l[i] -= dl;
              // most of it goes straight down, some towards the easier side
              const side = x && x < GW - 1 ? (grain[i + 1] < grain[i - 1] ? 1 : -1) : 0;
              for (const [below, part] of [[i + GW, 0.74], [i + GW + side, 0.23]]) {
                if (y === GH - 1 || !solid[below]) continue;
                f[below] = Math.min(1.8, f[below] + df * part);
                l[below] = Math.min(1.6, l[below] + dl * (part + 0.015));
                w[below] = 1;
              }
            }
            f[i] *= pop;
            l[i] *= rinse;
          } else if (f[i]) f[i] = l[i] = 0;
          if (w[i] > 0) {
            w[i] = Math.max(0, w[i] - dt / 5.5);
            moving = true;
          }
          remaining += d[i];
        }
      }
      // foam is not a set of columns: it evens out with its neighbours
      for (let i = GW + 1; i < count - GW - 1; i++) {
        if (!solid[i] || f[i] + f[i - 1] + f[i + 1] < 0.02) continue;
        f[i] += ((solid[i - 1] ? f[i - 1] : f[i]) + (solid[i + 1] ? f[i + 1] : f[i]) - 2 * f[i]) * 0.17;
        l[i] += ((solid[i - 1] ? l[i - 1] : l[i]) + (solid[i + 1] ? l[i + 1] : l[i]) - 2 * l[i]) * 0.17;
      }
      draw();
      return moving || (letGo && remaining > 0);
    },
    left: () => remaining / total,
    finish() {
      letGo = true;
    },
    reset() {
      letGo = false;
      f.fill(0);
      l.fill(0);
      w.fill(0);
      for (let i = 0; i < count; i++) d[i] = solid[i];
      remaining = total;
      draw();
    },
    resize(width) {
      const next = Math.min(iw * 2, Math.round(width));
      if (!next || next === canvas.width) return;
      canvas.width = next;
      canvas.height = Math.round((next * ih) / iw);
      draw();
    },
    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  sprayer.reset();
  return sprayer;
}
