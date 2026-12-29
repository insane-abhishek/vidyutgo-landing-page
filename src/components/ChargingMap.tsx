import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Charger, Point } from "@/lib/discovery";

type Located = Charger & { point: Point };

export default function ChargingMap({ items, select }: {
  items: Charger[];
  select: (group: Charger[]) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const located = items.filter((item): item is Located => item.point !== null);
    if (!located.length) return;
    const element = container.current;
    const map = L.map(element, { scrollWheelZoom: false, minZoom: 3, maxZoom: 18 });
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      className: "discovery-tiles",
    }).addTo(map);
    tiles.on("tileerror", () => setUnavailable(true));
    tiles.on("tileload", () => setUnavailable(false));
    const markers = L.layerGroup().addTo(map);
    map.fitBounds(located.map(item => item.point), { padding: [32, 32], maxZoom: 13 });

    function draw() {
      markers.clearLayers();
      // Group nearby symbols at this zoom. Coincident city-centre markers
      // always open a chooser instead of inventing house locations.
      const groups: Located[][] = [];
      for (const item of located) {
        const point = map.project(item.point);
        const group = groups.find(g => map.project(g[0].point).distanceTo(point) < 40);
        if (group) group.push(item);
        else groups.push([item]);
      }
      for (const group of groups) {
        const first = group[0];
        const mixed = group.some(item => item.kind !== first.kind);
        const bounds = L.latLngBounds(group.map(item => item.point));
        const colour = mixed ? "linear-gradient(120deg,#00e676 50%,#7dd3fc 50%)"
          : first.kind === "private" ? "#7dd3fc" : "#00e676";
        const text = group.length > 1 ? group.length : first.kind === "private" ? "⌂" : "ϟ";
        const icon = L.divIcon({
          className: "charging-marker", iconSize: [36, 36],
          html: `<span style="background:${colour}">${text}</span>`,
        });
        const hint = group.length > 1 ? `${group.length} charging locations` : `${first.kind}: ${first.name}`;
        const marker = L.marker(bounds.getCenter(), { icon, title: hint }).addTo(markers);
        marker.getElement()?.setAttribute("aria-label", hint);
        marker.on("click", () => {
          if (bounds.getNorthEast().equals(bounds.getSouthWest()) || map.getZoom() >= map.getMaxZoom()) {
            select(group);
          } else {
            map.fitBounds(bounds, { padding: [35, 35], maxZoom: 18 });
          }
        });
      }
    }
    draw();
    map.on("zoomend", draw);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      map.off("zoomend", draw);
      map.remove();
    };
  }, [items, select]);

  if (!items.some(item => item.point)) return <div className="grid min-h-48 place-items-center rounded-2xl border bg-card p-6 text-center text-muted-foreground">
    No mapped locations for this selection.
  </div>;
  return <div className="relative isolate min-w-0 overflow-hidden rounded-2xl border">
    <div ref={container} aria-label="Charging locations map" role="region" className="h-72 md:h-[510px]" />
    {unavailable && <p role="status" className="absolute inset-x-3 bottom-7 z-[500] rounded bg-background p-2 text-sm">
      Map tiles unavailable. Use the station list.
    </p>}
  </div>;
}
