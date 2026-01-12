import * as THREE from "three";

import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

let camera, scene, renderer, composer, bokehPass;
let materials = [];

// AUDIO (NEW)
let audioCtx, analyser, dataArray;

let mouseX = 0, mouseY = 0;
let halfX = window.innerWidth / 2;
let halfY = window.innerHeight / 2;

const visuals = window.ROOM_DATA.visuals || {};

init();

function init() {

  // -----------------
  // AUDIO SETUP (NEW)
  // -----------------
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  dataArray = new Uint8Array(analyser.frequencyBinCount);

  // Start audio on user interaction
  document.body.addEventListener("click", async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const src = audioCtx.createMediaStreamSource(stream);
    src.connect(analyser);
  }, { once: true });

  // -----------------
  // RENDERER
  // -----------------
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setAnimationLoop(animate);
  document.body.appendChild(renderer.domElement);

  // CAMERA
  camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    1,
    3000
  );
  camera.position.z = 200;

  scene = new THREE.Scene();

  // ENV MAP
  const env = new THREE.CubeTextureLoader().load([
    "/textures/cube/SwedishRoyalCastle/px.jpg",
    "/textures/cube/SwedishRoyalCastle/nx.jpg",
    "/textures/cube/SwedishRoyalCastle/py.jpg",
    "/textures/cube/SwedishRoyalCastle/ny.jpg",
    "/textures/cube/SwedishRoyalCastle/pz.jpg",
    "/textures/cube/SwedishRoyalCastle/nz.jpg"
  ]);

  const baseMaterial = new THREE.MeshBasicMaterial({
    envMap: env,
    color: visuals.colorTheme || "#ff4f6a"
  });

  const geometry = new THREE.SphereGeometry(1, 20, 10);
  const grid = { x: 14, y: 9, z: 14 };
  const scale = 60;

  for (let i = 0; i < grid.x; i++) {
    for (let j = 0; j < grid.y; j++) {
      for (let k = 0; k < grid.z; k++) {

        const mat = baseMaterial.clone();
        materials.push(mat);

        const mesh = new THREE.Mesh(geometry, mat);

        mesh.position.set(
          200 * (i - grid.x / 2),
          200 * (j - grid.y / 2),
          200 * (k - grid.z / 2)
        );

        mesh.scale.set(scale, scale, scale);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();

        scene.add(mesh);
      }
    }
  }

  initPostprocessing();

  document.body.addEventListener("pointermove", onPointerMove);
  window.addEventListener("resize", onResize);
}

function initPostprocessing() {

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  bokehPass = new BokehPass(scene, camera, {
    focus: 500.0,
    aperture: 0.00005,
    maxblur: 0.01
  });

  composer.addPass(bokehPass);
  composer.addPass(new OutputPass());
}

function onPointerMove(e) {
  mouseX = e.clientX - halfX;
  mouseY = e.clientY - halfY;
}

function onResize() {
  halfX = window.innerWidth / 2;
  halfY = window.innerHeight / 2;

  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {

  // -----------------
  // AUDIO ANALYSIS (NEW)
  // -----------------
  analyser.getByteFrequencyData(dataArray);

  const bass =
    dataArray.slice(0, dataArray.length / 3).reduce((a, b) => a + b, 0) /
    (dataArray.length / 3) / 255;

  // Map bass → depth of field
  bokehPass.uniforms.focus.value = 400 + bass * 600;
  bokehPass.uniforms.aperture.value = 0.00002 + bass * 0.00015;

  // -----------------
  // CAMERA MOTION
  // -----------------
  const time = Date.now() * 0.00005;

  camera.position.x += (mouseX - camera.position.x) * 0.03;
  camera.position.y += (-mouseY - camera.position.y) * 0.03;
  camera.lookAt(scene.position);

  // Animate colours
  materials.forEach((mat, i) => {
    const h = (360 * (i / materials.length + time) % 360) / 360;
    mat.color.setHSL(h, 1, 0.5);
  });

  composer.render();
}
