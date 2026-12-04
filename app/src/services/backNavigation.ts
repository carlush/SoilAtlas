import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { isNativePlatform } from '@/services/supabaseClient';
import type { NavTab } from '@/types/soil';

interface BackLayerEntry {
  id: string;
  close: () => void;
}

const layerStack: BackLayerEntry[] = [];
let tabHistory: NavTab[] = ['journal'];
let lastRootBackMs = 0;

function pushWebHistory(payload: Record<string, unknown>) {
  if (isNativePlatform() || typeof window === 'undefined') return;
  try {
    window.history.pushState({ soilAtlas: true, ...payload }, '');
  } catch {
    // Ignore restricted history API contexts
  }
}

export function registerBackLayer(id: string, close: () => void): () => void {
  const existingIdx = layerStack.findIndex((entry) => entry.id === id);
  if (existingIdx !== -1) {
    layerStack.splice(existingIdx, 1);
  }
  layerStack.push({ id, close });

  return () => {
    const idx = layerStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      layerStack.splice(idx, 1);
    }
  };
}

/**
 * Registers any open modal, drawer, popover, or menu onto the LIFO Back stack.
 * When closed via Android Back or mobile browser swipe, only the topmost layer closes.
 */
export function useRegisterBackLayer(
  isOpen: boolean,
  onClose: () => void,
  id: string,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    pushWebHistory({ kind: 'layer', id });
    const unregister = registerBackLayer(id, () => onCloseRef.current());
    return unregister;
  }, [isOpen, id]);
}

export function recordTabTransition(nextTab: NavTab): void {
  const last = tabHistory[tabHistory.length - 1];
  if (last === nextTab) return;
  tabHistory.push(nextTab);
  if (tabHistory.length > 20) {
    tabHistory = tabHistory.slice(-20);
  }
  pushWebHistory({ kind: 'tab', tab: nextTab });
}

export function resetTabHistory(tab: NavTab = 'journal'): void {
  tabHistory = [tab];
}

export interface BackCoordinatorOptions {
  getActiveTab: () => NavTab;
  setActiveTabFromBack: (tab: NavTab) => void;
  onShowExitToast: (message: string) => void;
}

export function installSystemBackHandler(
  options: BackCoordinatorOptions,
): () => void {
  const resolveBack = (): 'closed_layer' | 'navigated_tab' | 'exit_now' | 'at_root_warned' => {
    // Priority 1: Close topmost modal / drawer / menu / guide / HelpTip
    if (layerStack.length > 0) {
      const top = layerStack[layerStack.length - 1];
      top.close();
      return 'closed_layer';
    }

    // Priority 2: Return to previous tab inside app, or to 'journal'
    const currentTab = options.getActiveTab();
    if (currentTab !== 'journal') {
      while (
        tabHistory.length > 0 &&
        tabHistory[tabHistory.length - 1] === currentTab
      ) {
        tabHistory.pop();
      }
      const prevTab = tabHistory[tabHistory.length - 1] ?? 'journal';
      if (tabHistory.length === 0) {
        tabHistory = ['journal'];
      }
      options.setActiveTabFromBack(prevTab);
      return 'navigated_tab';
    }

    // Priority 3: On home screen ('journal') with nothing open — require double Back within 2s
    const now = Date.now();
    if (now - lastRootBackMs < 2000) {
      lastRootBackMs = 0;
      return 'exit_now';
    }
    lastRootBackMs = now;
    options.onShowExitToast('Нажмите ещё раз для выхода');
    return 'at_root_warned';
  };

  if (isNativePlatform()) {
    const listenerPromise = CapApp.addListener('backButton', () => {
      const outcome = resolveBack();
      if (outcome === 'exit_now') {
        CapApp.exitApp().catch(() => undefined);
      }
    });

    return () => {
      listenerPromise.then((handle) => handle.remove()).catch(() => undefined);
    };
  }

  // Mobile / Desktop Web Browser History API synchronization (never attached on native APK)
  try {
    window.history.replaceState({ soilAtlas: true, soilAtlasRoot: true }, '');
    window.history.pushState({ soilAtlas: true, soilAtlasGuard: true }, '');
  } catch {
    // Ignore history API errors
  }

  const onPopState = () => {
    const outcome = resolveBack();

    if (outcome === 'closed_layer' || outcome === 'navigated_tab') {
      // Every layer open and tab transition already pushed its own history entry.
      // Never call pushState inside popstate during back-stepping, otherwise
      // Chromium drops subsequent back steps / marks entries non-navigable.
      return;
    }

    if (outcome === 'at_root_warned') {
      // Keep user inside /app/ on first accidental swipe back from home screen
      pushWebHistory({ soilAtlasGuard: true });
      return;
    }

    // Second back within 2 seconds: allow navigating back out of /app/
    if (window.history.length > 1) {
      window.removeEventListener('popstate', onPopState);
      window.history.back();
    }
  };

  window.addEventListener('popstate', onPopState);
  return () => {
    window.removeEventListener('popstate', onPopState);
  };
}
