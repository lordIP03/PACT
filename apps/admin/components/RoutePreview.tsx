'use client';

import type { GpsPointRecord } from '@/services/adminApi';

interface RoutePreviewProps {
  points: GpsPointRecord[];
}

/**
 * Lightweight SVG polyline preview of recorded GPS coordinates for admin evidence inspection.
 */
export function RoutePreview({ points }: RoutePreviewProps) {
  if (points.length === 0) {
    return (
      <div
        style={{
          padding: '24px',
          borderRadius: '8px',
          border: '1px dashed rgba(23, 63, 53, 0.35)',
          color: '#173F35',
          opacity: 0.75,
          fontSize: '0.9rem',
        }}
      >
        No GPS samples were uploaded for this session.
      </div>
    );
  }

  const width = 420;
  const height = 180;
  const pad = 18;

  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const latSpan = maxLat - minLat || 0.0005;
  const lngSpan = maxLng - minLng || 0.0005;

  const coords = points.map((p) => {
    const x = pad + ((p.longitude - minLng) / lngSpan) * (width - pad * 2);
    const y =
      height - pad - ((p.latitude - minLat) / latSpan) * (height - pad * 2);
    return { x, y, seq: p.sequenceNumber };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{
        width: '100%',
        maxWidth: '460px',
        background: '#173F35',
        borderRadius: '10px',
        display: 'block',
      }}
      aria-label="Recorded GPS route preview"
    >
      <polyline
        fill="none"
        stroke="#F2EBDD"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
      <circle cx={first.x} cy={first.y} r="5" fill="#F2EBDD" />
      <circle cx={last.x} cy={last.y} r="6" fill="#D18A52" />
    </svg>
  );
}
