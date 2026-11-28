import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LensShader, ZoomBlurShader } from './passes.js';
import { createStarfield } from './starfield.js';
import { createNebula } from './nebula.js';
import { createWorkStars } from './workStars.js';
import { createConstellation } from './constellation.js';
import { createMeteors } from './meteors.js';

export function createSkyScene(canvas, works, { coarse = false, still = false } = {}) {
  const gl =
    canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }) ||
    canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL unavailable');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const pixelRatio = Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x03040a, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);
  camera.position.set(0, 0, 0);

  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const nebula = createNebula();
  scene.add(nebula.mesh);

  const starfield = createStarfield({ coarse, pixelRatio });
  skyGroup.add(starfield.points);

  const workStars = createWorkStars(works);
  skyGroup.add(workStars.group);

  const constellation = createConstellation(workStars.stars);
  skyGroup.add(constellation.lines);

  const meteors = createMeteors({ disabled: still });
  scene.add(meteors.group);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const lensPass = new ShaderPass(LensShader);
  lensPass.uniforms.uAspect.value = innerWidth / innerHeight;
  lensPass.enabled = false;
  composer.addPass(lensPass);

  const zoomBlurPass = new ShaderPass(ZoomBlurShader);
  zoomBlurPass.enabled = false;
  composer.addPass(zoomBlurPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.2);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    const aspect = w / Math.max(1, h);
    const pr = Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.75);

    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);

    lensPass.uniforms.uAspect.value = aspect;
    starfield.uniforms.uPixelRatio.value = pr;

    workStars.layout(camera.fov, aspect);
    constellation.syncPositions();
  }
  resize();

  function render() {
    nebula.mesh.rotation.set(skyGroup.rotation.x * 0.6, skyGroup.rotation.y * 0.6, 0);
    lensPass.enabled = lensPass.uniforms.uStrength.value > 0.001;
    zoomBlurPass.enabled = zoomBlurPass.uniforms.uStrength.value > 0.001;
    composer.render();
  }

  return {
    renderer,
    scene,
    camera,
    skyGroup,
    starfield,
    nebula,
    workStars,
    constellation,
    meteors,
    lensPass,
    zoomBlurPass,
    resize,
    render,
  };
}
