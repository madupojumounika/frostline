import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import { getEffectiveVerification } from '../../utils/formatters';

function createDivIcon(html, size = 30) {
  return L.divIcon({
    html,
    className: 'frostline-custom-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function getCenterIcon(operatingStatus) {
  const color =
    operatingStatus === 'open'
      ? '#059669'
      : operatingStatus === 'limited'
      ? '#D97706'
      : operatingStatus === 'full'
      ? '#EA580C'
      : '#64748B';

  return createDivIcon(
    `<div style="width:28px;height:28px;border-radius:8px;background:${color};border:2px solid #fff;box-shadow:0 3px 10px rgba(8,18,33,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;">H</div>`,
    28
  );
}

function getRequestIcon(urgency) {
  const color =
    urgency === 'critical'
      ? '#EA580C'
      : urgency === 'high'
      ? '#F59E0B'
      : urgency === 'medium'
      ? '#0284C7'
      : '#64748B';

  const ring = urgency === 'critical' ? 'box-shadow:0 0 0 4px rgba(234,88,12,0.28),0 3px 8px rgba(0,0,0,0.35);' : 'box-shadow:0 3px 8px rgba(0,0,0,0.3);';

  return createDivIcon(
    `<div style="width:22px;height:22px;border-radius:999px;background:${color};border:2.5px solid #fff;${ring}display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:11px;">!</div>`,
    22
  );
}

function getVolunteerIcon(status) {
  const color = status === 'available' ? '#0EA5E9' : '#1E6091';
  return createDivIcon(
    `<div style="width:24px;height:24px;border-radius:999px;background:${color};border:2px solid #fff;box-shadow:0 2px 8px rgba(8,18,33,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:10px;">V</div>`,
    24
  );
}

function MapClickPicker({ onPickLocation }) {
  useMapEvents({
    click(e) {
      if (onPickLocation) {
        onPickLocation({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
      }
    },
  });
  return null;
}

function RecenterHelper({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Array.isArray(center)) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center, map]);
  return null;
}

export function FrostlineMap({
  center = [44.9778, -93.265],
  zoom = 12,
  height = '420px',
  centers = [],
  requests = [],
  volunteers = [],
  anonymizedZones = [],
  pickedLocation = null,
  onPickLocation = null,
  onSelectItem = null,
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-glacier-200 bg-glacier-100" style={{ height }}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {onPickLocation && <MapClickPicker onPickLocation={onPickLocation} />}
        {pickedLocation && (
          <>
            <RecenterHelper center={[pickedLocation.lat, pickedLocation.lng]} />
            <CircleMarker
              center={[pickedLocation.lat, pickedLocation.lng]}
              radius={9}
              pathOptions={{ color: '#EA580C', fillColor: '#F97316', fillOpacity: 0.75 }}
            >
              <Popup>Selected Coordinates ({pickedLocation.lat}, {pickedLocation.lng})</Popup>
            </CircleMarker>
          </>
        )}

        {centers.map((c) => {
          const coords = c.location?.coordinates;
          if (!coords || coords.length < 2) return null;
          const verification = getEffectiveVerification(c);
          const verificationLabel =
            verification === 'verified'
              ? 'Verified Stock'
              : verification === 'outdated'
              ? 'Outdated (>12h)'
              : 'Unverified';
          return (
            <Marker
              key={`center-${c._id}`}
              position={[coords[1], coords[0]]}
              icon={getCenterIcon(c.operatingStatus)}
              eventHandlers={{
                click: () => onSelectItem && onSelectItem({ type: 'center', data: c }),
              }}
            >
              <Popup>
                <div className="min-w-[190px] space-y-1 text-xs">
                  <p className="font-semibold text-navy-900">{c.name}</p>
                  <p className="text-glacier-700">{c.address}</p>
                  <p className="font-medium capitalize">
                    Status: {c.operatingStatus} • {verificationLabel}
                    {c.isSimulated ? ' (Simulated)' : ''}
                  </p>
                  {c.inventory && (
                    <p className="text-emerald-700 font-medium">
                      Beds: {c.inventory.bedsAvailable} • Blankets: {c.inventory.blanketsAvailable}
                    </p>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}

        {requests.map((r) => {
          const coords = r.location?.coordinates;
          if (!coords || coords.length < 2) return null;
          return (
            <Marker
              key={`req-${r._id}`}
              position={[coords[1], coords[0]]}
              icon={getRequestIcon(r.urgency)}
              eventHandlers={{
                click: () => onSelectItem && onSelectItem({ type: 'request', data: r }),
              }}
            >
              <Popup>
                <div className="min-w-[190px] space-y-1 text-xs">
                  <p className="font-mono font-semibold text-navy-900">{r.referenceCode}</p>
                  <p className="capitalize font-medium">
                    {r.category?.replace('_', ' ')} ({r.urgency})
                  </p>
                  <p className="text-glacier-700">
                    {r.peopleCount} person(s) • {r.location?.address}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {volunteers.map((v) => {
          const coords = v.currentLocation?.coordinates;
          if (!coords || coords.length < 2) return null;
          return (
            <Marker
              key={`vol-${v._id}`}
              position={[coords[1], coords[0]]}
              icon={getVolunteerIcon(v.availabilityStatus)}
              eventHandlers={{
                click: () => onSelectItem && onSelectItem({ type: 'volunteer', data: v }),
              }}
            >
              <Popup>
                <div className="min-w-[160px] space-y-1 text-xs">
                  <p className="font-semibold text-navy-900">{v.userId?.name || 'Volunteer'}</p>
                  <p className="capitalize">Status: {v.availabilityStatus}</p>
                  <p className="text-glacier-600">Vehicle: {v.vehicleType?.replace('_', ' ')}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {anonymizedZones.map((z) => {
          if (!z.approximateCoordinates) return null;
          const color = z.urgency === 'critical' ? '#EA580C' : '#0EA5E9';
          return (
            <CircleMarker
              key={`zone-${z.id}`}
              center={[z.approximateCoordinates[1], z.approximateCoordinates[0]]}
              radius={14}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.2, weight: 1.5 }}
              eventHandlers={{
                click: () => onSelectItem && onSelectItem({ type: 'zone', data: z }),
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-navy-900">Anonymized Demand Zone</p>
                  <p className="capitalize">{z.category?.replace('_', ' ')} • {z.urgency} urgency</p>
                  <p className="text-glacier-500">{z.city} ({z.region}) — Private coordinates protected</p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-2 rounded-lg border border-glacier-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-navy-900 shadow-subtle backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Open Center
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-urgent-600" /> Full Center
        </span>
        {requests.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-urgent-600" /> Request
          </span>
        )}
        {volunteers.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-arctic-500" /> Volunteer
          </span>
        )}
        {anonymizedZones.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-urgent-600 bg-urgent-500/30" /> Anonymized Demand
          </span>
        )}
      </div>
    </div>
  );
}
