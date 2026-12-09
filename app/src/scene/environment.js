// Sky, sun/moon lighting from real sun position (or HA's sun.sun), stars, rain/snow/fog.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { GEO, FACING } from '../plan/house.js';

const rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function sunPosition(date, lat = GEO.lat, lon = GEO.lon) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad, h = lst - ra, la = lat * rad;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(h));
  return { elev: el / rad, az: (az / rad + 360) % 360 };
}

export const weatherKind = (s) => ({ rainy: 'rain', pouring: 'rain', 'lightning-rainy': 'rain', lightning: 'cloud', snowy: 'snow', 'snowy-rainy': 'snow', hail: 'rain', fog: 'fog', cloudy: 'cloud', partlycloudy: 'part', windy: 'part', 'windy-variant': 'part', exceptional: 'cloud' })[s] || 'clear';

export class Environment {
  constructor(scene, renderer, center) {
    this.scene = scene; this.renderer = renderer; this.center = center;
    this.sky = new Sky(); this.sky.scale.setScalar(3000); scene.add(this.sky);
    const u = this.sky.material.uniforms; u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .85;
    this.sun = new THREE.DirectionalLight(0xfff1d6, 3); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -22; sc.right = sc.top = 22; sc.near = 1; sc.far = 200;
    this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .04; this.sun.target.position.copy(center); scene.add(this.sun, this.sun.target);
    this.moon = new THREE.DirectionalLight(0x8fa8ff, 0); this.moon.target.position.copy(center); scene.add(this.moon, this.moon.target);
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b5e4b, .5); scene.add(this.hemi);
    // image-based sky light: a second Sky rendered into a PMREM env map (soft fill + reflections, like Blender's sky)
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envSky = new Sky(); this.envSky.scale.setScalar(900);
    this.envScene = new THREE.Scene(); this.envScene.add(this.envSky); this.envRT = null; this.envKey = '';
    // stars
    const n = 1800, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const z = Math.random(), a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z); p.set([r * Math.cos(a) * 2000, z * 2000, r * Math.sin(a) * 2000], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(this.stars);
    scene.fog = new THREE.FogExp2(0xbcd0e6, .0009);
    // precipitation
    const N = 3000, pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pp.set([(Math.random() - .5) * 70 + center.x, Math.random() * 25, (Math.random() - .5) * 70 + center.z], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    this.precip = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xaecbff, size: 2, sizeAttenuation: false, transparent: true, opacity: .6, depthWrite: false }));
    this.precip.visible = false; this.precip.frustumCulled = false; scene.add(this.precip);
    this.kind = 'clear'; this.facing = 'S'; this.elev = 30; this.az = 180; this.lowQuality = false;
  }
  setWeather(state) {
    this.kind = weatherKind(state); const k = this.kind, m = this.precip.material;
    this.precip.visible = k === 'rain' || k === 'snow';
    m.color.set(k === 'snow' ? 0xffffff : 0xaecbff); m.size = k === 'snow' ? 3.5 : 1.6; m.opacity = k === 'snow' ? .85 : .55;
  }
  // elev/az in degrees (from HA's sun.sun or computed)
  setSun(elev, az) {
    this.elev = elev; this.az = az;
    const north = FACING[this.facing] || 0, a = (az - north) * rad, e = elev * rad;
    // plan: +y = north when facing S. world: x = east, -z = north
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const day = clamp((elev + 3) / 12, 0, 1), dusk = clamp(1 - Math.abs(elev - 2) / 10, 0, 1), k = this.kind;
    const cloud = { cloud: .35, rain: .22, snow: .4, fog: .3, part: .75 }[k] ?? 1;
    this.sun.position.copy(this.center).addScaledVector(dir.y > .02 ? dir : new THREE.Vector3(dir.x, .02, dir.z).normalize(), 90);
    this.sun.intensity = 3.4 * day * cloud; this.sun.color.setHSL(.095 - .03 * dusk, .25 + .5 * dusk, .78 - .18 * dusk);
    this.sun.castShadow = elev > -1;
    this.hemi.intensity = (.1 + .36 * day) * (k === 'clear' ? 1 : 1.1);   // the sky env map supplies the rest this.hemi.color.setHSL(.6, .5 - .2 * (1 - day), .65 + .2 * day); this.hemi.groundColor.setHSL(.09, .25, .3 * day + .06);
    this.moon.position.set(-dir.x * 60 + this.center.x, Math.max(12, -dir.y * 70), -dir.z * 60 + this.center.z);
    this.moon.intensity = .6 * (1 - day) * (k === 'clear' || k === 'part' ? 1 : .5);
    const u = this.sky.material.uniforms; u.sunPosition.value.copy(dir);
    u.turbidity.value = k === 'clear' ? 4 : k === 'part' ? 7 : 14; u.rayleigh.value = k === 'clear' ? 1.6 : .6;
    this.renderer.toneMappingExposure = .72 + .38 * day;
    this.stars.material.opacity = clamp(1 - (elev + 8) / 10, 0, 1) * (k === 'clear' ? 1 : k === 'part' ? .5 : 0);
    this.scene.fog.color.setHSL(.6, .25 * day + .1, .08 + .62 * day);
    this.scene.fog.density = k === 'fog' ? .018 : k === 'rain' || k === 'snow' ? .005 : .0009;
    this.isNight = elev < -2;
    this.updateEnv(day);
  }
  updateEnv(day) {
    const key = `${Math.round(this.elev / 2)}|${Math.round(this.az / 4)}|${this.kind}`;
    if (key === this.envKey) return; this.envKey = key;
    const src = this.sky.material.uniforms, dst = this.envSky.material.uniforms;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) dst[k].value = src[k].value;
    dst.sunPosition.value.copy(src.sunPosition.value);
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 2000);
    if (this.envRT) this.envRT.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = .22 * day + .02;
  }
  tick(dt, t, camPos) {
    this.sky.position.copy(camPos);
    if (!this.precip.visible) return;
    const a = this.precip.geometry.attributes.position, N = a.count, fall = this.kind === 'rain' ? 16 : 1.6;
    for (let i = 0; i < N; i++) { let y = a.getY(i) - fall * dt; if (this.kind === 'snow') a.setX(i, a.getX(i) + Math.sin(t + i) * dt * .3); if (y < 0) y += 25; a.setY(i, y); }
    a.needsUpdate = true;
  }
}
