import { useEffect } from 'react';
import type { MenuTab } from '../types/geo';

interface UseMapKeyboardOptions {
  mobileFilterOpen: boolean;
  showRanking: boolean;
  hasCompare: boolean;
  hasSelection: boolean;
  onCloseMobileFilter: () => void;
  onCloseRanking: () => void;
  onClearCompare: () => void;
  onClearSelection: () => void;
  onTabChange: (tab: MenuTab) => void;
}

export function useMapKeyboard({
  mobileFilterOpen,
  showRanking,
  hasCompare,
  hasSelection,
  onCloseMobileFilter,
  onCloseRanking,
  onClearCompare,
  onClearSelection,
  onTabChange,
}: UseMapKeyboardOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (document.querySelector('[role="dialog"]')) return;
        if (mobileFilterOpen) {
          onCloseMobileFilter();
          return;
        }
        if (showRanking) {
          onCloseRanking();
          return;
        }
        if (hasCompare) {
          onClearCompare();
          return;
        }
        if (hasSelection) {
          onClearSelection();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === '1') {
        onTabChange('density');
      } else if (e.key === '2') {
        onTabChange('travel');
      } else if (e.key === '3') {
        onTabChange('entry-exit');
      } else if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>(
          'input[aria-controls="filter-search-listbox"]',
        );
        searchInput?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mobileFilterOpen,
    showRanking,
    hasCompare,
    hasSelection,
    onCloseMobileFilter,
    onCloseRanking,
    onClearCompare,
    onClearSelection,
    onTabChange,
  ]);
}
