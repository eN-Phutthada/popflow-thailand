export type Locale = 'th' | 'en';

export const DEFAULT_LOCALE: Locale = 'th';
export const LOCALE_STORAGE_KEY = 'popflow-locale';

export type GeoserverErrorKey =
  | 'geoserver_unreachable'
  | 'province_load_failed'
  | 'routes_load_failed';

export type CoordSearchErrorKey =
  | 'grid_not_found'
  | 'district_not_found'
  | 'lookup_failed';

export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  common: {
    all: string;
    reset: string;
    close: string;
    clear: string;
    loading: string;
    peopleUnit: string;
    tripsUnit: string;
    tripsPerHourUnit: string;
    peoplePerHourUnit: string;
    routesUnit: string;
    subdistrictsUnit: string;
    provinceBadge: string;
    allProvinces: string;
  };
  sidebar: {
    subtitle: string;
    aboutAriaLabel: string;
    aboutTooltip: string;
    languageSwitchAriaLabel: string;
    filterToggle: string;
    tabs: {
      density: string;
      densityShort: string;
      travel: string;
      travelShort: string;
      entryExit: string;
      entryExitShort: string;
    };
    loadingRoutesAriaLabel: string;
    top10Ranking: string;
  };
  filters: {
    title: string;
    moreButton: string;
    moreAriaLabel: string;
    moreAriaLabelWithCount: (count: number) => string;
    showMoreTooltip: string;
    showMoreTooltipWithCount: (count: number) => string;
    hideMoreTooltip: string;
    expandAriaLabel: string;
    collapseAriaLabel: string;
    closeAriaLabel: string;
    secondaryTitle: string;
    secondaryCollapseAriaLabel: string;
    selectProvince: string;
    loadingProvince: string;
    provinceHasDataTooltip: (label: string) => string;
    provinceNoDataTooltip: (label: string) => string;
    selectProvincePlaceholder: string;
    tripDateLabel: string;
    migrationMonthLabel: string;
    migrationTypeLabel: string;
    missingMigrationTitle: string;
    viewChiangMai: string;
    viewRoiEt: string;
    missingGridTitle: string;
    switchToLamphun: string;
    searchPlaceholder: string;
    searchingCoordAriaLabel: string;
    clearSearchAriaLabel: string;
    goToCoordLabel: (formatted: string) => string;
    coordSuggestionSubLabel: string;
    coordOutOfBounds: string;
    coordOutsideGrid: string;
    coordOutsideData: string;
    noSearchResults: string;
    minTravelVolumeLabel: string;
    routeCountLabel: string;
    top30: string;
    top80: string;
    focusLabel: string;
    clearFocusAriaLabel: string;
    clearFocusButton: string;
    directionAll: string;
    directionIn: string;
    directionOut: string;
    viewModeLabel: string;
    viewModePolygon: string;
    viewModeGrid: string;
    viewModeGridTooltip: string;
    minDensityLabel: string;
    demographicsHeader: string;
    demographicsFiltering: string;
    genderLabel: string;
    male: string;
    female: string;
    ageGroupLabel: string;
    ageUnder18: string;
    age18To25: string;
    age26To35: string;
    age36To45: string;
    age46To60: string;
    ageOver60: string;
    affordabilityLabel: string;
    affVeryHigh: string;
    affHigh: string;
    affMedium: string;
    affLow: string;
    summaryTravelFiltered: string;
    summaryTravelCurrentHour: string;
    summaryGridLamphun: string;
    summaryGridTime: (timeLabel: string) => string;
    summaryGridAllPoints: string;
    summaryGridMinDensity: (formattedCount: string) => string;
    summaryGridOnlyLamphunPrefix: string;
    summaryGridOnlyLamphunProvince: string;
    summaryGridViewLamphun: string;
    summaryNetFlowFiltered: string;
    summaryNetFlowAll: string;
    summaryEntryExitTotal: (formattedCount: string) => string;
    summaryPopulationFiltered: string;
    summaryPopulationAllSubdistricts: string;
    summaryPopulationProvinceTotal: string;
    summaryNoSubdistrictData: string;
    summarySwitchToGrid: string;
    summaryGoToTravel: string;
  };
  legend: {
    travelTitle: string;
    travelSource: string;
    netFlowTitle: string;
    netFlowSource: string;
    entryExitTitle: (modeLabel: string) => string;
    entryExitSource: string;
    gridTitle: string;
    gridSource: string;
    populationTitle: string;
    populationSource: string;
    playTimelapse: string;
    pauseTimelapse: string;
    playTimelapseAriaLabel: string;
    pauseTimelapseAriaLabel: string;
    toggleSpeedAriaLabel: string;
    toggleSpeedTooltip: string;
    hourSliderAriaLabel: string;
    jumpToHourAriaLabel: (fullTimeLabel: string) => string;
    selectHourAriaLabel: string;
    basemapLabel: string;
    basemapDark: string;
    basemapSatellite: string;
  };
  banners: {
    geoserverUnreachable: string;
    provinceLoadFailed: string;
    routesLoadFailed: string;
    retrying: string;
    retry: string;
    dismissGeoserverErrorAriaLabel: string;
    softwareRendererNotice: string;
    dismissNoticeAriaLabel: string;
    loadingAllProvinces: string;
    loadingProvince: string;
    loadingHotspots: string;
  };
  contextMenu: {
    ariaLabel: string;
    compareWith: (districtLabel: string) => string;
    compareThisDistrict: string;
    zoomHere: string;
    copiedCoords: string;
    copyCoords: string;
    openGoogleMaps: string;
    resetView: string;
  };
  map: {
    fitProvinceControlLabel: string;
    routeVolumeLabel: string;
    overlappingRoutesHint: (count: number) => string;
    hotspotFallbackName: (lat: string, lng: string) => string;
    hotspotDensityLabel: string;
    districtNoDataInMonth: string;
    districtNetFlowLabel: string;
    districtCountLabel: string;
  };
  errors: {
    coordGridNotFound: string;
    coordDistrictNotFound: string;
    coordLookupFailed: string;
  };
}
