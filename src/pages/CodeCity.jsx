import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
export default function CodeCity({ g, onSelect }) {
  const host = useRef(null),
    [hover, tip] = useState("");
  useEffect(() => {
    const el = host.current,
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("webgl2");
    if (!ctx) {
      el.textContent =
        "3D rendering requires WebGL 2. Use the 2D map on this device.";
      return;
    }
    const renderer = new THREE.WebGLRenderer({
        canvas,
        context: ctx,
        antialias: true,
      }),
      scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
    el.append(canvas);
    scene.background = new THREE.Color("#171612");
    const controls = new OrbitControls(camera, canvas);
    scene.add(new THREE.HemisphereLight(0xffecd0, 0x71685c, 2.8));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(10, 20, 10);
    scene.add(light);
    const buildings = [],
      files = Object.keys(g.files),
      cols = Math.ceil(Math.sqrt(files.length)),
      stride =
        4 +
        2 *
          Math.ceil(
            Math.sqrt(
              Math.max(
                1,
                ...files.map((f) => g.nodes.filter((n) => n.file === f).length),
              ),
            ),
          ),
      extent = Math.max(10, cols * stride);
    function box(w, h, d, color, x, y, z) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color }),
      );
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    }
    box(extent + 3, 0.3, extent + 3, "#332f28", 0, -0.35, 0);
    files.forEach((f, i) => {
      const x = ((i % cols) + 0.5 - cols / 2) * stride,
        z = (Math.floor(i / cols) + 0.5 - cols / 2) * stride;
      box(stride - 0.5, 0.2, stride - 0.5, "#736452", x, 0, z);
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 64;
      const pen = c.getContext("2d");
      pen.fillStyle = "#f5f4f0";
      pen.fillRect(0, 0, 512, 64);
      pen.fillStyle = "#171612";
      pen.font = "30px monospace";
      pen.fillText(f, 8, 43, 495);
      const texture = new THREE.CanvasTexture(c),
        sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
      sprite.position.set(x, 1, z + stride / 2 - 1);
      sprite.scale.set(stride * 0.8, stride * 0.1, 1);
      scene.add(sprite);
      const local = g.nodes.filter((n) => n.file === f),
        side = Math.ceil(Math.sqrt(local.length));
      local.forEach((n, j) => {
        const h = 0.5 + Math.log2(1 + (n.metrics?.loc || 1)),
          w =
            0.65 +
            Math.min(
              0.9,
              g.edges.filter((e) => e.source === n.id || e.target === n.id)
                .length * 0.13,
            );
        const mesh = box(
          w,
          h,
          w,
          (n.metrics?.complexity || 1) > 4
            ? "#d67250"
            : (n.metrics?.complexity || 1) > 1
              ? "#c58a36"
              : "#7f9981",
          x + ((j % side) - (side - 1) / 2) * 2,
          h / 2 + 0.1,
          z + (Math.floor(j / side) - (side - 1) / 2) * 2,
        );
        mesh.userData.node = n;
        buildings.push(mesh);
      });
    });
    camera.position.set(extent, extent * 0.9, extent);
    controls.update();
    function draw() {
      renderer.render(scene, camera);
    }
    const resize = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, 420);
      camera.aspect = el.clientWidth / 420;
      camera.updateProjectionMatrix();
      draw();
    });
    resize.observe(el);
    controls.addEventListener("change", draw);
    function hit(e) {
      const r = canvas.getBoundingClientRect(),
        ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
      return ray.intersectObjects(buildings)[0]?.object.userData.node;
    }
    canvas.onpointermove = (e) => {
      const n = hit(e);
      tip(n ? n.label + " · " + n.file + ":" + n.start_line : "");
    };
    canvas.onclick = (e) => {
      const n = hit(e);
      if (n) onSelect(n);
    };
    return () => {
      resize.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      canvas.remove();
    };
  }, [g, onSelect]);
  return (
    <div className="city-frame">
      <div ref={host} />
      <output>
        {hover ||
          "Drag to orbit · scroll to zoom · click a building to inspect"}
      </output>
    </div>
  );
}
