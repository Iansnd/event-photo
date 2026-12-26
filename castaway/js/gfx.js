// Renderer: MSAA HDR opaque pass -> AO -> resolve (AO, caustics, fog, underwater) -> water/transparents -> bloom -> grade -> FXAA
import * as THREE from 'three';

export const QUALITY = { // mp = megapixels rendered; the picture is then sharpened up to the screen
  low:    { mp: .72, lampSh: 0, msaa: 0, shadow: 1024, ao: 0, ssr: 0, rays: 10, grass: 44, far: .5, under: .45, tex: 512, name: 'Battery saver' },
  medium: { mp: 1.15, lampSh: 5, msaa: 2, shadow: 1536, ao: 6, ssr: 6, rays: 14, grass: 62, far: .68, under: .6, tex: 512, name: 'Phone' },
  high:   { mp: 1.9, lampSh: 7, msaa: 4, shadow: 2048, ao: 9, ssr: 10, rays: 18, grass: 78, far: .9, under: .85, tex: 1024, name: 'iPad' },
  ultra:  { mp: 4.2, lampSh: 11, msaa: 4, shadow: 4096, ao: 16, ssr: 22, rays: 32, grass: 110, far: 1.4, under: 1, tex: 1024, name: 'Desktop' },
};

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const u = v => ({ value: v });
// Uniforms shared by every custom shader
export const U = {
  uTime: u(0), uSunDir: u(V3(.4, .7, .5).normalize()), uSunCol: u(V3(4, 3.8, 3.4)), uAmb: u(V3(.5, .6, .7)),
  uSkyA: u(null), uSkyB: u(null), uSkyS: u(null), uSkyMix: u(0), uStorm: u(0), uNight: u(0), uSunAz: u(0), uSkyGain: u(1), uFlash: u(0),
  uMoonDir: u(V3(-.4, .6, -.5).normalize()),
  uHeight: u(null), uHSize: u(520), uFx: u(null), uFoam: u(null), uWA: u(null), uWB: u(null), uWave: u(1), uFogDen: u(.0011), uFogTint: u(V3(1, 1, 1)),
  uWreckInv: u(new THREE.Matrix4()), uWreckHalf: u(V3(0, 0, 0)), uWreckOn: u(0), uCaust: u(1),
  uWaterAbs: u(V3(.36, .085, .07)), uWaterDeep: u(V3(.006, .042, .062)), uWaterShal: u(V3(.045, .185, .175)), uWind: u(1), uWet: u(0), uPlayer: u(V3(0, 0, 0)), uCloudK: u(1), uInside: u(0), uLeg: u(Array.from({ length: 8 }, () => V3(0, -999, 0))), uMist: u(new THREE.Vector2(.5, 2)),
};

// Drifting cloud shadows and gusts, shared by every lit surface so the whole landscape moves together
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef CLOUDS\ndirectLight.color*=cloudSh(transpose(mat3(viewMatrix))*(-vViewPosition)+cameraPosition);\n#endif\n#ifdef LEGSH\ndirectLight.color*=legSh(vWp,transpose(mat3(viewMatrix))*directLight.direction);\n#endif');
const CLOUD = `#define CLOUDS
uniform sampler2D uFxC;uniform float uTimeC,uCloudK;uniform vec3 uSunDirC;
float cloudSh(vec3 p){vec2 q=(p.xz-uSunDirC.xz/max(.25,uSunDirC.y)*p.y)*.0021+uTimeC*vec2(.0042,.0021);float n=textureLod(uFxC,q,0.).g*.62+textureLod(uFxC,q*2.7+uTimeC*.001,0.).g*.38;return mix(1.,smoothstep(.36,.58,n)*.72+.28,uCloudK);}
`;
export const lit = s => { s.uniforms.uFxC = U.uFx; s.uniforms.uTimeC = U.uTime; s.uniforms.uCloudK = U.uCloudK; s.uniforms.uSunDirC = U.uSunDir; s.fragmentShader = CLOUD + s.fragmentShader; };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = lit;

export const WAVES = [ // dir x, dir z, wavelength, amplitude, speed scale
  [.86, .51, 41, .30, 1], [.55, .83, 26, .20, 1.03], [.98, -.2, 15.5, .105, 1], [.2, .98, 8.7, .055, 1.05], [-.5, .86, 5.1, .028, 1.1],
];
const waveGLSL = WAVES.map(([x, z, l, a, s]) => {
  const k = 2 * Math.PI / l, w = Math.sqrt(9.81 * k) * s, n = Math.hypot(x, z);
  return `{vec2 d=vec2(${(x / n).toFixed(4)},${(z / n).toFixed(4)});float ph=dot(d,p)*${k.toFixed(5)}-uTime*${w.toFixed(5)};float A=${a.toFixed(4)}*amp*(${l.toFixed(1)}>9.?1.:min(1.,amp));o.y+=A*sin(ph);o.xz+=d*A*.75*cos(ph)*hz;sl+=d*A*${k.toFixed(5)}*cos(ph);}`;
}).join('\n');
const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const breaker = (x, z, d, t) => d < .1 || d > 2.8 ? 0 : .36 * Math.pow(.5 + .5 * Math.sin(d * 2.5 + t * .95 + Math.sin(x * .045) * 1.5 + Math.sin(z * .06) * 1.2), 4) * sstep(.1, .7, d) * sstep(2.8, 1.3, d) * Math.min(1.4, U.uWave.value);
export function waveY(x, z, depth, inWreck) { // CPU twin of the vertex shader (vertical part)
  const t = U.uTime.value; let amp = U.uWave.value * Math.min(1, Math.max(.06, (depth + .2) / 6)); if (inWreck) amp *= .12;
  let y = 0;
  for (const [dx, dz, l, a, s] of WAVES) { const k = 2 * Math.PI / l, w = Math.sqrt(9.81 * k) * s, n = Math.hypot(dx, dz); y += a * amp * (l > 9 ? 1 : Math.min(1, amp)) * Math.sin((dx * x + dz * z) / n * k - t * w); }
  return y + Math.sin(t * .55 + x * .03) * .07 * Math.max(0, 1 - depth / 4) + (inWreck ? 0 : breaker(x, z, depth, t));
}

export const SKY = /* glsl */`
uniform sampler2D uSkyA,uSkyB,uSkyS;uniform float uSkyMix,uStorm,uNight,uSunAz,uSkyGain,uFlash;uniform vec3 uMoonDir;
vec3 skDec(vec3 c){c=pow(c,vec3(2.2));return c/(1.025-c);}
float skH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 skyCol(vec3 d,float lod){
  float el=asin(clamp(d.y,-1.,1.));vec2 uv=vec2((atan(d.z,d.x)-uSunAz)/6.2831853+.5,1.-(.5-max(el,-.02)/3.14159265)/.52);uv.x=fract(uv.x);uv.y=clamp(uv.y,.006,.994);
  vec3 a=skDec(textureLod(uSkyA,uv,lod).rgb),b=skDec(textureLod(uSkyB,uv,lod).rgb),s=skDec(textureLod(uSkyS,uv,lod).rgb)*vec3(.62,.68,.74);
  vec3 c=mix(mix(a,b,uSkyMix),s,uStorm);
  if(uNight>0.){float cl=dot(s,vec3(.33));float hz=exp(-max(d.y,0.)*4.);vec3 n=mix(vec3(.006,.012,.030),vec3(.020,.032,.052),hz)*(.6+cl*.7);
    if(lod<1.&&d.y>0.){vec3 q=d*170.;vec3 id=floor(q);float h=skH(id);float st=step(.9965,h)*smoothstep(.55,.1,length(fract(q)-.5));n+=st*vec3(.8,.9,1.)*(.4+3.*fract(h*913.7))*(1.-uStorm)*smoothstep(0.,.2,d.y);}
    float m=dot(d,uMoonDir);n+=(vec3(1.,.96,.86)*6.*smoothstep(.99965,.99975,m)+vec3(.10,.13,.18)*pow(max(m,0.),220.)+vec3(.03,.04,.06)*pow(max(m,0.),12.))*(1.-.85*uStorm);
    c=mix(c,n,uNight);}
  c+=uFlash*vec3(.55,.65,.95)*(.3+.7*dot(s,vec3(.33)));
  return c*uSkyGain;
}`;

const COMMON = /* glsl */`
uniform float uTime,uHSize,uWave;uniform sampler2D uHeight,uFx;uniform vec3 uSunDir,uSunCol,uAmb;
uniform mat4 uWreckInv;uniform vec3 uWreckHalf;uniform float uWreckOn;
float groundH(vec2 p){vec2 q=p/uHSize+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return -22.;return textureLod(uHeight,q,0.).r;}
float brk(vec2 p,float d){return .5+.5*sin(d*2.5+uTime*.95+sin(p.x*.045)*1.5+sin(p.y*.06)*1.2);}
float inWreck(vec3 p){if(uWreckOn<.5)return 0.;vec3 q=abs((uWreckInv*vec4(p,1.)).xyz)-uWreckHalf;return step(max(q.x,max(q.y,q.z)),0.);}`;

const AIR = `// air: mist lying in the low ground, thin haze above it, both glowing toward the sun
vec3 airCol(vec3 d){float mu=max(dot(d,uSunDir),0.);return uAmb*vec3(.36,.41,.47)*(1.-.55*uStorm)+uSunCol*vec3(1.,.86,.74)*(.010+.062*mu*mu*mu+.075*pow(mu,24.));}
vec2 airOD(vec3 cam,vec3 d,float D){const float b=1./17.;float k=.0036*uMist.x*mix(.30,1.,smoothstep(4.,42.,cam.y));float dy=abs(d.y)<1e-3?1e-3:d.y;float h=k*exp(-b*max(cam.y,0.))*2.2*(1.-exp(clamp(-b*dy*min(D,1400.),-20.,20.)))/(b*dy);return vec2(h,D*uFogDen*.32);}`;
const UFOG = `uniform float uInside;vec3 ufog(vec3 d){float dp=max(0.,uWaterY-uCam.y);vec3 F=mix(uWaterShal*vec3(.5,.95,1.1),uWaterDeep*vec3(1.,2.6,2.9),smoothstep(-3.,20.,dp-d.y*8.))*(uSunCol*.10+uAmb*.35)*exp(-dp*.045)*(.75+.6*smoothstep(-.4,1.,d.y))*(1.+.5*pow(max(dot(d,uSunDir),0.),6.));return mix(F,vec3(.036,.088,.076)*(uAmb*.55+.12)*(.7+.5*d.y),uInside);}`;
const FSQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export class Gfx {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.trans = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 1, .12, 3600);
    this.exposure = 1; this.scale = 1; this.fade = 1; this.sat = 1; this.under = 0; this.dmg = 0; this.bars = 0; this.dof = 0; this.heat = 0; this.lens = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(q.shadow, q.shadow); s.camera.near = 1; s.camera.far = 260; this.shR = q.shadow < 1500 ? 34 : 48; s.camera.left = s.camera.bottom = -this.shR; s.camera.right = s.camera.top = this.shR; s.bias = -.00012; s.normalBias = .05; s.radius = 1.6;
    this.scene.add(this.sun, this.sun.target);
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsMesh.frustumCulled = false; this.fsScene.add(this.fsMesh);
    this.pm = new THREE.PMREMGenerator(r); this.makeSky(); this.makePasses(); this.makeWater(); this.resize();
    addEventListener('resize', () => this.resize());
    r.debug.onShaderError = (gl, p, vs, fs) => { const e = gl.getShaderInfoLog(vs) || gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p); console.error('SHADER ' + e); const src = gl.getShaderSource(gl.getShaderInfoLog(vs) ? vs : fs).split('\n'); const m = /ERROR: \d+:(\d+)/.exec(e); if (m) console.error(src.slice(+m[1] - 3, +m[1] + 2).join('\n')); };
  }
  sm(frag, uniforms, extra = {}) { return new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra }); }
  makeSky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY + 'varying vec3 vD;void main(){gl_FragColor=vec4(min(skyCol(normalize(vD),0.),vec3(30.)),1.);}' });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = 999; this.scene.add(this.sky);
    this.envScene = new THREE.Scene(); this.envGround = u(V3(.25, .24, .2));
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, uG: this.envGround }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY + 'uniform vec3 uG;varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=min(skyCol(normalize(vec3(d.x,max(d.y,.01),d.z)),3.),vec3(6.));vec3 h=skyCol(normalize(vec3(d.x,.05,d.z)),6.);gl_FragColor=vec4(d.y>0.?c:mix(h*.55,uG*dot(h,vec3(.33)),smoothstep(0.,-.35,d.y)),1.);}' })));
  }
  updateEnv() { const old = this.envRT; this.envRT = this.pm.fromScene(this.envScene, .01, .1, 30); this.scene.environment = this.envRT.texture; if (old) old.dispose(); }
  makePasses() {
    const q = this.q, P = this.P = {}, n = u(null), cam = { uIVP: u(new THREE.Matrix4()), uVP: u(new THREE.Matrix4()), uCam: u(V3()), uNF: u(new THREE.Vector2(.12, 3600)), uRes: u(new THREE.Vector2(1, 1)), uUnder: u(0), uWaterY: u(0) }; this.cam = cam;
    const recon = `uniform mat4 uIVP,uVP;uniform vec3 uCam;uniform vec2 uNF,uRes;uniform float uUnder,uWaterY;uniform sampler2D tDepth;vec3 wpos(vec2 uv,float d){vec4 p=uIVP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}`;
    this.recon = recon;
    P.ao = this.sm(`varying vec2 vUv;${recon}
      float h12(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){float d=texture2D(tDepth,vUv).r;if(d>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=wpos(vUv,d);float z=lin(d);
        vec2 e=1.5/uRes;vec3 r=wpos(vUv+vec2(e.x,0.),texture2D(tDepth,vUv+vec2(e.x,0.)).r)-p,l=p-wpos(vUv-vec2(e.x,0.),texture2D(tDepth,vUv-vec2(e.x,0.)).r),t=wpos(vUv+vec2(0.,e.y),texture2D(tDepth,vUv+vec2(0.,e.y)).r)-p,b=p-wpos(vUv-vec2(0.,e.y),texture2D(tDepth,vUv-vec2(0.,e.y)).r);
        vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(t,t)<dot(b,b)?t:b));float R=mix(.55,2.6,smoothstep(3.,45.,z)),pr=min(R*.9/z,.16),a=h12(gl_FragCoord.xy)*6.283,o=0.;
        for(int i=0;i<AO_N;i++){float f=(float(i)+.5)/float(AO_N);float an=a+float(i)*2.39996;vec2 q=vUv+vec2(cos(an),sin(an)*uRes.x/uRes.y)*pr*sqrt(f);vec3 v=wpos(q,texture2D(tDepth,q).r)-p;float L=length(v)+1e-4;o+=max(0.,dot(v/L,N)-.12)*smoothstep(R*1.6,R*.2,L);}
        gl_FragColor=vec4(pow(clamp(1.-o*2.1/float(AO_N),0.,1.),1.4),min(z/200.,1.),0.,1.);}`, { ...cam, tDepth: n }, { defines: { AO_N: Math.max(1, q.ao) } });
    P.aob = this.sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 uD;void main(){vec2 c=texture2D(t,vUv).rg;float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(t,vUv+uD*float(i)).rg;float k=exp(-abs(q.g-c.g)*220./(c.g*8.+.3))*(1.-abs(float(i))/4.);s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`, { t: u(null), uD: u(new THREE.Vector2()) });
    P.resolve = this.sm(`varying vec2 vUv;${recon}${COMMON}${SKY}
      uniform sampler2D tCol,tAO;uniform float uFogDen,uCaust,uWet;uniform vec3 uFogTint,uWaterAbs,uWaterDeep,uWaterShal;uniform vec2 uMist;${UFOG}${AIR}
      void main(){vec4 c4=texture2D(tCol,vUv);vec3 c=max(c4.rgb,vec3(0.));float d=texture2D(tDepth,vUv).r;gl_FragDepth=d;vec3 p=wpos(vUv,d);vec3 v=p-uCam;float dist=length(v);vec3 dir=v/dist;bool sky=d>=.99999;
        if(!sky){float ao=texture2D(tAO,vUv).r;c*=mix(vec3(ao),vec3(1.),c*.35*ao);
          float g=groundH(p.xz);float iw=inWreck(p);
          float below=(uWaterY-p.y);if(below>0.&&g<1.5){ // submerged: light absorbed on the way down, caustics focus what is left
            vec2 cu=p.xz*.16+uSunDir.xz/max(.35,uSunDir.y)*below*.16;float t=uTime*.035;vec2 cq=(texture2D(uFx,cu*.35+t).rg-.5)*.10;float k1=texture2D(uFx,cu*.9+cq+vec2(t,t*.6)).b,k2=texture2D(uFx,cu.yx*1.23-cq-vec2(t*.8,-t)).b,k=k1*.62+k2*.50+k1*k2*1.1+min(texture2D(uFx,cu*1.7+cq).r,.6)*.16;float up=smoothstep(.0,.35,below);
            c*=exp(-below*uWaterAbs*.8)*.8;c*=1.+(1.-iw)*uCaust*up*exp(-below*.13)*(k*2.7-.34)*mix(1.,1.15,uUnder);c*=mix(vec3(1.),vec3(.44,.54,.60),uUnder);if(uUnder>.5)c+=(c*2.2+vec3(.0025,.007,.008)*uAmb)*smoothstep(.10,.0,dot(c,vec3(.33)))*(1.-iw);}
          else if(p.y<.55+uWet*50.){float w=smoothstep(.55,.05,p.y)*(1.-iw)*smoothstep(3.,1.,g);c*=1.-.35*w;}
          if(uUnder<.5){float n=texture2D(uFx,p.xz*.0060+uTime*vec2(.0035,.0018)).g*.65+texture2D(uFx,vec2(p.x+p.z,p.y*2.4)*.0042+uTime*vec2(.0022,.0004)).g*.55;vec2 o=airOD(uCam,dir,dist);float T=exp(-o.x*mix(.55,1.55,smoothstep(.25,.85,n))-o.y);vec3 hz=mix(airCol(dir),skyCol(normalize(vec3(dir.x,max(dir.y,.03),dir.z)),6.)*uFogTint,.35);c=c*T+hz*(1.-T);}
        }
        if(sky&&uUnder<.5){float k=.62*exp(-max(dir.y,0.)*13.)*(1.-uNight*.7);c=mix(c,mix(airCol(dir),skyCol(normalize(vec3(dir.x,.03,dir.z)),6.),.35),k);}
        if(uUnder>.5){float w=dist;if(dir.y>0.001)w=min(w,max(0.,uWaterY-uCam.y)/dir.y);if(sky)w=900.;{vec3 T=exp(-w*(uWaterAbs*.75+.022));vec3 sc=ufog(dir);c=c*T+sc*(1.-T);}}
        gl_FragColor=vec4(min(c,vec3(60.)),1.);}`, { ...U, ...cam, tCol: n, tAO: u(null), tDepth: u(null) }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    P.down = this.sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 uD;uniform float uT;void main(){vec3 c=vec3(0.);c+=texture2D(t,vUv).rgb*.5;c+=(texture2D(t,vUv+uD).rgb+texture2D(t,vUv-uD).rgb+texture2D(t,vUv+vec2(uD.x,-uD.y)).rgb+texture2D(t,vUv+vec2(-uD.x,uD.y)).rgb)*.125;if(uT>0.){c=min(c,vec3(24.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(uT*.6,uT*1.8,l);}gl_FragColor=vec4(c,1.);}`, { t: u(null), uD: u(new THREE.Vector2()), uT: u(0) });
    P.up = this.sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 uD;void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=(texture2D(t,vUv+vec2(uD.x,0.)).rgb+texture2D(t,vUv-vec2(uD.x,0.)).rgb+texture2D(t,vUv+vec2(0.,uD.y)).rgb+texture2D(t,vUv-vec2(0.,uD.y)).rgb)*2.;c+=texture2D(t,vUv+uD).rgb+texture2D(t,vUv-uD).rgb+texture2D(t,vUv+vec2(uD.x,-uD.y)).rgb+texture2D(t,vUv+vec2(-uD.x,uD.y)).rgb;gl_FragColor=vec4(c/16.,1.);}`, { t: u(null), uD: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    P.rays = this.sm(`varying vec2 vUv;uniform sampler2D tDepth;uniform vec2 uS;uniform float uK,uUnder;uniform vec2 uRes;void main(){vec2 d=(uS-vUv)/float(RAY_N)*.92;vec2 p=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float a=0.,w=1.;for(int i=0;i<RAY_N;i++){vec2 q=clamp(p,0.,1.);float s=step(.99999,texture2D(tDepth,q).r);vec2 r=(q-uS)*vec2(uRes.x/uRes.y,1.);a+=s*w*exp(-dot(r,r)*9.);w*=.955;p+=d;}gl_FragColor=vec4(vec3(a/float(RAY_N)*uK),1.);}`, { tDepth: u(null), uS: u(new THREE.Vector2()), uK: u(0), uRes: cam.uRes, uUnder: cam.uUnder }, { defines: { RAY_N: Math.max(1, q.rays) } });
    P.final = this.sm(`varying vec2 vUv;uniform sampler2D t,tB,tR,tDepth;uniform float uE,uTime,uSat,uUnder,uDmg,uBars,uFade,uDof,uHeat,uLens,uCold;uniform vec2 uRes,uNF;uniform vec3 uRC;
      vec3 aces(vec3 v){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);v=a*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);return clamp(b*v,0.,1.);}
      float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uTime)*43758.5453);}
      float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
      void main(){vec2 uv=vUv;if(uUnder>.5)uv+=vec2(sin(uv.y*13.+uTime*1.7),cos(uv.x*11.+uTime*1.3))*.0022;if(uHeat>0.)uv+=vec2(sin(uv.y*70.+uTime*6.),cos(uv.x*50.+uTime*5.))*.0011*uHeat*smoothstep(.9,.3,uv.y);
        if(uLens>0.){vec2 g=uv*vec2(uRes.x/uRes.y,1.)*9.;vec2 id=floor(g);float h=fract(sin(dot(id,vec2(41.3,289.1)))*45758.5);vec2 o=fract(g)-.5+vec2(h-.5,fract(h*7.)-.5)*.5;o.y+=uTime*.0;float r=.10+.14*fract(h*31.);float m=smoothstep(r,r*.3,length(o*vec2(1.,.8)))*step(h,uLens*.55);uv-=o*m*.09;}
        vec3 c=texture2D(t,uv).rgb;
        if(uDof>0.){float z=lin(texture2D(tDepth,uv).r);float k=smoothstep(uDof*1.3,uDof*7.,z);vec3 s=c;float w=1.;for(int i=0;i<18;i++){float a=float(i)*2.39996,r=sqrt(float(i)+.5)*1.7*k;vec2 q=uv+vec2(cos(a),sin(a))*r/uRes;s+=texture2D(t,q).rgb;w+=1.;}c=s/w;}
        c+=texture2D(tB,uv).rgb*(uUnder>.5?.09:.05);c+=texture2D(tR,uv).r*uRC;c*=uE;vec2 q=(vUv-.5);float vg=1.-dot(q,q)*.36;c*=vg*vg;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat*1.12);float il=1.-l;c+=il*il*il*vec3(-.010,.003,.016)+l*l*vec3(.022,.006,-.028);c=max(c,0.);{float gx=max(0.,c.g-max(c.r,c.b));c.g-=gx*.22;c.r+=gx*.06;}c=mix(c,c*vec3(.86,.96,1.1),uCold);
        c=mix(c,vec3(.32,.01,.0)*(.4+l),uDmg*smoothstep(.12,.62,length(q)));c=pow(c,vec3(1./2.2));c=max(c-.012,0.)*1.012;c+=.26*(c-.46)*(1.-abs(2.*c-1.));c+=(hh(vUv*uRes)-.5)*.009;
        if(abs(q.y)>.5-uBars)c=vec3(0.);c*=uFade;gl_FragColor=vec4(c,1.);}`, { t: u(null), tB: u(null), tR: u(null), tDepth: u(null), uE: u(1), uTime: U.uTime, uSat: u(1), uUnder: cam.uUnder, uDmg: u(0), uBars: u(0), uFade: u(1), uDof: u(0), uHeat: u(0), uLens: u(0), uCold: u(0), uRes: cam.uRes, uNF: cam.uNF, uRC: u(V3()) });
    P.fxaa = this.sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 uRes;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}void main(){vec2 e=1./uRes;vec3 m=texture2D(t,vUv).rgb,a=texture2D(t,vUv+vec2(-1.,-1.)*e).rgb,b=texture2D(t,vUv+vec2(1.,-1.)*e).rgb,c=texture2D(t,vUv+vec2(-1.,1.)*e).rgb,d=texture2D(t,vUv+e).rgb;float la=L(a),lb=L(b),lc=L(c),ld=L(d),lm=L(m),mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld)));vec2 D=vec2(-((la+lb)-(lc+ld)),(la+lc)-(lb+ld));float r=max((la+lb+lc+ld)*.03125,.0078);D=clamp(D/(min(abs(D.x),abs(D.y))+r),-8.,8.)*e;vec3 A=.5*(texture2D(t,vUv-D*.16667).rgb+texture2D(t,vUv+D*.16667).rgb),B=A*.5+.25*(texture2D(t,vUv-D*.5).rgb+texture2D(t,vUv+D*.5).rgb);float l=L(B);vec3 o=(l<mn||l>mx)?A:B;o=mix(o,o+(m-(a+b+c+d)*.25)*.42,step(mx-mn,.32));gl_FragColor=vec4(o,1.);}`, { t: u(null), uRes: cam.uRes });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true; this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
  }
  makeWater() {
    const seg = 200, rings = 190, pos = [], idx = []; pos.push(0, 0, 0);
    for (let i = 1; i <= rings; i++) { const f = i / rings, r = .35 * i + 2600 * Math.pow(f, 6.2); for (let j = 0; j < seg; j++) { const a = j / seg * 6.28318530718; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let j = 0; j < seg; j++) idx.push(0, 1 + (j + 1) % seg, 1 + j);
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) { const a = 1 + i * seg + j, b = 1 + i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = this.waterMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, defines: { SSR_N: this.q.ssr }, uniforms: { ...U, ...this.cam, tCol: u(null), tDepth: u(null) },
      vertexShader: COMMON + `varying vec3 vW;varying vec2 vSl;varying float vDep,vCr,vBr;uniform vec3 uC;
        void main(){vec2 p=position.xz+cameraPosition.xz;float g=groundH(p);float dep=-g;float amp=uWave*clamp((dep+.2)/6.,.06,1.)*mix(1.,.12,inWreck(vec3(p.x,0.,p.y)));float far=length(position.xz);amp*=1.-.6*smoothstep(500.,2000.,far);
        float hz=1.;vec3 o=vec3(0.);vec2 sl=vec2(0.);${waveGLSL}
        o.y+=sin(uTime*.55+p.x*.03)*.07*max(0.,1.-max(dep,0.)/4.);vW=vec3(p.x+o.x,o.y,p.y+o.z);{float iw=inWreck(vec3(p.x,0.,p.y));float b=brk(p,dep);float bd=smoothstep(.1,.7,dep)*smoothstep(2.8,1.3,dep)*(1.-iw)*min(1.4,uWave);float h=.36*pow(b,4.)*bd;o.y+=h;vW.y=o.y;vBr=pow(b,4.)*bd;}vSl=sl;vDep=dep;vCr=o.y/max(.2,uWave);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `varying vec3 vW;varying vec2 vSl;varying float vDep,vCr,vBr;uniform mat4 viewMatrix_;uniform sampler2D tCol,uWA,uWB,uFoam;uniform vec3 uWaterAbs,uWaterDeep,uWaterShal,uFogTint;uniform float uFogDen;` + this.recon + COMMON + SKY + UFOG.replace('uniform vec3 uWaterDeep,uWaterShal;', '') + 'uniform vec2 uMist;' + AIR + `
        void main(){vec3 V=uCam-vW;float D=length(V);V/=D;vec2 p=vW.xz;float t=uTime;
          float fa=1./(1.+D*.011),fb=1./(1.+D*.03);float calm=mix(.55,1.,smoothstep(.1,3.,vDep))*mix(1.,.35,inWreck(vec3(p.x,0.,p.y)));
          vec2 a1=texture2D(uWA,p*.043+vec2(t*.021,t*.013)).rg-.5,a2=texture2D(uWA,p.yx*.021-vec2(t*.011,t*.016)).rg-.5,b1=texture2D(uWB,p*.23+vec2(-t*.05,t*.04)).rg-.5,b2=texture2D(uWB,p.yx*.37+vec2(t*.07,t*.03)).rg-.5;
          vec2 sl=vSl/(1.+D*.008)+((a1+a2.yx)*.78*fa+(b1+b2.yx)*.42*fb)*calm*(.55+.45*min(uWave,2.));vec2 dsl=(texture2D(uWB,p*.93+vec2(t*.11,-t*.09)).rg-.5+(texture2D(uWB,p.yx*1.7-vec2(t*.13,t*.1)).rg-.5)*.8)*.34*calm/(1.+D*.07);float gst=texture2D(uFx,p*.006-t*vec2(.012,.006)).g;sl=sl*mix(.65,1.35,gst)+dsl*mix(.5,1.5,gst);
          vec2 slr=(vSl*.55+(a1+a2.yx)*.16*fa*calm)/(1.+D*.012);vec3 N=normalize(vec3(-sl.x,1.,-sl.y));vec2 suv=gl_FragCoord.xy/uRes;float wz=lin(gl_FragCoord.z);
          vec3 L=uSunDir;vec3 lit=uSunCol*.16+uAmb*.55;
          if(uUnder>.5){ // seen from below: Snell window
            vec3 n=-N;float c=max(0.,dot(V,n));float k=1.-1.77*(1.-c*c);vec2 off=N.xz*.09;float dp=max(0.,-uCam.y);vec3 T=exp(-D*(uWaterAbs*.75+.022));vec3 sc=ufog(-V);
            vec3 col=sc*(.72+1.25*smoothstep(.03,.34,length(N.xz-vec2(.05)))+.9*pow(max(dot(normalize(N.xz+1e-4),normalize(L.xz+1e-4)),0.),3.)*smoothstep(.05,.3,length(N.xz)));if(k>0.){vec3 r=normalize(refract(-V,n,1.33));vec3 sk=skyCol(vec3(r.x,abs(r.y),r.z),1.);sk+=uSunCol*2.*pow(max(dot(r,L),0.),90.);float dd=texture2D(tDepth,suv+off).r;if(dd<.99999)sk=mix(sk,texture2D(tCol,suv+off).rgb,.8);{float iw=inWreck(vec3(vW.x,-.5,vW.z));sk=mix(sk,dd<.99999?texture2D(tCol,suv+off*.6).rgb:uAmb*.05,iw);k=max(k,iw*.25);}col=mix(col,sk,smoothstep(0.,.28,k)*.85);}
            gl_FragColor=vec4(col*T+sc*(1.-T),1.);return;}
          float d0=lin(texture2D(tDepth,suv).r);float th=max(0.,d0-wz)*D/wz;
          vec2 sm=(vSl*.6+(a1+a2.yx)*.34)*calm;vec2 off=-sm*vec2(1.,.8)*.20*min(1.,th*.35)/(1.+wz*.10);float d1=lin(texture2D(tDepth,suv+off).r);if(d1<wz+.02){off=vec2(0.);d1=d0;}
          float tk=max(0.,d1-wz)*D/wz;vec3 bed=texture2D(tCol,suv+off).rgb;float rfn=texture2D(uFx,p*.0085+.17).g*.62+texture2D(uFx,p*.031).g*.38;float reef=smoothstep(.50,.60,rfn)*smoothstep(1.1,2.6,vDep)*smoothstep(13.,6.,vDep)*smoothstep(.55,.9,tk*V.y/max(vDep,.1))*(1.-inWreck(vec3(p.x,0.,p.y)));bed*=mix(vec3(1.),vec3(.20,.30,.27),reef*.85);vec3 T=exp(-tk*uWaterAbs);
          float sh=exp(-max(vDep,0.)*.17);float milk=smoothstep(.15,1.6,vDep)*exp(-max(vDep-1.,0.)*.13)*(1.-inWreck(vec3(p.x,0.,p.y)))*(1.-.75*reef);vec3 scat=mix(uWaterDeep*vec3(.8,1.05,1.35),uWaterShal,sh*.85)*(1.-.35*reef);float sss=pow(max(dot(V,-normalize(L+N*.35)),0.),3.)*max(0.,vCr+.25);
          vec3 body=(scat+uWaterShal*sss*1.4)*lit;vec3 col=bed*T+body*(1.-T);col=mix(col,(uWaterShal*vec3(1.5,1.55,1.28)+vec3(.055,.085,.062))*lit*(.80+.4*rfn),milk*.46*(.22+.78*smoothstep(3.,26.,D))*(1.-exp(-tk*.55)));
          vec3 Ns=normalize(vec3(-mix(sl.x,sm.x,.45),1.,-mix(sl.y,sm.y,.45)));float NV=max(dot(Ns,V),.001);float F=.02+.98*pow(1.-NV,5.);F*=1.-.48*smoothstep(15.,260.,D);
          vec3 R=reflect(-V,Ns);R.y=sqrt(R.y*R.y+.02);R=normalize(R);vec3 rf=skyCol(R,4.6);rf/=1.+max(0.,dot(rf,vec3(.3,.6,.1))-.55)*.9;
          #if SSR_N>0
          if(F>.03&&D<420.){vec3 Rm=R;R=reflect(-V,normalize(vec3(-slr.x,1.,-slr.y)));R.y=max(abs(R.y),.02);vec3 q=vW;float st=.25+D*.035;for(int i=0;i<SSR_N;i++){q+=R*st;st*=1.32;vec4 h=uVP*vec4(q,1.);if(h.w<=0.)break;vec3 s=h.xyz/h.w*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;float zs=texture2D(tDepth,s.xy).r;if(zs<.99999){float dz=lin(s.z)-lin(zs);if(dz>0.&&dz<st*2.2+1.){vec3 qa=q-R*(st/1.32),qb=q;for(int j=0;j<4;j++){vec3 qm=(qa+qb)*.5;vec4 hm=uVP*vec4(qm,1.);vec3 sm=hm.xyz/hm.w*.5+.5;if(lin(sm.z)>lin(texture2D(tDepth,sm.xy).r))qb=qm;else qa=qm;}h=uVP*vec4(qb,1.);s=h.xyz/h.w*.5+.5;vec2 ed=smoothstep(vec2(0.),vec2(.12),s.xy)*smoothstep(vec2(1.),vec2(.88),s.xy);rf=mix(rf,min(texture2D(tCol,s.xy).rgb,vec3(3.)),ed.x*ed.y*(1.-.75*smoothstep(25.,140.,D))*smoothstep(1.2,.3,abs(lin(s.z)-lin(texture2D(tDepth,s.xy).r))));break;}}}R=Rm;}
          #endif
          float edge=clamp(th*5.,0.,1.);col=mix(col,rf,F*edge);
          vec3 H=normalize(L+V);float nh=max(dot(N,H),0.);vec3 nx=dFdx(N),ny=dFdy(N);float ro=.055+.0006*min(D,300.)+min(.22,.5*(dot(nx,nx)+dot(ny,ny)));float dg=ro/(3.14159*pow(nh*nh*(ro-1.)+1.,2.));col+=uSunCol*min(dg*.040,5.)*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*edge*step(0.,L.y);
          // foam: shore lines rolling in, contact foam on hull and rocks, whitecaps in heavy seas
          vec2 fw=vec2(sin(p.y*.7+t*.5),cos(p.x*.6+t*.4))*.05;float f1=texture2D(uFoam,p*.13+fw+vec2(t*.01,-t*.007)).r,f2=texture2D(uFoam,p*.47-fw).r;float ft=mix(f1,f2,.42);float nz=texture2D(uFx,p*.031+t*.003).g;
          float dep=max(0.,vDep+vW.y);float swsh=smoothstep(.42+nz*.35,.0,dep);float br=brk(p,vDep);float trail=smoothstep(.0,1.,br)*(1.-smoothstep(.9,1.,br)*.0);trail=pow(br,1.8)*smoothstep(3.3,.5,vDep)*.95*(1.-inWreck(vec3(p.x,0.,p.y)));
          float cov=max(swsh*.6,trail*(.25+nz*.8));cov=max(cov,smoothstep(.6,1.,vBr)*.8);cov=max(cov,smoothstep(.34,.0,th*max(.25,V.y))*.42*step(.3,vDep));cov=max(cov,smoothstep(.62,1.15,vCr*uWave*.55+nz*.35)*smoothstep(1.4,2.6,uWave)*.9);
          cov*=smoothstep(-.3,-.05,vDep);cov*=mix(1.,.2,inWreck(vec3(p.x,0.,p.y)))*step(-30.,-vDep);float foam=smoothstep(1.-cov,1.-cov+.26,ft)*smoothstep(0.,.12,cov)*smoothstep(.0,.05,th);float iwf=1.-inWreck(vec3(p.x,0.,p.y));vec2 lw=p+(a1+a2.yx)*2.2+fw*8.;float lc=max(texture2D(uFx,lw*.085).r,texture2D(uFx,lw.yx*.19+.3).r*.72);float lz=smoothstep(4.6,1.2,vDep)*smoothstep(-.1,.35,vDep)*(.18+.82*pow(br,.7))*smoothstep(.30,.62,nz+.12)*iwf*smoothstep(.0,.1,th);foam=max(foam,lz*smoothstep(.42,.86,lc)*.85/(1.+D*.006));
          vec3 fcol=(uSunCol*.17*(.6+.4*dot(N,L))+uAmb*.45)*(.62+.62*ft*ft+.12*f2);col=mix(col,fcol,foam*(.55+.38*smoothstep(.35,.75,ft)));col+=uWaterShal*lit*vBr*.55*(1.-foam); // light through the lip of the breaker
          vec3 dir=-V;vec2 o=airOD(uCam,dir,D);float n=texture2D(uFx,p*.0060+uTime*vec2(.0035,.0018)).g*.65+.28;float Tr=exp(-o.x*mix(.55,1.55,smoothstep(.25,.85,n))-o.y);vec3 hz=mix(airCol(dir),skyCol(normalize(vec3(dir.x,.03,dir.z)),6.)*uFogTint,.35);col=col*Tr+hz*(1.-Tr);col=mix(col,hz,smoothstep(1500.,2550.,D));
          gl_FragColor=vec4(min(col,vec3(40.)),1.);}`,
    });
    this.water = new THREE.Mesh(g, m); this.water.frustumCulled = false; this.water.renderOrder = -10; this.trans.add(this.water);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.alloc();
  }
  alloc() {
    const dpr = Math.min(devicePixelRatio || 1, Math.sqrt(this.q.mp * 1e6 / (innerWidth * innerHeight))) * this.scale; this.r.setPixelRatio(dpr); this.r.setSize(innerWidth, innerHeight, false); const v = new THREE.Vector2(); this.r.getDrawingBufferSize(v); const W = v.x, H = v.y;
    for (const k in this.rt || {}) for (const x of [].concat(this.rt[k])) x.dispose();
    const o = { type: THREE.HalfFloatType, generateMipmaps: false }; const dt = () => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.format = THREE.DepthFormat; return d; };
    const hw = Math.max(1, W >> 1), hh = Math.max(1, H >> 1);
    this.rt = { op: new THREE.WebGLRenderTarget(W, H, { ...o, samples: this.q.msaa, depthTexture: dt() }), main: new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, depthTexture: dt() }), ao: new THREE.WebGLRenderTarget(hw, hh, { ...o, type: THREE.HalfFloatType, depthBuffer: false }), ao2: new THREE.WebGLRenderTarget(hw, hh, { ...o, depthBuffer: false }), rays: new THREE.WebGLRenderTarget(hw >> 1, hh >> 1, { ...o, depthBuffer: false }), ldr: new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), bl: [] };
    let bw = hw, bh = hh; for (let i = 0; i < 6; i++) { this.rt.bl.push(new THREE.WebGLRenderTarget(Math.max(1, bw), Math.max(1, bh), { ...o, depthBuffer: false })); bw >>= 1; bh >>= 1; }
    this.cam.uRes.value.set(W, H);
  }
  pass(m, rt) { this.fsMesh.material = m; this.r.setRenderTarget(rt); this.r.render(this.fsScene, this.fsCam); }
  aimShadow(p) { // follow player, snapped to shadow texels so edges do not crawl
    const d = U.uNight.value > .5 ? U.uMoonDir.value : U.uSunDir.value, s = this.sun, tx = this.shR * 2 / this.q.shadow; const m = this._m || (this._m = new THREE.Matrix4()); m.lookAt(d, V3(0, 0, 0), V3(0, 1, 0)); const inv = m.clone().invert(); const q = p.clone().applyMatrix4(inv); q.x = Math.round(q.x / tx) * tx; q.y = Math.round(q.y / tx) * tx; q.applyMatrix4(m); s.target.position.copy(q); s.position.copy(q).addScaledVector(d, 130); s.target.updateMatrixWorld();
  }
  render() {
    const r = this.r, c = this.camera, P = this.P, rt = this.rt, C = this.cam; r.info.reset(); c.updateMatrixWorld(); C.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); C.uIVP.value.copy(C.uVP.value).invert(); C.uCam.value.setFromMatrixPosition(c.matrixWorld); C.uNF.value.set(c.near, c.far); C.uUnder.value = this.under;
    r.setRenderTarget(rt.op); r.setClearColor(0, 1); r.clear(); r.render(this.scene, c);
    const d = rt.op.depthTexture; if (this.q.ao) { P.ao.uniforms.tDepth.value = d; this.pass(P.ao, rt.ao); P.aob.uniforms.t.value = rt.ao.texture; P.aob.uniforms.uD.value.set(1 / rt.ao.width, 0); this.pass(P.aob, rt.ao2); P.aob.uniforms.t.value = rt.ao2.texture; P.aob.uniforms.uD.value.set(0, 1 / rt.ao.height); this.pass(P.aob, rt.ao); }
    const R = P.resolve.uniforms; R.tCol.value = rt.op.texture; R.tDepth.value = d; R.tAO.value = this.q.ao ? rt.ao.texture : this.white; r.setRenderTarget(rt.main); r.clear(); this.pass(P.resolve, rt.main);
    // water refracts the resolved image: copy it through the bloom-free ldr-sized HDR target
    if (!rt.cp) rt.cp = new THREE.WebGLRenderTarget(rt.main.width, rt.main.height, { type: THREE.HalfFloatType, depthBuffer: false }); P.copy = P.copy || this.sm('varying vec2 vUv;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,vUv);}', { t: u(null) }); P.copy.uniforms.t.value = rt.main.texture; this.pass(P.copy, rt.cp);
    this.waterMat.uniforms.tCol.value = rt.cp.texture; this.waterMat.uniforms.tDepth.value = d; r.setRenderTarget(rt.main); this.trans.environment = this.scene.environment; r.render(this.trans, c);
    let src = rt.main.texture, sw = rt.main.width, sh = rt.main.height; rt.bl.forEach((b, i) => { const m = P.down.uniforms; m.t.value = src; m.uD.value.set(1 / sw, 1 / sh); m.uT.value = i ? 0 : 1.6 / this.exposure; this.pass(P.down, b); src = b.texture; sw = b.width; sh = b.height; });
    for (let i = rt.bl.length - 1; i > 0; i--) { const m = P.up.uniforms; m.t.value = rt.bl[i].texture; m.uD.value.set(1 / rt.bl[i].width, 1 / rt.bl[i].height); this.pass(P.up, rt.bl[i - 1]); }
    let rays = 0; if (this.q.rays) { const s = (U.uNight.value > .5 ? U.uMoonDir : U.uSunDir).value.clone().multiplyScalar(1000).add(C.uCam.value).applyMatrix4(C.uVP.value); const f = c.getWorldDirection(V3()).dot(U.uSunDir.value); if (f > .05 && U.uNight.value < .5) { const m = P.rays.uniforms; m.tDepth.value = d; m.uS.value.set(s.x * .5 + .5, s.y * .5 + .5); m.uK.value = rays = Math.min(1, f * 1.6) * (1 - U.uStorm.value * .8); this.pass(P.rays, rt.rays); } }
    const F = P.final.uniforms; F.t.value = rt.main.texture; F.tB.value = rt.bl[0].texture; F.tR.value = rays ? rt.rays.texture : this.black; F.tDepth.value = d; F.uRC.value.copy(U.uSunCol.value).multiplyScalar(this.under ? .05 : .085); if (this.under) F.uRC.value.multiply(V3(.3, .9, 1)); F.uE.value = this.exposure; F.uSat.value = this.sat; F.uDmg.value = this.dmg; F.uBars.value = this.bars; F.uFade.value = this.fade; F.uDof.value = this.dof; F.uHeat.value = this.heat; F.uLens.value = this.lens; F.uCold.value = this.cold || 0;
    this.pass(P.final, rt.ldr); P.fxaa.uniforms.t.value = rt.ldr.texture; this.pass(P.fxaa, null);
  }
}
