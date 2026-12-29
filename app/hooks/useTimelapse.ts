'use client';

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useState,
} from 'react';
import type { MenuTab, MobilitySliceState } from '../types/geo';

interface UseTimelapseParams {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  loadingTravelRoutes: boolean;
  waitingHotspotHourLoad: boolean;
  hour: number;
  isTimelapsePlaying: boolean;
  setIsTimelapsePlaying: Dispatch<SetStateAction<boolean>>;
  setMobilitySlice: Dispatch<SetStateAction<MobilitySliceState>>;
}

export function useTimelapse({
  activeTab,
  densityViewMode,
  loadingTravelRoutes,
  waitingHotspotHourLoad,
  hour,
  isTimelapsePlaying,
  setIsTimelapsePlaying,
  setMobilitySlice,
}: UseTimelapseParams) {
  const [timelapseSpeed, setTimelapseSpeed] = useState<1 | 2>(1);

  const handleToggleTimelapse = useCallback(() => {
    setIsTimelapsePlaying((prev) => !prev);
  }, [setIsTimelapsePlaying]);

  const handleStopTimelapse = useCallback(() => {
    setIsTimelapsePlaying(false);
  }, [setIsTimelapsePlaying]);

  useEffect(() => {
    const usesHour =
      activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles');
    if (!isTimelapsePlaying || !usesHour) return;

    const isWaitingForData =
      (activeTab === 'travel' && loadingTravelRoutes) ||
      (activeTab === 'density' &&
        densityViewMode === 'circles' &&
        waitingHotspotHourLoad);
    if (isWaitingForData) return;

    const delayMs = timelapseSpeed === 2 ? 750 : 1400;
    const timer = setTimeout(() => {
      setMobilitySlice((prev) => ({
        ...prev,
        hour: (prev.hour + 1) % 24,
      }));
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    isTimelapsePlaying,
    timelapseSpeed,
    activeTab,
    densityViewMode,
    loadingTravelRoutes,
    waitingHotspotHourLoad,
    hour,
    setMobilitySlice,
  ]);

  return {
    isTimelapsePlaying,
    setIsTimelapsePlaying,
    timelapseSpeed,
    setTimelapseSpeed,
    handleToggleTimelapse,
    handleStopTimelapse,
  };
}
