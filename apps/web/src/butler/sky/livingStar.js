// biome-ignore-all lint: copied as it is from the approved design, grey-fog-star.html
// Grey Fog: the astrolabe star. Plain WebGL2, no library.
// livingStar(canvas, {fog:true}) -> { set(state), level(0..1), overdue(bool), destroy() }
function livingStar(canvas, opt = {}) {
  // THE RING. Six signs are parts of your life. The 14 places between them spell a secret line, read clockwise
  // from Study. Each letter is a stem with three pairs of branches: none, right or left. A=1 ... Z=26, in base 3.
  // This is decoration, not real encryption: never put a password here.
  const SECRET = (opt.secret || 'THE FOG KEEPS').toUpperCase();
  const AREAS = { study: 0, code: 3, projects: 7, health: 10, money: 13, people: 17 };
  const DRAWN = { study: 'M5 4V15M5 4C3.5 2.4 1.5 2 -1 2.4V13.2C1.5 12.8 3.5 13.2 5 15C6.5 13.2 8.5 12.8 11 13.2V2.4C8.5 2 6.5 2.4 5 4', code: 'M2.5 3.5L-1.5 8L2.5 12.5M7.5 3.5L11.5 8L7.5 12.5', projects: 'M5 0.5L11 4L5 7.5L-1 4ZM-1 8L5 11.5L11 8M-1 12L5 15.5L11 12', health: 'M5 14.5L-0.8 8A3.6 3.6 0 0 1 5 3.8A3.6 3.6 0 0 1 10.8 8Z', money: 'M5 1.8A6.2 6.2 0 1 0 5.01 1.8M5 5V11', people: 'M5 7A3 3 0 1 1 5.01 7M-0.5 15A5.5 5.5 0 0 1 10.5 15' };
  const letter = (c) => { const n = c === undefined ? -1 : c === ' ' ? 0 : c.charCodeAt(0) - 64; if (n === 0) return 'M5 8H5.1'; if (n < 0 || n > 26) return 'M5 4.5L8 8L5 11.5L2 8Z';
    return 'M5 0V16' + [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)].map((d, i) => d ? `M5 ${4.4 + i * 4.8}L${d === 1 ? 10 : 0} ${.6 + i * 4.8}` : '').join(''); };
  const GLYPHS = []; { let k = 0; for (let i = 0; i < 20; i++) { const a = Object.keys(AREAS).find((n) => AREAS[n] === i); GLYPHS.push(a ? DRAWN[a] : letter(SECRET[k++])); } }
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: !!opt.small, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return null;                                   // the app then keeps the flat star
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const between = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;

  // ---------- shaders ----------
  const NOISE = `
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
  const QUAD = `#version 300 es
  in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`;
  const AIR = `#version 300 es
  precision highp float;in vec2 v;out vec4 o;
  uniform vec2 uView,uC;uniform float uZ,uT,uRed,uE,uFog,uThink;uniform vec2 uRip[4];uniform vec3 uGold;${NOISE}
  void main(){
    vec2 q0=(v-.5)*uView,q=(q0-uC)/uZ,qf=q0-uC*.55;float r=length(q),a=atan(q.y,q.x);
    vec3 L=mix(uGold,vec3(1.,.13,.2),uRed);
    vec2 w=q0*vec2(.55,1.25)+vec2(uT*.035,0.);
    float f1=fbm(w+vec2(fbm(w*1.1+uT*.03),fbm(w*1.3-uT*.025))*1.3);
    float bed=smoothstep(.3,.82,f1)*exp(-pow(abs(qf.y+.25)*.62,2.));
    float glow=exp(-max(r-.55,0.)*1.55);
    vec3 c=vec3(.0035,.0045,.0065);
    c+=vec3(.20,.225,.27)*bed*.95*uFog;                                   // cold grey fog
    c+=L*bed*glow*(.8+.7*uE)*uFog*(1.-.35*uRed);                                       // fog lit by the star
    c+=L*exp(-pow(max(r-1.28,0.)*2.1,1.))*smoothstep(.2,1.25,r)*(.27+.34*uE)*(1.-.45*uRed);   // halo
    vec2 dir=q/max(r,.001);float ray=pow(n(dir*3.4+vec2(uT*.09,-uT*.05)),2.2)*(.35+n(dir*9.+vec2(-uT*.13,uT*.1)))*(.45+.9*fbm(w*1.6));
    c+=L*ray*exp(-r*.8)*smoothstep(.15,.9,r)*(.75+1.3*uE+.6*uThink);     // rays through the fog
    float ecl=exp(-pow((r-1.36)*9.,2.))+.45*exp(-pow((r-1.4)*3.,2.));
    c+=vec3(.95,.07,.14)*ecl*uRed*(.1+.8*pow(.5+.5*cos(a-1.9-uT*.12),2.5)); // crimson eclipse
    for(int i=0;i<4;i++){float d=r-uRip[i].x;c+=L*uRip[i].y*(exp(-d*d*420.)*.5+exp(-d*d*40.)*.16);}
    vec2 z=q0*vec2(.75,1.7)+vec2(-uT*.06,4.);
    float front=smoothstep(.42,.85,fbm(z+fbm(z*1.2)*.9))*smoothstep(-.35,-1.25,q0.y-uC.y)*uFog;
    o=vec4(c+(h(v*917.+fract(uT))-.5)/200.,front);}`;
  const METAL_V = `#version 300 es
  in vec3 p,m;in vec3 u;uniform mat3 uR;uniform vec2 uView,uC;uniform float uS,uZ;out vec3 P,N,U;
  void main(){P=uR*(p*uS);N=uR*m;U=u;float k=5./(5.-P.z);gl_Position=vec4((P.xy*k*uZ+uC)/(uView*.5),-P.z*.2,1.);}`;
  const METAL_F = `#version 300 es
  precision highp float;in vec3 P,N,U;out vec4 o;
  uniform float uKind,uRed,uE,uGlowOnly,uT,uTime;uniform vec3 uGold;uniform sampler2D uTex;uniform float uLit[20];
  float box(vec3 r,vec3 d,float s){return pow(max(dot(r,normalize(d)),0.),s);}
  void main(){
    vec3 n=normalize(N),e=normalize(vec3(0,0,5.)-P);if(dot(n,e)<0.)n=-n;
    vec3 r=reflect(-e,n),L=mix(uGold,vec3(1.,.13,.2),uRed);
    // a small studio: warm key, cold fog light, thin rim
    vec3 env=vec3(.05,.055,.065)+vec3(1.25,1.12,.9)*box(r,vec3(-.5,.9,.75),9.)+vec3(.95,.8,.55)*box(r,vec3(.9,.25,.6),16.)
      +vec3(.28,.34,.44)*box(r,vec3(.2,-1.,.35),4.)+vec3(.9)*box(r,vec3(-1.,-.15,.45),28.);
    vec3 brass=vec3(.92,.70,.40),bone=vec3(.98,.93,.82),steel=vec3(.42,.42,.45);
    vec3 base=uKind<.5?mix(bone,brass,.35):uKind<1.5?steel*.62:uKind<2.5?brass:uKind<3.5?steel*.8:mix(bone,brass,.62);
    float fr=pow(1.-max(dot(n,e),0.),4.);
    vec3 c=base*env*1.3+fr*vec3(.55,.58,.62)*.5;if(uKind<.5)c+=base*(.22+.12*n.y+.1*n.x)*mix(vec3(1.),L,.4);
    float d=length(P);vec3 toCore=-P/max(d,.001);
    c+=base*L*max(dot(n,toCore),0.)*(1.1+1.6*uE)/(.35+d*d);              // lit from the heart
    vec3 g=vec3(0);
    if(uKind>.5&&uKind<1.5&&U.z>.5){                                      // rune ring
      float a=U.x*20.;int i=int(a)%20;vec2 q=vec2((fract(a)-.5)*1.9,U.y-.5);
      if(U.z>1.5)q.x=-q.x;q*=.98;
      vec2 cell=vec2(float(i%8),float(i/8));float t=abs(q.x)<.5&&abs(q.y)<.5?texture(uTex,(cell+vec2(q.x+.5,.5-q.y))/vec2(8.,4.)).r:0.;
      float l=uLit[i];bool hot=l<0.;l=abs(l);bool area=((1<<i)&140425)!=0;   // the six life signs are brass
      vec3 ink=mix(mix(area?vec3(1.,.78,.44)*1.15:vec3(.72,.68,.60),vec3(1.,.42,.46),uRed*.55),(hot?vec3(1.,.2,.27):mix(vec3(1.,.83,.5),L,.25))*1.9,l);
      c=mix(c*.75,ink*(.95+.8*l),t);g+=t*ink*(.16+1.25*l);
      float edge=smoothstep(.045,.0,abs(abs(U.y-.5)-.44));c+=brass*edge*env*.9;}
    if(uKind>2.5&&uKind<3.5&&U.z>.5){float a=U.x*120.;float big=step(mod(floor(a+.5),10.),.5);
      float k=smoothstep(.16+.12*big,.05+.12*big,abs(fract(a+.5)-.5))*step(.5-.38*mix(.45,1.,big),1.-abs(U.y-.5)*2.);
      c=mix(c*.8,vec3(1.,.93,.78)*(.7+.5*big),k);g+=k*big*L*.12;}
    if(uKind>3.5&&U.z>.5){float a=U.x*24.;float k=smoothstep(.14,.06,length(vec2((fract(a)-.5)*2.4,(U.y-.5)*1.)));c=mix(c,vec3(1.,.86,.6),k);g+=k*L*(.25+.5*uE);}
    if(uKind<.5){float heart=exp(-d*4.4);c+=mix(L,vec3(1.,.97,.9),.55)*heart*(1.1+1.5*uE);g+=c*.16+mix(L,vec3(1),.4)*heart*(.6+uE);}
    c*=mix(.5,1.08,smoothstep(-1.15,.9,P.z));                            // far side sinks into the dark
    c=1.-exp(-c*1.35);
    o=vec4(mix(c,g,uGlowOnly),1.);}`;
  const DUST_V = `#version 300 es
  in vec4 s;uniform vec2 uView,uC;uniform float uT,uE,uPx,uPull,uZ;out float A;out float H;
  void main(){float life=fract(s.x+uT*(.028+.04*s.y)),a=s.z*6.283+uT*(.08+.12*s.y)*(1.+uPull*3.);
    float r=mix(.5+1.55*life,1.75-1.35*life,uPull)+uE*.12;vec3 P=vec3(cos(a)*r,(s.w-.5)*1.9*(.4+life)+.35*life,sin(a)*r);
    float k=5./(5.-P.z);gl_Position=vec4((P.xy*k*uZ+uC)/(uView*.5),0,1);gl_PointSize=uPx*(.4+.6*uZ)*(.6+2.2*s.y*s.y)*k;A=sin(life*3.1416)*(.25+.75*s.y);H=s.w;}`;
  const DUST_F = `#version 300 es
  precision highp float;in float A;in float H;out vec4 o;uniform float uRed,uE;uniform vec3 uGold;
  void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);a*=a*A*(.65+uE);o=vec4(mix(uGold,vec3(1.,.13,.2),max(uRed,step(.9,H)))*a*1.2,0.);}`;
  const BLUR = `#version 300 es
  precision highp float;in vec2 v;out vec4 o;uniform sampler2D uTex;uniform vec2 uD;
  void main(){vec3 c=texture(uTex,v).rgb*.227;c+=(texture(uTex,v+uD*1.385).rgb+texture(uTex,v-uD*1.385).rgb)*.316;c+=(texture(uTex,v+uD*3.23).rgb+texture(uTex,v-uD*3.23).rgb)*.0703;o=vec4(c,1);}`;
  const SHOW = `#version 300 es
  precision highp float;in vec2 v;out vec4 o;uniform sampler2D uTex,uTex2,uTex3;uniform float uMode,uE,uRed,uT,uSmall;uniform vec3 uGold;uniform vec2 uView,uC;uniform float uZ;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  void main(){float g=(h(gl_FragCoord.xy*.013+fract(uT))-.5)/110.;
    if(uMode<.5){vec3 c=texture(uTex,v).rgb;float k=1.;if(uSmall>.5){float r=length((v-.5)*uView);k=smoothstep(1.95,1.35,r);}o=vec4((c+g)*k,uSmall>.5?k*smoothstep(1.3,1.2,length((v-.5)*uView)):1.);}
    else{float f=texture(uTex,v).a;vec3 L=mix(uGold,vec3(1.,.13,.2),uRed);
      vec3 b=texture(uTex2,v).rgb*.75+texture(uTex3,v).rgb*1.05;
      vec3 fog=mix(vec3(.12,.135,.165),L*.4,.3+.2*uE);
      float r=length(((v-.5)*uView-uC)/uZ);b+=mix(L,vec3(1.,.95,.86),.45)*(.0085/(r*r+.012))*(.55+1.1*uE)*.62;   // the heart's own flare
      o=vec4(b*(1.-f*.5)+fog*f*.62+g*f,uSmall>.5?0.:f*.62);}}`;

  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
  }
  const air = program(QUAD, AIR), metal = program(METAL_V, METAL_F), dust = program(DUST_V, DUST_F), blur = program(QUAD, BLUR), show = program(QUAD, SHOW);

  // ---------- shapes ----------
  function mesh(data, parts, prog) {
    const vao = gl.createVertexArray(), b = gl.createBuffer(), size = parts.reduce((s, x) => s + x[1], 0);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    let o = 0; parts.forEach(([name, n]) => { const l = gl.getAttribLocation(prog.p, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, size * 4, o * 4); } o += n; });
    return { vao, count: data.length / size };
  }
  const quads = [air, blur, show].map((p) => mesh([-1, -1, 3, -1, -1, 3], [['p', 2]], p));
  const PNU = [['p', 3], ['m', 3], ['u', 3]];
  function ring(r0, r1, depth, seg = 160) {               // a flat metal band with bevelled edges
    const b = Math.min((r1 - r0) * 0.12, depth * 0.4), z = depth / 2, out = [];
    const prof = [[r0 + b, z], [r1 - b, z], [r1, z - b], [r1, b - z], [r1 - b, -z], [r0 + b, -z], [r0, b - z], [r0, z - b]];
    for (let k = 0; k < 8; k++) {
      const A = prof[k], B = prof[(k + 1) % 8], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), nr = -dz / l, nz = dx / l, face = k === 0 ? 1 : k === 4 ? 2 : 0;
      for (let i = 0; i < seg; i++) {
        const v = (j, q, y) => { const a = (j / seg) * TAU, s = Math.sin(a), c = Math.cos(a); out.push(s * q[0], c * q[0], q[1], s * nr, c * nr, nz, j / seg, face === 2 ? 1 - y : y, face); };
        v(i, A, 0); v(i + 1, A, 0); v(i + 1, B, 1); v(i, A, 0); v(i + 1, B, 1); v(i, B, 1);
      }
    }
    return mesh(out, PNU, metal);
  }
  function starMesh(points) {                              // cut facets, like a gem
    const out = [];
    points.forEach(([d, side, L, w]) => {
      const f = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
      const at = (s, t) => d.map((_, i) => d[i] * w + side[i] * w * s + f[i] * w * t * 1.1), tip = d.map((x) => x * L), ring4 = [at(1, 0), at(0, 1), at(-1, 0), at(0, -1)];
      for (let i = 0; i < 4; i++) [[ring4[i], ring4[(i + 1) % 4], tip], [ring4[(i + 1) % 4], ring4[i], [0, 0, 0]]].forEach(([a, b, c]) => {
        const p = b.map((x, j) => x - a[j]), q = c.map((x, j) => x - a[j]); let n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
        const mid = a.map((x, j) => x + b[j]); if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = n.map((x) => -x);
        [a, b, c].forEach((x) => out.push(...x, ...n, 0, 0, 0));
      });
    });
    return mesh(out, PNU, metal);
  }
  const S = Math.SQRT1_2;
  const bigStar = starMesh([[[0, 1, 0], [1, 0, 0], 1.42, .085], [[0, -1, 0], [1, 0, 0], 1.62, .085], [[1, 0, 0], [0, 1, 0], .7, .08], [[-1, 0, 0], [0, 1, 0], .7, .08], [[0, 0, 1], [1, 0, 0], .5, .08], [[0, 0, -1], [1, 0, 0], .5, .08]]);
  const smallStar = starMesh([[[S, S, 0], [S, -S, 0], .36, .045], [[-S, S, 0], [S, S, 0], .36, .045], [[S, -S, 0], [S, S, 0], .36, .045], [[-S, -S, 0], [S, -S, 0], .36, .045]]);
  // kind: 1 runes, 2 plain brass, 3 tick marks, 4 studs. Each ring fits inside the next, so they can never touch.
  const RINGS = [
    { m: ring(1.19, 1.27, .035), kind: 3, sway: 0, x: 0, y: 0, vx: 0, vy: 0, z: 0, wx: 0, wy: 0, spin: 0 },
    { m: ring(.925, 1.125, .045), kind: 1, sway: .5, x: 0, y: 0, vx: 0, vy: 0, z: 0, wx: 1.7, wy: 2.6, spin: -.075 },
    { m: ring(.80, .855, .075), kind: 2, sway: 1.0, x: 0, y: 0, vx: 0, vy: 0, z: 0, wx: 3.3, wy: -1.6, spin: .12 },
    { m: ring(.60, .675, .055), kind: 4, sway: 1.5, x: 0, y: 0, vx: 0, vy: 0, z: 0, wx: -2.6, wy: 3.7, spin: .2 },
  ];
  const seeds = []; for (let i = 0; i < (opt.small ? 24 : 150); i++) seeds.push(Math.random(), Math.random(), Math.random(), Math.random());
  const motes = mesh(seeds, [['s', 4]], dust);

  // ---------- signs and off-screen pictures ----------
  const c2 = document.createElement('canvas'); c2.width = 1024; c2.height = 512; const x2 = c2.getContext('2d');
  x2.fillRect(0, 0, 1024, 512); x2.strokeStyle = '#fff'; x2.lineWidth = 1.9; x2.lineCap = x2.lineJoin = 'round';
  GLYPHS.forEach((d, i) => { x2.save(); x2.translate((i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64); x2.scale(5.4, 5.4); x2.translate(-5, -8); x2.stroke(new Path2D(d)); x2.restore(); });
  const signs = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, signs); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const at = { x: 0, y: 0, z: 1 };                         // where the star is: 0,0 is the middle, z is its size
  let W = 0, H = 0, view = [4, 4], shots = [], quality = 1;
  function picture(w, h, deep) {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let d = null;
    if (deep) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
    return { t, f, w, h, d };
  }
  function resize() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.7e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight))) * quality, w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (w === W && h === H && shots.length) return; W = canvas.width = w; H = canvas.height = h;
    const span = opt.small ? 3.9 : 3.5; view = w < h ? [span, span * h / w] : [span * w / h, span];
    shots.forEach((s) => { gl.deleteTexture(s.t); gl.deleteFramebuffer(s.f); if (s.d) gl.deleteRenderbuffer(s.d); });
    const k = Math.min(1, 300 / Math.min(w, h)), a = Math.max(2, Math.round(w * k)), b = Math.max(2, Math.round(h * k));
    shots = [picture(a, b), picture(a, b, true), picture(a, b), picture(a >> 2, b >> 2), picture(a >> 2, b >> 2)];
  }

  // ---------- behaviour ----------
  let state = 'idle', late = false, raf = 0, before = 0, T = 0, env = 0, hit = 0, red = 0, redGoal = 0, think = 0, face = 0, pull = 0, energy = 0, rate = 1;
  let nextBeat = 1, nextMove = 3, nextRed = 9, nextSign = .5, wordAt = 0, ripAt = 0, slow = 0, beatT = 9, act = null, actT = 0;
  const hold = new Float32Array(20), lit = new Float32Array(20), goal = new Float32Array(20), rips = [0, 0, 0, 0].map(() => [9, 0]);
  // It looks around by itself, and looks at your finger when you touch or move near it.
  const gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 1, until: 0, breath: 0 };
  function notice(e) { const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left - b.width * (.5 + at.x)) / Math.min(b.width, b.height), y = (e.clientY - b.top - b.height * (.5 + at.y)) / Math.min(b.width, b.height);
    if (Math.hypot(x, y) > 1.6) return; const k = Math.max(1, Math.hypot(x, y) / .6); gaze.tx = x / k; gaze.ty = y / k; gaze.until = T + 1.6; }
  function touched(e) { notice(e); const b = canvas.getBoundingClientRect(); if (Math.hypot(e.clientX - b.left - b.width * (.5 + at.x), e.clientY - b.top - b.height * (.5 + at.y)) < Math.min(b.width, b.height) * .4 * at.z) { beatT = .42; ripple(1); for (let i = 0; i < 7; i++) ignite(Math.floor(Math.random() * 20)); perform('flare'); } }
  if (!opt.small) { addEventListener('pointermove', notice, { passive: true }); addEventListener('pointerdown', touched, { passive: true }); }
  const star = { y: 0, z: 0, small: 0, flare: 1 };
  const ignite = (i, p = 1) => { goal[((i % 20) + 20) % 20] = p; };
  const ripple = (p) => { rips[ripAt++ % 4] = [.95, p]; };
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
  const ACTS = {                                          // what the star in the middle does by itself
    turn: [3.4, (t) => { star.y = TAU / 2 * 2 * ease(t); }],
    sway: [3.8, (t) => { star.z = Math.sin(t * TAU * 2) * .34 * Math.pow(1 - t, 1.6) * Math.min(1, t * 8); }],
    flare: [2.2, (t) => { star.small = -Math.PI / 2 * ease(t); star.flare = 1 + .75 * Math.sin(Math.PI * ease(t)); }],
    search: [2.1, (t) => { const k = act.k; star.z = t < .38 ? k * ease(t / .3) : t < .8 ? k - 1.9 * k * ease((t - .4) / .28) : -.9 * k * (1 - ease((t - .82) / .18)); star.y = .5 * Math.sin(t * TAU); }],
  };
  function perform(name) { if (act) return; act = { name, k: between(.6, 1.2) * (Math.random() < .5 ? -1 : 1) }; actT = 0; }
  function eclipse(power, secs) { redGoal = power; act2 = secs; }
  let act2 = 0;
  function step(dt) {
    T += dt; const s = state, mix = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k));
    env = Math.max(hit, env * Math.exp(-dt * 6)); hit = 0;
    think = mix(think, s === 'thinking' ? 1 : 0, 3); face = mix(face, s === 'listening' ? 1 : s === 'speaking' ? .55 : 0, 2.6); pull = mix(pull, s === 'listening' || s === 'thinking' ? 1 : 0, 1.6);
    if (T > gaze.until && T > gaze.next) { const far = Math.random() < .3 ? .15 : .42, a = between(0, TAU); gaze.tx = Math.cos(a) * far; gaze.ty = Math.sin(a) * far * .7; gaze.next = T + between(1.6, 4.2); }
    const keen = T < gaze.until ? 7 : 2.6; gaze.x = mix(gaze.x, gaze.tx * (s === 'listening' ? .5 : 1), keen); gaze.y = mix(gaze.y, gaze.ty * (s === 'listening' ? .5 : 1), keen);
    gaze.breath = Math.sin(T * 1.25 + .5 * Math.sin(T * .37));
    beatT += dt; const beat = Math.exp(-Math.pow((beatT - .16) * 9, 2)) * .45 + Math.exp(-Math.pow((beatT - .58) * 6, 2)) * .85;
    energy = mix(energy, Math.min(1.25, (s === 'idle' ? .24 : .38) + gaze.breath * .06 + beat * .42 + env * .95 + think * .18), 14);
    if (act2 > 0) { act2 -= dt; if (act2 <= 0) redGoal = 0; } red = mix(red, redGoal, redGoal > red ? 1.7 : 1.1);
    for (let i = 0; i < 20; i++) { lit[i] = mix(lit[i], goal[i], Math.abs(goal[i]) > Math.abs(lit[i]) ? 9 : 1.5); if (Math.abs(goal[i] - lit[i]) < .12) goal[i] = hold[i]; }
    rips.forEach((r) => { r[0] += dt * 1.15; r[1] *= Math.exp(-dt * 2.4); });
    rate = mix(rate, s === 'thinking' ? 7 : s === 'speaking' ? 2 : s === 'listening' ? 1.5 : 1, 2);
    RINGS.forEach((r, i) => {
      r.z += dt * r.spin * rate;
      ['x', 'y'].forEach((ax, j) => {
        const v = 'v' + ax;
        if (s === 'thinking') r[v] += ((j ? r.wy : r.wx) - r[v]) * (1 - Math.exp(-dt * 2.2));
        else { const rest = r.sway * (1 - face) * Math.sin(T * (.19 + .05 * i + .06 * j) + i * 2.1 + j * 1.3) * (j ? 1 : .8), to = rest + TAU / 2 * Math.round((r[ax] - rest) / (TAU / 2)); r[v] += ((to - r[ax]) * 7 - r[v] * 4.4) * dt; }
        r[ax] += r[v] * dt;
      });
    });
    if (act) { actT += dt; const [len, f] = ACTS[act.name]; f(Math.min(1, actT / len)); if (actT >= len) { act = null; star.y = star.z = star.small = 0; star.flare = 1; } }
    if (T > nextBeat && s === 'idle') { beatT = 0; nextBeat = T + between(2.6, 4.6); }
    if (T > nextSign) { if (s === 'thinking') { ignite(++wordAt); ignite(wordAt + 10); nextSign = T + .09; } else { const k = Math.floor(Math.random() * 20), hot = redGoal > 0 || Math.random() < .12; ignite(k, hot ? -1 : between(.6, 1)); nextSign = T + between(.35, 1.1); } }
    if (T > nextMove) { perform(s === 'thinking' ? 'search' : ['sway', 'turn', 'flare', 'sway'][Math.floor(Math.random() * 4)]); nextMove = T + (s === 'thinking' ? 2.3 : between(5, 10)); }
    if (T > nextRed && (s === 'idle' || s === 'speaking')) { eclipse(late ? 1 : .8, between(2.2, 3.4)); for (let i = 0; i < 6; i++) ignite(Math.floor(Math.random() * 20), -1); nextRed = T + (late ? between(12, 18) : between(18, 30)); }
  }

  // ---------- drawing ----------
  const turn = (x, y, z) => { const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z); return [c * e, a * f + b * d * e, b * f - a * d * e, -c * f, a * e - b * d * f, b * e + a * d * f, d, -b * c, a * c]; };
  const join = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]); return o; };
  const gold = [1, .74, .38];
  function use(p) { gl.useProgram(p.p); gl.uniform1f(p.u('uT'), T % 900); gl.uniform1f(p.u('uRed'), red); gl.uniform1f(p.u('uE'), energy); gl.uniform3fv(p.u('uGold'), gold); gl.uniform2fv(p.u('uView'), view); gl.uniform2f(p.u('uC'), at.x * view[0], -at.y * view[1]); gl.uniform1f(p.u('uZ'), at.z); return p; }
  function bind(p, name, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(name), unit); }
  function to(s) { gl.bindFramebuffer(gl.FRAMEBUFFER, s ? s.f : null); gl.viewport(0, 0, s ? s.w : W, s ? s.h : H); }
  function quad(i) { gl.bindVertexArray(quads[i].vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function solid(glowOnly) {
    const p = use(metal); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.uniform1f(p.u('uGlowOnly'), glowOnly); gl.uniform1fv(p.u('uLit'), lit); bind(p, 'uTex', 0, signs);
    const part = (m, kind, R, size) => { gl.uniform1f(p.u('uKind'), kind); gl.uniformMatrix3fv(p.u('uR'), false, R); gl.uniform1f(p.u('uS'), size); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); };
    const look = turn(gaze.y * .75, gaze.x * .75, gaze.x * .05), size = 1 + gaze.breath * .012;
    RINGS.forEach((r, i) => part(r.m, r.kind, join(i ? look : turn(gaze.y * .4, gaze.x * .4, 0), turn(r.x, r.y, r.z)), size + env * .02));
    const idle = .32 * Math.sin(T * .43); part(bigStar, 0, join(look, turn(.12 * Math.sin(T * .31), idle + star.y, star.z)), size + energy * .03);
    part(smallStar, 0, join(look, turn(0, idle * .5, star.small)), star.flare * size); gl.disable(gl.DEPTH_TEST);
  }
  function draw() {
    let p; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    p = use(air); to(shots[0]); gl.uniform1f(p.u('uFog'), opt.small ? 0 : 1); gl.uniform1f(p.u('uThink'), think); gl.uniform2fv(p.u('uRip'), rips.flat()); quad(0);
    to(shots[1]); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solid(1);
    gl.disable(gl.BLEND); p = use(blur); const pass = (from, dest, x, y) => { to(dest); bind(p, 'uTex', 0, from.t); gl.uniform2f(p.u('uD'), x / from.w, y / from.h); quad(1); };
    pass(shots[1], shots[2], 1, 0); pass(shots[2], shots[1], 0, 1); pass(shots[1], shots[3], 2, 0); pass(shots[3], shots[4], 0, 1); pass(shots[4], shots[3], 1.6, 0); pass(shots[3], shots[4], 0, 1.6);
    to(null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p = use(show); gl.uniform1f(p.u('uMode'), 0); gl.uniform1f(p.u('uSmall'), opt.small ? 1 : 0); bind(p, 'uTex', 0, shots[0].t); bind(p, 'uTex2', 1, shots[1].t); bind(p, 'uTex3', 2, shots[4].t); quad(2);
    solid(0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    p = use(dust); gl.uniform1f(p.u('uPull'), pull); gl.uniform1f(p.u('uPx'), Math.max(1.5, Math.min(W, H) / 130)); gl.bindVertexArray(motes.vao); gl.drawArrays(gl.POINTS, 0, motes.count);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); p = use(show); gl.uniform1f(p.u('uMode'), 1); gl.uniform1f(p.u('uSmall'), opt.small ? 1 : 0); bind(p, 'uTex', 0, shots[0].t); bind(p, 'uTex2', 1, shots[1].t); bind(p, 'uTex3', 2, shots[4].t); quad(2);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); const gap = now - before;
    if (state === 'idle' && gap < 30) return;             // 30 pictures a second at rest, full speed when active
    before = now; step(Math.min(gap / 1000, .05)); resize(); draw();
    slow = gap > (state === 'idle' ? 48 : 30) && gap < 200 ? slow + 1 : Math.max(0, slow - .5);   // slow phone: draw fewer pixels
    if (slow > 25 && quality > .5) { quality -= .2; slow = 0; }
  }
  function wake() { cancelAnimationFrame(raf); if (document.hidden) return; if (calm.matches) { resize(); draw(); return; } before = performance.now(); raf = requestAnimationFrame(frame); }
  calm.addEventListener('change', wake); document.addEventListener('visibilitychange', wake); addEventListener('resize', wake);
  for (let i = 0; i < 60; i++) step(.016); wake();
  return {
    set(next) { if (next === state) return; const was = state; state = next; if (calm.matches) return; nextMove = T + (next === 'thinking' ? 0 : 4); nextSign = T;
      if (was === 'thinking') { beatT = .45; ripple(1); ripple(.6); act = null; star.y = star.z = star.small = 0; star.flare = 1; perform('turn'); for (let i = 0; i < 20; i++) ignite(i); } },
    level(v) { hit = Math.max(hit, v); if (v > .5 && T - (this.t || 0) > .2) { this.t = T; if (state === 'listening') ripple(v); ignite(++wordAt); if (state === 'speaking') ignite(wordAt + 1, .7); } },
    place(x, y, z) { at.x = x; at.y = y; at.z = z; if (calm.matches) { resize(); draw(); } },
    // Which parts of life need you: { study: 'late', projects: 'soon' }. Their signs stay lit.
    signs(need) { hold.fill(0); for (const a in need) if (a in AREAS) hold[AREAS[a]] = need[a] === 'late' ? -.85 : .75; for (let i = 0; i < 20; i++) goal[i] = hold[i]; },
    sign(area) { if (area in AREAS) { goal[AREAS[area]] = 1.6; ripple(.5); } },
    cheer(p = 1) { beatT = .42; ripple(p); for (let i = 0; i < 8; i++) ignite(Math.floor(Math.random() * 20)); perform('flare'); },
    overdue(yes) { late = yes; if (yes) nextRed = T + (opt.app ? 5 : .3); },
    destroy() { cancelAnimationFrame(raf); calm.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake); removeEventListener('resize', wake); removeEventListener('pointermove', notice); removeEventListener('pointerdown', touched); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    test: { step, draw, resize, stop() { cancelAnimationFrame(raf); }, red(v) { red = redGoal = v; act2 = v ? 9 : 0; }, noRed() { nextRed = 1e9; } },
  };
}

export { livingStar };
