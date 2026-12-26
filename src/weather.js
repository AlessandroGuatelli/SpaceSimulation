// Giorno e notte, pioggia o neve, aurore.
import * as THREE from 'three';
import { random } from './data.js';

const DAY = 240; // secondi per un giorno intero
const smooth = THREE.MathUtils.smoothstep;

export class Weather {
  constructor({ scene, planet, sky, dome, hemi, sun, disc, sunDir }) {
    const ph = planet.physics;
    Object.assign(this, { scene, dome, hemi, sun, disc, sunDir, ph });
    this.locked = !!ph.locked && !planet.body;
    this.clock = this.locked ? 0.04 : 0.14;
    this.baseSky = sky.clone();
    this.baseFog = scene.fog?.color.clone();
    this.baseHemi = hemi.intensity;
    this.baseSun = sun.intensity;
    this.baseClouds = dome.material.uniforms.clouds.value;
    this.duskColor = new THREE.Color(planet.body === 'Marte' ? '#3f6f9f' : '#c4562a');
    this.night = new THREE.Color('#05081a');
    this.wet = ph.pressure > 0.2 && ph.water > 0.05 && ph.temp < 60;
    this.snow = ph.temp < 2;
    this.rain = 0;
    this.raining = false;
    this.timer = 30;
    this.light = 1;
    if (this.wet) this.makeDrops();
    if (ph.magnetic && ph.pressure > 0.05) this.makeAurora();
  }

  makeDrops() {
    const n = this.snow ? 1800 : 1200, r = random(3);
    this.drops = Array.from({ length: n }, () => [(r() - 0.5) * 60, r() * 30, (r() - 0.5) * 60, 0.8 + r() * 0.4]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (this.snow ? 3 : 6)), 3));
    this.fall = this.snow
      ? new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, depthWrite: false }))
      : new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaac4e8, transparent: true, depthWrite: false }));
    this.fall.frustumCulled = false;
    this.fall.visible = false;
    this.scene.add(this.fall);
  }

  makeAurora() {
    this.aurora = new THREE.Mesh(new THREE.CylinderGeometry(1700, 1700, 700, 96, 1, true), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, power: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float time, power; varying vec2 vUv;
        void main(){
          float x = vUv.x * 6.2831;
          float wave = 0.35 + 0.12 * sin(x * 3.0 + time * 0.3) + 0.08 * sin(x * 7.0 - time * 0.5);
          float band = smoothstep(wave - 0.06, wave, vUv.y) * smoothstep(wave + 0.55, wave, vUv.y);
          float rays = 0.55 + 0.45 * sin(x * 90.0 + sin(x * 13.0 + time) * 4.0);
          float where = smoothstep(0.0, 0.8, sin(x * 2.0 + time * 0.07));
          vec3 c = mix(vec3(0.1, 1.0, 0.5), vec3(0.6, 0.2, 0.9), smoothstep(wave, wave + 0.5, vUv.y));
          gl_FragColor = vec4(c, band * rays * where * power * 0.6);
          #include <colorspace_fragment>
        }`,
    }));
    this.aurora.renderOrder = 3;
    this.scene.add(this.aurora);
  }

  skip() {
    this.clock = (this.clock + 0.25) % 1;
  }

  update(dt, time, at) {
    if (!this.locked) this.clock = (this.clock + dt / DAY) % 1;
    const a = this.clock * Math.PI * 2, elev = Math.sin(a);
    this.sunDir.set(Math.cos(a) * 0.8, this.locked ? 0.14 : elev * 0.8, -0.55).normalize();
    const day = this.locked ? 1 : smooth(elev, -0.12, 0.25);
    const dusk = this.locked ? 0.5 : Math.exp(-((elev / 0.17) ** 2));

    if (this.wet) {
      if ((this.timer -= dt) < 0) { this.raining = !this.raining; this.timer = this.raining ? 30 + Math.random() * 30 : 50 + Math.random() * 60; }
      this.rain = THREE.MathUtils.clamp(this.rain + (this.raining ? dt : -dt) / 6, 0, 1);
    }
    this.light = day * (1 - this.rain * 0.45);

    const u = this.dome.material.uniforms;
    u.sky.value.copy(this.baseSky).lerp(new THREE.Color(0x777f88), this.rain * 0.55).lerp(this.night, 1 - day);
    u.light.value = 0.08 + 0.92 * this.light;
    u.dusk.value = dusk * (1 - this.rain);
    u.duskColor.value.copy(this.duskColor);
    u.clouds.value = Math.min(1.4, this.baseClouds + this.rain * 0.9);
    u.time.value = time;
    if (this.baseFog) {
      this.scene.fog.color.copy(this.baseFog).multiplyScalar(0.05 + 0.95 * this.light).lerp(this.duskColor, dusk * 0.25);
    }
    this.hemi.intensity = this.baseHemi * (0.22 + 0.78 * this.light);
    this.sun.intensity = this.baseSun * day * (1 - this.rain * 0.7) * smooth(this.sunDir.y, -0.02, 0.1);
    this.disc.material.opacity = smooth(this.sunDir.y, -0.08, 0.02) * (1 - this.rain);

    if (this.fall) {
      this.fall.visible = this.rain > 0.02;
      this.fall.material.opacity = this.rain * (this.snow ? 0.9 : 0.55);
      if (this.fall.visible) {
        const p = this.fall.geometry.attributes.position.array, speed = this.snow ? 2.5 : 24;
        this.drops.forEach((d, i) => {
          d[1] -= speed * d[3] * dt;
          if (d[1] < 0) d[1] += 30;
          const x = at.x + d[0] + (this.snow ? Math.sin(time + i) * 0.4 : 0), y = at.y - 8 + d[1], z = at.z + d[2];
          if (this.snow) p.set([x, y, z], i * 3);
          else p.set([x, y, z, x, y + 0.7, z], i * 6);
        });
        this.fall.geometry.attributes.position.needsUpdate = true;
      }
    }
    if (this.aurora) {
      this.aurora.position.set(at.x, 520, at.z);
      this.aurora.material.uniforms.time.value = time;
      this.aurora.material.uniforms.power.value = (1 - day) * (1 - this.rain);
      this.aurora.visible = day < 0.95;
    }
    return day;
  }
}
