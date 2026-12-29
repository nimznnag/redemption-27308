// The 3D robot viewer. viewer.js is this file bundled with three.js (MIT licence):
//   npm install three meshoptimizer esbuild
//   npx esbuild viewer-source.js --bundle --minify --format=iife --outfile=viewer.js
// model.js holds the robot itself, a simplified copy of the team's CAD model.
import { AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, Matrix3, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Group, Box3, Vector3, Spherical, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './node_modules/meshoptimizer/meshopt_decoder_reference.js';   // plain JavaScript, works everywhere

window.showRobot3D = async (canvas, data) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const room = new PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const camera = new PerspectiveCamera(28, 1, 0.01, 50);

  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const loader = new GLTFLoader().setMeshoptDecoder({ ...MeshoptDecoder, supported: true, ready: Promise.resolve() });
  const parts = (await loader.parseAsync(bytes.buffer, '')).scene;

  // The file stores each kind of part once. Join all copies of one colour into a
  // single shape, so the graphics card draws about 45 things and not 1,300.
  // The CAD model lies on its back, so stand it up, front towards +z.
  parts.applyMatrix4(new Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  parts.updateMatrixWorld(true);
  const byColour = new Map();
  parts.traverse(o => {
    if (!o.isMesh) return;
    const key = o.material.color.getHexString();
    if (!byColour.has(key)) byColour.set(key, []);
    byColour.get(key).push(o);
  });
  const robot = new Group(), a = new Vector3(), turn = new Matrix3();
  for (const [key, meshes] of byColour) {
    const count = f => meshes.reduce((n, m) => n + f(m.geometry), 0);
    const place = new Float32Array(count(g => g.attributes.position.count) * 3), facing = new Int8Array(place.length), index = new Uint32Array(count(g => g.index.count));
    let v = 0, i = 0;
    for (const m of meshes) {
      const { position, normal } = m.geometry.attributes, from = v / 3;
      turn.getNormalMatrix(m.matrixWorld);
      for (let k = 0; k < position.count; k++, v += 3) {
        a.fromBufferAttribute(position, k).applyMatrix4(m.matrixWorld).toArray(place, v);
        a.fromBufferAttribute(normal, k).applyMatrix3(turn).normalize().multiplyScalar(127).toArray(facing, v);
      }
      for (let k = 0; k < m.geometry.index.count; k++) index[i++] = m.geometry.index.getX(k) + from;
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(place, 3));
    shape.setAttribute('normal', new BufferAttribute(facing, 3, true));
    shape.setIndex(new BufferAttribute(index, 1));
    const colour = new Color('#' + key), hsl = colour.getHSL({});
    colour.setHSL(hsl.h, hsl.s * 0.86, hsl.l);          // CAD colours are too pure for a photo look
    const metal = hsl.s < 0.08 && hsl.l > 0.3;          // bare aluminium
    const mesh = new Mesh(shape, new MeshStandardMaterial({ color: colour, roughness: metal ? 0.42 : 0.6, metalness: metal ? 0.35 : 0 }));
    mesh.castShadow = mesh.receiveShadow = true;
    robot.add(mesh);
  }
  scene.add(robot);

  // Stand it on the floor in the middle, whatever units the model uses
  const box = new Box3().setFromObject(robot), size = box.getSize(new Vector3()), middle = box.getCenter(new Vector3());
  const unit = 1 / Math.max(size.x, size.y, size.z);
  robot.scale.multiplyScalar(unit);
  robot.position.sub(middle.multiplyScalar(unit));
  const floor = -size.y * unit / 2;

  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-0.7, 2.6, 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 6 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.004; sun.shadow.radius = 9;
  scene.add(sun, new AmbientLight(0xffffff, 0.35));
  const ground = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: 0.24 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = floor - 0.001; ground.receiveShadow = true;
  scene.add(ground);
  renderer.shadowMap.autoUpdate = false;   // nothing moves but the camera, so one shadow is enough
  renderer.shadowMap.needsUpdate = true;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !calm;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.enableZoom = false;             // the wheel keeps scrolling the page
  controls.minDistance = 1.1; controls.maxDistance = 4;
  controls.maxPolarAngle = Math.PI * 0.53; // not under the floor
  canvas.style.touchAction = 'pan-y';      // up and down still scrolls on phones

  // Draw only when something changes
  let queued = 0, glide = null;
  const draw = () => {
    queued = 0;
    if (glide) {
      const k = Math.min(1, (performance.now() - glide.t) / glide.ms), e = 1 - (1 - k) ** 3;
      const s = new Spherical(glide.a.radius + (glide.b.radius - glide.a.radius) * e, glide.a.phi + (glide.b.phi - glide.a.phi) * e, glide.a.theta + (glide.b.theta - glide.a.theta) * e);
      camera.position.setFromSpherical(s); camera.lookAt(0, 0, 0);
      if (k === 1) glide = null;
      controls.update();
      ask();
    } else if (controls.update()) ask();
    renderer.render(scene, camera);
  };
  const ask = () => { if (!queued) queued = requestAnimationFrame(draw); };
  controls.addEventListener('change', ask);
  controls.addEventListener('start', () => { glide = null; });

  let far = 2.3;                           // how far back the whole robot fits
  const now = () => new Spherical().setFromVector3(camera.position);
  const goTo = (phi, theta, radius, ms = 700) => {
    const a = now(), b = new Spherical(Math.max(1.1, Math.min(4, radius)), phi, theta);
    b.theta = a.theta + ((b.theta - a.theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;   // the short way round
    glide = { a, b, t: performance.now(), ms: calm ? 1 : ms };
    ask();
  };
  const VIEWS = { start: [1.2, 0.72], front: [1.35, 0], side: [1.45, Math.PI / 2], back: [1.3, Math.PI, 1.05], top: [0.15, 0, 1.45] };   // down from above, around, distance
  const api = {
    view: (name, ms) => goTo(VIEWS[name][0], VIEWS[name][1], far * (VIEWS[name][2] || 1), ms),
    turn: (x, y) => { const s = now(); goTo(Math.max(0.15, Math.min(Math.PI * 0.53, s.phi + y)), s.theta + x, s.radius, 220); },
    zoom: k => { const s = now(); goTo(s.phi, s.theta, s.radius * k, 260); },
  };

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    far = Math.max(2.12, 2.3 / camera.aspect);
    ask();
  };
  camera.position.setFromSpherical(new Spherical(2.3, VIEWS.start[0], VIEWS.start[1] + (calm ? 0 : 1.3)));
  fit();
  new ResizeObserver(fit).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; ask(); });
  api.view('start', 1600);                 // one short turn, to show that it is 3D
  return api;
};
