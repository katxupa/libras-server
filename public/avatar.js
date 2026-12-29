// The avatar: loads it and plays signs one after the other, with three.js.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

/** Seconds to blend from one sign into the next. */
const BLEND = 0.25;
/** Seconds to hold a finished sign, so it can be read. */
const HOLD = 0.35;
/** Metres to each side of the body that a sign may use. */
const REACH = 0.75;

export class Avatar {
  speed = 1;
  #loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  #clips = new Map();
  #mixer;
  #idle;
  #current;
  #playing = 0;
  #waits = new Set();

  static async load(canvas) {
    const avatar = new Avatar();
    await avatar.#start(canvas);
    return avatar;
  }

  async #start(canvas) {
    const [{ scene: body }, { animations }] = await Promise.all([
      this.#loader.loadAsync("avatar.glb"),
      this.#loader.loadAsync("idle.glb"),
    ]);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
    const light = new THREE.DirectionalLight(0xffffff, 1.6);
    light.position.set(1, 2, 2);
    scene.add(light, body);

    this.#mixer = new THREE.AnimationMixer(body);
    this.#idle = this.#mixer.clipAction(animations[0]);
    this.#idle.play();
    this.#current = this.#idle;
    this.#mixer.update(0);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    const head = new THREE.Vector3();
    body.updateMatrixWorld(true);
    body.getObjectByName("Head").getWorldPosition(head);
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // On a narrow screen, step back until the open arms fit.
      const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(2.3, REACH / (slope * camera.aspect));
      // Aim lower from further away, so the head stays near the top.
      const middle = head.y - 0.3 * (distance / 2.3);
      camera.position.set(0, middle + 0.05, distance);
      camera.lookAt(0, middle, 0);
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      // A tab that was hidden gives one huge step: do not jump over signs. A
      // slow computer still keeps time, down to two frames a second.
      const delta = Math.min(clock.getDelta(), 0.5) * this.speed;
      this.#mixer.update(delta);
      for (const wait of this.#waits) {
        wait.left -= delta;
        if (wait.left <= 0) {
          this.#waits.delete(wait);
          wait.done();
        }
      }
      renderer.render(scene, camera);
    });
  }

  /** Plays the signs that have a clip, in order. `onSign` gets each one as it
   * starts. A new call stops the one before. Resolves to whether it got to the
   * end. */
  async play(signs, onSign) {
    const mine = ++this.#playing;
    this.#stopWaiting();
    // Load everything first, so no sign waits for the network halfway.
    const ready = signs.filter((sign) => sign.hasClip);
    const clips = await Promise.all(ready.map((sign) => this.#clip(sign.animation)));
    for (let i = 0; i < ready.length && mine === this.#playing; i++) {
      if (!clips[i]) continue;
      onSign(ready[i]);
      const action = this.#mixer.clipAction(clips[i]);
      this.#blendTo(action);
      await this.#wait(BLEND + clips[i].duration + HOLD);
    }
    if (mine !== this.#playing) return false;
    this.#blendTo(this.#idle);
    return true;
  }

  #blendTo(action) {
    const before = this.#current;
    if (action === before && action === this.#idle) return;
    if (action === before) {
      // The same sign twice, as in "ss": start it again.
      action.reset().fadeIn(BLEND).play();
      return;
    }
    action.reset();
    if (action !== this.#idle) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    action.setEffectiveWeight(1).play();
    before.crossFadeTo(action, BLEND, false);
    this.#current = action;
  }

  /** A clip, or nothing if it cannot be loaded: the others still play. */
  #clip(name) {
    if (!this.#clips.has(name)) {
      const loading = this.#loader
        .loadAsync(`signs/${encodeURIComponent(name)}.glb`)
        .then(({ animations }) => animations[0])
        .catch(() => {
          this.#clips.delete(name);
          return undefined;
        });
      this.#clips.set(name, loading);
    }
    return this.#clips.get(name);
  }

  #wait(seconds) {
    return new Promise((done) => this.#waits.add({ left: seconds, done }));
  }

  #stopWaiting() {
    for (const wait of this.#waits) wait.done();
    this.#waits.clear();
  }
}
