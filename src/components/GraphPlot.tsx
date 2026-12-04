import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Download, Minus, Plus, RotateCcw } from "lucide-react";
import { compileFunction, formatNumber, numericRoots } from "../mathTools";

export type GraphFunction = {
  id: string;
  expression: string;
  color: string;
  visible: boolean;
};

type Props = {
  functions: GraphFunction[];
  height?: number;
  showDerivative?: boolean;
  showRoots?: boolean;
  showTangent?: boolean;
  markerX?: number;
};

type HoverPoint = { x: number; y: number; px: number; py: number } | null;

const tickStep = (span: number) => {
  const rough = span / 9;
  const power = 10 ** Math.floor(Math.log10(rough));
  const scaled = rough / power;
  return (scaled < 1.5 ? 1 : scaled < 3.5 ? 2 : scaled < 7.5 ? 5 : 10) * power;
};

export default function GraphPlot({ functions, height = 290, showDerivative = false, showRoots = false, showTangent = false, markerX }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState<HoverPoint>(null);

  const compiled = useMemo(() => functions.map((item) => {
    try { return compileFunction(item.expression); }
    catch { return null; }
  }), [functions]);

  const roots = useMemo(() => functions.map((item, index) => {
    if (!showRoots || !item.visible || !compiled[index]) return [];
    return numericRoots((x) => compiled[index]!(x), -10 / zoom + pan.x, 10 / zoom + pan.x, 520);
  }), [compiled, functions, pan.x, showRoots, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const width = bounds.width;
      const plotHeight = bounds.height;
      context.clearRect(0, 0, width, plotHeight);
      context.fillStyle = "#292127";
      context.fillRect(0, 0, width, plotHeight);

      const xSpan = 20 / zoom;
      const ySpan = xSpan * (plotHeight / width);
      const xMin = pan.x - xSpan / 2;
      const xMax = pan.x + xSpan / 2;
      const yMin = pan.y - ySpan / 2;
      const yMax = pan.y + ySpan / 2;
      const mapX = (x: number) => ((x - xMin) / xSpan) * width;
      const mapY = (y: number) => plotHeight - ((y - yMin) / ySpan) * plotHeight;
      const step = tickStep(xSpan);

      context.lineWidth = 1;
      context.strokeStyle = "rgba(225,202,214,0.08)";
      context.fillStyle = "rgba(200,181,192,0.72)";
      context.font = "10px Inter, sans-serif";
      context.textBaseline = "top";
      for (let value = Math.ceil(xMin / step) * step; value <= xMax; value += step) {
        const px = mapX(value);
        context.beginPath(); context.moveTo(px, 0); context.lineTo(px, plotHeight); context.stroke();
        if (Math.abs(value) > step / 3 && px > 28 && px < width - 25) context.fillText(formatNumber(value, 2), px + 4, Math.max(7, Math.min(plotHeight - 16, mapY(0) + 5)));
      }
      for (let value = Math.ceil(yMin / step) * step; value <= yMax; value += step) {
        const py = mapY(value);
        context.beginPath(); context.moveTo(0, py); context.lineTo(width, py); context.stroke();
        if (Math.abs(value) > step / 3 && py > 8 && py < plotHeight - 8) context.fillText(formatNumber(value, 2), Math.max(5, Math.min(width - 34, mapX(0) + 7)), py + 3);
      }

      context.strokeStyle = "rgba(220,198,209,0.48)";
      context.lineWidth = 1.15;
      if (yMin <= 0 && yMax >= 0) { context.beginPath(); context.moveTo(0, mapY(0)); context.lineTo(width, mapY(0)); context.stroke(); }
      if (xMin <= 0 && xMax >= 0) { context.beginPath(); context.moveTo(mapX(0), 0); context.lineTo(mapX(0), plotHeight); context.stroke(); }

      functions.forEach((item, index) => {
        const fn = compiled[index];
        if (!item.visible || !fn) return;
        const trace = (evaluate: (x: number) => number, color: string, dashed = false) => {
          context.beginPath();
          context.strokeStyle = color;
          context.lineWidth = dashed ? 1.45 : 2.25;
          context.setLineDash(dashed ? [5, 5] : []);
          let drawing = false;
          for (let px = 0; px <= width; px += 1.4) {
            const x = xMin + (px / width) * xSpan;
            const y = evaluate(x);
            if (!Number.isFinite(y) || Math.abs(y) > Math.max(Math.abs(yMin), Math.abs(yMax)) * 8) { drawing = false; continue; }
            const py = mapY(y);
            if (!drawing) { context.moveTo(px, py); drawing = true; }
            else context.lineTo(px, py);
          }
          context.stroke();
          context.setLineDash([]);
        };
        trace(fn, item.color);
        if (showDerivative) trace((x) => (fn(x + 0.0005) - fn(x - 0.0005)) / 0.001, `${item.color}99`, true);

        if (showRoots) {
          context.fillStyle = item.color;
          (roots[index] || []).forEach((root) => {
            const py = mapY(0);
            if (py < 0 || py > plotHeight) return;
            context.beginPath(); context.arc(mapX(root), py, 3.7, 0, Math.PI * 2); context.fill();
          });
        }

        if (showTangent && hover && functions.find((candidate) => candidate.visible)?.id === item.id) {
          const value = fn(hover.x);
          const slope = (fn(hover.x + 0.001) - fn(hover.x - 0.001)) / 0.002;
          if (Number.isFinite(value) && Number.isFinite(slope)) {
            context.strokeStyle = "rgba(220,198,209,0.62)";
            context.lineWidth = 1.15;
            context.setLineDash([4, 4]);
            context.beginPath();
            context.moveTo(0, mapY(value + slope * (xMin - hover.x)));
            context.lineTo(width, mapY(value + slope * (xMax - hover.x)));
            context.stroke();
            context.setLineDash([]);
            context.fillStyle = "#eadce3";
            context.beginPath(); context.arc(mapX(hover.x), mapY(value), 3.5, 0, Math.PI * 2); context.fill();
          }
        }
      });

      if (markerX !== undefined && markerX >= xMin && markerX <= xMax) {
        const markerPx = mapX(markerX);
        context.strokeStyle = "rgba(239, 222, 205, 0.55)";
        context.setLineDash([3, 4]);
        context.beginPath(); context.moveTo(markerPx, 0); context.lineTo(markerPx, plotHeight); context.stroke();
        context.setLineDash([]);
        functions.forEach((item, index) => {
          const fn = compiled[index];
          if (!item.visible || !fn) return;
          const value = fn(markerX);
          if (!Number.isFinite(value)) return;
          context.fillStyle = item.color;
          context.beginPath(); context.arc(markerPx, mapY(value), 4.2, 0, Math.PI * 2); context.fill();
          context.strokeStyle = "rgba(255,255,255,0.9)";
          context.lineWidth = 1;
          context.stroke();
        });
      }

      if (hover) {
        context.strokeStyle = "rgba(230,210,220,0.2)";
        context.setLineDash([3, 4]);
        context.beginPath(); context.moveTo(hover.px, 0); context.lineTo(hover.px, plotHeight); context.moveTo(0, hover.py); context.lineTo(width, hover.py); context.stroke();
        context.setLineDash([]);
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [compiled, functions, hover, markerX, pan, roots, showDerivative, showRoots, showTangent, zoom]);

  const pointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (dragRef.current) {
      const start = dragRef.current;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      const span = 20 / zoom;
      setPan({ x: start.panX - (dx / rect.width) * span, y: start.panY + (dy / rect.width) * span });
      return;
    }
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const x = pan.x - 10 / zoom + (px / rect.width) * (20 / zoom);
    const ySpan = (20 / zoom) * (rect.height / rect.width);
    const y = pan.y + ySpan / 2 - (py / rect.height) * ySpan;
    setHover({ x, y, px, py });
  };

  const exportGraph = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "simulab-math-graph.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const activeIndex = Math.max(0, functions.findIndex((item) => item.visible));
  const activeValue = hover && compiled[activeIndex] ? compiled[activeIndex]!(hover.x) : Number.NaN;
  const slope = hover && compiled[activeIndex] ? (compiled[activeIndex]!(hover.x + 0.0005) - compiled[activeIndex]!(hover.x - 0.0005)) / 0.001 : Number.NaN;

  return (
    <div className="plot-shell" style={{ height }}>
      <div className="plot-toolbar">
        <div className="plot-readout">
          {hover ? <><span>x <b>{formatNumber(hover.x, 3)}</b></span><span>y <b>{formatNumber(hover.y, 3)}</b></span><span className="plot-readout-function">f(x) <b>{formatNumber(activeValue, 3)}</b></span>{showTangent && <span className="plot-readout-function">f'(x) <b>{formatNumber(slope, 3)}</b></span>}</> : <span>Cartesian plane <i>Drag to pan</i></span>}
        </div>
        <div className="plot-actions">
          <button title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.35, value / 1.25))}><Minus size={13} /></button>
          <span>{zoom.toFixed(1)}x</span>
          <button title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(8, value * 1.25))}><Plus size={13} /></button>
          <button title="Reset view" aria-label="Reset view" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><RotateCcw size={13} /></button>
          <button title="Export graph as PNG" aria-label="Export graph" onClick={exportGraph}><Download size={13} /></button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="graph-canvas"
        style={{ height: height - 37 }}
        aria-label="Interactive Cartesian graph"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={pointerMove}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}
        onPointerLeave={() => { if (!dragRef.current) setHover(null); }}
      />
    </div>
  );
}