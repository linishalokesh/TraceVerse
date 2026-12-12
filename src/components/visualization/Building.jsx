import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges, Html } from "@react-three/drei";

export function getComplexityColor(complexity) {
  if (complexity <= 5) return "#22c55e";
  if (complexity <= 10) return "#f59e0b";
  return "#ef4444";
}

export default function Building({
  node,
  position,
  selected,
  onSelect,
  impacted = false,
  colorMode = "complexity"
}) {
  const [hovered, setHovered] = useState(false);

  const materialRef = useRef();
  const ringRef = useRef();

  const height = Math.max(0.8, node.loc / 45);
  const width = 1.7;

  const color = impacted
    ? "#ff3355"
    : colorMode === "loc"
      ? "#38bdf8"
      : getComplexityColor(node.complexity);

  const floors = Math.min(
    24,
    Math.max(2, Math.floor(height / 0.45))
  );

  useFrame(({ clock }, delta) => {
    if (materialRef.current) {
      const target = impacted
        ? 0.7 + Math.sin(clock.elapsedTime * 4) * 0.3
        : selected
          ? 0.7
          : hovered
            ? 0.45
            : 0.12;

      materialRef.current.emissiveIntensity +=
        (target - materialRef.current.emissiveIntensity) *
        Math.min(delta * 8, 1);
    }

    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.6;
    }
  });

  return (
    <group position={position}>

      {/* Building foundation */}
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[2.3, 0.2, 2.3]} />
        <meshStandardMaterial
          color="#252b36"
          metalness={0.5}
          roughness={0.4}
        />
      </mesh>

      {/* Main skyscraper */}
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
        onPointerOut={() => setHovered(false)}
      >
        <boxGeometry args={[width, height, width]} />

        <meshStandardMaterial
          ref={materialRef}
          color={color}
          emissive={color}
          emissiveIntensity={0.12}
          metalness={0.65}
          roughness={0.3}
        />

        <Edges
          color={selected ? "#ffffff" : color}
          threshold={15}
        />
      </mesh>

      {/* Illuminated floor windows */}
      {Array.from({ length: floors }, (_, index) => {
        const y = 0.2 + ((index + 0.5) * height) / floors;

        return (
          <group key={index} position={[0, y, 0]}>

            <mesh position={[0, 0, width / 2 + 0.012]}>
              <planeGeometry args={[1.35, 0.09]} />
              <meshBasicMaterial color="#dbeafe" />
            </mesh>

            <mesh
              position={[0, 0, -width / 2 - 0.012]}
              rotation={[0, Math.PI, 0]}
            >
              <planeGeometry args={[1.35, 0.09]} />
              <meshBasicMaterial color="#dbeafe" />
            </mesh>

            <mesh
              position={[width / 2 + 0.012, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <planeGeometry args={[1.35, 0.09]} />
              <meshBasicMaterial color="#dbeafe" />
            </mesh>

            <mesh
              position={[-width / 2 - 0.012, 0, 0]}
              rotation={[0, -Math.PI / 2, 0]}
            >
              <planeGeometry args={[1.35, 0.09]} />
              <meshBasicMaterial color="#dbeafe" />
            </mesh>

          </group>
        );
      })}

      {/* Illuminated rooftop */}
      <mesh position={[0, height + 0.25, 0]}>
        <boxGeometry args={[1.85, 0.1, 1.85]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.7}
        />
      </mesh>

      {/* Selection indicator */}
      {(selected || impacted) && (
        <mesh
          ref={ringRef}
          position={[0, 0.23, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.45, 1.55, 48]} />
          <meshBasicMaterial
            color={impacted ? "#ff3355" : "#ffffff"}
          />
        </mesh>
      )}

      {/* Building information */}
      <Html
        position={[0, height + 0.85, 0]}
        center
        distanceFactor={18}
        style={{ pointerEvents: "none" }}
      >
        <div className="city-building-label">
          {node.label}
        </div>

        {(hovered || selected) && (
          <div className="city-building-tooltip">
            <strong>{node.label}</strong>
            <span>{node.loc} lines of code</span>
            <span>Complexity: {node.complexity}</span>
          </div>
        )}
      </Html>

    </group>
  );
}