// import type { FeatureCollection, Geometry } from 'geojson';
// import type { TravelRouteStats } from '../types/geo';
// import {
//   GEOSERVER_BASE_URL,
//   readSessionCache,
//   writeSessionCache,
// } from './geoserver';

// interface GeoServerTravelCorridorProps {
//   id?: string;
//   pro_code: string;
//   city: string;
//   from_name: string;
//   to_name: string;
//   from_lng: number;
//   from_lat: number;
//   to_lng: number;
//   to_lat: number;
//   commuters: number;
//   peak_hour: string;
//   distance_km: number;
//   duration_min: number;
// }

// const routesPromiseCache = new Map<string, Promise<TravelRouteStats[]>>();

// function buildTravelCorridorsWfsUrl(proCode?: string): string {
//   const isAll = !proCode || proCode === 'ALL';
//   const base = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:travel_corridors&outputFormat=application/json`;
//   if (isAll) return base;
//   return `${base}&cql_filter=${encodeURIComponent(`pro_code='${proCode}'`)}`;
// }

// export async function fetchOsrmRoutes(
//   proCode?: string,
// ): Promise<TravelRouteStats[]> {
//   const cacheKey = proCode && proCode !== 'ALL' ? proCode : 'ALL';
//   const existing = routesPromiseCache.get(cacheKey);
//   if (existing) return existing;

//   const promise = (async (): Promise<TravelRouteStats[]> => {
//     const sessionKey = `travel-corridors:${cacheKey}`;
//     const cached = readSessionCache<TravelRouteStats[]>(sessionKey);
//     if (cached && cached.length > 0) {
//       return cached;
//     }

//     try {
//       const res = await fetch(buildTravelCorridorsWfsUrl(cacheKey));
//       if (!res.ok) {
//         throw new Error(`GeoServer travel_corridors WFS error (${res.status})`);
//       }

//       const fc = (await res.json()) as FeatureCollection<
//         Geometry,
//         GeoServerTravelCorridorProps
//       >;

//       const routes: TravelRouteStats[] = (fc.features ?? []).map((f, idx) => {
//         const p = f.properties;
//         const coordinates: [number, number][] =
//           f.geometry?.type === 'LineString'
//             ? (f.geometry.coordinates as [number, number][])
//             : [
//                 [Number(p.from_lng), Number(p.from_lat)],
//                 [Number(p.to_lng), Number(p.to_lat)],
//               ];

//         const fallbackId = `${p.pro_code}-${idx}`;
//         const rawId =
//           p.id ??
//           (typeof f.id === 'string'
//             ? f.id.replace(/^travel_corridors\./, '')
//             : fallbackId);

//         return {
//           id: rawId,
//           proCode: String(p.pro_code),
//           city: p.city,
//           fromName: p.from_name,
//           toName: p.to_name,
//           commuters: Number(p.commuters ?? 0),
//           filteredCommuters: Number(p.commuters ?? 0),
//           peakHour: p.peak_hour,
//           distanceKm: Number(p.distance_km ?? 0),
//           durationMin: Number(p.duration_min ?? 0),
//           coordinates,
//         };
//       });

//       if (cacheKey !== 'ALL') {
//         writeSessionCache(sessionKey, routes);
//       }
//       return routes;
//     } catch (err) {
//       console.error('Error loading GeoServer travel_corridors:', err);
//       routesPromiseCache.delete(cacheKey);
//       return [];
//     }
//   })();

//   if (cacheKey !== 'ALL') {
//     routesPromiseCache.set(cacheKey, promise);
//   }
//   return promise;
// }
