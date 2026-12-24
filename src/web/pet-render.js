// Draws a crafted pet in 3D from its plain data: soft clay, fur, glass, metal and the rest. It
// runs once, on the graphics chip of the device that made the pet, and gives back still pictures of the body, one per
// moving part; the eyes and mouth stay live drawings on top (pet-crafted.js). Everything a pet file says arrives here as
// checked numbers, never as shader code.
import { LAYERS, MATERIALS, MAX_POINTS, MAX_SHAPES as MAX, PATTERNS, allShapes, lendPictures } from './pet-crafted.js';
import { setCustomPets, unpictured } from './pet-custom.js';

const VERT = '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform int uN; uniform vec4 uView; // left, bottom, units per pixel, seed
uniform vec4 uA[${MAX}]; // centre xyz, type (0 ellipsoid, 1 box, 2 tube, 3 outline, 4 ring)
uniform vec4 uB[${MAX}]; // sizes
uniform vec4 uC[${MAX}]; // second end xyz of a tube, or first point, point count and depth of an outline; blend in w
uniform vec4 uD[${MAX}]; // turn (z), lean (x), swing (y), fur length
uniform vec4 uE[${MAX}]; // colour, material (negative: carved out)
uniform vec4 uF[${MAX}]; // second colour, pattern
uniform vec4 uG[${MAX}]; // pattern scale, which moving part it is (1 to 5), 0, 0
uniform int uMap; // 1: draw which part is seen where, in place of colours
uniform vec2 uP[${MAX_POINTS}];
out vec4 frag;

float hash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p){ return vec3(hash(p), hash(p + 17.3), hash(p + 41.7)); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0., a = .5; for(int i = 0; i < 4; i++){ s += a*noise(p); p = p*2.03 + 7.; a *= .5; } return s; }
float cells(vec3 p, out vec3 id){ vec3 i = floor(p), f = fract(p); float d = 9.; id = i;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z); vec3 o = hash3(i+g); float e = length(g + o - f); if(e < d){ d = e; id = i+g; } } return d; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 local(int i, vec3 p){ vec3 q = p - uA[i].xyz; vec3 t = uD[i].xyz;
  if(t.z != 0. || t.x != 0. || t.y != 0.){ q.xy = rot(t.x) * q.xy; q.yz = rot(t.y) * q.yz; q.xz = rot(t.z) * q.xz; } return q; }
float prim(int i, vec3 p){
  int type = int(uA[i].w + .5); vec4 b = uB[i];
  if(type == 2){ // a tube with two radii
    vec3 a = uA[i].xyz, ba = uC[i].xyz - a, pa = p - a; float l2 = dot(ba, ba), rr = b.x - b.y, a2 = l2 - rr*rr, il2 = 1./max(l2, 1e-4);
    float y = dot(pa, ba), z = y - l2; vec3 q = pa*l2 - ba*y; float x2 = dot(q, q), y2 = y*y*l2, z2 = z*z*l2, k = sign(rr)*rr*rr*x2;
    if(sign(z)*a2*z2 > k) return sqrt(x2 + z2)*il2 - b.y;
    if(sign(y)*a2*y2 < k) return sqrt(x2 + y2)*il2 - b.x;
    return (sqrt(max(x2*a2*il2, 0.)) + y*rr)*il2 - b.x; }
  vec3 q = local(i, p);
  if(type == 0){ float k0 = length(q / b.xyz), k1 = length(q / (b.xyz*b.xyz)); return k0 < 1e-3 ? -min(b.x, min(b.y, b.z)) : k0*(k0 - 1.)/k1; }
  if(type == 1){ vec3 d = abs(q) - b.xyz + b.w; return length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.) - b.w; }
  if(type == 4){ vec2 e = vec2(length(q.xy / b.xy) * min(b.x, b.y) - min(b.x, b.y), q.z); return length(e) - b.z; }
  int s = int(uC[i].x + .5), c = int(uC[i].y + .5); // an outline given some thickness
  float d = dot(q.xy - uP[s], q.xy - uP[s]), sg = 1.;
  for(int n = 0, m = c - 1; n < c; m = n, n++){ vec2 e = uP[s+m] - uP[s+n], w = q.xy - uP[s+n], h = w - e*clamp(dot(w, e)/dot(e, e), 0., 1.);
    d = min(d, dot(h, h)); bvec3 v = bvec3(q.y >= uP[s+n].y, q.y < uP[s+m].y, e.x*w.y > e.y*w.x); if(all(v) || all(not(v))) sg = -sg; }
  vec2 w = vec2(sg*sqrt(d) + b.w, abs(q.z) - uC[i].z + b.w);
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - b.w; }

bool bare = false; // true: fur counts as skin, for shading the hard parts beneath it
float smin(float a, float b, float k, out float h){ if(k <= .001){ h = b < a ? 1. : 0.; return min(a, b); } h = clamp(.5 + .5*(a - b)/k, 0., 1.); return mix(a, b, h) - k*h*(1. - h); }
// Distance to the outside of everything, fur included.
float map(vec3 p){ float d = 1e4, h; for(int i = 0; i < uN; i++){ float e = prim(i, p);
    if(uE[i].w < 0.){ float k = max(uC[i].w, .01), g = clamp(.5 - .5*(d + e)/k, 0., 1.); d = mix(d, -e, g) + k*g*(1. - g); }
    else d = smin(d, bare ? e : e - uD[i].w, uC[i].w, h); } return d; }
struct Look { vec3 col; float mat; float fur; int id; float part; float d; };
vec3 paint(int i, vec3 p){ vec3 c = uE[i].rgb; int kind = int(uF[i].w + .5); if(kind == 0) return c; vec3 q = local(i, p); if(int(uA[i].w + .5) == 2) q = p - uA[i].xyz; float s = uG[i].x, m = 0.;
  if(kind == 1) m = smoothstep(-.08, .08, sin(q.y*6.283/s + .6*sin(q.x*.25)));
  else if(kind == 2){ vec3 id; float d = cells(q/s, id); m = 1. - smoothstep(.27, .32, d); }
  else if(kind == 3) m = smoothstep(.62, .68, noise(q*7./s));
  else if(kind == 5){ float y = (-q.y + .011*q.x*q.x + 1.1*(noise(q*1.9) - .5))/s, k = abs(fract(y) - .62); m = smoothstep(.28, .22, k)*step(0., y); } // bands, below the middle only
  else if(kind == 6) m = smoothstep(.36, .44, abs(fract(q.y/s) - .5)); // fine lengthways lines
  else m = smoothstep(.5, .56, noise(q/s + 3.7));
  return mix(c, uF[i].rgb, m); }
// What is here: the hard surface if we have reached one, otherwise the fur we are in.
Look look(vec3 p){ Look f = Look(vec3(1), 0., 0., 0, 1., 1e4), l = f; for(int i = 0; i < uN; i++){ if(uE[i].w < 0.) continue;
    bool furry = uD[i].w > 0.; float h, e = prim(i, p) - uD[i].w; Look o; if(furry) o = f; else o = l; o.d = smin(o.d, e, uC[i].w, h);
    if(h > 0.){ o.col = mix(o.col, paint(i, p), smoothstep(.2, .8, h)); o.fur = mix(o.fur, uD[i].w, h); if(h > .5){ o.mat = uE[i].w; o.id = i; o.part = uG[i].y; } }
    if(furry) f = o; else l = o; }
  if(l.d < .05 || f.d > .05) return l; return f; }
vec3 normal(vec3 p, float e){ vec3 n = vec3(0); // one call in a loop, so the shader stays small and quick to start
  for(int i = min(0, uN); i < 4; i++){ vec3 k = .5773*(2.*vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.); n += k*map(p + k*e); } return normalize(n); }
float shade(vec3 p, vec3 l){ float s = 1., t = .8; for(int i = 0; i < 26; i++){ float d = map(p + l*t); s = min(s, 7.*d/t + .15); t += clamp(d, .5, 3.); if(s < .02 || t > 40.) break; } return smoothstep(0., 1., clamp(s, 0., 1.)); }
float hollow(vec3 p, vec3 n){ float o = 0., w = 1.; for(int i = 1; i <= 5; i++){ float h = float(i)*float(i)*.32; o += (h - map(p + n*h))*w; w *= .6; } return clamp(1. - .16*o, 0., 1.); }

const vec3 KEY = normalize(vec3(-.55, .8, .75));
const vec3 FILL = normalize(vec3(.9, .15, .55));
const vec3 BACK = normalize(vec3(.45, .55, -.75));
// The room it stands in: a big soft lamp top left, a tall strip on the right, a warm floor.
vec3 room(vec3 d, float soft){
  vec3 c = mix(vec3(.34, .27, .24), vec3(.42, .5, .64), smoothstep(-.6, .7, d.y));
  c = mix(c, vec3(.07, .08, .13), .75*smoothstep(.35, 0., abs(d.y + .08))*(1. - soft));
  float a = smoothstep(.90 - .45*soft, .95 + .05*soft, dot(d, normalize(vec3(-.5, .72, .6))));
  float b = smoothstep(.16 + .3*soft, .10 - .1*soft, abs(d.x - .78)) * smoothstep(-.5, 0., d.y) * smoothstep(.95, .6, d.y) * step(-.2, d.z);
  c += a*vec3(3.1, 3., 2.8)*(1. - .72*soft) + b*vec3(1.1, 1.35, 1.7)*(1. - .7*soft);
  c += .5*smoothstep(.0, -.9, d.z)*vec3(.7, .8, 1.); return c; }
float crease = 1.; // how far from the fold between two facets
vec3 facet(vec3 n, float k){ // the nearest of an even spread of directions, the same on both sides
  float best = -2., next = -2., sx = n.x < 0. ? -1. : 1.; n.x = abs(n.x); vec3 r = n; for(int i = 0; i < 64; i++){ if(float(i) >= k) break; float y = 1. - 2.*(float(i) + .5)/k, a = float(i)*2.39996 + .5, s = sqrt(1. - y*y); vec3 v = vec3(abs(cos(a)*s), y, sin(a)*s); float e = dot(v, n); if(e > best){ next = best; best = e; r = v; } else next = max(next, e); }
  for(int i = 0; i < 6; i++){ vec3 v = i == 0 ? vec3(0, .36, .933) : i == 5 ? vec3(0, .70, .714) : i == 1 ? vec3(0, -.06, .998) : i == 2 ? vec3(0, -.62, .785) : i == 3 ? vec3(0, .93, .37) : vec3(0, .1, -.995); float e = dot(v, n); if(e > best){ next = best; best = e; r = v; } else next = max(next, e); } // and some across the middle
  crease = best - next; r.x *= sx; return r; }
float grain(int m, vec3 p, int id){ // the height of the surface, for the feel of each material
  if(m == 0) return .62*noise(p*.21 + 4.) + .010*noise(p*2.6);
  if(m == 6) return 1.1*fbm(p*.42) + .3*noise(p*2.2);
  if(m == 9) return .10*noise(p*4.5) + .06*noise(p*9.);
  if(m == 5) return .012*noise(vec3(p.x*.4, p.y*9., p.z*.4));
  if(m == 7) return .035*sin(p.x*3.4 + 13.*noise(vec3(p.x*.13, p.y*.045, p.z*.13)));
  if(m == 10) return .05*noise(p*5.);
  return 0.; }
// Rows of V stitches round the middle of the shape they are on.
vec2 loop1 = vec2(0);
float stitch(vec3 p, int id, out float dip){ vec3 q = int(uA[id].w + .5) == 2 ? p - uA[id].xyz : local(id, p); float R = max(uB[id].x, 3.), W = 2.5, H = 1.9;
  float n = max(6., floor(6.283*R/W + .5)), u = atan(q.x, q.z)/6.283*n, v = q.y/H; v += .16*noise(p*.35); float x = fract(u) - .5, s = abs(x); loop1 = vec2(floor(u), floor(v - s*1.35) + (x < 0. ? .5 : 0.));
  float y = fract(v - s*1.35) - .5; float a = (s - .25)/.25; float e = 1. - clamp(a*a*.9 + y*y*3.4, 0., 1.); dip = e; return .95*sqrt(e) + .06*sin((y*2.5 + a)*7.); }
vec3 bump(vec3 p, vec3 n, int m, int id){ float e = m == 2 ? .08 : .06, k, o = 0.; vec3 g = vec3(0);
  for(int i = min(0, uN); i < 4; i++){ vec3 a = i == 0 ? vec3(0) : i == 1 ? vec3(1,0,0) : i == 2 ? vec3(0,1,0) : vec3(0,0,1);
    float h = m == 2 ? stitch(p + a*e, id, k) : grain(m, p + a*e, id); if(i == 0) o = h; else g += a*(h - o)/e; }
  return normalize(n - (g - n*dot(g, n))); }

vec3 solid(vec3 p, vec3 v, Look l){
  int m = int(l.mat + .5); vec3 n = normal(p, .05), g = n, c = l.col;
  float ao = hollow(p, n), sh = shade(p + n*.15, KEY);
  if(m == 11){ float k = pow(max(n.z, 0.), 1.4); return mix(c*c*.9 + c*.25, c*1.35 + .10, k) + .55*pow(max(dot(n, normalize(vec3(-.4, .55, .75))), 0.), 14.); } // lit from inside, still round
  if(m == 3 || m == 4){ // light goes in, bends, and comes out the back
    float crisp = m == 4 ? 1. : 0.; if(m == 4){ n = facet(n, 38.); n = normalize(mix(n, g, .05)); }
    float cut = crease, f = .04 + .5*pow(1. - max(dot(n, -v), 0.), 5.); vec3 r = refract(v, n, m == 4 ? .62 : .78); float t = .4; for(int i = 0; i < 30; i++){ float d = -map(p + r*t); if(d < .04) break; t += max(d, .15); }
    vec3 o = p + r*t, b = -normal(o, .08); if(m == 4) b = facet(b, 26.); vec3 e = refract(r, b, m == 4 ? 1.5 : 1.2); if(dot(e, e) < .1) e = reflect(r, b);
    vec3 deep = pow(max(c, vec3(.02)), vec3(m == 4 ? .30 + t*.052 : .30 + t*.026)); vec3 inn = room(e, .35*(1. - crisp))*mix(1.15, .85, crisp) + .26;
    if(m == 4){ inn = (pow(inn, vec3(1.5)) + .06)*mix(.12, 2.6, hash(floor(b*40. + .5)))*mix(.55, 1.5, hash(floor(n*40. + .5))); vec3 e2 = refract(r, b, 1.62); if(dot(e2, e2) < .1) e2 = reflect(r, b); inn.b = mix(inn.b, room(e2, 0.).b*.85 + .3, .35); }
    vec3 col = deep*inn; col += c*mix(1.15, .5, clamp(t*.03, 0., 1.))*pow(max(dot(-n, KEY)*.5 + .5, 0.), 1.6)*(1. - crisp) + c*.35*pow(1. - max(n.z, 0.), 2.)*(1. - crisp); // light gathers on the far side
    col += deep*.8*crisp*pow(max(dot(n, KEY), 0.), 2.);
    if(m == 3 && uA[l.id].w < .5 && uB[l.id].x > 8.) for(int i = 0; i < 7; i++){ vec3 h = hash3(vec3(float(i), uView.w, 3.)); vec3 q = p + r*t*(.25 + .5*h.z); vec3 a = uA[l.id].xyz + (h - .5)*uB[l.id].xyz*1.5; float rad = .5 + 1.1*h.x*h.x, s = length(q.xy - a.xy)/rad; if(s < 1.) col += vec3(.5)*smoothstep(.6, 1., s)*.6 + .35*smoothstep(.45, 0., length((q.xy - a.xy)/rad - vec2(-.35, .4))); }
    return mix(col, room(reflect(v, n), .05), f) + (m == 3 ? smoothstep(.93, .97, dot(reflect(v, n), normalize(vec3(-.5, .72, .6))))*vec3(1.1) : vec3(.10)*smoothstep(.2, 1., dot(n, KEY)) + mix(c, vec3(1), .22)*.75*smoothstep(.80, .95, dot(reflect(v, n), normalize(vec3(-.5, .72, .6))))); }
  float dip = 1.;
  if(m == 2) stitch(p, l.id, dip);
  if(m == 10){ n = facet(n, 15.); n = normalize(mix(n, g, .04)); }
  n = bump(p, n, m, l.id);
  if(m == 7){ float r = noise(vec3(p.x*.13, p.y*.045, p.z*.13)), ring = .5 + .5*sin(p.x*3.4 + 13.*r); c *= mix(.80, 1.08, smoothstep(.05, .6, ring)); c *= .90 + .20*noise(vec3(p.x*5., p.y*.35, p.z*5.)); }
  if(m == 6){ float s = fbm(p*.42); c *= .72 + .75*s; c = mix(c, c*.55, smoothstep(.72, .8, noise(p*3.1))*.6); c = mix(c, c*1.5 + .05, smoothstep(.8, .86, noise(p*4.3 + 9.))*.5); }
  if(m == 9) c *= .84 + .32*noise(p*vec3(5., 5., 5.)) ;
  if(m == 10) c *= .95 + .1*noise(p*6.);
  if(m == 2){ stitch(p, l.id, dip); c *= mix(.30, 1.06, smoothstep(0., .5, dip))*mix(.86, 1.08, hash(vec3(loop1, 3.)))*mix(.6, 1., ao); }
  float wrap = (m == 0 || m == 9 || m == 2) ? .35 : .15, dk = max((dot(n, KEY) + wrap)/(1. + wrap), 0.)*mix(1., sh, .8), df = max(dot(n, FILL)*.6 + .4, 0.), db = pow(max(dot(n, BACK)*.6 + .4, 0.), 2.);
  float edge = pow(1. - max(dot(g, -v), 0.), 3.);
  vec3 amb = mix(vec3(.36, .27, .26), vec3(.40, .46, .60), n.y*.5 + .5)*ao;
  if(m == 5){ vec3 r = reflect(v, n); vec3 e = room(r, .07); e *= mix(.42, 1., smoothstep(-.35, .1, r.y)); e = pow(e, vec3(1.25)); e *= mix(1., .55, smoothstep(.1, -.7, r.z));
    e = mix(e, vec3(.10, .13, .20), .8*smoothstep(-.1, -.5, r.y)); e += .35*smoothstep(-.75, -.95, r.y)*vec3(.7, .85, 1.1); return e*mix(c, vec3(1), .08)*1.45*mix(.3, 1., ao)*mix(.7, 1., sh) + c*(.10 + .30*dk)*ao; }
  vec3 deep = c*c*mix(vec3(1.), vec3(1.25, .9, .85), .5); // shadows keep their colour instead of going grey
  vec3 col = mix(deep*.55, c, clamp(dk*1.15, 0., 1.))*vec3(1.22, 1.15, 1.06)*(.25 + .75*dk) + c*amb*.75 + c*df*.16*vec3(.75, .88, 1.15)*ao + c*db*.28*vec3(.9, .95, 1.15);
  if(m == 9 || m == 2) col += (c*.6 + .12)*edge*.55*ao;
  if(m == 0) col += edge*.22*vec3(.85, .92, 1.1)*ao + pow(max(dot(reflect(v, n), KEY), 0.), 9.)*.16*sh;
  if(m == 7) col += pow(max(dot(reflect(v, n), KEY), 0.), 16.)*.22*sh + edge*.12;
  if(m == 8) col = col*.96 + min(room(reflect(v, n), .3), 1.3)*(.045 + .55*pow(1. - max(dot(n, -v), 0.), 4.))*mix(.4, 1., ao) + smoothstep(.955, .985, dot(reflect(v, n), normalize(vec3(-.36, .93, .08))))*.66;
  if(m == 6) col += edge*.12*ao;
  return col; }

vec3 tone(vec3 c){ c = max(c, 0.)*1.08; c = c*(1. + c*.12)/(1. + c*.42); return pow(c, vec3(1./2.2)); }

void main(){
  vec2 xy = uView.xy + gl_FragCoord.xy*uView.z; vec3 p = vec3(xy, 60.), v = vec3(0, 0, -1); vec4 acc = vec4(0); float t = 0., lit = -1., seen = 0., last = 0.;
  for(int i = 0; i < 190; i++){
    bare = false; vec3 q = p + v*t; if(t > 110. || acc.a > .985) break; float d = map(q); if(d > .03){ t += d*.92; lit = -1.; continue; }
    Look l = look(q); d = l.d;
    if(l.fur < .15 || int(l.mat + .5) != 1){ if(uMap == 1){ if(seen < .5) seen = l.part; acc.a = 1.; break; } bare = true; vec3 c = solid(q, v, l); acc += vec4(c, 1.)*(1. - acc.a); break; }
    float L = l.fur, h = clamp(1. + d/L, 0., 1.); vec3 n = normal(q, .25); // h: 1 at the tips, 0 at the skin
    if(lit < 0. && uMap == 0) lit = mix(.35, 1., shade(q + n*.6, KEY));
    vec3 down = vec3(0, -1, 0); down -= n*dot(n, down); vec3 r = q - n*h*L - down*h*h*L*.95; r += .62*(vec3(noise(r*.7), noise(r*.7 + 5.), noise(r*.7 + 11.)) - .5)*h*L;
    float clump = noise(r*.95), F = 3.3; vec3 id = floor(r*F), f = fract(r*F) - .5, o = (hash3(id) - .5)*.35; float len = mix(.68, 1., smoothstep(.25, .75, clump))*mix(.8, 1., hash(id + 3.)); float w = .70*sqrt(max(1. - h/len, 0.));
    float a = h < .04 ? 1. : smoothstep(w, w - .22, length(f - o))*step(h, len);
    if(a > .01){ float dk = max((dot(n, KEY) + .45)/1.45, 0.)*lit, edge = pow(1. - max(n.z, 0.), 2.); vec3 c = l.col*mix(.78, 1.16, hash(id + 9.)); float root = mix(.34, 1.2, smoothstep(0., .72, h/len));
      vec3 e = c*root*(dk*vec3(1.25, 1.18, 1.08) + mix(vec3(.30, .24, .26), vec3(.36, .42, .56), n.y*.5 + .5)*mix(.5, 1., h) + .30*edge*vec3(.85, .95, 1.2)*h) + c*c*.12*edge; 
      acc += vec4(e, 1.)*a*(1. - acc.a); if(seen < .5 && acc.a > .3) seen = l.part; last = l.part; }
    t += L*.055; }
  if(acc.a < .004) discard; if(uMap == 1){ frag = vec4((seen < .5 ? last : seen)/8., 0., 0., 1.); return; } vec3 c = acc.rgb/acc.a; frag = vec4(tone(c)*acc.a, acc.a); }`;

const rgb = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v ** 2.2; });
const RAD = Math.PI / 180;
/** How far fur stands off the skin when a shape does not say. */
const furOf = (s, material) => (material === 'fur' ? s.fluff ?? 3 : 0);

/** The checked shapes as the numbers the shader reads. `only` leaves out every other moving part. */
export function shapeNumbers(pet, only = null) {
  const out = { A: [], B: [], C: [], D: [], E: [], F: [], G: [], P: [] };
  for (const s of allShapes(pet).filter((one) => !only || one.part === only).slice(0, MAX)) {
    const material = s.material || pet.material || 'clay';
    const z = s.z ?? 0, blend = s.blend ?? 0;
    let a, b, c = [0, 0, 0];
    if (s.type === 'ellipse') { a = [s.cx - 32, 32 - s.cy, z, 0]; b = [s.rx, s.ry, s.depth ?? Math.min(s.rx, s.ry), 0]; }
    else if (s.type === 'box') { const d = s.depth ?? Math.min(s.w, s.h) / 2; a = [s.x + s.w / 2 - 32, 32 - s.y - s.h / 2, z, 1]; b = [s.w / 2, s.h / 2, d, Math.min(s.r, s.w / 2, s.h / 2, d)]; }
    else if (s.type === 'tube') { a = [s.x1 - 32, 32 - s.y1, z, 2]; b = [s.r1, s.r2, 0, 0]; c = [s.x2 - 32, 32 - s.y2, s.z2 ?? z]; }
    else if (s.type === 'ring') { a = [s.cx - 32, 32 - s.cy, z, 4]; b = [s.rx, s.ry, s.thick ?? 2, 0]; }
    else {
      const xs = s.points.map((p) => p[0]), ys = s.points.map((p) => p[1]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (out.P.length / 2 + s.points.length > MAX_POINTS) continue;
      a = [mx - 32, 32 - my, z, 3]; c = [out.P.length / 2, s.points.length, s.depth ?? 2]; b = [0, 0, 0, s.r ?? 0.8];
      for (const [x, y] of s.points) out.P.push(x - mx, my - y);
    }
    out.A.push(...a); out.B.push(...b); out.C.push(...c, blend);
    out.D.push((s.turn || 0) * RAD, (s.lean || 0) * RAD, (s.swing || 0) * RAD, furOf(s, material));
    out.E.push(...rgb(pet.colors[s.color]), s.cut ? -1 : MATERIALS.indexOf(material));
    out.F.push(...rgb(pet.colors[s.color2] || pet.colors[s.color]), Math.max(0, PATTERNS.indexOf(s.pattern)));
    out.G.push(s.scale || 5, LAYERS.indexOf(s.part) + 1, 0, 0);
  }
  return out;
}
let shared = null;
function start() {
  if (shared && !shared.gl.isContextLost()) return shared;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Pet drawing: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Pet drawing: ${gl.getProgramInfoLog(program)}`);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  shared = { canvas, gl, where: (name) => gl.getUniformLocation(program, name) };
  return shared;
}

/**
 * The whole pet (or, with `only`, one moving part by itself): a canvas `size` pixels square over the 64-unit sheet.
 * `map` gives which part is seen where instead (red = LAYERS index + 1, in eighths). Drawn in strips with a breath
 * between them, so a phone's graphics chip is never held for long. Null where there is no WebGL 2.
 */
export async function renderPet(pet, { size = 768, only = null, map = false } = {}) {
  const s = start();
  if (!s) return null;
  const { gl, canvas, where } = s, nums = shapeNumbers(pet, only);
  canvas.width = canvas.height = size;
  gl.viewport(0, 0, size, size); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1i(where('uN'), nums.A.length / 4); gl.uniform1i(where('uMap'), map ? 1 : 0);
  for (const k of 'ABCDEFG') if (nums[k].length) gl.uniform4fv(where(`u${k}`), new Float32Array(nums[k]));
  if (nums.P.length) gl.uniform2fv(where('uP'), new Float32Array(nums.P));
  gl.uniform4f(where('uView'), -32, -32, 64 / size, pet.seed || 1);
  gl.enable(gl.SCISSOR_TEST);
  const strip = 64;
  for (let y = 0; y < size; y += strip) {
    gl.scissor(0, y, size, strip); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if ((y / strip) % 4 === 3) await new Promise((go) => { setTimeout(go, 0); });
  }
  gl.disable(gl.SCISSOR_TEST);
  if (gl.isContextLost()) return null;
  return copy(canvas, size);
}

const sheet = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function copy(from, w, h = w) {
  const out = sheet(w, h), c = out.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, w, h);
  return out;
}
const pixels = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

const CELL = 384; // one part, sharp up to about 190 px on a computer and 130 on a phone
const SMALL = 224; // the whole pet for lists and icons

/**
 * The pet's two pictures: `small` (all of it) and `parts` (a strip with one cell per moving part, stacked in the order
 * `layers` gives), as canvases. Each part is whole behind whatever covers it, so an arm can swing without leaving a
 * hole, and where it is seen it keeps the light and shade the others cast on it.
 */
export async function petCanvases(pet) {
  const size = CELL * 2;
  const whole = await renderPet(pet, { size });
  if (!whole) return null;
  const has = LAYERS.filter((part) => allShapes(pet).some((s) => s.part === part));
  const seen = pixels(await renderPet(pet, { size, map: true })).data, colour = pixels(whole);
  const alone = {};
  for (const part of has) alone[part] = await renderPet(pet, { size, only: part });
  const body = pixels(alone.body).data;
  const cells = {}, front = {};
  for (const part of has) {
    const code = LAYERS.indexOf(part) + 1, mine = pixels(alone[part]), shown = new ImageData(size, size);
    const is = (i) => Math.round((seen[i] / 255) * 8) === code;
    let hidden = 0, over = 0;
    for (let i = 0; i < seen.length; i += 4) {
      // The body keeps a hair clear of whatever is in front of it, or a thin line of that would stay when it moves.
      const here = is(i) && (part !== 'body' || [-8, 8, -size * 8, size * 8].every((d) => !seen[i + d] || is(i + d)));
      if (here) for (let k = 0; k < 4; k++) shown.data[i + k] = colour.data[i + k];
      if (part !== 'body' && mine.data[i + 3] > 128 && body[i + 3] > 128) { if (here) over += 1; else hidden += 1; }
    }
    front[part] = part !== 'body' && over >= hidden;
    // In front of the body, whatever the body covers stays covered: only the seen side of it is wanted there.
    if (front[part]) for (let i = 0; i < seen.length; i += 4) if (body[i + 3] > 0) mine.data[i + 3] = 0;
    const cell = sheet(size), c = cell.getContext('2d'), top = sheet(size);
    c.putImageData(mine, 0, 0); top.getContext('2d').putImageData(shown, 0, 0);
    c.drawImage(top, 0, 0);
    cells[part] = copy(cell, CELL);
  }
  const layers = [...has.filter((p) => p !== 'body' && !front[p]), 'body', ...has.filter((p) => front[p])];
  const parts = sheet(CELL * layers.length, CELL), c = parts.getContext('2d');
  layers.forEach((part, i) => c.drawImage(cells[part], i * CELL, 0));
  return { small: copy(copy(whole, SMALL * 2), SMALL), parts, layers };
}

/** The same as data addresses, ready to show and to save: WebP, or PNG where the browser cannot write WebP. */
export async function drawPictures(pet) {
  const made = await petCanvases(pet);
  if (!made) return null;
  const url = (canvas) => canvas.toDataURL('image/webp', 0.92);
  return { small: url(made.small), parts: url(made.parts), layers: made.layers };
}

/**
 * Draws a pet that was just made and lends its pictures to this page. Returns them, or null for a pet that has none
 * (the older flat styles) or a device that cannot draw them; it is then shown flat, and nothing fails.
 */
export async function dressPet(pet) {
  if (pet?.style !== 'crafted') return null;
  try {
    const pictures = await drawPictures(pet);
    if (pictures) lendPictures(pet.id, pictures);
    return pictures;
  } catch (e) { console.warn('Pet pictures:', e.message); return null; }
}

let mending = false;
/** Draws and saves the pictures of any pet of yours that lost them. `done` runs if something changed. */
export async function mendPictures(deps, done = () => {}) {
  if (mending) return;
  mending = true;
  let changed = false;
  try {
    for (const pet of unpictured()) {
      const pictures = await drawPictures(pet);
      if (!pictures) break;
      const settings = await deps.api(`/api/pets/${pet.id}/pictures`, { method: 'PUT', body: pictures });
      deps.state.settings = settings;
      setCustomPets(settings.pets);
      changed = true;
    }
  } catch (e) { console.warn('Pet pictures:', e.message); }
  mending = false;
  if (changed) done();
}
