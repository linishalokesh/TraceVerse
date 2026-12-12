import CityLabel from "./CityLabel";
import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges } from "@react-three/drei";

import { getComplexityColor } from "./complexityColor";

// TraceVerse visual theme
const COLORS = {
  foundation: "#252529",
  accent: "#c47b82",
  window: "#e4d5d7",
  selected: "#e9c2c5",
  active: "#38bdf8",
  visited: "#22c55e",
  failed: "#ef4444",
  pending: "#52525b",
  impacted: "#ff3355"
};

// Muted district palette
const DISTRICT_COLORS = [
  "#c47b82",
  "#829c91",
  "#8d8cba",
  "#b5a078",
  "#8298b5",
  "#a98ca5",
  "#94a3a3",
  "#b58d79"
];

function getDistrictColor(folder = "root") {
  let hash = 0;

  for (let i = 0; i < folder.length; i++) {
    hash = (hash * 31 + folder.charCodeAt(i)) | 0;
  }

  return DISTRICT_COLORS[
    Math.abs(hash) % DISTRICT_COLORS.length
  ];
}

function getBuildingColor(
  node,
  colorMode,
  impacted,
  executionStatus
) {
  if (executionStatus === "failed") {
    return COLORS.failed;
  }

  if (executionStatus === "active") {
    return COLORS.active;
  }

  if (executionStatus === "visited") {
    return COLORS.visited;
  }

  if (executionStatus === "pending") {
    return COLORS.pending;
  }

  if (impacted) {
    return COLORS.impacted;
  }

  if (colorMode === "folder") {
    return getDistrictColor(node.folder || "root");
  }

  if (colorMode === "loc") {
    return COLORS.accent;
  }

  return getComplexityColor(node.complexity);
}

export default function Building({
  node,
  position,
  selected,
  onSelect,
  impacted = false,
  colorMode = "complexity",
  executionStatus = null
}) {
  const [hovered, setHovered] = useState(false);

  const materialRef = useRef();
  const ringRef = useRef();

  const height = Math.max(
    0.8,
    (Number(node.loc) || 0) / 45
  );

  const width = 1.7;

  const color = getBuildingColor(
    node,
    colorMode,
    impacted,
    executionStatus
  );

  const isExecuting = executionStatus === "active";
  const isFailed = executionStatus === "failed";
  const isPending = executionStatus === "pending";

  const floors = Math.min(
    24,
    Math.max(2, Math.floor(height / 0.45))
  );

  const highlightColor =
    impacted || isFailed
      ? COLORS.impacted
      : isExecuting
        ? COLORS.active
        : COLORS.accent;

  // Smooth building illumination
  useFrame(({ clock }, delta) => {
    if (materialRef.current) {
      const target =
        impacted || isFailed
          ? 0.4 +
            Math.sin(clock.elapsedTime * 4) * 0.15
          : isExecuting
            ? 0.5
            : selected
              ? 0.35
              : hovered
                ? 0.25
                : isPending
                  ? 0.015
                  : 0.06;

      materialRef.current.emissiveIntensity +=
        (target -
          materialRef.current.emissiveIntensity) *
        Math.min(delta * 8, 1);
    }

    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.35;
    }
  });

  return (
    <group position={position}>

      {/* Building foundation */}

      <mesh
        position={[0, 0.1, 0]}
        receiveShadow
      >
        <boxGeometry args={[2.3, 0.2, 2.3]} />

        <meshStandardMaterial
          color={COLORS.foundation}
          metalness={0.15}
          roughness={0.85}
        />

        <Edges
          color="#414148"
          threshold={15}
        />
      </mesh>

      {/* Main building */}

      <mesh
        position={[0, height / 2 + 0.2, 0]}
        castShadow
        receiveShadow
        onClick={(event) => {
          event.stopPropagation();
          onSelect(node);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => {
          setHovered(false);
        }}
      >
        <boxGeometry
          args={[width, height, width]}
        />

        <meshStandardMaterial
          ref={materialRef}
          color={color}
          emissive={color}
          emissiveIntensity={0.06}
          metalness={0.2}
          roughness={0.65}
        />

        <Edges
          color={
            selected || isExecuting || impacted || isFailed
              ? highlightColor
              : hovered
                ? COLORS.selected
                : color
          }
          threshold={15}
        />
      </mesh>

      {/* Architectural floor windows */}

      {Array.from(
        { length: floors },
        (_, index) => {
          const y =
            0.2 +
            ((index + 0.5) * height) / floors;

          const windowColor = isPending
            ? "#77777e"
            : COLORS.window;

          return (
            <group
              key={index}
              position={[0, y, 0]}
            >

              {/* Front windows */}

              <mesh
                position={[
                  0,
                  0,
                  width / 2 + 0.012
                ]}
              >
                <planeGeometry
                  args={[1.3, 0.055]}
                />

                <meshBasicMaterial
                  color={windowColor}
                  transparent
                  opacity={isPending ? 0.15 : 0.48}
                />
              </mesh>

              {/* Rear windows */}

              <mesh
                position={[
                  0,
                  0,
                  -width / 2 - 0.012
                ]}
                rotation={[0, Math.PI, 0]}
              >
                <planeGeometry
                  args={[1.3, 0.055]}
                />

                <meshBasicMaterial
                  color={windowColor}
                  transparent
                  opacity={isPending ? 0.15 : 0.48}
                />
              </mesh>

              {/* Right windows */}

              <mesh
                position={[
                  width / 2 + 0.012,
                  0,
                  0
                ]}
                rotation={[0, Math.PI / 2, 0]}
              >
                <planeGeometry
                  args={[1.3, 0.055]}
                />

                <meshBasicMaterial
                  color={windowColor}
                  transparent
                  opacity={isPending ? 0.15 : 0.48}
                />
              </mesh>

              {/* Left windows */}

              <mesh
                position={[
                  -width / 2 - 0.012,
                  0,
                  0
                ]}
                rotation={[0, -Math.PI / 2, 0]}
              >
                <planeGeometry
                  args={[1.3, 0.055]}
                />

                <meshBasicMaterial
                  color={windowColor}
                  transparent
                  opacity={isPending ? 0.15 : 0.48}
                />
              </mesh>

            </group>
          );
        }
      )}

      {/* Minimal rooftop */}

      <mesh
        position={[0, height + 0.25, 0]}
      >
        <boxGeometry
          args={[1.85, 0.1, 1.85]}
        />

        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={
            selected || isExecuting ? 0.35 : 0.08
          }
          metalness={0.2}
          roughness={0.7}
        />
      </mesh>

      {/* Selection and execution indicator */}

      {(selected ||
        impacted ||
        isExecuting ||
        isFailed) && (

        <mesh
          ref={ringRef}
          position={[0, 0.23, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry
            args={[1.42, 1.49, 48]}
          />

          <meshBasicMaterial
            color={highlightColor}
            transparent
            opacity={0.9}
          />
        </mesh>

      )}

      {/* Building information */}

      <CityLabel
        position={[0, height + 0.85, 0]}
        distanceFactor={18}
        text={node.label}
        details={node}
        showDetails={
          hovered || selected || isExecuting
        }
      />

    </group>
  );
}