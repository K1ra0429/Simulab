import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { getBrainModel, type BrainModel } from "./BrainModel";
import { VIEWS } from "./data";

export interface ViewerHandle {
  setView: (index: number) => void;
  resetView: () => void;
  zoomBy: (factor: number) => void;
}

interface Props {
  ref?: Ref<ViewerHandle>;
  region: number | null;
  autoRotate: boolean;
  exploded: boolean;
  wireframe: boolean;
  onReady: () => void;
  onManual: () => void;
  onPick: (region: number | null) => void;
}

const DEG = Math.PI / 180;
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);

const quatFor = (yaw: number, pitch: number) => {
  const qy = new THREE.Quaternion().setFromAxisAngle(AY, yaw * DEG);
  const qx = new THREE.Quaternion().setFromAxisAngle(AX, pitch * DEG);
  return qx.multiply(qy);
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function glowTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, "rgba(226,44,69,0.07)");
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function BrainViewer(props: Props) {
  const { ref } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const api = useRef<{
    model?: BrainModel;
    setView?: (i: number) => void;
    reset?: () => void;
    zoom?: (f: number) => void;
  }>({});

  useImperativeHandle(ref, () => ({
    setView: (i) => api.current.setView?.(i),
    resetView: () => api.current.reset?.(),
    zoomBy: (f) => api.current.zoom?.(f),
  }));

  // reactive props -> model
  useEffect(() => {
    api.current.model?.setRegion(props.region);
  }, [props.region]);
  useEffect(() => {
    if (api.current.model) api.current.model.explodeTarget = props.exploded ? 1 : 0;
  }, [props.exploded]);
  useEffect(() => {
    api.current.model?.setWireframe(props.wireframe);
  }, [props.wireframe]);

  useEffect(() => {
    const host = hostRef.current!;
    let disposed = false;
    let raf = 0;
    let cleanup = () => {};

    const timer = window.setTimeout(() => {
      if (disposed) return;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.92;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      const el = renderer.domElement;
      el.style.touchAction = "none";
      el.style.cursor = "grab";
      el.style.display = "block";
      host.appendChild(el);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.24;

      const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);

      // lights tuned to the site's black and burgundy palette
      const key = new THREE.DirectionalLight("#ffe1e5", 1.65);
      key.position.set(1.6, 2.2, 2.4);
      const rim = new THREE.DirectionalLight("#f02f4c", 2.1);
      rim.position.set(-2.4, 0.6, -2);
      const fill = new THREE.DirectionalLight("#70162b", 0.65);
      fill.position.set(-2, -1.4, 1.8);
      const under = new THREE.DirectionalLight("#a92540", 0.5);
      under.position.set(0.5, -2, -0.5);
      scene.add(key, rim, fill, under);

      // --- brain
      const model = getBrainModel();
      api.current.model = model;
      model.setRegion(propsRef.current.region);
      model.explodeTarget = propsRef.current.exploded ? 1 : 0;
      model.setWireframe(propsRef.current.wireframe);
      const pivot = new THREE.Group();
      pivot.add(model.group);
      scene.add(pivot);
      const startQ = quatFor(-38, 10);
      pivot.quaternion.copy(startQ);

      // --- floor glow + rings (world-fixed, decorative)
      const FLOOR_Y = -0.66;
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 2.6),
        new THREE.MeshBasicMaterial({
          map: glowTexture("rgba(226,44,69,0.32)", "rgba(226,44,69,0)"),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = FLOOR_Y;
      scene.add(glow);

      const ringMat = (op: number) =>
        new THREE.MeshBasicMaterial({
          color: "#e42c45",
          transparent: true,
          opacity: op,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        });
      const rings: THREE.Mesh[] = [];
      [
        [0.74, 0.0035, 0.38],
        [0.98, 0.002, 0.2],
        [1.26, 0.0015, 0.1],
      ].forEach(([r, w, o]) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 160), ringMat(o));
        m.rotation.x = -Math.PI / 2;
        m.position.y = FLOOR_Y;
        scene.add(m);
        rings.push(m);
      });
      // tick marks ring
      const ticks = new THREE.Group();
      {
        const tm = ringMat(0.5);
        for (let i = 0; i < 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          const len = i % 6 === 0 ? 0.04 : 0.016;
          const mk = new THREE.Mesh(new THREE.PlaneGeometry(0.003, len), tm);
          mk.position.set(Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86);
          mk.rotation.set(-Math.PI / 2, 0, 0);
          mk.rotateZ(-a + Math.PI / 2);
          ticks.add(mk);
        }
        ticks.position.y = FLOOR_Y;
        scene.add(ticks);
      }

      // scanning ring
      const scan = new THREE.Mesh(new THREE.RingGeometry(0.585, 0.59, 128), ringMat(0.0));
      scan.rotation.x = -Math.PI / 2;
      scene.add(scan);

      // --- particles
      const PN = 520;
      const pp = new Float32Array(PN * 3);
      const ps = new Float32Array(PN);
      const pph = new Float32Array(PN);
      const pc = new Float32Array(PN * 3);
      const palette = [
        [0.95, 0.14, 0.24],
        [0.65, 0.05, 0.15],
        [1.0, 0.26, 0.36],
        [0.52, 0.12, 0.2],
      ];
      for (let i = 0; i < PN; i++) {
        const r = 0.75 + Math.pow(Math.random(), 0.7) * 1.9;
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        pp[i * 3] = r * Math.sin(ph) * Math.cos(th);
        pp[i * 3 + 1] = r * Math.cos(ph) * 0.8;
        pp[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
        ps[i] = 0.004 + Math.random() * 0.012;
        pph[i] = Math.random();
        const c = palette[Math.floor(Math.random() * palette.length)];
        pc[i * 3] = c[0];
        pc[i * 3 + 1] = c[1];
        pc[i * 3 + 2] = c[2];
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
      pg.setAttribute("aSize", new THREE.BufferAttribute(ps, 1));
      pg.setAttribute("aPhase", new THREE.BufferAttribute(pph, 1));
      pg.setAttribute("aColor", new THREE.BufferAttribute(pc, 3));
      const pmat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
        vertexShader: /* glsl */ `
          attribute float aSize; attribute float aPhase; attribute vec3 aColor;
          uniform float uTime; uniform float uScale;
          varying float vA; varying vec3 vC;
          void main(){
            vec3 p = position;
            p.y += sin(uTime*0.35 + aPhase*6.283)*0.04;
            p.x += cos(uTime*0.27 + aPhase*11.0)*0.025;
            vec4 mv = modelViewMatrix * vec4(p,1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = max(1.0, aSize * uScale / -mv.z);
            vA = 0.25 + 0.75 * (0.5 + 0.5*sin(uTime*(0.5+aPhase*1.2) + aPhase*40.0));
            vC = aColor;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA; varying vec3 vC;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(vC, a*a*vA);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const particles = new THREE.Points(pg, pmat);
      scene.add(particles);

      // --- sizing
      let baseDist = 2.6;
      let zoom = 1;
      let zoomT = 1;
      const resize = () => {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        renderer.setSize(w, h, false);
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        camera.aspect = w / h;
        const needW = 1.5;
        baseDist = Math.max(2.3, needW / (2 * Math.tan((camera.fov * DEG) / 2) * camera.aspect));
        camera.updateProjectionMatrix();
        pmat.uniforms.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * DEG) / 2));
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // --- interaction (free quaternion trackball: no pole locking, 360° on both axes)
      const pointers = new Map<number, { x: number; y: number }>();
      let vx = 0;
      let vy = 0;
      let lastInteract = -10;
      let downAt = 0;
      let moved = 0;
      let pinch = 0;
      let anim: { from: THREE.Quaternion; to: THREE.Quaternion; t: number; dur: number } | null = null;
      const tmpQ = new THREE.Quaternion();
      const tmpQ2 = new THREE.Quaternion();

      const rotateBy = (dx: number, dy: number) => {
        tmpQ.setFromAxisAngle(AY, dx);
        tmpQ2.setFromAxisAngle(AX, dy);
        pivot.quaternion.premultiply(tmpQ2.multiply(tmpQ)).normalize();
      };

      const onDown = (e: PointerEvent) => {
        el.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        el.style.cursor = "grabbing";
        if (pointers.size === 1) {
          downAt = performance.now();
          moved = 0;
        }
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          pinch = Math.hypot(a.x - b.x, a.y - b.y);
        }
        vx = vy = 0;
        lastInteract = performance.now() / 1000;
      };
      const onMove = (e: PointerEvent) => {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dxp = e.clientX - p.x;
        const dyp = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pointers.size === 1) {
          moved += Math.abs(dxp) + Math.abs(dyp);
          if (moved > 4 && anim) anim = null;
          if (moved > 4) propsRef.current.onManual();
          const k = (Math.PI * 1.15) / Math.min(host.clientWidth, host.clientHeight);
          rotateBy(dxp * k, dyp * k);
          vx = dxp * k * 60;
          vy = dyp * k * 60;
        } else if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch > 0) zoomT = Math.min(2.2, Math.max(0.55, zoomT * (pinch / d)));
          pinch = d;
        }
        lastInteract = performance.now() / 1000;
      };
      const raycaster = new THREE.Raycaster();
      const onUp = (e: PointerEvent) => {
        const had = pointers.delete(e.pointerId);
        el.style.cursor = "grab";
        if (!had) return;
        if (pointers.size === 0) {
          const quick = performance.now() - downAt < 350;
          if (quick && moved < 6) {
            // click → pick a region
            const r = el.getBoundingClientRect();
            const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
            raycaster.setFromCamera(ndc, camera);
            const hit = raycaster.intersectObjects(model.meshes, false)[0];
            if (hit && hit.face) {
              const reg = model.regionAt(hit.object, hit.face.a);
              propsRef.current.onPick(reg);
            } else {
              propsRef.current.onPick(null);
            }
            vx = vy = 0;
          }
        }
        lastInteract = performance.now() / 1000;
      };
      const onWheel = (e: WheelEvent) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        zoomT = Math.min(2.2, Math.max(0.55, zoomT * Math.exp(e.deltaY * 0.004)));
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      el.addEventListener("wheel", onWheel, { passive: false });

      api.current.setView = (i) => {
        const v = VIEWS[i];
        if (!v) return;
        const to = quatFor(v.yaw, v.pitch);
        // shortest path
        if (pivot.quaternion.dot(to) < 0) to.set(-to.x, -to.y, -to.z, -to.w);
        anim = { from: pivot.quaternion.clone(), to, t: 0, dur: 1.15 };
        vx = vy = 0;
      };
      api.current.reset = () => {
        const to = startQ.clone();
        if (pivot.quaternion.dot(to) < 0) to.set(-to.x, -to.y, -to.z, -to.w);
        anim = { from: pivot.quaternion.clone(), to, t: 0, dur: 1.1 };
        zoomT = 1;
        vx = vy = 0;
      };
      api.current.zoom = (f) => {
        zoomT = Math.min(2.2, Math.max(0.55, zoomT * f));
      };

      // --- visibility gating
      let visible = true;
      const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting), { threshold: 0 });
      io.observe(host);

      // --- loop
      let last = performance.now();
      let time = 0;
      const mouse = new THREE.Vector2();
      const onPtr = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        mouse.set(x >= 0 && x <= 1 ? x * 2 - 1 : 0, y >= 0 && y <= 1 ? y * 2 - 1 : 0);
      };
      window.addEventListener("pointermove", onPtr);

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!visible) return;
        time += dt;

        if (anim) {
          anim.t += dt / anim.dur;
          const k = easeInOut(Math.min(1, anim.t));
          pivot.quaternion.slerpQuaternions(anim.from, anim.to, k);
          if (anim.t >= 1) anim = null;
        } else if (pointers.size === 0) {
          if (Math.abs(vx) + Math.abs(vy) > 0.0005) {
            rotateBy(vx * dt, vy * dt);
            const damp = Math.exp(-dt * 3.2);
            vx *= damp;
            vy *= damp;
          }
          if (propsRef.current.autoRotate && performance.now() / 1000 - lastInteract > 1.8) {
            rotateBy(dt * 0.12, 0);
          }
        }

        model.update(dt);

        zoom += (zoomT - zoom) * (1 - Math.exp(-dt * 7));
        const dist = baseDist * zoom;
        // gentle parallax of the camera with the cursor
        camera.position.x += (mouse.x * 0.16 - camera.position.x) * 0.075;
        camera.position.y += (-mouse.y * 0.1 + 0.04 - camera.position.y) * 0.075;
        camera.position.z = dist;
        camera.lookAt(0, 0, 0);

        pmat.uniforms.uTime.value = time;
        particles.rotation.y = time * 0.02;
        rings[0].rotation.z = time * 0.1;
        rings[1].rotation.z = -time * 0.06;
        ticks.rotation.y = time * 0.05;

        const s = (time % 7) / 7;
        scan.position.y = -0.4 + s * 0.82;
        (scan.material as THREE.MeshBasicMaterial).opacity = Math.sin(s * Math.PI) * 0.35;

        renderer.render(scene, camera);
      };
      tick();
      propsRef.current.onReady();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPtr);
        el.removeEventListener("pointerdown", onDown);
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
        el.removeEventListener("wheel", onWheel);
        pivot.remove(model.group);
        pg.dispose();
        pmat.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        el.remove();
      };
    }, 60);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      cleanup();
    };
  }, []);

  return <div ref={hostRef} className="brain-viewer-canvas-host" />;
}
