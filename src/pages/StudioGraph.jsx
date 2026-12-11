import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
export default function StudioGraph({
  nodes,
  edges,
  selected,
  onSelect,
  decorations = {},
  traversedEdges,
  children,
}) {
  const [scale, zoom] = useState(1),
    view = useRef(null),
    drag = useRef(null);
  const selectedRef = useRef(null);
  const stage = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function toggleFullscreen() {
    if (document.fullscreenElement === stage.current) await document.exitFullscreen();
    else await stage.current.requestFullscreen();
  }

  useLayoutEffect(() => {
    const root = stage.current;
    const card = root.querySelector(".studio-overlay");
    const anchor = selectedRef.current;
    if (!card) return;
    if (!anchor) { card.style.visibility = "hidden"; return; }
    function place() {
      const box = root.getBoundingClientRect(), node = anchor.getBoundingClientRect();
      const dock = root.querySelector(".studio-dock");
      const floor = (dock?.getBoundingClientRect().top ?? box.bottom) - box.top - 8;
      const roof = root.querySelector(".studio-controls").getBoundingClientRect().bottom - box.top + 6;
      const top = node.top - box.top, bottom = node.bottom - box.top;
      card.style.visibility = bottom <= 0 || top >= box.height || node.right <= box.left || node.left >= box.right ? "hidden" : "visible";
      const below = floor - bottom - 8, above = top - roof - 8;
      const placeAbove = below < Math.min(220,card.scrollHeight) && above > below;
      card.style.maxHeight = Math.max(64, placeAbove ? above : below) + "px";
      card.style.left = Math.max(8,Math.min(box.width - card.offsetWidth - 8,(node.left + node.right)/2 - box.left - card.offsetWidth/2)) + "px";
      card.style.top = (placeAbove ? Math.max(roof,top - card.offsetHeight - 8) : Math.max(roof,bottom + 8)) + "px";
    }
    place();
    const scroll = view.current, observer = new ResizeObserver(place);
    observer.observe(root); observer.observe(card); observer.observe(anchor);
    scroll.addEventListener("scroll", place, {passive:true});
    return () => {observer.disconnect();scroll.removeEventListener("scroll", place)};
  }, [selected, nodes, children, scale, fullscreen]);
  useEffect(() => {
    const target = selectedRef.current,
      container = view.current;
    if (!target || !container) return;
    const rect = target.getBoundingClientRect(),
      viewport = container.getBoundingClientRect();
    if (
      rect.left < viewport.left ||
      rect.right > viewport.right ||
      rect.top < viewport.top ||
      rect.bottom > viewport.bottom
    )
      container.scrollBy({
        left: rect.left - viewport.left - container.clientWidth / 3,
        top: rect.top - viewport.top - container.clientHeight / 3,
      });
  }, [selected]);
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length))),
    colGap = 280,
    rowGap = 148,
    padX = 48,
    padY = 36,
    width = columns * colGap + padX,
    height = Math.max(360, Math.ceil(nodes.length / columns) * rowGap + padY * 2);
  const pos = new Map(
    nodes.map((n, i) => [
      n.id,
      {
        x: padX + (i % columns) * colGap,
        y: padY + Math.floor(i / columns) * rowGap,
      },
    ]),
  );
  function edgePath(a, b) {
    if (a.x === b.x && a.y === b.y) {
      return `M${a.x + 180} ${a.y + 18} C${a.x + 224} ${a.y + 6},${a.x + 224} ${a.y + 52},${a.x + 180} ${a.y + 42}`;
    }
    if (Math.abs(a.y - b.y) < 30) {
      return a.x < b.x
        ? `M${a.x + 180} ${a.y + 29} C${a.x + 216} ${a.y + 29},${b.x - 36} ${b.y + 29},${b.x} ${b.y + 29}`
        : `M${a.x} ${a.y + 29} C${a.x - 36} ${a.y + 29},${b.x + 216} ${b.y + 29},${b.x + 180} ${b.y + 29}`;
    }
    if (b.y >= a.y + 30) {
      return `M${a.x + 90} ${a.y + 58} C${a.x + 90} ${a.y + 102},${b.x + 90} ${b.y - 44},${b.x + 90} ${b.y}`;
    }
    return `M${a.x + 90} ${a.y} C${a.x + 90} ${a.y - 44},${b.x + 90} ${b.y + 102},${b.x + 90} ${b.y + 58}`;
  }
  return (
    <div ref={stage} className="studio-stage">
      <div className="studio-controls">
        <button
          aria-label="Zoom out"
          onClick={() => zoom(Math.max(0.35, scale - 0.15))}
        >
          −
        </button>
        <button onClick={() => zoom(1)}>{Math.round(scale * 100)}%</button>
        <button
          aria-label="Zoom in"
          onClick={() => zoom(Math.min(3, scale + 0.15))}
        >
          +
        </button>
      </div>
      {document.fullscreenEnabled && (
        <button
          className="studio-fullscreen"
          aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          aria-pressed={fullscreen}
          onClick={toggleFullscreen}
        >
          {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      )}
      <div
        className="studio-scroll"
        ref={view}
        onPointerDown={(e) => {
          if (e.target.closest("button")) return;
          drag.current = [
            e.clientX,
            e.clientY,
            view.current.scrollLeft,
            view.current.scrollTop,
          ];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const [x, y, l, t] = drag.current;
            view.current.scrollLeft = l + x - e.clientX;
            view.current.scrollTop = t + y - e.clientY;
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div style={{ width: width * scale, height: height * scale }}>
          <div
            className="studio-plane"
            style={{ width, height, transform: "scale(" + scale + ")" }}
          >
            <svg width={width} height={height} aria-hidden="true">
              <defs>
                <marker
                  id="studio-tip"
                  markerWidth="8"
                  markerHeight="8"
                  refX="6"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0 0L6 3L0 6" fill="#c58a36" />
                </marker>
              </defs>
              {edges.map((e, i) => {
                const a = pos.get(e.source),
                  b = pos.get(e.target);
                if (!a || !b) return null;
                const edgeActive = traversedEdges
                  ? traversedEdges.has(e.id)
                  : decorations[e.source]?.pulse &&
                    decorations[e.target]?.pulse;
                return (
                  <path
                    key={i}
                    className={edgeActive ? "studio-pulse" : ""}
                    d={edgePath(a, b)}
                    stroke={edgeActive ? "#efb86b" : "#af8958"}
                    strokeWidth={edgeActive ? "2.8" : "2"}
                    fill="none"
                    markerEnd="url(#studio-tip)"
                  />
                );
              })}
            </svg>
            {nodes.map((n) => (
              <button
                key={n.id}
                ref={n.id === selected ? selectedRef : null}
                className={
                  "studio-node " +
                  (selected === n.id ? "chosen " : "") +
                  (decorations[n.id]?.dim ? "dim " : "") +
                  (decorations[n.id]?.pulse ? "studio-pulse" : "")
                }
                style={{ left: pos.get(n.id).x, top: pos.get(n.id).y }}
                onClick={() => onSelect(n)}
              >
                <small>{n.nodeType || n.kind}</small>
                <strong>{n.label}</strong>
                {decorations[n.id]?.badge && <em>{decorations[n.id].badge}</em>}
              </button>
            ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
