"use client";

import { useEffect, useRef, useState } from "react";
import type * as ThreeNS from "three";
import { DroneLogo } from "@/components/logo/drone-logo";
import { cn } from "@/lib/utils";

/**
 * Interactive 3D quadcopter built procedurally with Three.js primitives —
 * no external model file, so it works offline and never 404s.
 * Drag to orbit (with inertia), auto-rotates after a few idle seconds,
 * propellers spin, body bobs, LEDs blink. Pauses off-screen, renders a
 * single static frame for prefers-reduced-motion, and falls back to the
 * SVG drone mark if WebGL is unavailable.
 */
export function Drone3D({
  className,
  variant = "hero",
}: {
  className?: string;
  /** Compact = tighter framing for the CTA band. Front = straight-on view. */
  variant?: "hero" | "compact" | "front";
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dragHint, setDragHint] = useState(true);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        if (!disposed) setFailed(true);
        return;
      }
      if (disposed || !hostRef.current) return;
      const mount = hostRef.current;

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        if (!disposed) setFailed(true);
        return;
      }

      const width = mount.clientWidth || 600;
      const height = mount.clientHeight || 420;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      const canvas = renderer.domElement;
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      canvas.style.touchAction = "pan-y";
      canvas.setAttribute("aria-hidden", "true");
      mount.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      // Hero/front stages are wide and short — frame tighter so the drone
      // fills the stage instead of shrinking into the middle.
      const camDist =
        variant === "compact" ? 7.4 : variant === "front" ? 5.6 : 5.3;
      if (variant === "front") {
        camera.position.set(0, camDist * 0.34, camDist * 0.88);
      } else {
        camera.position.set(camDist * 0.58, camDist * 0.42, camDist * 0.72);
      }
      camera.lookAt(0, 0.05, 0);

      // ---- Lights ------------------------------------------------------
      scene.add(new THREE.HemisphereLight(0xcdbcf5, 0x171021, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 2.6);
      key.position.set(4.5, 6.5, 3.5);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -4.5;
      key.shadow.camera.right = 4.5;
      key.shadow.camera.top = 4.5;
      key.shadow.camera.bottom = -4.5;
      key.shadow.bias = -0.0004;
      scene.add(key);
      const limeGlow = new THREE.PointLight(0x65a30d, 22, 16, 1.8);
      limeGlow.position.set(-3.8, 1.4, -2.4);
      scene.add(limeGlow);
      const cyanGlow = new THREE.PointLight(0x22d3ee, 9, 12, 1.8);
      cyanGlow.position.set(3.2, -0.6, 2.8);
      scene.add(cyanGlow);

      // ---- Materials (matched to the real RoadEagle airframe photo) -----
      const plateBlack = new THREE.MeshStandardMaterial({
        color: 0x17181c,
        metalness: 0.35,
        roughness: 0.55,
      });
      const plateWhite = new THREE.MeshStandardMaterial({
        color: 0xf2f2ef,
        metalness: 0.15,
        roughness: 0.45,
      });
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xb23a2e,
        metalness: 0.25,
        roughness: 0.42,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x141518,
        metalness: 0.55,
        roughness: 0.4,
      });
      const propBlack = new THREE.MeshStandardMaterial({
        color: 0x101013,
        metalness: 0.3,
        roughness: 0.5,
      });
      const silverMat = new THREE.MeshStandardMaterial({
        color: 0xc7ccd4,
        metalness: 0.9,
        roughness: 0.3,
      });
      const copperMat = new THREE.MeshStandardMaterial({
        color: 0xb87333,
        metalness: 0.85,
        roughness: 0.38,
      });
      const caseMat = new THREE.MeshStandardMaterial({
        color: 0x1b1c20,
        metalness: 0.3,
        roughness: 0.5,
      });
      const caseTopMat = new THREE.MeshStandardMaterial({
        color: 0x26272c,
        metalness: 0.3,
        roughness: 0.45,
      });
      const pcbGreen = new THREE.MeshStandardMaterial({
        color: 0x177245,
        metalness: 0.1,
        roughness: 0.6,
        emissive: 0x04240f,
        emissiveIntensity: 0.6,
      });
      const fanBladeMat = new THREE.MeshStandardMaterial({
        color: 0x8f96a3,
        metalness: 0.4,
        roughness: 0.5,
      });
      const wireBlue = new THREE.MeshStandardMaterial({
        color: 0x2f7fe0,
        metalness: 0.1,
        roughness: 0.5,
      });
      const discMat = new THREE.MeshBasicMaterial({
        color: 0xd8d8dc,
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0x082f3a,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.5,
        metalness: 0.1,
        roughness: 0.15,
      });
      const ledFrontMat = new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff3b30,
        emissiveIntensity: 2,
      });
      const ledRearMat = new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff3b30,
        emissiveIntensity: 2,
      });
      const ledGreenMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.6,
      });

      // ---- Drone -------------------------------------------------------
      const drone = new THREE.Group();
      drone.rotation.order = "YXZ";
      scene.add(drone);

      const addBox = (
        parent: ThreeNS.Object3D,
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: ThreeNS.Material,
      ) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };

      const addCyl = (
        parent: ThreeNS.Object3D,
        rTop: number,
        rBottom: number,
        h: number,
        seg: number,
        x: number,
        y: number,
        z: number,
        mat: ThreeNS.Material,
      ) => {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop, rBottom, h, seg),
          mat,
        );
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };

      const addTube = (
        parent: ThreeNS.Object3D,
        points: [number, number, number][],
        radius: number,
        mat: ThreeNS.Material,
      ) => {
        const curve = new THREE.CatmullRomCurve3(
          points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        );
        const mesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 32, radius, 8, false),
          mat,
        );
        mesh.castShadow = true;
        parent.add(mesh);
        return mesh;
      };

      const rotors: { group: ThreeNS.Group; dir: number; speed?: number }[] = [];

      // ---- Octagonal plates: black top, white lower plate peeking out ---
      const lowerPlate = addCyl(drone, 1.04, 1.04, 0.1, 8, 0, -0.09, 0, plateWhite);
      lowerPlate.rotation.y = Math.PI / 8;
      lowerPlate.scale.set(1.12, 1, 0.94);
      const topPlate = addCyl(drone, 0.98, 0.98, 0.1, 8, 0, 0.05, 0, plateBlack);
      topPlate.rotation.y = Math.PI / 8;
      topPlate.scale.set(1.12, 1, 0.94);
      // Plate standoffs + corner screws
      for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.4, 0.4]) {
          addCyl(drone, 0.035, 0.035, 0.18, 10, sx, -0.02, sz, silverMat);
          addCyl(drone, 0.04, 0.04, 0.035, 10, sx * 1.35, 0.11, sz * 1.35, silverMat);
        }
      }

      // ---- Raspberry Pi on top: green PCB edge, black case, top fan -----
      const pi = new THREE.Group();
      pi.position.set(-0.1, 0.1, -0.14);
      pi.rotation.y = -0.18;
      drone.add(pi);
      addBox(pi, 1.08, 0.05, 0.7, 0, 0.05, 0, pcbGreen); // PCB (green edge visible)
      addBox(pi, 1.02, 0.24, 0.64, 0, 0.19, 0, caseMat); // case lower
      addBox(pi, 0.98, 0.1, 0.6, 0, 0.36, 0, caseTopMat); // case lid
      // Front ports (USB / Ethernet blocks) + status LEDs
      addBox(pi, 0.2, 0.13, 0.07, 0.28, 0.18, 0.34, silverMat);
      addBox(pi, 0.2, 0.13, 0.07, 0.02, 0.18, 0.34, silverMat);
      addBox(pi, 0.16, 0.1, 0.07, -0.32, 0.16, 0.34, darkMat);
      addBox(pi, 0.05, 0.03, 0.03, 0.42, 0.42, 0.31, ledRearMat);
      addBox(pi, 0.05, 0.03, 0.03, 0.33, 0.42, 0.31, ledGreenMat);
      // GPIO header along the rear top edge
      addBox(pi, 0.8, 0.05, 0.08, 0, 0.42, -0.26, silverMat);

      // Cooling fan on the Pi lid (spins; grill stays static above it)
      const fanBase = addCyl(pi, 0.185, 0.185, 0.045, 28, -0.24, 0.43, -0.1, darkMat);
      fanBase.castShadow = false;
      const fanBlades = new THREE.Group();
      fanBlades.position.set(-0.24, 0.46, -0.1);
      pi.add(fanBlades);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.21, 0.02, 0.08),
          fanBladeMat,
        );
        blade.position.set(Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09);
        blade.rotation.y = -a;
        blade.rotation.x = 0.45;
        fanBlades.add(blade);
      }
      const fanHub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16),
        darkMat,
      );
      fanBlades.add(fanHub);
      rotors.push({ group: fanBlades, dir: 1, speed: 22 });
      const grill = new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.014, 8, 32),
        silverMat,
      );
      grill.rotation.x = Math.PI / 2;
      grill.position.set(-0.24, 0.5, -0.1);
      pi.add(grill);
      addBox(pi, 0.34, 0.02, 0.03, -0.24, 0.5, -0.1, silverMat);

      // ---- GPS puck antenna: big disc on a tall mast behind the Pi -----
      // (sized/placed like the reference: disc ~1 unit across, mast rising
      // well above the props, white ring decal on top of the puck)
      const gpsX = 0.3;
      const gpsZ = -0.62;
      addCyl(drone, 0.1, 0.12, 0.07, 20, gpsX, 0.13, gpsZ, darkMat); // mast foot
      addCyl(drone, 0.035, 0.035, 1.0, 12, gpsX, 0.63, gpsZ, darkMat); // tall mast
      addBox(drone, 0.18, 0.14, 0.18, gpsX, 1.12, gpsZ, caseMat); // module under puck
      addCyl(drone, 0.46, 0.46, 0.1, 40, gpsX, 1.2, gpsZ, plateBlack); // puck disc
      const puckTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 40, 20),
        plateBlack,
      );
      puckTop.scale.set(1, 0.3, 1);
      puckTop.position.set(gpsX, 1.24, gpsZ);
      puckTop.castShadow = true;
      drone.add(puckTop);
      const puckRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.016, 8, 48),
        plateWhite,
      );
      puckRing.rotation.x = Math.PI / 2;
      puckRing.position.set(gpsX, 1.345, gpsZ);
      drone.add(puckRing);
      addCyl(drone, 0.06, 0.06, 0.04, 16, gpsX, 1.36, gpsZ, silverMat); // centre cap
      // GPS cable drooping from the mast down to the Pi
      addTube(
        drone,
        [
          [gpsX - 0.04, 0.95, gpsZ],
          [0.34, 0.55, -0.5],
          [0.3, 0.34, -0.3],
          [0.24, 0.36, -0.28],
        ],
        0.02,
        darkMat,
      );

      // ---- Tall arched landing legs with foot pads (per the refs) -------
      // Each side is one bowed leg: mounts at the plate, bows outward,
      // drops to a flat bottom run with a pad at each end (front/back).
      for (const sx of [-0.55, 0.55]) {
        addTube(
          drone,
          [
            [sx, -0.02, 0.5],
            [sx * 1.5, -0.4, 0.58],
            [sx * 1.85, -0.95, 0.6],
            [sx * 1.9, -1.36, 0.52],
            [sx * 1.9, -1.42, 0],
            [sx * 1.9, -1.36, -0.52],
            [sx * 1.5, -0.4, -0.58],
            [sx, -0.02, -0.5],
          ],
          0.06,
          plateWhite,
        );
        for (const fz of [-0.52, 0.52]) {
          addBox(drone, 0.18, 0.05, 0.34, sx * 1.9, -1.44, fz, plateWhite);
        }
      }

      // ---- Small FPV-style camera under the front plate ------------------
      addBox(drone, 0.36, 0.22, 0.3, 0, -0.24, 0.6, darkMat);
      const lens = addCyl(drone, 0.085, 0.105, 0.14, 20, 0, -0.28, 0.78, lensMat);
      lens.rotation.x = Math.PI / 2 - 0.5;

      // ---- Propeller blades: extruded planform with root-to-tip twist --
      // Narrow root, wide paddle, rounded swept tip — like the real props
      // in the photo. CW and CCW rotors get opposite pitch handedness.
      const makeBladeGeometry = (sign: 1 | -1) => {
        const s = new THREE.Shape();
        s.moveTo(0.08, 0.04);
        s.quadraticCurveTo(0.34, 0.105, 0.6, 0.12);
        s.quadraticCurveTo(0.84, 0.125, 0.96, 0.06);
        s.quadraticCurveTo(1.02, 0.02, 0.99, -0.025);
        s.quadraticCurveTo(0.82, -0.08, 0.56, -0.088);
        s.quadraticCurveTo(0.3, -0.08, 0.08, -0.038);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, {
          depth: 0.016,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.008,
          bevelSegments: 1,
          curveSegments: 12,
        });
        geo.rotateX(-Math.PI / 2); // planform into XZ, thickness becomes Y
        geo.translate(0, -0.014, 0);
        // Twist around the blade's long (X) axis: more pitch at the root
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          const t = THREE.MathUtils.clamp(x, 0, 1);
          const a = sign * THREE.MathUtils.lerp(0.52, 0.24, t);
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          pos.setY(i, y * cos - z * sin);
          pos.setZ(i, y * sin + z * cos);
        }
        geo.computeVertexNormals();
        return geo;
      };
      const bladeGeoPos = makeBladeGeometry(1);
      const bladeGeoNeg = makeBladeGeometry(-1);
      const bladeGeoPosAlt = bladeGeoPos.clone().rotateY(Math.PI);
      const bladeGeoNegAlt = bladeGeoNeg.clone().rotateY(Math.PI);

      // ---- Arms: red lattice at the front, white lattice at the rear ---
      // Front = +Z. Truss-style arms (twin rails + diagonal braces) with
      // black motor bells on round mount discs and black 2-blade props.
      const corners = [
        { x: 1.38, z: 1.14, dir: 1, front: true },
        { x: -1.38, z: 1.14, dir: -1, front: true },
        { x: 1.38, z: -1.14, dir: -1, front: false },
        { x: -1.38, z: -1.14, dir: 1, front: false },
      ];
      for (const c of corners) {
        const dist = Math.hypot(c.x, c.z);
        const armMat = c.front ? redMat : plateWhite;

        // Arm group pointing along +X toward the motor
        const armGroup = new THREE.Group();
        armGroup.rotation.y = -Math.atan2(c.z, c.x);
        drone.add(armGroup);
        const armLen = dist - 0.55;
        // Twin rails + alternating diagonal braces = open lattice arm
        for (const rz of [-0.13, 0.13]) {
          addBox(armGroup, armLen, 0.11, 0.07, armLen / 2 + 0.18, 0.01, rz, armMat);
        }
        let brace = 0;
        for (let lx = 0.34; lx < armLen + 0.1; lx += 0.26, brace++) {
          const diag = addBox(
            armGroup,
            0.34,
            0.055,
            0.06,
            lx,
            0.01,
            0,
            armMat,
          );
          diag.rotation.y = brace % 2 === 0 ? 0.65 : -0.65;
        }
        // Wire / stiffener rod running along the top of the arm
        const rod = addCyl(
          armGroup,
          0.02,
          0.02,
          armLen - 0.15,
          8,
          armLen / 2 + 0.18,
          0.1,
          0,
          c.front ? darkMat : silverMat,
        );
        rod.rotation.z = Math.PI / 2;
        // Blue zip-tie + cyan clip details
        addBox(armGroup, 0.09, 0.14, 0.4, armLen * 0.42 + 0.18, 0.02, 0, wireBlue);
        addBox(armGroup, 0.07, 0.11, 0.1, armLen - 0.28, 0.09, 0.17, wireBlue);
        // Small triangular foot fin hanging below the motor mount (refs)
        addBox(armGroup, 0.09, 0.34, 0.26, dist + 0.1, -0.2, 0, armMat);

        // Brushless outrunner motor: mount disc, copper windings visible
        // at the base, tall black bell, silver ring, cap and shaft
        addCyl(drone, 0.3, 0.32, 0.07, 28, c.x, 0.04, c.z, armMat);
        addCyl(drone, 0.21, 0.23, 0.12, 24, c.x, 0.13, c.z, darkMat); // base
        addCyl(drone, 0.185, 0.185, 0.14, 20, c.x, 0.24, c.z, copperMat); // windings
        addCyl(drone, 0.205, 0.215, 0.24, 24, c.x, 0.42, c.z, darkMat); // bell
        const bellRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.205, 0.02, 8, 28),
          silverMat,
        );
        bellRing.rotation.x = Math.PI / 2;
        bellRing.position.set(c.x, 0.5, c.z);
        drone.add(bellRing);
        addCyl(drone, 0.13, 0.155, 0.08, 20, c.x, 0.56, c.z, caseTopMat); // cap
        addCyl(drone, 0.032, 0.032, 0.18, 10, c.x, 0.66, c.z, silverMat); // shaft

        // Propeller: twisted paddle blades + barrel hub + hex nut
        const prop = new THREE.Group();
        prop.position.set(c.x, 0.72, c.z);
        const bladeA = new THREE.Mesh(
          c.dir > 0 ? bladeGeoPos : bladeGeoNeg,
          c.front ? propBlack : redMat,
        );
        bladeA.castShadow = true;
        prop.add(bladeA);
        const bladeB = new THREE.Mesh(
          c.dir > 0 ? bladeGeoPosAlt : bladeGeoNegAlt,
          c.front ? propBlack : redMat,
        );
        bladeB.castShadow = true;
        prop.add(bladeB);
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.088, 0.105, 0.11, 20),
          darkMat,
        );
        hub.castShadow = true;
        prop.add(hub);
        const nut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.045, 6),
          silverMat,
        );
        nut.position.y = 0.075;
        prop.add(nut);
        drone.add(prop);
        rotors.push({ group: prop, dir: c.dir });

        // Faint spin-blur disc (radius matches the blade tips)
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), discMat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(c.x, 0.72, c.z);
        drone.add(disc);

        // Small red LED bulb on each arm near the motor
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 12, 10),
          c.front ? ledFrontMat : ledRearMat,
        );
        led.position.set(c.x * 0.9, 0.1, c.z * 0.9);
        drone.add(led);
      }

      // Pi power lead drooping to the front-right motor
      addTube(
        drone,
        [
          [0.34, 0.42, 0.12],
          [0.72, 0.2, 0.55],
          [1.05, 0.16, 0.85],
          [1.3, 0.2, 1.05],
        ],
        0.024,
        redMat,
      );

      // ---- Ground: polar grid + shadow catcher + dust particles ----------
      const grid = new THREE.PolarGridHelper(4.6, 12, 6, 72, 0x65a30d, 0x52525b);
      grid.position.y = -1.52;
      const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
      for (const m of gridMats) {
        m.transparent = true;
        m.opacity = 0.32;
        m.depthWrite = false;
      }
      // Polar grid only on the studio-style compact panel; hero/front
      // stages float over sky/white like a product photo.
      grid.visible = variant === "compact";
      scene.add(grid);

      const shadowPlane = new THREE.Mesh(
        new THREE.CircleGeometry(4.6, 48),
        new THREE.ShadowMaterial({ opacity: 0.32 }),
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.54;
      shadowPlane.receiveShadow = true;
      scene.add(shadowPlane);

      const particleCount = 150;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        const r = 2 + Math.random() * 4.5;
        const a = Math.random() * Math.PI * 2;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = -1.2 + Math.random() * 4;
        positions[i * 3 + 2] = Math.sin(a) * r;
      }
      const particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const particles = new THREE.Points(
        particleGeo,
        new THREE.PointsMaterial({
          color: 0xa3e635,
          size: 0.05,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        }),
      );
      scene.add(particles);

      // ---- Interaction: drag with inertia --------------------------------
      let yaw = variant === "compact" ? -0.7 : variant === "front" ? 0 : 0.55;
      const basePitch = variant === "front" ? 0.16 : 0.3;
      let pitch = basePitch;
      let velY = 0;
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let lastInteract = performance.now();

      const onPointerDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        velY = 0;
        lastInteract = performance.now();
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = "grabbing";
        setDragHint(false);
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        yaw += dx * 0.008;
        velY = dx * 0.008;
        pitch = Math.min(0.85, Math.max(-0.15, pitch + dy * 0.004));
        lastInteract = performance.now();
        if (reducedMotion) renderer.render(scene, camera);
      };
      const onPointerUp = () => {
        dragging = false;
        canvas.style.cursor = "grab";
        lastInteract = performance.now();
      };
      canvas.style.cursor = "grab";
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);

      // ---- Visibility / resize / loop ------------------------------------
      let inView = true;
      const io = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.02 },
      );
      io.observe(mount);

      const ro = new ResizeObserver(() => {
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        if (w === 0 || h === 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        if (reducedMotion) renderer.render(scene, camera);
      });
      ro.observe(mount);

      const clock = new THREE.Clock();
      let raf = 0;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        if (!inView || document.hidden) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;

        if (!dragging) {
          yaw += velY;
          velY *= 0.94;
          if (performance.now() - lastInteract > 2500) yaw += delta * 0.32;
          pitch += (basePitch - pitch) * delta * 1.5;
        }
        drone.rotation.y = yaw;
        drone.rotation.x = pitch + Math.sin(t * 0.9) * 0.03;
        drone.rotation.z = Math.sin(t * 0.7) * 0.035;
        drone.position.y = Math.sin(t * 1.35) * 0.1;

        for (const r of rotors)
          r.group.rotation.y += r.dir * delta * (r.speed ?? 42);

        const blinkA = 1.7 + Math.sin(t * 4.2) * 1.3;
        ledFrontMat.emissiveIntensity = blinkA;
        ledRearMat.emissiveIntensity = 1.7 + Math.sin(t * 4.2 + Math.PI) * 1.3;

        particles.rotation.y += delta * 0.03;
        particles.position.y = Math.sin(t * 0.4) * 0.08;
        grid.rotation.y += delta * 0.015;

        renderer.render(scene, camera);
      };

      drone.rotation.y = yaw;
      drone.rotation.x = pitch;
      renderer.render(scene, camera);
      if (!disposed) setReady(true);
      if (!reducedMotion) raf = requestAnimationFrame(tick);

      cleanup = () => {
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m.dispose();
          }
        });
        renderer.dispose();
        if (canvas.parentElement === mount) mount.removeChild(canvas);
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [variant]);

  return (
    <div className={cn("relative h-full w-full", className)}>
      {/* Loading / fallback artwork behind the canvas */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex flex-col items-center justify-center gap-3 transition-opacity duration-700",
          ready ? "pointer-events-none opacity-0" : "opacity-100",
        )}
      >
        <DroneLogo className="size-20 text-brand animate-floaty" />
        {!failed && (
          <p className="text-xs tracking-widest text-neutral-500 uppercase">
            Assembling drone…
          </p>
        )}
      </div>

      {failed && (
        <p className="absolute inset-x-0 bottom-3 text-center text-xs text-muted-foreground">
          Interactive 3D unavailable in this browser — meet the dashboard
          instead.
        </p>
      )}

      <div ref={hostRef} className="absolute inset-0" />

      {ready && dragHint && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="rounded-full border border-neutral-200 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-neutral-600">
            Drag to rotate · scrolls with the page
          </span>
        </div>
      )}
    </div>
  );
}
