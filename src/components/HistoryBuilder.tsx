import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { useNearViewport } from '../hooks/useNearViewport';
import {
  cloneItems,
  createStarterHistoryItems,
  DEFAULT_FALLBACK_LAYERS,
  exportHistoryHtml,
  exportHistoryPng,
  exportHistorySvg,
  generateRandomLayerStack,
  getHistoryGroupLabel,
  getHistoryLayerLabel,
  getHistorySwatchLabel,
  HISTORY_GROUPS,
  HISTORY_LAYER_MAP,
  HISTORY_LAYERS,
  HISTORY_SWATCHES,
  isSupportedHistoryChar,
  resolveLayerColor,
  syncTextToItems,
  type HistoryCharItem,
  type HistoryExportFormat,
  type HistoryGroupId,
  type HistoryLayerDef,
  type HistoryLayerInstance,
} from '../utils/historyLayers';
import './HistoryBuilder.css';

const SIZE_MIN = 48;
const SIZE_MAX = 168;
const DEFAULT_SIZE = 112;
const TRACKING_MIN = -0.06;
const TRACKING_MAX = 0.2;
const DEFAULT_TRACKING = 0.02;
const MAX_HISTORY = 40;

const EXPORT_FORMATS: Array<{ id: HistoryExportFormat; label: string }> = [
  { id: 'svg', label: 'SVG' },
  { id: 'png', label: 'PNG' },
  { id: 'html', label: 'HTML' },
];

export function HistoryBuilder() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<HistoryCharItem[]>(() => createStarterHistoryItems());
  const [history, setHistory] = useState<HistoryCharItem[][]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<HistoryGroupId>('skeletons');
  const [layerOrder, setLayerOrder] = useState<string[]>(() => HISTORY_LAYERS.map((l) => l.id));

  const [isDark, setIsDark] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [includeBg, setIncludeBg] = useState(false);
  const [exportFormat, setExportFormat] = useState<HistoryExportFormat>('svg');
  const [isExporting, setIsExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<'saved' | 'error' | null>(null);
  const [unsupportedHint, setUnsupportedHint] = useState(false);

  const [previewSize, setPreviewSize] = useState(DEFAULT_SIZE);
  const [previewTracking, setPreviewTracking] = useState(DEFAULT_TRACKING);

  const [trayDrag, setTrayDrag] = useState<{
    layer: HistoryLayerDef;
    clientX: number;
    clientY: number;
    active: boolean;
    hoverUid: string | null;
    hoverBg: boolean;
  } | null>(null);

  const [layerDrag, setLayerDrag] = useState<{
    layerId: string;
    label: string;
    color: string;
    mixedColor: boolean;
    left: number;
    top: number;
  } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fontEnabled = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
    unlockOnHeroAll: true,
  });
  const layerRowRef = useRef<HTMLDivElement | null>(null);
  const prevPillRectsRef = useRef<Map<string, { left: number; top: number }> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const trayDragRef = useRef<{
    layer: HistoryLayerDef;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const layerDragRef = useRef<{
    layerId: string;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    pushedHistory: boolean;
  } | null>(null);
  const inspectorOrderRef = useRef<string[]>([]);
  const selectionRef = useRef<string[]>([]);
  const itemsRef = useRef<HistoryCharItem[]>(items);
  const historyRef = useRef<HistoryCharItem[][]>(history);
  const colorSessionPushedRef = useRef(false);

  const sizeId = useId();
  const trackingId = useId();
  const customColorId = useId();

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    selectionRef.current = selectedUids;
  }, [selectedUids]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const textValue = useMemo(() => items.map((i) => i.char).join(''), [items]);
  const nonSpaceItems = useMemo(() => items.filter((i) => i.char !== ' '), [items]);

  const targetUids = useMemo(() => {
    if (selectedUids.length === 0) {
      return nonSpaceItems.map((i) => i.uid);
    }
    const validSet = new Set(nonSpaceItems.map((i) => i.uid));
    const filtered = selectedUids.filter((id) => validSet.has(id));
    return filtered.length > 0 ? filtered : nonSpaceItems.map((i) => i.uid);
  }, [selectedUids, nonSpaceItems]);

  const targetSet = useMemo(() => new Set(targetUids), [targetUids]);
  const targetItems = useMemo(
    () => nonSpaceItems.filter((i) => targetSet.has(i.uid)),
    [nonSpaceItems, targetSet],
  );
  const isAllSelected = selectedUids.length === 0 || targetItems.length === nonSpaceItems.length;

  const sampleChar = useMemo(() => {
    if (selectedUids.length > 0 && targetItems.length > 0) {
      return targetItems[0].char;
    }
    return nonSpaceItems[0]?.char ?? 'A';
  }, [selectedUids.length, targetItems, nonSpaceItems]);

  const visibleLayers = useMemo(
    () => HISTORY_LAYERS.filter((l) => l.group === activeGroup),
    [activeGroup],
  );

  // Ordered union of layers present across the active selection (for the inspector)
  const inspectorLayers = useMemo(() => {
    if (targetItems.length === 0) return [];
    const primary = targetItems[0];
    if (targetItems.length === 1) {
      return primary.layers.map((inst) => ({
        layerId: inst.layerId,
        color: inst.color,
        mixedColor: false,
        count: 1,
      }));
    }

    const orderRank = new Map<string, number>();
    layerOrder.forEach((id, idx) => orderRank.set(id, idx));

    const order: string[] = [];
    const info = new Map<string, { color: string; mixedColor: boolean; count: number }>();

    for (const item of targetItems) {
      for (const inst of item.layers) {
        const existing = info.get(inst.layerId);
        if (!existing) {
          order.push(inst.layerId);
          info.set(inst.layerId, { color: inst.color, mixedColor: false, count: 1 });
        } else {
          existing.count += 1;
          if (existing.color !== inst.color) {
            existing.mixedColor = true;
          }
        }
      }
    }

    order.sort(
      (a, b) =>
        (orderRank.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (orderRank.get(b) ?? Number.MAX_SAFE_INTEGER),
    );

    return order.map((layerId) => ({
      layerId,
      ...info.get(layerId)!,
    }));
  }, [targetItems, layerOrder]);

  const inspectorOrderKey = useMemo(
    () => inspectorLayers.map((l) => l.layerId).join(','),
    [inspectorLayers],
  );

  // Smooth FLIP slide animation for non-dragged pills whenever layer order changes
  useLayoutEffect(() => {
    const prevRects = prevPillRectsRef.current;
    prevPillRectsRef.current = null;
    if (!prevRects || !layerRowRef.current) return;

    const draggedId = layerDragRef.current?.layerId ?? null;
    const nodes = Array.from(
      layerRowRef.current.querySelectorAll<HTMLElement>('[data-hb-layer-id]'),
    );
    const cleanupTimers: number[] = [];

    for (const node of nodes) {
      const id = node.dataset.hbLayerId;
      if (!id || id === draggedId) continue;
      const prev = prevRects.get(id);
      if (!prev) continue;
      const curr = node.getBoundingClientRect();
      const dx = prev.left - curr.left;
      const dy = prev.top - curr.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) continue;

      node.style.transition = 'none';
      node.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      // Force reflow so the inverted transform commits before transitioning back to 0
      void node.offsetWidth;
      node.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      node.style.transform = 'translate3d(0, 0, 0)';

      cleanupTimers.push(
        window.setTimeout(() => {
          node.style.transition = '';
          node.style.transform = '';
        }, 200),
      );
    }

    return () => {
      cleanupTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [inspectorOrderKey]);

  // Keep activeLayerId valid whenever selection or layers change
  useEffect(() => {
    inspectorOrderRef.current = inspectorLayers.map((l) => l.layerId);
    if (activeLayerId && !inspectorLayers.some((l) => l.layerId === activeLayerId)) {
      setActiveLayerId(null);
    }
  }, [activeLayerId, inspectorLayers]);

  const activeColorValue = useMemo(() => {
    if (activeLayerId) {
      const found = inspectorLayers.find((l) => l.layerId === activeLayerId);
      if (found && !found.mixedColor) return found.color;
      return null;
    }
    const allColors = new Set<string>();
    for (const item of targetItems) {
      for (const inst of item.layers) {
        allColors.add(inst.color);
      }
    }
    if (allColors.size === 1) return Array.from(allColors)[0];
    return null;
  }, [activeLayerId, inspectorLayers, targetItems]);

  const customPickerHex = useMemo(() => {
    if (!activeColorValue || activeColorValue === 'auto') {
      return isDark ? '#ffffff' : '#111111';
    }
    return /^#[0-9a-fA-F]{6}$/.test(activeColorValue) ? activeColorValue : '#d9483b';
  }, [activeColorValue, isDark]);

  const commitItems = useCallback((updater: (prev: HistoryCharItem[]) => HistoryCharItem[]) => {
    colorSessionPushedRef.current = false;
    const prev = itemsRef.current;
    const next = updater(prev);
    const nextHist = [...historyRef.current, cloneItems(prev)];
    const trimmed =
      nextHist.length > MAX_HISTORY ? nextHist.slice(nextHist.length - MAX_HISTORY) : nextHist;
    itemsRef.current = next;
    historyRef.current = trimmed;
    setItems(next);
    setHistory(trimmed);
  }, []);

  const flashNotice = useCallback((msg: 'saved' | 'error') => {
    setExportNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
      noticeTimerRef.current = null;
    }, 1800);
  }, []);

  const flashUnsupportedHint = useCallback(() => {
    setUnsupportedHint(true);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setUnsupportedHint(false);
      hintTimerRef.current = null;
    }, 2400);
  }, []);

  const handleTextChange = (raw: string) => {
    let filtered = '';
    let hadUnsupported = false;
    for (const ch of raw) {
      if (isSupportedHistoryChar(ch)) {
        filtered += ch;
      } else {
        hadUnsupported = true;
      }
    }
    if (hadUnsupported) flashUnsupportedHint();

    commitItems((prev) => syncTextToItems(prev, filtered, DEFAULT_FALLBACK_LAYERS));
  };

  const handleUndo = useCallback(() => {
    colorSessionPushedRef.current = false;
    const hist = historyRef.current;
    if (hist.length === 0) return;
    const previous = hist[hist.length - 1];
    const nextHist = hist.slice(0, -1);
    itemsRef.current = previous;
    historyRef.current = nextHist;
    setItems(previous);
    setHistory(nextHist);
  }, []);

  // Keyboard Cmd/Ctrl+Z undo when focus is inside the builder (outside text input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const el = e.target as HTMLElement | null;
        if (el?.tagName === 'TEXTAREA') return;
        if (el?.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') return;
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  const handleSelectChar = (uid: string, additive: boolean) => {
    if (!additive) {
      setSelectedUids((prev) => (prev.length === 1 && prev[0] === uid ? [] : [uid]));
      return;
    }
    setSelectedUids((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      return [...prev, uid];
    });
  };

  const toggleLayerOnTargets = useCallback(
    (layerId: string, explicitUids?: string[], forceAdd = false) => {
      commitItems((prev) => {
        const allIds = prev.filter((i) => i.char !== ' ').map((i) => i.uid);
        const ids =
          explicitUids && explicitUids.length > 0
            ? explicitUids
            : selectionRef.current.length > 0
              ? selectionRef.current.filter((id) => allIds.includes(id))
              : allIds;
        const idSet = new Set(ids.length > 0 ? ids : allIds);
        const targets = prev.filter((i) => idSet.has(i.uid));
        if (targets.length === 0) return prev;

        const onAll = targets.every((i) => i.layers.some((l) => l.layerId === layerId));
        const shouldAdd = forceAdd || !onAll;

        return prev.map((item) => {
          if (!idSet.has(item.uid)) return item;
          const exists = item.layers.some((l) => l.layerId === layerId);
          if (shouldAdd) {
            if (exists) return item;
            const nextLayer: HistoryLayerInstance = { layerId, color: 'auto' };
            // Index 0 (leftmost pill) is topmost: normal layers prepend on top, shadow appends behind
            const nextLayers =
              layerId === '13' ? [...item.layers, nextLayer] : [nextLayer, ...item.layers];
            return { ...item, layers: nextLayers };
          }
          return {
            ...item,
            layers: item.layers.filter((l) => l.layerId !== layerId),
          };
        });
      });
    },
    [commitItems],
  );

  const handleRemoveLayer = (layerId: string) => {
    commitItems((prev) =>
      prev.map((item) => {
        if (!targetSet.has(item.uid)) return item;
        return {
          ...item,
          layers: item.layers.filter((l) => l.layerId !== layerId),
        };
      }),
    );
    if (activeLayerId === layerId) setActiveLayerId(null);
  };

  const snapshotPillRects = useCallback(() => {
    const rowEl = layerRowRef.current;
    if (!rowEl) return;
    const map = new Map<string, { left: number; top: number }>();
    const nodes = rowEl.querySelectorAll<HTMLElement>('[data-hb-layer-id]');
    for (const node of nodes) {
      const id = node.dataset.hbLayerId;
      if (!id) continue;
      const r = node.getBoundingClientRect();
      map.set(id, { left: r.left, top: r.top });
    }
    prevPillRectsRef.current = map;
  }, []);

  const reorderLayersByOrder = useCallback(
    (nextOrder: string[], pushHistory: boolean) => {
      const orderMap = new Map<string, number>();
      nextOrder.forEach((id, idx) => orderMap.set(id, idx));

      // Persist relative order of visible layers for multi-letter ("All") selections
      setLayerOrder((prev) => {
        const nextSet = new Set(nextOrder);
        let cursor = 0;
        const merged = prev.map((id) => {
          if (nextSet.has(id)) {
            const replacement = nextOrder[cursor];
            cursor += 1;
            return replacement;
          }
          return id;
        });
        while (cursor < nextOrder.length) {
          merged.push(nextOrder[cursor]);
          cursor += 1;
        }
        return merged;
      });

      const updater = (prev: HistoryCharItem[]) =>
        prev.map((item) => {
          if (!targetSet.has(item.uid) || item.layers.length < 2) return item;
          const indexed = item.layers.map((layer, origIdx) => ({
            layer,
            origIdx,
            rank: orderMap.get(layer.layerId) ?? Number.MAX_SAFE_INTEGER,
          }));
          indexed.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.origIdx - b.origIdx));
          return { ...item, layers: indexed.map((entry) => entry.layer) };
        });

      inspectorOrderRef.current = nextOrder;
      if (pushHistory) {
        commitItems(updater);
      } else {
        const next = updater(itemsRef.current);
        itemsRef.current = next;
        setItems(next);
      }
    },
    [commitItems, targetSet],
  );

  const handleMoveLayer = (layerId: string, delta: -1 | 1) => {
    const currentOrder = inspectorOrderRef.current;
    const fromIdx = currentOrder.indexOf(layerId);
    if (fromIdx === -1) return;
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= currentOrder.length) return;
    snapshotPillRects();
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    reorderLayersByOrder(nextOrder, true);
  };

  const onLayerPillPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    entry: { layerId: string; color: string; mixedColor: boolean },
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.hb__layer-pill-remove')) return;

    const def = HISTORY_LAYER_MAP.get(entry.layerId);
    if (!def) return;

    e.preventDefault();
    const pillRect = e.currentTarget.getBoundingClientRect();

    layerDragRef.current = {
      layerId: entry.layerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - pillRect.left,
      offsetY: e.clientY - pillRect.top,
      moved: false,
      pushedHistory: false,
    };

    const onMove = (ev: PointerEvent) => {
      const drag = layerDragRef.current;
      if (!drag) return;
      const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
      if (!drag.moved && dist > 4) {
        drag.moved = true;
      }
      if (!drag.moved) return;

      setLayerDrag({
        layerId: entry.layerId,
        label: `${entry.layerId} ${getHistoryLayerLabel(def, lang)}`,
        color: entry.color,
        mixedColor: entry.mixedColor,
        left: ev.clientX - drag.offsetX,
        top: ev.clientY - drag.offsetY,
      });

      const rowEl = layerRowRef.current;
      if (!rowEl) return;
      const otherPills = Array.from(
        rowEl.querySelectorAll<HTMLElement>('[data-hb-layer-id]'),
      )
        .filter((node) => node.dataset.hbLayerId !== drag.layerId)
        .map((node) => {
          const r = node.getBoundingClientRect();
          return {
            cx: r.left + r.width * 0.5,
            cy: r.top + r.height * 0.5,
          };
        });

      if (otherPills.length === 0) return;

      // Group non-dragged pills into visual rows (vertical centers within 16px)
      const rows: Array<{ cy: number; items: Array<{ cx: number; cy: number }> }> = [];
      for (const pill of otherPills) {
        const match = rows.find((row) => Math.abs(row.cy - pill.cy) <= 16);
        if (match) {
          match.items.push(pill);
          match.cy = match.items.reduce((sum, p) => sum + p.cy, 0) / match.items.length;
        } else {
          rows.push({ cy: pill.cy, items: [pill] });
        }
      }
      rows.sort((a, b) => a.cy - b.cy);
      for (const row of rows) {
        row.items.sort((a, b) => a.cx - b.cx);
      }

      // Find the visual row closest vertically to the pointer
      let closestRowIdx = 0;
      let minDy = Infinity;
      rows.forEach((row, idx) => {
        const dy = Math.abs(ev.clientY - row.cy);
        if (dy < minDy) {
          minDy = dy;
          closestRowIdx = idx;
        }
      });

      // Compute absolute insertion index across all rows and multiple positions
      let insertIdx = 0;
      for (let rIdx = 0; rIdx < closestRowIdx; rIdx += 1) {
        insertIdx += rows[rIdx].items.length;
      }
      for (const pill of rows[closestRowIdx].items) {
        if (pill.cx < ev.clientX) {
          insertIdx += 1;
        }
      }

      const currentOrder = inspectorOrderRef.current;
      const fromIdx = currentOrder.indexOf(drag.layerId);
      if (fromIdx === -1) return;
      const clampedIdx = Math.max(0, Math.min(currentOrder.length - 1, insertIdx));
      if (clampedIdx === fromIdx) return;

      snapshotPillRects();
      const nextOrder = [...currentOrder];
      const [moved] = nextOrder.splice(fromIdx, 1);
      nextOrder.splice(clampedIdx, 0, moved);
      reorderLayersByOrder(nextOrder, !drag.pushedHistory);
      drag.pushedHistory = true;
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const wasMoved = layerDragRef.current?.moved ?? false;
      layerDragRef.current = null;
      setLayerDrag(null);
      if (!wasMoved) {
        setActiveLayerId((prev) => (prev === entry.layerId ? null : entry.layerId));
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const applyColorUpdater = useCallback(
    (color: string) => (prev: HistoryCharItem[]) =>
      prev.map((item) => {
        if (!targetSet.has(item.uid)) return item;
        return {
          ...item,
          layers: item.layers.map((layer) => {
            if (activeLayerId && layer.layerId !== activeLayerId) return layer;
            return { ...layer, color };
          }),
        };
      }),
    [targetSet, activeLayerId],
  );

  const handleApplyColor = (color: string) => {
    commitItems(applyColorUpdater(color));
  };

  const handleCustomColorChange = (hex: string) => {
    const updater = applyColorUpdater(hex);
    if (!colorSessionPushedRef.current) {
      commitItems(updater);
      colorSessionPushedRef.current = true;
      return;
    }
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
  };

  const handleMixSelection = () => {
    const stack = generateRandomLayerStack(true);
    commitItems((prev) =>
      prev.map((item) => {
        if (!targetSet.has(item.uid)) return item;
        return {
          ...item,
          layers: stack.map((l) => ({ ...l })),
        };
      }),
    );
    setActiveLayerId(null);
  };

  const handleRandomizePerLetter = () => {
    commitItems((prev) =>
      prev.map((item) => {
        if (item.char === ' ') return item;
        return {
          ...item,
          layers: generateRandomLayerStack(true),
        };
      }),
    );
    setActiveLayerId(null);
  };

  const handleResetSelection = () => {
    commitItems((prev) =>
      prev.map((item) => {
        if (!targetSet.has(item.uid)) return item;
        return {
          ...item,
          layers: [{ layerId: '04', color: 'auto' }],
        };
      }),
    );
    setActiveLayerId(null);
  };

  const handleRestoreDefaults = () => {
    commitItems(() => createStarterHistoryItems());
    setSelectedUids([]);
    setActiveLayerId(null);
    setPreviewSize(DEFAULT_SIZE);
    setPreviewTracking(DEFAULT_TRACKING);
  };

  const handleResetSliders = () => {
    setPreviewSize(DEFAULT_SIZE);
    setPreviewTracking(DEFAULT_TRACKING);
  };

  // Drag-from-tray handlers (supports dropping onto a specific letter or background)
  const hitTestDropTarget = useCallback((clientX: number, clientY: number) => {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return { hoverUid: null, hoverBg: false };
    const charNode = el.closest('[data-hb-uid]') as HTMLElement | null;
    if (charNode && charNode.dataset.hbUid) {
      return { hoverUid: charNode.dataset.hbUid, hoverBg: false };
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return { hoverUid: null, hoverBg: true };
      }
    }
    return { hoverUid: null, hoverBg: false };
  }, []);

  const onTilePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, layer: HistoryLayerDef) => {
    if (e.button !== 0) return;
    e.preventDefault();
    trayDragRef.current = {
      layer,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };

    const onMove = (ev: PointerEvent) => {
      const drag = trayDragRef.current;
      if (!drag) return;
      const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
      if (!drag.moved && dist > 6) {
        drag.moved = true;
      }
      if (drag.moved) {
        const hit = hitTestDropTarget(ev.clientX, ev.clientY);
        setTrayDrag({
          layer: drag.layer,
          clientX: ev.clientX,
          clientY: ev.clientY,
          active: true,
          hoverUid: hit.hoverUid,
          hoverBg: hit.hoverBg,
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const drag = trayDragRef.current;
      trayDragRef.current = null;
      setTrayDrag(null);
      if (!drag) return;

      if (!drag.moved) {
        toggleLayerOnTargets(drag.layer.id);
        return;
      }

      const hit = hitTestDropTarget(ev.clientX, ev.clientY);
      if (hit.hoverUid) {
        setSelectedUids([hit.hoverUid]);
        toggleLayerOnTargets(drag.layer.id, [hit.hoverUid], true);
      } else if (hit.hoverBg) {
        toggleLayerOnTargets(drag.layer.id, undefined, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleExport = async () => {
    if (isExporting || nonSpaceItems.length === 0) return;
    setIsExporting(true);
    try {
      const opts = {
        fontSize: previewSize,
        trackingEm: previewTracking,
        isDark,
        includeBackground: includeBg,
      };
      if (exportFormat === 'svg') {
        await exportHistorySvg(items, opts);
      } else if (exportFormat === 'png') {
        await exportHistoryPng(items, opts);
      } else {
        await exportHistoryHtml(items, opts);
      }
      flashNotice('saved');
    } catch (err) {
      console.error('History export error:', err);
      flashNotice('error');
    } finally {
      setIsExporting(false);
    }
  };

  // Dynamic font metrics for Cap / Baseline guides anchored inside the word row
  const statusLabel = useMemo(() => {
    if (nonSpaceItems.length === 0) return t('Введите слово', 'Type a word');
    if (isAllSelected)
      return t(`Все буквы (${nonSpaceItems.length})`, `All letters (${nonSpaceItems.length})`);
    if (targetItems.length === 1) {
      const ch = targetItems[0];
      const n = ch.layers.length;
      if (lang === 'ru') {
        const word = n === 1 ? 'слой' : n >= 2 && n <= 4 ? 'слоя' : 'слоёв';
        return `Буква «${ch.char}» · ${n} ${word}`;
      }
      const word = n === 1 ? 'layer' : 'layers';
      return `Letter “${ch.char}” · ${n} ${word}`;
    }
    return t(`Выбрано букв: ${targetItems.length}`, `Selected letters: ${targetItems.length}`);
  }, [nonSpaceItems.length, isAllSelected, targetItems, lang, t]);

  const noticeText =
    exportNotice === 'saved'
      ? t('Сохранено', 'Saved')
      : exportNotice === 'error'
        ? t('Ошибка', 'Error')
        : null;

  const focusedIdx = activeLayerId
    ? inspectorLayers.findIndex((l) => l.layerId === activeLayerId)
    : -1;
  const canMoveBack = focusedIdx > 0;
  const canMoveForward = focusedIdx !== -1 && focusedIdx < inspectorLayers.length - 1;

  const sizePct = `${(((previewSize - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((previewTracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(previewTracking * 100);

  return (
    <div
      ref={rootRef}
      className={`hb${isDark ? ' is-dark' : ''}${fontEnabled ? ' is-fonts-ready' : ''}`}
      aria-label={t(
        'Конструктор многослойных надписей History',
        'History multi-layer lettering builder',
      )}
    >
      {/* Top Bar — identical visual grammar to TypeTester & SuperVelozBuilder */}
      <div className="hb__top">
        <div className="hb__identity">
          <span className="hb__name">History</span>
          <span className="hb__subtitle">{t('Питер Билак', 'Peter Biľak')}</span>
        </div>

        <div className="hb__actions">
          <button
            type="button"
            className="hb__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема конструктора', 'Switch builder to light theme')
                : t('Тёмная тема конструктора', 'Switch builder to dark theme')
            }
            title={isDark ? t('Светлая тема', 'Light theme') : t('Тёмная тема', 'Dark theme')}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1.75A6.25 6.25 0 0 1 8 14.25V1.75Z" fill="currentColor" />
            </svg>
          </button>

          <div
            className="hb__format-tabs"
            role="tablist"
            aria-label={t('Формат экспорта', 'Export format')}
          >
            {EXPORT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                role="tab"
                aria-selected={exportFormat === fmt.id}
                className={`hb__format-tab${exportFormat === fmt.id ? ' is-active' : ''}`}
                onClick={() => setExportFormat(fmt.id)}
              >
                {fmt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="hb__download-btn"
            onClick={handleExport}
            disabled={isExporting || nonSpaceItems.length === 0}
          >
            <span>{noticeText ?? t(`Скачать .${exportFormat}`, `Download .${exportFormat}`)}</span>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M7 2v7.25M7 9.25 4 6.25M7 9.25l3-3M2.5 11.75h9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Word & Per-Letter Selector Strip */}
      <div className="hb__charbar">
        <div className="hb__input-wrap">
          <input
            type="text"
            value={textValue}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={t('Введите слово…', 'Type a word…')}
            spellCheck={false}
            aria-label={t('Текст надписи History', 'History lettering text')}
            className="hb__text-input"
          />
          {unsupportedHint && (
            <span className="hb__hint-pill" role="status">
              {t('Латиница A–Z и 0–9', 'Latin A–Z and 0–9')}
            </span>
          )}
        </div>

        <div className="hb__chars" role="group" aria-label={t('Выбор букв', 'Letter selection')}>
          <button
            type="button"
            className={`hb__pill-tab${isAllSelected ? ' is-active' : ''}`}
            onClick={() => setSelectedUids([])}
            aria-pressed={isAllSelected}
          >
            {t('Все', 'All')}
          </button>

          {nonSpaceItems.map((item) => {
            const selected = !isAllSelected && targetSet.has(item.uid);
            return (
              <button
                key={item.uid}
                type="button"
                className={`hb__char-btn${selected ? ' is-active' : ''}`}
                aria-pressed={selected}
                title={t(
                  `Выбрать «${item.char}» (Shift+клик — несколько)`,
                  `Select “${item.char}” (Shift+click for multiple)`,
                )}
                onClick={(e) => handleSelectChar(item.uid, e.shiftKey)}
              >
                <span>{item.char}</span>
                <span className="hb__char-dots" aria-hidden="true">
                  {item.layers.slice(0, 4).map((layer, idx) => (
                    <span
                      key={`${layer.layerId}-${idx}`}
                      className="hb__char-dot"
                      style={{ backgroundColor: resolveLayerColor(layer.color, isDark) }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="hb__workspace">
        <div className="hb__editor-col">
          {/* Interactive Artboard */}
          <div
            ref={canvasRef}
            className={`hb__canvas-shell${trayDrag?.active && trayDrag.hoverBg ? ' is-drop-bg' : ''}${!includeBg && exportFormat !== 'html' ? ' is-transparent-preview' : ''}`}
            onClick={() => setSelectedUids([])}
          >
            <p className="hb__status">{statusLabel}</p>

            {showGuides && nonSpaceItems.length > 0 && (
              <div className="hb__stage-guides" aria-hidden="true">
                <div
                  className="hb__guide-line"
                  style={{ top: `calc(50% - ${(previewSize * 0.42).toFixed(1)}px)` }}
                >
                  <span className="hb__guide-label">Cap</span>
                </div>
                <div
                  className="hb__guide-line hb__guide-line--baseline"
                  style={{ top: `calc(50% + ${(previewSize * 0.36).toFixed(1)}px)` }}
                >
                  <span className="hb__guide-label">Baseline</span>
                </div>
              </div>
            )}

            <div
              className="hb__word"
              style={{
                fontSize: `clamp(36px, ${((previewSize / 1200) * 100).toFixed(2)}vw, ${previewSize}px)`,
                gap: `0 ${previewTracking.toFixed(3)}em`,
              }}
            >
              {items.length === 0 ? (
                <span className="hb__word-empty">
                  {t('Напишите слово в поле выше', 'Type a word in the field above')}
                </span>
              ) : (
                items.map((item) => {
                  if (item.char === ' ') {
                    return <span key={item.uid} className="hb__char-space" aria-hidden="true" />;
                  }
                  const selected = !isAllSelected && targetSet.has(item.uid);
                  const isDropTarget = trayDrag?.active && trayDrag.hoverUid === item.uid;
                  return (
                    <span
                      key={item.uid}
                      data-hb-uid={item.uid}
                      role="button"
                      tabIndex={0}
                      className={`hb__char-unit${selected ? ' is-selected' : ''}${isDropTarget ? ' is-drop-target' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectChar(item.uid, e.shiftKey);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectChar(item.uid, e.shiftKey);
                        }
                      }}
                      title={t(
                        `Буква «${item.char}» · слоёв: ${item.layers.length}`,
                        `Letter “${item.char}” · layers: ${item.layers.length}`,
                      )}
                    >
                      {item.layers.length === 0 ? (
                        <span
                          className="hb__char-layer"
                          style={{
                            fontFamily: fontEnabled ? "'Title-History01', sans-serif" : 'var(--font-body)',
                            color: 'var(--tt-muted)',
                            opacity: 0.25,
                          }}
                        >
                          {item.char}
                        </span>
                      ) : (
                        item.layers.map((layer, idx) => {
                          const def = HISTORY_LAYER_MAP.get(layer.layerId);
                          if (!def) return null;
                          return (
                            <span
                              key={`${layer.layerId}-${idx}`}
                              className="hb__char-layer"
                              style={{
                                fontFamily: fontEnabled ? `'${def.cssFamily}', sans-serif` : 'var(--font-body)',
                                color: resolveLayerColor(layer.color, isDark),
                                zIndex: item.layers.length - idx,
                              }}
                            >
                              {item.char}
                            </span>
                          );
                        })
                      )}
                    </span>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Layers & Color Inspector */}
          <div className="hb__inspector">
            <div className="hb__inspector-row" ref={layerRowRef}>
              <span className="hb__inspector-label">{t('Слои', 'Layers')}</span>

              <button
                type="button"
                className={`hb__pill-tab${activeLayerId === null ? ' is-active' : ''}`}
                onClick={() => setActiveLayerId(null)}
                aria-pressed={activeLayerId === null}
              >
                {t('Все слои', 'All layers')}
              </button>

              {inspectorLayers.map((entry) => {
                const def = HISTORY_LAYER_MAP.get(entry.layerId);
                if (!def) return null;
                const layerLabel = getHistoryLayerLabel(def, lang);
                const focused = activeLayerId === entry.layerId;
                const isDragging = layerDrag?.layerId === entry.layerId;
                return (
                  <div
                    key={entry.layerId}
                    data-hb-layer-id={entry.layerId}
                    role="button"
                    tabIndex={0}
                    className={`hb__layer-pill${focused ? ' is-active' : ''}${isDragging ? ' is-dragging' : ''}`}
                    onPointerDown={(e) => onLayerPillPointerDown(e, entry)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveLayerId(focused ? null : entry.layerId);
                      }
                    }}
                    title={t(
                      'Перетащите, чтобы изменить порядок слоёв, или нажмите для выбора цвета',
                      'Drag to reorder layers, or click to pick a color',
                    )}
                  >
                    <span
                      className="hb__layer-pill-dot"
                      style={{
                        backgroundColor: entry.mixedColor
                          ? undefined
                          : resolveLayerColor(entry.color, isDark),
                        backgroundImage: entry.mixedColor
                          ? 'linear-gradient(135deg, #d9483b 0%, #2b59c3 100%)'
                          : undefined,
                      }}
                      aria-hidden="true"
                    />
                    <span>
                      {entry.layerId} {layerLabel}
                    </span>
                    <button
                      type="button"
                      className="hb__layer-pill-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveLayer(entry.layerId);
                      }}
                      aria-label={t(`Удалить слой ${layerLabel}`, `Remove layer ${layerLabel}`)}
                      title={t('Убрать слой', 'Remove layer')}
                    >
                      <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                        <path
                          d="M2 2l6 6M8 2L2 8"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </div>
                );
              })}

              {activeLayerId && (
                <div className="hb__z-controls">
                  <button
                    type="button"
                    className="hb__tool-btn hb__tool-btn--icon"
                    disabled={!canMoveBack}
                    onClick={() => handleMoveLayer(activeLayerId, -1)}
                    aria-label={t('Сместить слой выше', 'Move layer up')}
                    title={t('Выше в стопке', 'Move up in stack')}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="hb__tool-btn hb__tool-btn--icon"
                    disabled={!canMoveForward}
                    onClick={() => handleMoveLayer(activeLayerId, 1)}
                    aria-label={t('Сместить слой ниже', 'Move layer down')}
                    title={t('Ниже в стопке', 'Move down in stack')}
                  >
                    →
                  </button>
                </div>
              )}
            </div>

            <div className="hb__inspector-row">
              <span className="hb__inspector-label">{t('Цвет', 'Color')}</span>
              <div className="hb__swatches" role="group" aria-label={t('Палитра цвета', 'Color palette')}>
                {HISTORY_SWATCHES.map((sw) => {
                  const swatchLabel = getHistorySwatchLabel(sw, lang);
                  const isActive = activeColorValue === sw.value;
                  return (
                    <button
                      key={sw.value}
                      type="button"
                      aria-label={t(`Цвет: ${swatchLabel}`, `Color: ${swatchLabel}`)}
                      aria-pressed={isActive}
                      title={swatchLabel}
                      className={`hb__swatch${sw.value === 'auto' ? ' hb__swatch--auto' : ''}${isActive ? ' is-active' : ''}`}
                      style={sw.hex ? ({ '--swatch-color': sw.hex } as CSSProperties) : undefined}
                      onClick={() => handleApplyColor(sw.value)}
                    />
                  );
                })}

                <label
                  htmlFor={customColorId}
                  className="hb__swatch hb__swatch--custom"
                  title={t('Свой цвет', 'Custom color')}
                >
                  <input
                    id={customColorId}
                    type="color"
                    value={customPickerHex}
                    onFocus={() => {
                      colorSessionPushedRef.current = false;
                    }}
                    onClick={() => {
                      colorSessionPushedRef.current = false;
                    }}
                    onBlur={() => {
                      colorSessionPushedRef.current = false;
                    }}
                    onChange={(e) => handleCustomColorChange(e.target.value)}
                    aria-label={t('Выбрать произвольный цвет', 'Choose custom color')}
                    className="hb__color-input"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Single-row Utility Toolbar */}
          <div className="hb__toolbar">
            <div className="hb__toolbar-group">
              <button
                type="button"
                aria-pressed={showGuides}
                className={`hb__tool-btn${showGuides ? ' is-active' : ''}`}
                onClick={() => setShowGuides((v) => !v)}
              >
                {t('Направляющие', 'Guides')}
              </button>
              <button
                type="button"
                aria-pressed={includeBg}
                className={`hb__tool-btn${includeBg ? ' is-active' : ''}`}
                onClick={() => setIncludeBg((v) => !v)}
                title={t(
                  'Включать фон в экспортируемые SVG, PNG и HTML',
                  'Include background in exported SVG, PNG, and HTML',
                )}
              >
                {t('Фон', 'Background')}
              </button>
            </div>

            <div className="hb__toolbar-sep" aria-hidden="true" />

            <div className="hb__toolbar-group">
              <button
                type="button"
                className="hb__tool-btn"
                disabled={targetItems.length === 0}
                onClick={handleMixSelection}
              >
                {t('Микс', 'Mix')}
              </button>
              <button
                type="button"
                className="hb__tool-btn"
                disabled={nonSpaceItems.length === 0}
                onClick={handleRandomizePerLetter}
              >
                {t('Разные буквы', 'Mix each')}
              </button>
            </div>

            <div className="hb__toolbar-group hb__toolbar-group--right">
              <button
                type="button"
                className="hb__tool-btn"
                disabled={history.length === 0}
                onClick={handleUndo}
                title={t('Отменить (⌘Z)', 'Undo (⌘Z)')}
              >
                {t('Отменить', 'Undo')}
              </button>
              <button
                type="button"
                className="hb__tool-btn"
                disabled={targetItems.length === 0}
                onClick={handleResetSelection}
              >
                {t('Сбросить', 'Reset')}
              </button>
              <button
                type="button"
                className="hb__tool-btn hb__tool-btn--danger"
                onClick={handleRestoreDefaults}
              >
                {t('По умолчанию', 'Restore default')}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Layer Groups & Specimen Tiles */}
        <div className="hb__tray-col">
          <div
            className="hb__family-tabs"
            role="tablist"
            aria-label={t('Группы слоёв History', 'History layer groups')}
          >
            {HISTORY_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={activeGroup === group.id}
                className={`hb__pill-tab${activeGroup === group.id ? ' is-active' : ''}`}
                onClick={() => setActiveGroup(group.id)}
              >
                {getHistoryGroupLabel(group, lang)}
              </button>
            ))}
          </div>

          <div
            className="hb__tray-grid"
            role="list"
            aria-label={t('Начертания выбранной группы', 'Layer styles in selected group')}
          >
            {visibleLayers.map((layer) => {
              const count = targetItems.filter((item) =>
                item.layers.some((inst) => inst.layerId === layer.id),
              ).length;
              const isOnAll = targetItems.length > 0 && count === targetItems.length;
              const isOnSome = count > 0 && count < targetItems.length;

              return (
                <button
                  key={layer.id}
                  type="button"
                  role="listitem"
                  className={`hb__tile${isOnAll ? ' is-on-all' : ''}${isOnSome ? ' is-on-some' : ''}`}
                  onPointerDown={(e) => onTilePointerDown(e, layer)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleLayerOnTargets(layer.id);
                    }
                  }}
                  title={t(
                    'Кликните, чтобы переключить слой, или перетащите на конкретную букву',
                    'Click to toggle layer, or drag onto a specific letter',
                  )}
                >
                  <span className="hb__tile-meta">
                    <span className="hb__tile-id">{layer.id}</span>
                    <span className="hb__tile-dot" aria-hidden="true" />
                  </span>

                  <span className="hb__tile-glyph" aria-hidden="true">
                    {layer.needsGhost && <span className="hb__tile-ghost">{sampleChar}</span>}
                    <span
                      className="hb__tile-sample"
                      style={{
                        fontFamily: fontEnabled ? `'${layer.cssFamily}', sans-serif` : 'var(--font-body)',
                      }}
                    >
                      {sampleChar}
                    </span>
                  </span>

                  <span className="hb__tile-label">{getHistoryLayerLabel(layer, lang)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer — matches TypeTester & SuperVelozBuilder */}
      <div className="hb__footer">
        <p className="type-tester__copyright">History © 2008 Typotheque</p>

        <div className="hb__controls">
          <div className="hb__slider-group">
            <label htmlFor={sizeId} className="hb__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="hb__slider-val">{Math.round(previewSize)}px</span>
            </label>
            <input
              id={sizeId}
              type="range"
              min={SIZE_MIN}
              max={SIZE_MAX}
              step={1}
              value={previewSize}
              onChange={(e) => setPreviewSize(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': sizePct } as CSSProperties}
            />
          </div>

          <div className="hb__slider-group">
            <label htmlFor={trackingId} className="hb__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="hb__slider-val">
                {displayTracking > 0 ? `+${displayTracking}` : displayTracking}
              </span>
            </label>
            <input
              id={trackingId}
              type="range"
              min={TRACKING_MIN}
              max={TRACKING_MAX}
              step={0.002}
              value={previewTracking}
              onChange={(e) => setPreviewTracking(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': trackingPct } as CSSProperties}
            />
          </div>

          <button
            type="button"
            className="hb__reset-btn"
            onClick={handleResetSliders}
            aria-label={t('Сбросить размер и трекинг', 'Reset size and tracking')}
            title={t('Сбросить размер и трекинг', 'Reset size and tracking')}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M11.5 7A4.5 4.5 0 1 1 10 3.65M10 1.75v2.2H7.8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Floating Drag Ghost */}
      {trayDrag?.active && (
        <div
          className="hb__drag-ghost"
          style={{
            left: `${trayDrag.clientX}px`,
            top: `${trayDrag.clientY}px`,
          }}
          aria-hidden="true"
        >
          {trayDrag.layer.needsGhost && (
            <span className="hb__drag-ghost-ghost">{sampleChar}</span>
          )}
          <span
            className="hb__drag-ghost-main"
            style={{
              fontFamily: fontEnabled ? `'${trayDrag.layer.cssFamily}', sans-serif` : 'var(--font-body)',
            }}
          >
            {sampleChar}
          </span>
        </div>
      )}
      {/* Floating Layer Reorder Ghost */}
      {layerDrag && (
        <div
          className="hb__layer-drag-ghost"
          style={{
            left: `${layerDrag.left}px`,
            top: `${layerDrag.top}px`,
          }}
          aria-hidden="true"
        >
          <span
            className="hb__layer-pill-dot"
            style={{
              backgroundColor: layerDrag.mixedColor
                ? undefined
                : resolveLayerColor(layerDrag.color, isDark),
              backgroundImage: layerDrag.mixedColor
                ? 'linear-gradient(135deg, #d9483b 0%, #2b59c3 100%)'
                : undefined,
            }}
          />
          <span>{layerDrag.label}</span>
        </div>
      )}
    </div>
  );
}
