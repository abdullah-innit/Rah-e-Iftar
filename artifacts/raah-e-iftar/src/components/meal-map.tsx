import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapPoint = { id: string; lat: number; lng: number; label: string };

const ISLAMABAD: [number, number] = [33.705, 73.045];

export function MealMap({
  points, selectedId, onSelect, user, pick, onPick, className = "h-[420px]",
}: {
  points: MapPoint[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  user?: { lat: number; lng: number } | null;
  pick?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const fittedKey = useRef("");
  const bounds = useRef({ key: "", points });
  bounds.current = { key: JSON.stringify(points.map((p) => [p.id, p.lat, p.lng]).sort()), points };
  const fitVisiblePoints = (m: L.Map) => {
    const container = m.getContainer();
    if (!container.clientWidth || !container.clientHeight) return;
    const { key, points: current } = bounds.current;
    if (current.length && key !== fittedKey.current) {
      m.fitBounds(L.latLngBounds(current.map((p) => [p.lat, p.lng] as [number, number])),
        { padding: [40, 40], maxZoom: 14, animate: false });
      fittedKey.current = key;
    }
  };

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView(ISLAMABAD, 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => onPickRef.current?.(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))));
    map.current = m;
    const observer = new ResizeObserver(() => {
      m.invalidateSize({ pan: false });
      fitVisiblePoints(m);
    });
    observer.observe(el.current);
    return () => { observer.disconnect(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    points.forEach((p) => {
      const sel = p.id === selectedId;
      const label = document.createElement("span");
      label.textContent = p.label;
      L.circleMarker([p.lat, p.lng], {
        radius: sel ? 11 : 8, color: sel ? "#b8892c" : "#fbf6ea", weight: 3,
        fillColor: "#19402f", fillOpacity: 1,
      }).bindTooltip(label).on("click", () => onSelectRef.current?.(p.id)).addTo(g);
    });
    if (user) L.circleMarker([user.lat, user.lng], { radius: 7, color: "#fbf6ea", weight: 3, fillColor: "#b8892c", fillOpacity: 1 }).bindTooltip("You (approximate)").addTo(g);
    if (pick) L.circleMarker([pick.lat, pick.lng], { radius: 10, color: "#19402f", weight: 3, fillColor: "#d4a63e", fillOpacity: 1 }).bindTooltip("Pickup pin").addTo(g);
    fitVisiblePoints(m);
  }, [points, selectedId, user, pick]);

  useEffect(() => {
    const p = points.find((x) => x.id === selectedId);
    if (p && map.current) map.current.panTo([p.lat, p.lng]);
  }, [selectedId, points]);

  useEffect(() => {
    if (pick && map.current && onPickRef.current) map.current.panTo([pick.lat, pick.lng]);
  }, [pick]);

  return <div ref={el} className={`w-full rounded-2xl border border-border overflow-hidden z-0 ${className}`} role="application" aria-label="Map of pickup points. A list of the same points is available alongside." />;
}
