import type { TravelCorridor, TravelRouteStats } from '../types/geo';

export const TRAVEL_CORRIDORS: TravelCorridor[] = [
  // กรุงเทพฯ
  {
    id: 'bkk-1',
    city: 'bangkok',
    fromName: 'จตุจักร',
    toName: 'ปทุมวัน',
    fromCoords: [100.562, 13.828],
    toCoords: [100.535, 13.742],
    commuters: 142000,
    peakHour: '07:30 - 09:00',
  },
  {
    id: 'bkk-2',
    city: 'bangkok',
    fromName: 'วัฒนา',
    toName: 'บางรัก',
    fromCoords: [100.581, 13.738],
    toCoords: [100.525, 13.727],
    commuters: 118500,
    peakHour: '08:00 - 09:30',
  },
  {
    id: 'bkk-3',
    city: 'bangkok',
    fromName: 'คลองเตย',
    toName: 'ปทุมวัน',
    fromCoords: [100.573, 13.715],
    toCoords: [100.535, 13.742],
    commuters: 96400,
    peakHour: '07:45 - 09:15',
  },
  {
    id: 'bkk-4',
    city: 'bangkok',
    fromName: 'พระนคร',
    toName: 'บางรัก',
    fromCoords: [100.498, 13.755],
    toCoords: [100.525, 13.727],
    commuters: 54200,
    peakHour: '08:00 - 09:00',
  },
  {
    id: 'bkk-5',
    city: 'bangkok',
    fromName: 'จตุจักร',
    toName: 'วัฒนา',
    fromCoords: [100.562, 13.828],
    toCoords: [100.581, 13.738],
    commuters: 89300,
    peakHour: '17:00 - 19:00',
  },
  // เชียงใหม่
  {
    id: 'cnx-1',
    city: 'chiangmai',
    fromName: 'สันทราย',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [99.048, 18.885],
    toCoords: [98.985, 18.788],
    commuters: 88400,
    peakHour: '07:30 - 08:45',
  },
  {
    id: 'cnx-2',
    city: 'chiangmai',
    fromName: 'หางดง',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [98.918, 18.686],
    toCoords: [98.985, 18.788],
    commuters: 67200,
    peakHour: '07:30 - 09:00',
  },
  {
    id: 'cnx-3',
    city: 'chiangmai',
    fromName: 'แม่ริม',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [98.943, 18.915],
    toCoords: [98.985, 18.788],
    commuters: 61500,
    peakHour: '07:45 - 09:00',
  },
  {
    id: 'cnx-4',
    city: 'chiangmai',
    fromName: 'สารภี',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [99.035, 18.712],
    toCoords: [98.985, 18.788],
    commuters: 59800,
    peakHour: '07:30 - 08:45',
  },
  {
    id: 'cnx-5',
    city: 'chiangmai',
    fromName: 'สันกำแพง',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [99.124, 18.745],
    toCoords: [98.985, 18.788],
    commuters: 51200,
    peakHour: '08:00 - 09:00',
  },
  {
    id: 'cnx-6',
    city: 'chiangmai',
    fromName: 'ฝาง',
    toName: 'เมืองเชียงใหม่',
    fromCoords: [99.214, 19.921],
    toCoords: [98.985, 18.788],
    commuters: 24500,
    peakHour: '06:30 - 08:30',
  },
];

interface OsrmApiResponse {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
  }>;
}

const OSRM_BASE_URL =
  process.env.NEXT_PUBLIC_OSRM_URL ?? 'http://localhost:5000';

let cachedRoutesPromise: Promise<TravelRouteStats[]> | null = null;

export function fetchOsrmRoutes(): Promise<TravelRouteStats[]> {
  if (cachedRoutesPromise) return cachedRoutesPromise;

  cachedRoutesPromise = Promise.all(
    TRAVEL_CORRIDORS.map(async (corridor): Promise<TravelRouteStats> => {
      const [lng1, lat1] = corridor.fromCoords;
      const [lng2, lat2] = corridor.toCoords;
      const url = `${OSRM_BASE_URL}/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;

      try {
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as OsrmApiResponse;
          const route = data.routes?.[0];
          if (route?.geometry?.coordinates?.length) {
            return {
              id: corridor.id,
              city: corridor.city,
              fromName: corridor.fromName,
              toName: corridor.toName,
              commuters: corridor.commuters,
              filteredCommuters: corridor.commuters,
              peakHour: corridor.peakHour,
              distanceKm: Math.round((route.distance / 1000) * 10) / 10,
              durationMin: Math.round(route.duration / 60),
              coordinates: route.geometry.coordinates,
            };
          }
        }
      } catch {
        // Fallback to direct line if OSRM is temporarily unreachable
      }

      return {
        id: corridor.id,
        city: corridor.city,
        fromName: corridor.fromName,
        toName: corridor.toName,
        commuters: corridor.commuters,
        filteredCommuters: corridor.commuters,
        peakHour: corridor.peakHour,
        distanceKm: 0,
        durationMin: 0,
        coordinates: [corridor.fromCoords, corridor.toCoords],
      };
    }),
  );

  return cachedRoutesPromise;
}
