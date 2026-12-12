import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";

// Project each label into the canvas wrapper without creating nested React roots.
export default function CityLabel({ position, text, details, showDetails, distanceFactor }) {
  const anchor = useRef(null);
  const label = useRef(null);
  const canvas = useThree(state => state.gl.domElement);
  useLayoutEffect(() => {
    const wrapper = document.createElement("div");
    Object.assign(wrapper.style, {
      position: "absolute", top: "0", left: "0", pointerEvents: "none",
      visibility: "hidden", transformOrigin: "center",
    });
    const title = document.createElement("div");
    title.className = details ? "city-building-label" : "city-district-label";
    title.textContent = text;
    wrapper.append(title);
    if (details) {
      const tooltip = document.createElement("div");
      tooltip.className = "city-building-tooltip";

      for (const value of [text, details.loc + " lines of code", "Complexity: " + details.complexity]) {
        const row = document.createElement(value === text ? "strong" : "span");
        row.textContent = value;
        tooltip.append(row);
      }
      wrapper.append(tooltip);
    }
    canvas.parentElement.append(wrapper);
    label.current = { wrapper, point: new Vector3() };
    return () => {
      wrapper.remove();
      label.current = null;
    };
  }, [canvas, text, details]);
  useLayoutEffect(() => {
    const tooltip = label.current?.wrapper.querySelector(".city-building-tooltip");
    if (tooltip) tooltip.style.display = showDetails ? "flex" : "none";
  }, [showDetails, details, text]);
  useFrame(({ camera, size }) => {
    if (!anchor.current || !label.current) return;
    const { wrapper, point } = label.current;
    anchor.current.getWorldPosition(point);
    const scale = distanceFactor / Math.max(1, point.distanceTo(camera.position));
    point.project(camera);
    wrapper.style.visibility = Math.abs(point.z) <= 1 ? "visible" : "hidden";
    const x = (point.x + 1) * size.width / 2;
    const y = (1 - point.y) * size.height / 2;
    wrapper.style.transform = "translate(" + x + "px," + y + "px) translate(-50%, -50%) scale(" + scale + ")";
  });
  return <group position={position} ref={anchor} />;
}
