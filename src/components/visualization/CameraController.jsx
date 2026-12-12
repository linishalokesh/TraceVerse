import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export default function CameraController({
  focusPosition = null,
  buildingHeight = 4,
  resetKey = 0,
  enabled = true
}) {
  const { camera, controls } = useThree();

  const targetPosition = useRef(
    new THREE.Vector3(24, 24, 30)
  );

  const targetLookAt = useRef(
    new THREE.Vector3(0, 2, 0)
  );

  const isAnimating = useRef(false);

  // Focus on a selected building
  useEffect(() => {
    if (!enabled) {
      isAnimating.current = false;
      return;
    }

    if (focusPosition) {
      const [x, y, z] = focusPosition;

      targetPosition.current.set(
        x + 9,
        y + buildingHeight + 6,
        z + 11
      );

      targetLookAt.current.set(
        x,
        y + buildingHeight / 2,
        z
      );
    } else {
      targetPosition.current.set(24, 24, 30);
      targetLookAt.current.set(0, 2, 0);
    }

    isAnimating.current = true;

  }, [
    focusPosition,
    buildingHeight,
    resetKey,
    enabled
  ]);

  // Stop automatic movement when the user
  // manually interacts with OrbitControls
  useEffect(() => {
    if (!controls) return;

    const stopAnimation = () => {
      isAnimating.current = false;
    };

    controls.addEventListener(
      "start",
      stopAnimation
    );

    return () => {
      controls.removeEventListener(
        "start",
        stopAnimation
      );
    };
  }, [controls]);

  // Smooth cinematic movement
  useFrame((_, delta) => {
    if (!enabled || !isAnimating.current) return;

    const smoothing = 1 - Math.exp(-4 * delta);

    camera.position.lerp(
      targetPosition.current,
      smoothing
    );

    if (controls) {
      controls.target.lerp(
        targetLookAt.current,
        smoothing
      );

      controls.update();
    } else {
      camera.lookAt(targetLookAt.current);
    }

    const positionReached =
      camera.position.distanceTo(
        targetPosition.current
      ) < 0.05;

    const targetReached =
      !controls ||
      controls.target.distanceTo(
        targetLookAt.current
      ) < 0.05;

    if (positionReached && targetReached) {
      isAnimating.current = false;
    }
  });

  return null;
}