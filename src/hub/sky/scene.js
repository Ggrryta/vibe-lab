import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LensShader, ZoomBlurShader, FinalShader } from './passes.js';
import { createStarLayers } from './starLayers.js';
import { createNebulaLayers } from './nebulaLayers.js';
import { createWorkStars } from './workStars.js';
import { createConstellation } from './constellation.js';
import { createPlanet } from './planet.js';
import { createBlackHole } from './blackHole.js';
import { createMeteors } from './meteors.js';
import { createCameraRig } from './cameraRig.js';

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
  renderer.setClearColor(0x020205, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 4000);
  const rig = createCameraRig(camera);
  rig.homePosition(camera.position);

  const starLayers = createStarLayers({ coarse, pixelRatio });
  for (const layer of starLayers.layers) scene.add(layer);

  const blackHole = createBlackHole({ coarse });
  scene.add(blackHole.mesh);

  const nebulaLayers = createNebulaLayers();
  scene.add(nebulaLayers.group);

  const workStars = createWorkStars(works, { coarse, pixelRatio });
  scene.add(workStars.group);

  const constellation = createConstellation(workStars.stars);
  scene.add(constellation.lines);

  const planet = createPlanet({ coarse });
  scene.add(planet.group);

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

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.25);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const finalPass = new ShaderPass(FinalShader);
  finalPass.uniforms.uResolution.value.set(innerWidth * pixelRatio, innerHeight * pixelRatio);
  composer.addPass(finalPass);

  function resize(overridePR) {
    const w = innerWidth;
    const h = innerHeight;
    const aspect = w / Math.max(1, h);
    const pr = overridePR ?? Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.75);

    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);

    lensPass.uniforms.uAspect.value = aspect;
    starLayers.uniforms.uPixelRatio.value = pr;
    finalPass.uniforms.uResolution.value.set(w * pr, h * pr);

    blackHole.layout(camera.fov, aspect);
    planet.layout(camera.fov, aspect);
    workStars.layout(camera.fov, aspect, pr);
    constellation.syncPositions();
  }
  resize();

  function render() {
    lensPass.enabled = lensPass.uniforms.uStrength.value > 0.001;
    zoomBlurPass.enabled = zoomBlurPass.uniforms.uStrength.value > 0.001;
    composer.render();
  }

  return {
    renderer,
    composer,
    bloomPass,
    finalPass,
    scene,
    camera,
    rig,
    starLayers,
    nebulaLayers,
    workStars,
    constellation,
    planet,
    blackHole,
    meteors,
    lensPass,
    zoomBlurPass,
    resize,
    render,
  };
}
