// The way from the zombies' street to Inward: up through the storm, out over the clouds and into orbit as the sun comes up.
// One shader, one camera move. up: 0 inside the storm, 1 in orbit. day: how far the sun has climbed. jump: the stars stretch and everything goes.
import { Screen } from './gl.js';

const SKY = /* glsl */`uniform vec2 uRes, uLook; uniform float uT, uUp, uDay, uJump, uDetail;
float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 e = vec2(0, 1);
  return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
const mat3 M = mat3(.00, .80, .60, -.80, .36, -.48, -.60, -.48, .64);
float fbm(vec3 p, float oct){ float s = 0., a = .5, w = 0.; for (float i = 0.; i < 9.; i++) { if (i >= oct) break; float k = min(1., oct - i); s += a * k * n3(p); w += a * k; p = M * p * 2.03 + 7.1; a *= .52; } return s / w; }
vec2 sphere(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.) return vec2(-1); h = sqrt(h); return vec2(-b - h, -b + h); }

// How thick the cloud is over a point of the planet, 0 to 1. Slow swirls first, then ever finer billows.
float cloud(vec3 n, float oct){ vec3 q = n * 2.6 + vec3(0, 0, uT * .0012); vec3 w = vec3(fbm(q + 3.1, 3.), fbm(q * 1.1 + 9.7, 3.), fbm(q * .9 + 17.3, 3.)) - .5; float c = fbm(n * 3.4 + w * 2.6, oct); return smoothstep(.43, .66, c + .16 * (fbm(n * 1.3 + 5., 2.) - .5) + .07 * (fbm(n * 38. + w * 5., oct - 3.5) - .5)); }

vec3 stars(vec3 d){ vec3 c = vec3(0); for (float k = 0.; k < 3.; k++) { float s = 90. + k * 95.; vec3 p = d * s, i = floor(p); float r = h3(i + k * 17.); if (r > .972 - k * .004) { vec3 at = i + .25 + .5 * vec3(h3(i + 1.7), h3(i + 5.3), h3(i + 9.1)); float m = length(cross(normalize(at), p)), b = pow(h3(i + 3.3), 9.) * 3.6 + .16; float t = h3(i + 11.); vec3 tint = mix(vec3(.62, .76, 1.), vec3(1., .82, .62), smoothstep(.55, 1., t)); c += tint * b * smoothstep(.13 + .05 * b, .0, m); } }
  float band = exp(-pow(dot(d, normalize(vec3(.42, .78, -.46))) * 3.3, 2.)), dust = fbm(d * 5.5 + 3., 6.), glow = fbm(d * 2.6 + 11., 5.); c += band * (vec3(.040, .046, .066) * glow * 1.8) * smoothstep(.72, .32, dust); c += vec3(.030, .010, .016) * smoothstep(.52, .82, fbm(d * 2.1 + 23., 5.)) + vec3(.004, .018, .028) * smoothstep(.50, .84, fbm(d * 1.7 + 41., 5.)); return c; }

void main(){
  vec2 p = (gl_FragCoord.xy * 2. - uRes) / uRes.y; float tall = uRes.x / uRes.y, up = uUp;
  float a = exp(mix(log(.010), log(.36), smoothstep(.0, 1., up))), dip = acos(1. / (1. + a)); vec3 eye = vec3(0, 1. + a, 0);                                   // height over the ground, in planet radii
  float roll = mix(.0, -.30, smoothstep(.45, 1., up)) - uDay * .05, pitch = -dip + mix(.16, .30, smoothstep(.2, 1., up)) - uDay * .04 + uLook.y * .02, yaw = uLook.x * .03 + uDay * .06, lens = mix(1.35, 1.7, up);
  vec2 q = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * p; vec3 d = normalize(vec3(q, -lens)); d.yz = mat2(cos(pitch), sin(pitch), -sin(pitch), cos(pitch)) * d.yz; d.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * d.xz;
  float rise = -dip - .10 + .165 * smoothstep(.60, 1., up) + uDay * .10; vec3 sun = normalize(vec3(.34, tan(rise), -1.)), moon = normalize(vec3(-.55, .62, .25)), c = vec3(0);

  vec2 hit = sphere(eye, d, 1.); float mu = dot(d, sun), near = -dot(eye, d); vec3 close = eye + d * max(near, 0.); float over = length(close) - 1., lit = smoothstep(-.32, .20, dot(normalize(close), sun)); vec3 sky = vec3(.16, .40, 1.);
  if (hit.x > 0.) {
    vec3 n = eye + d * hit.x; float oct = mix(5., 8., uDetail) - clamp(log2(hit.x * 2.5 + .35), 0., 3.), k = cloud(n, oct); float s = dot(n, sun), day = smoothstep(-.06, .34, s);
    vec3 to = normalize(sun - n * s); float relief = clamp((k - cloud(normalize(n + to * .012), oct - 1.)) * 2.6, -1., 1.); vec3 tm = normalize(moon - n * dot(n, moon)); float mr = clamp((k - cloud(normalize(n + tm * .010), oct - 1.5)) * 2.4, -1., 1.);
    float land = smoothstep(.50, .56, fbm(n * 2.1 + 31., 6.)); vec3 ground = mix(vec3(.006, .020, .045), vec3(.060, .058, .040), land); float glint = pow(max(dot(reflect(d, n), sun), 0.), 90.) * (1. - land) * 2.2;
    vec3 warm = mix(vec3(1.5, .50, .17), vec3(1.05, .99, .93), smoothstep(.0, .24, s)); c = mix(ground * day * 1.7 + glint * warm, warm * (.42 + .75 * relief) * day * 1.1, k * k * (3. - 2. * k));
    c += mix(vec3(.003, .006, .011), vec3(.046, .064, .094) * (.55 + 1.5 * mr), k) * (1. - day * .9) * mix(1., .34, smoothstep(.35, 1., up));                      // moonlight on the cloud tops
    for (float i = 0.; i < 3.; i++) { float e = floor(uT * .55 + i * .37), r = h3(vec3(e, i, 4.)); vec3 at = normalize(vec3((h3(vec3(e, i, 1.)) - .5) * .9, 1., -.25 - h3(vec3(e, i, 2.)) * .8)); float beat = fract(uT * .55 + i * .37); c += vec3(.55, .70, 1.) * k * exp(-dot(n - at, n - at) * mix(900., 160., up)) * step(.45, r) * (exp(-beat * 16.) + .7 * exp(-abs(beat - .16) * 40.)) * 1.3 * (1. - day); }   // the storm goes on underneath
    float edge = hit.x / sqrt(a * (2. + a)), haze = .10 * edge + .75 * pow(edge, 9.); c = mix(c, sky * (.10 + .62 * lit) * vec3(.8, .95, 1.) + vec3(1., .42, .14) * pow(max(mu, 0.), 14.) * lit * .8, haze * mix(.25, 1., lit)); c += vec3(.010, .020, .040) * haze * (1. - lit);
  } else {
    float air = near > 0. ? exp(-over / .0125) : exp(-a / .0125), high = near > 0. ? exp(-over / .034) : exp(-a / .034); c = stars(d) * (1. - air) * smoothstep(.16, .62, up) * mix(1., .55, uDay);
    vec3 glow = mix(sky, vec3(1.3, .46, .13), pow(max(mu, 0.), 9.) * exp(-over / .010) * .95); c += glow * (air * 1.05 + high * .20) * lit; c += vec3(.018, .034, .066) * air * (1. - lit) + vec3(.020, .070, .050) * exp(-pow((over - .030) / .008, 2.)) * .35 * smoothstep(.4, .9, up);   // thin green airglow
    float seen = smoothstep(-.004, .010, over + step(near, 0.)); vec3 white = vec3(1.25, 1.10, .94); c += white * smoothstep(.99988, .99993, mu) * 34. * seen;
  }
  float block = smoothstep(-dip - .035, -dip + .055, rise), m = max(mu, 0.); vec2 f = (p - vec2(sun.x, 0.)) ; c += vec3(1., .66, .38) * (pow(m, 900.) * 1.5 + pow(m, 90.) * .42 + pow(m, 9.) * .055) * block;
  vec3 r = d - sun * mu; float streak = exp(-abs(dot(r, normalize(cross(sun, vec3(1, 0, 0))))) * 130.) * exp(-abs(r.x) * 9.) * step(0., mu); c += vec3(.62, .70, 1.) * streak * .34 * block;                                                      // the lens smears it sideways

  // Inside the storm: cloud rushing down past you, lit from within now and then.
  float fog = 1. - smoothstep(.10, .34, up); if (fog > .001) { vec2 s = p * vec2(.9, 1.); float z = up * 13. + uT * .05; vec3 w = vec3(s * 1.15 + vec2(0, z), uT * .05); float v = fbm(w + 1.6 * fbm(w * .8 + 4., 3.), 6.), v2 = fbm(vec3(s * 2.7 + vec2(3., z * 1.9), uT * .08), 5.); float d1 = smoothstep(.34, .74, v * .74 + v2 * .30);
    float e = floor(uT * .42), beat = fract(uT * .42), on = step(.40, h3(vec3(e, 2., 7.))) * (exp(-beat * 14.) + .8 * exp(-abs(beat - .13) * 46.)); vec2 at = vec2((h3(vec3(e, 1., 1.)) - .5) * tall * 1.5, h3(vec3(e, 3., 1.)) - .2);
    vec3 in_ = mix(vec3(.001, .002, .003), vec3(.030, .038, .046), d1 * d1) * mix(.7, 2.4, smoothstep(.02, .26, up)) + vec3(.42, .58, 1.) * on * (exp(-dot(p - at, p - at) * 1.1) * (.05 + 1.7 * d1 * d1) + exp(-dot(p - at, p - at) * 14.) * .9 * d1); float hole = smoothstep(.10, .34, up) * 1.5; c = mix(c, in_, clamp(fog * 1.45 - hole * (1. - d1) * .9, 0., 1.)); }

  if (uJump > 0.) { float R = length(p), g = atan(p.y, p.x), l = log(R + .02); c *= pow(1. - min(1., uJump * 1.35), 1.5); vec3 s = vec3(0); for (float k = 0.; k < 3.; k++) { float n = 150. + 110. * k, i = floor(g * n / 6.2832 * 2.), r = h3(vec3(i * 1.37 + 2.1, k * 7.3 + 1.9, 3.7)), z = h3(vec3(i * 2.71 + .7, k * 3.1 + 4.4, 9.2)), x = fract(l * (.30 + .25 * z) - uT * (.45 + .7 * z) + z * 17.); s += mix(vec3(.55, .75, 1.), vec3(1., .74, .92), h3(vec3(i * .77, k + 3.3, 8.))) * step(.80, r) * smoothstep(1. - .92 * uJump, 1., x) * smoothstep(.5, .12, abs(fract(g * n / 6.2832 * 2.) - .5)) * smoothstep(.02, .7, R); } c += s * smoothstep(0., .22, uJump) * (1. - smoothstep(.62, .95, uJump)) * 1.25; }

  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (hash(gl_FragCoord.xy + fract(uT) * 61.) - .5) * .018; o = vec4(c, 1.);
}`;

export class Sky {
  constructor(canvas) { this.view = new Screen(canvas, SKY); }
  size(w, h, scale) { this.view.size(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale))); }
  draw({ t, up = 1, day = 0, jump = 0, look = [0, 0], detail = 1 }) { const v = this.view; v.set('uRes', v.canvas.width, v.canvas.height); v.set('uLook', ...look); v.set('uT', t); v.set('uUp', up); v.set('uDay', day); v.set('uJump', jump); v.set('uDetail', detail); v.draw(); }
}
