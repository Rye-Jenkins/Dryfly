// 3D models on the program: a glTF binary (.glb) drawn with three.js on a transparent canvas, lit by a soft room so
// its own materials look as they were made, framed to fit and turning at the graphic's Spin. Every page that draws
// the program (the UltraStudio window, OBS, the control window's monitor) turns it by the same clock, so they agree.
import * as THREE from "three";
import { GLTFLoader } from "/node_modules/three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "/node_modules/three/examples/jsm/environments/RoomEnvironment.js";

const W = 1920;
const H = 1080;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // many exporters compress with it
const files = new Map(); // address → its loaded glTF, so taking it again doesn't load it again

/**
 * Draws the model at url into holder (a 1920 × 1080 box), turning spin degrees a second from takenAt (ms, Date.now()),
 * tilted toward the camera by tilt degrees. Returns { set(options), dispose() }; set changes spin and tilt on air.
 */
function create(holder, url, { spin = 20, tilt = 10, takenAt = Date.now() } = {}) {
  // Premultiplied alpha, as the UltraStudio sends fill and key
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" });
  holder.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.01, 1000);
  const turn = new THREE.Group(); // spins about its upright axis
  const lean = new THREE.Group(); // tilts the turning model toward the camera
  lean.add(turn);
  scene.add(lean);

  let options = { spin, tilt };
  let frame = 0;
  let gone = false;

  (files.get(url) ?? files.set(url, loader.loadAsync(url)).get(url))
    .then((gltf) => {
      if (gone) return;
      const model = gltf.scene.clone(true);
      // Centred on its middle and framed so its widest turn fits the box with a margin, whatever units it was made in
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      model.position.sub(box.getCenter(new THREE.Vector3()));
      turn.add(model);
      const radius = Math.max(Math.hypot(size.x, size.z), size.y) / 2 || 1;
      const fov = THREE.MathUtils.degToRad(camera.fov) / 2;
      const distance = (radius / Math.sin(fov)) * 1.05;
      camera.position.set(0, 0, distance);
      camera.near = distance / 100;
      camera.far = distance * 100;
      camera.updateProjectionMatrix();
    })
    .catch((error) => (files.delete(url), console.error("3D model:", error)));

  function draw() {
    if (gone) return;
    turn.rotation.y = THREE.MathUtils.degToRad((((Date.now() - takenAt) / 1000) * (Number(options.spin) || 0)) % 360);
    lean.rotation.x = THREE.MathUtils.degToRad(Number(options.tilt) || 0);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  draw();

  return {
    set(next) {
      options = { ...options, ...next };
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // a show can take a model many times: hand its WebGL context back each time
      renderer.domElement.remove();
    },
  };
}

window.DryFlyModel = { create };
window.dispatchEvent(new Event("dryfly-model"));
