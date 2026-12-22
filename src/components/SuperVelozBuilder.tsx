import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
import {
  ASCENDER,
  buildSuperVelozOtf,
  createStarterGlyphs,
  CYRILLIC_CHARS,
  DEFAULT_ADVANCE,
  DIGIT_CHARS,
  getPieceBounds,
  getPieceSvgTransform,
  LATIN_CHARS,
  LSB_X,
  SV_FAMILIES,
  UPM,
  X_HEIGHT,
  Y_BASELINE,
  Y_CAP,
  Y_DESCENDER,
  type GlyphDesign,
  type PlacedModule,
  type SvFamilyId,
  type SvModuleDef,
} from '../utils/superVelozFont';
import { useLanguage } from '../i18n/LanguageContext';
import './SuperVelozBuilder.css';

type CharsetTab = 'latin' | 'cyrillic' | 'digits';

const GRID_STEP = 25;
const PREVIEW_SIZE_MIN = 36;
const PREVIEW_SIZE_MAX = 128;
const TRACKING_MIN = -0.08;
const TRACKING_MAX = 0.14;

// Exact screen-to-SVG mapping via getScreenCTM() so dragging matches the cursor 1:1
const VIEWBOX_X = -240;
const VIEWBOX_W = 1480;

let nextPieceSeq = 1000;

function snapVal(v: number, enabled: boolean, step = GRID_STEP): number {
  return enabled ? Math.round(v / step) * step : Math.round(v);
}

interface BoundsBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

function getCombinedBounds(
  pieces: PlacedModule[],
  moduleIndex: Map<string, SvModuleDef>,
): BoundsBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (const p of pieces) {
    const mod = moduleIndex.get(p.moduleId);
    if (!mod) continue;
    const b = getPieceBounds(p, mod);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
    found = true;
  }
  if (!found) return null;
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function boxesIntersect(a: BoundsBox, b: { minX: number; minY: number; maxX: number; maxY: number }): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function SuperVelozBuilder() {
  const { lang, t } = useLanguage();
  const [modules, setModules] = useState<SvModuleDef[]>([]);
  const [loadError, setLoadError] = useState(false);

  const [isDark, setIsDark] = useState(false);
  const [charsetTab, setCharsetTab] = useState<CharsetTab>('latin');
  const [activeChar, setActiveChar] = useState<string>('S');
  const [activeFamily, setActiveFamily] = useState<SvFamilyId>('superveloz-basic-one');

  const [glyphs, setGlyphs] = useState<Record<string, GlyphDesign>>(() => createStarterGlyphs());
  const [history, setHistory] = useState<Record<string, GlyphDesign>[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [xHeight, setXHeight] = useState<number>(X_HEIGHT);

  const [snapGrid, setSnapGrid] = useState(true);
  const [showGhost, setShowGhost] = useState(true);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [smartGuides, setSmartGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [marqueeRect, setMarqueeRect] = useState<{
    minX: number;
    minY: number;
    width: number;
    height: number;
  } | null>(null);

  // Live directly-editable specimen state (mirrors TypeTester caret UX)
  const [previewText, setPreviewText] = useState('SUPER VELOZ');
  const [previewSize, setPreviewSize] = useState(72);
  const [previewTracking, setPreviewTracking] = useState(0);
  const [caretPos, setCaretPos] = useState('SUPER VELOZ'.length);
  const [isTyping, setIsTyping] = useState(false);
  const [exportNotice, setExportNotice] = useState<
    | { kind: 'saved'; count: number }
    | { kind: 'error' }
    | null
  >(null);

  // Drag-from-tray ghost state
  const [trayDrag, setTrayDrag] = useState<{
    mod: SvModuleDef;
    clientX: number;
    clientY: number;
    active: boolean;
  } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const specimenInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const clipboardRef = useRef<{ sourceChar: string; pieces: PlacedModule[]; pasteCount: number } | null>(
    null,
  );

  const dragRef = useRef<
    | null
    | {
        mode: 'move';
        uids: string[];
        startSvgX: number;
        startSvgY: number;
        origPositions: Map<string, { x: number; y: number }>;
        pushedHistory: boolean;
      }
    | {
        mode: 'scale';
        uids: string[];
        origPieces: Map<string, { x: number; y: number; scale: number }>;
        groupCenterX: number;
        groupCenterY: number;
        anchorX: number;
        anchorY: number;
        startCornerDist: number;
        startCenterDist: number;
        pushedHistory: boolean;
      }
    | {
        mode: 'marquee';
        startSvgX: number;
        startSvgY: number;
        additive: boolean;
        baseSelection: string[];
      }
    | {
        mode: 'advance';
        startSvgX: number;
        origAdvance: number;
        pushedHistory: boolean;
      }
    | {
        mode: 'xheight';
        startSvgY: number;
        origXHeight: number;
      }
  >(null);

  const trayDragRef = useRef<{
    mod: SvModuleDef;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const sizeId = useId();
  const trackingId = useId();

  const shouldLoad = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
  });

  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    fetch('/media/super-veloz/modules.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SvModuleDef[]>;
      })
      .then((data) => {
        if (!cancelled) setModules(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  const moduleIndex = useMemo(() => {
    const map = new Map<string, SvModuleDef>();
    for (const m of modules) map.set(m.id, m);
    return map;
  }, [modules]);

  const familyModules = useMemo(
    () => modules.filter((m) => m.f === activeFamily),
    [modules, activeFamily],
  );

  const activeGlyph: GlyphDesign = useMemo(
    () => glyphs[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] },
    [glyphs, activeChar],
  );

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);

  const selectedPieces = useMemo(
    () => activeGlyph.pieces.filter((p) => selectedSet.has(p.uid)),
    [activeGlyph.pieces, selectedSet],
  );

  const hasSelection = selectedPieces.length > 0;

  const builtCount = useMemo(
    () => Object.values(glyphs).filter((g) => g.pieces.length > 0).length,
    [glyphs],
  );

  const pushHistory = useCallback((snapshot: Record<string, GlyphDesign>) => {
    setHistory((prev) => [...prev.slice(-24), snapshot]);
  }, []);

  const updateActiveGlyph = useCallback(
    (updater: (cur: GlyphDesign) => GlyphDesign, recordUndo = true) => {
      setGlyphs((prev) => {
        if (recordUndo) pushHistory(prev);
        const cur = prev[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        return {
          ...prev,
          [activeChar]: updater(cur),
        };
      });
    },
    [activeChar, pushHistory],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setGlyphs(last);
      setSelectedUids([]);
      return prev.slice(0, -1);
    });
  }, []);

  const handleSelectChar = (ch: string) => {
    setActiveChar(ch);
    setSelectedUids([]);
  };

  const addModuleAt = useCallback(
    (mod: SvModuleDef, targetX?: number, targetY?: number) => {
      const uid = `m-${nextPieceSeq++}`;
      const offset = (activeGlyph.pieces.length % 4) * 18;
      const x = snapVal(
        targetX ?? LSB_X + activeGlyph.advanceWidth * 0.5 + offset,
        snapGrid,
      );
      const y = snapVal(targetY ?? (Y_CAP + Y_BASELINE) * 0.5, snapGrid);
      const nextPiece: PlacedModule = {
        uid,
        moduleId: mod.id,
        x,
        y,
        scale: mod.w > 120 ? 0.55 : 0.85,
        rotation: 0,
        flipX: false,
        flipY: false,
      };
      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: [...cur.pieces, nextPiece],
      }));
      setSelectedUids([uid]);
    },
    [activeGlyph.advanceWidth, activeGlyph.pieces.length, snapGrid, updateActiveGlyph],
  );

  const handleRotate = useCallback(
    (deltaDeg: number) => {
      if (selectedPieces.length === 0) return;
      const bounds = getCombinedBounds(selectedPieces, moduleIndex);
      const cx = bounds ? (bounds.minX + bounds.maxX) * 0.5 : 400;
      const cy = bounds ? (bounds.minY + bounds.maxY) * 0.5 : 450;
      const rad = (deltaDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: cur.pieces.map((p) => {
          if (!selectedSet.has(p.uid)) return p;
          const dx = p.x - cx;
          const dy = p.y - cy;
          return {
            ...p,
            x: selectedPieces.length > 1 ? cx + dx * cos - dy * sin : p.x,
            y: selectedPieces.length > 1 ? cy + dx * sin + dy * cos : p.y,
            rotation: (((p.rotation + deltaDeg) % 360) + 360) % 360,
          };
        }),
      }));
    },
    [moduleIndex, selectedPieces, selectedSet, updateActiveGlyph],
  );

  const handleFlipX = useCallback(() => {
    if (selectedPieces.length === 0) return;
    const bounds = getCombinedBounds(selectedPieces, moduleIndex);
    const cx = bounds ? (bounds.minX + bounds.maxX) * 0.5 : 400;
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: cur.pieces.map((p) => {
        if (!selectedSet.has(p.uid)) return p;
        return {
          ...p,
          x: selectedPieces.length > 1 ? cx - (p.x - cx) : p.x,
          flipX: !p.flipX,
        };
      }),
    }));
  }, [moduleIndex, selectedPieces, selectedSet, updateActiveGlyph]);

  const handleFlipY = useCallback(() => {
    if (selectedPieces.length === 0) return;
    const bounds = getCombinedBounds(selectedPieces, moduleIndex);
    const cy = bounds ? (bounds.minY + bounds.maxY) * 0.5 : 450;
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: cur.pieces.map((p) => {
        if (!selectedSet.has(p.uid)) return p;
        return {
          ...p,
          y: selectedPieces.length > 1 ? cy - (p.y - cy) : p.y,
          flipY: !p.flipY,
        };
      }),
    }));
  }, [moduleIndex, selectedPieces, selectedSet, updateActiveGlyph]);

  const handleDuplicate = useCallback(() => {
    if (selectedPieces.length === 0) return;
    const clones: PlacedModule[] = selectedPieces.map((p) => ({
      ...p,
      uid: `m-${nextPieceSeq++}`,
      x: p.x + 25,
      y: p.y + 25,
    }));
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: [...cur.pieces, ...clones],
    }));
    setSelectedUids(clones.map((c) => c.uid));
  }, [selectedPieces, updateActiveGlyph]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedPieces.length === 0) return;
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: cur.pieces.filter((p) => !selectedSet.has(p.uid)),
    }));
    setSelectedUids([]);
  }, [selectedPieces.length, selectedSet, updateActiveGlyph]);

  const handleCopy = useCallback(() => {
    if (selectedPieces.length === 0) return;
    clipboardRef.current = {
      sourceChar: activeChar,
      pieces: selectedPieces.map((p) => ({ ...p })),
      pasteCount: 0,
    };
  }, [activeChar, selectedPieces]);

  const handleCut = useCallback(() => {
    if (selectedPieces.length === 0) return;
    clipboardRef.current = {
      sourceChar: activeChar,
      pieces: selectedPieces.map((p) => ({ ...p })),
      pasteCount: 0,
    };
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: cur.pieces.filter((p) => !selectedSet.has(p.uid)),
    }));
    setSelectedUids([]);
  }, [activeChar, selectedPieces, selectedSet, updateActiveGlyph]);

  const handlePaste = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || clip.pieces.length === 0) return;
    const sameChar = clip.sourceChar === activeChar;
    const shift = sameChar ? 20 * (clip.pasteCount + 1) : 20 * clip.pasteCount;
    clip.pasteCount += 1;

    const pasted: PlacedModule[] = clip.pieces.map((p) => ({
      ...p,
      uid: `m-${nextPieceSeq++}`,
      x: p.x + shift,
      y: p.y + shift,
    }));
    updateActiveGlyph((cur) => ({
      ...cur,
      pieces: [...cur.pieces, ...pasted],
    }));
    setSelectedUids(pasted.map((p) => p.uid));
  }, [activeChar, updateActiveGlyph]);

  const handleClearGlyph = () => {
    if (activeGlyph.pieces.length === 0) return;
    updateActiveGlyph((cur) => ({ ...cur, pieces: [] }));
    setSelectedUids([]);
  };

  const handleConfirmClearAll = () => {
    pushHistory(glyphs);
    setGlyphs({});
    setSelectedUids([]);
    setConfirmClearAll(false);
  };

  const clientToSvg = useCallback((clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [500, 500];
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const local = pt.matrixTransform(ctm.inverse());
      return [local.x, local.y];
    }
    const rect = svg.getBoundingClientRect();
    const x = VIEWBOX_X + ((clientX - rect.left) / Math.max(1, rect.width)) * VIEWBOX_W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * UPM;
    return [x, y];
  }, []);

  // Keyboard shortcuts across the builder (Copy/Cut/Paste/SelectAll/Undo work even after clicking a char button!)
  useEffect(() => {
    const onWindowKeyDown = (e: globalThis.KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (!activeEl || !root.contains(activeEl)) return;
      // Don't hijack typing in the live specimen input or any text input
      if (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.isContentEditable
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const code = e.code;

      if (mod && code === 'KeyC') {
        if (selectedPieces.length > 0) {
          e.preventDefault();
          handleCopy();
        }
      } else if (mod && code === 'KeyX') {
        if (selectedPieces.length > 0) {
          e.preventDefault();
          handleCut();
        }
      } else if (mod && code === 'KeyV') {
        if (clipboardRef.current && clipboardRef.current.pieces.length > 0) {
          e.preventDefault();
          handlePaste();
        }
      } else if (mod && code === 'KeyA') {
        if (activeGlyph.pieces.length > 0) {
          e.preventDefault();
          setSelectedUids(activeGlyph.pieces.map((p) => p.uid));
        }
      } else if (mod && code === 'KeyZ') {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [
    activeGlyph.pieces,
    handleCopy,
    handleCut,
    handlePaste,
    handleUndo,
    selectedPieces.length,
  ]);

  // Drag-from-tray global pointer listeners
  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      const td = trayDragRef.current;
      if (!td) return;
      const dist = Math.hypot(e.clientX - td.startClientX, e.clientY - td.startClientY);
      if (!td.moved && dist > 6) {
        td.moved = true;
      }
      if (td.moved) {
        setTrayDrag({
          mod: td.mod,
          clientX: e.clientX,
          clientY: e.clientY,
          active: true,
        });
      }
    };

    const onUp = (e: globalThis.PointerEvent) => {
      const td = trayDragRef.current;
      if (!td) return;
      trayDragRef.current = null;
      setTrayDrag(null);

      if (!td.moved) {
        addModuleAt(td.mod);
        return;
      }

      const svg = svgRef.current;
      if (svg) {
        const rect = svg.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          const [sx, sy] = clientToSvg(e.clientX, e.clientY);
          addModuleAt(td.mod, sx, sy);
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [addModuleAt, clientToSvg]);

  const onTrayTilePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, mod: SvModuleDef) => {
    if (e.button !== 0) return;
    trayDragRef.current = {
      mod,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
  };

  const onCanvasPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const [sx, sy] = clientToSvg(e.clientX, e.clientY);
    const additive = e.shiftKey;
    const baseSelection = additive ? selectedUids : [];
    if (!additive) setSelectedUids([]);
    dragRef.current = {
      mode: 'marquee',
      startSvgX: sx,
      startSvgY: sy,
      additive,
      baseSelection,
    };
    setMarqueeRect({ minX: sx, minY: sy, width: 0, height: 0 });
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onPiecePointerDown = (e: ReactPointerEvent<SVGGElement>, piece: PlacedModule) => {
    e.stopPropagation();
    const [sx, sy] = clientToSvg(e.clientX, e.clientY);

    // Shift + Click toggles piece in/out of multi-selection
    if (e.shiftKey && !e.altKey) {
      setSelectedUids((prev) =>
        prev.includes(piece.uid) ? prev.filter((id) => id !== piece.uid) : [...prev, piece.uid],
      );
      return;
    }

    const activeSelectionUids = selectedSet.has(piece.uid) ? selectedUids : [piece.uid];
    const movingPieces = activeGlyph.pieces.filter((p) => activeSelectionUids.includes(p.uid));

    // Alt / Option + drag clones ALL selected pieces in place and drags the duplicates
    if (e.altKey) {
      const clones: PlacedModule[] = movingPieces.map((p) => ({
        ...p,
        uid: `m-${nextPieceSeq++}`,
      }));
      const cloneUids = clones.map((c) => c.uid);
      const origPositions = new Map<string, { x: number; y: number }>();
      for (const c of clones) origPositions.set(c.uid, { x: c.x, y: c.y });

      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: [...cur.pieces, ...clones],
      }));
      setSelectedUids(cloneUids);
      dragRef.current = {
        mode: 'move',
        uids: cloneUids,
        startSvgX: sx,
        startSvgY: sy,
        origPositions,
        pushedHistory: true,
      };
      svgRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    if (!selectedSet.has(piece.uid)) {
      setSelectedUids([piece.uid]);
    }
    const origPositions = new Map<string, { x: number; y: number }>();
    for (const p of movingPieces) origPositions.set(p.uid, { x: p.x, y: p.y });

    dragRef.current = {
      mode: 'move',
      uids: activeSelectionUids,
      startSvgX: sx,
      startSvgY: sy,
      origPositions,
      pushedHistory: false,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onScaleHandleDown = (
    e: ReactPointerEvent<SVGCircleElement>,
    handleX: number,
    handleY: number,
    oppositeX: number,
    oppositeY: number,
    bounds: BoundsBox,
  ) => {
    e.stopPropagation();
    const groupCenterX = (bounds.minX + bounds.maxX) * 0.5;
    const groupCenterY = (bounds.minY + bounds.maxY) * 0.5;
    const startCornerDist = Math.max(8, Math.hypot(handleX - oppositeX, handleY - oppositeY));
    const startCenterDist = Math.max(8, Math.hypot(handleX - groupCenterX, handleY - groupCenterY));
    const origPieces = new Map<string, { x: number; y: number; scale: number }>();
    for (const p of selectedPieces) {
      origPieces.set(p.uid, { x: p.x, y: p.y, scale: p.scale });
    }
    dragRef.current = {
      mode: 'scale',
      uids: selectedPieces.map((p) => p.uid),
      origPieces,
      groupCenterX,
      groupCenterY,
      anchorX: oppositeX,
      anchorY: oppositeY,
      startCornerDist,
      startCenterDist,
      pushedHistory: false,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onAdvanceHandleDown = (e: ReactPointerEvent<SVGGElement>) => {
    e.stopPropagation();
    const [sx] = clientToSvg(e.clientX, e.clientY);
    dragRef.current = {
      mode: 'advance',
      startSvgX: sx,
      origAdvance: activeGlyph.advanceWidth,
      pushedHistory: false,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onXHeightHandleDown = (e: ReactPointerEvent<SVGGElement>) => {
    e.stopPropagation();
    const [, sy] = clientToSvg(e.clientX, e.clientY);
    dragRef.current = {
      mode: 'xheight',
      startSvgY: sy,
      origXHeight: xHeight,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const [sx, sy] = clientToSvg(e.clientX, e.clientY);
    const useSnap = snapGrid && !e.shiftKey;

    if (drag.mode === 'marquee') {
      const minX = Math.min(drag.startSvgX, sx);
      const minY = Math.min(drag.startSvgY, sy);
      const maxX = Math.max(drag.startSvgX, sx);
      const maxY = Math.max(drag.startSvgY, sy);
      setMarqueeRect({ minX, minY, width: maxX - minX, height: maxY - minY });

      const hitIds: string[] = [];
      for (const p of activeGlyph.pieces) {
        const mod = moduleIndex.get(p.moduleId);
        if (!mod) continue;
        const b = getPieceBounds(p, mod);
        if (boxesIntersect(b, { minX, minY, maxX, maxY })) {
          hitIds.push(p.uid);
        }
      }
      if (drag.additive) {
        const merged = Array.from(new Set([...drag.baseSelection, ...hitIds]));
        setSelectedUids(merged);
      } else {
        setSelectedUids(hitIds);
      }
      return;
    }

    if (drag.mode === 'xheight') {
      const rawXH = drag.origXHeight - (sy - drag.startSvgY);
      const nextXH = Math.max(120, Math.min(680, snapVal(rawXH, useSnap, 10)));
      setXHeight(nextXH);
      return;
    }

    if (!drag.pushedHistory) {
      pushHistory(glyphs);
      drag.pushedHistory = true;
    }

    if (drag.mode === 'move') {
      let dx = sx - drag.startSvgX;
      let dy = sy - drag.startSvgY;
      const activeGuidesX: number[] = [];
      const activeGuidesY: number[] = [];
      const uidSet = new Set(drag.uids);

      // Smart guides ALWAYS active unless Shift is held (independent of grid toggle!)
      const useSmartGuides = !e.shiftKey;
      let snappedX = false;
      let snappedY = false;

      if (useSmartGuides) {
        const curGlyph = glyphs[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        const probes: PlacedModule[] = [];
        for (const p of curGlyph.pieces) {
          const orig = drag.origPositions.get(p.uid);
          if (orig) probes.push({ ...p, x: orig.x + dx, y: orig.y + dy });
        }
        const b = getCombinedBounds(probes, moduleIndex);

        if (b) {
          const pCenterX = (b.minX + b.maxX) * 0.5;
          const pCenterY = (b.minY + b.maxY) * 0.5;

          const xTargets = [LSB_X, LSB_X + curGlyph.advanceWidth];
          const yTargets = [Y_CAP, ASCENDER - xHeight, Y_BASELINE, Y_DESCENDER];

          for (const other of curGlyph.pieces) {
            if (uidSet.has(other.uid)) continue;
            const oMod = moduleIndex.get(other.moduleId);
            if (!oMod) continue;
            const ob = getPieceBounds(other, oMod);
            xTargets.push(ob.minX, (ob.minX + ob.maxX) * 0.5, ob.maxX);
            yTargets.push(ob.minY, (ob.minY + ob.maxY) * 0.5, ob.maxY);
          }

          const SNAP_TOL = 14;
          let bestDx = SNAP_TOL + 1;
          let bestTargetX: number | null = null;
          for (const tx of xTargets) {
            for (const edgeX of [b.minX, pCenterX, b.maxX]) {
              const d = tx - edgeX;
              if (Math.abs(d) < Math.abs(bestDx)) {
                bestDx = d;
                bestTargetX = tx;
              }
            }
          }
          if (bestTargetX !== null && Math.abs(bestDx) <= SNAP_TOL) {
            dx += bestDx;
            activeGuidesX.push(bestTargetX);
            snappedX = true;
          }

          let bestDy = SNAP_TOL + 1;
          let bestTargetY: number | null = null;
          for (const ty of yTargets) {
            for (const edgeY of [b.minY, pCenterY, b.maxY]) {
              const d = ty - edgeY;
              if (Math.abs(d) < Math.abs(bestDy)) {
                bestDy = d;
                bestTargetY = ty;
              }
            }
          }
          if (bestTargetY !== null && Math.abs(bestDy) <= SNAP_TOL) {
            dy += bestDy;
            activeGuidesY.push(bestTargetY);
            snappedY = true;
          }
        }
      }

      if (!snappedX && useSnap) dx = snapVal(dx, true);
      if (!snappedY && useSnap) dy = snapVal(dy, true);

      setSmartGuides({ x: activeGuidesX, y: activeGuidesY });
      setGlyphs((prev) => {
        const cur = prev[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        return {
          ...prev,
          [activeChar]: {
            ...cur,
            pieces: cur.pieces.map((p) => {
              const orig = drag.origPositions.get(p.uid);
              if (!orig) return p;
              return {
                ...p,
                x: Math.round(orig.x + dx),
                y: Math.round(orig.y + dy),
              };
            }),
          },
        };
      });
    } else if (drag.mode === 'scale') {
      // Unbounded group/single scaling: Alt/Option = from center; default = from opposite corner
      const fromCenter = e.altKey;
      const anchorX = fromCenter ? drag.groupCenterX : drag.anchorX;
      const anchorY = fromCenter ? drag.groupCenterY : drag.anchorY;
      const startDist = fromCenter ? drag.startCenterDist : drag.startCornerDist;
      const dist = Math.max(4, Math.hypot(sx - anchorX, sy - anchorY));
      let ratio = Math.max(0.05, Number((dist / startDist).toFixed(4)));

      const uidSet = new Set(drag.uids);
      const activeGuidesX: number[] = [];
      const activeGuidesY: number[] = [];

      if (!e.shiftKey) {
        const curGlyph = glyphs[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        const baseProbes: PlacedModule[] = [];
        const curProbes: PlacedModule[] = [];
        for (const p of curGlyph.pieces) {
          const orig = drag.origPieces.get(p.uid);
          if (!orig) continue;
          baseProbes.push({ ...p, x: orig.x, y: orig.y, scale: orig.scale });
          curProbes.push({
            ...p,
            scale: Math.max(0.05, orig.scale * ratio),
            x: anchorX + (orig.x - anchorX) * ratio,
            y: anchorY + (orig.y - anchorY) * ratio,
          });
        }
        const baseB = getCombinedBounds(baseProbes, moduleIndex);
        const curB = getCombinedBounds(curProbes, moduleIndex);

        if (baseB && curB) {
          const xTargets = [LSB_X, LSB_X + curGlyph.advanceWidth];
          const yTargets = [Y_CAP, ASCENDER - xHeight, Y_BASELINE, Y_DESCENDER];
          for (const other of curGlyph.pieces) {
            if (uidSet.has(other.uid)) continue;
            const oMod = moduleIndex.get(other.moduleId);
            if (!oMod) continue;
            const ob = getPieceBounds(other, oMod);
            xTargets.push(ob.minX, (ob.minX + ob.maxX) * 0.5, ob.maxX);
            yTargets.push(ob.minY, (ob.minY + ob.maxY) * 0.5, ob.maxY);
          }

          const SNAP_TOL = 14;
          let bestDelta = SNAP_TOL + 1;
          let bestSnapRatio: number | null = null;
          let snapGuideAxis: 'x' | 'y' | null = null;
          let snapGuideVal = 0;

          for (const [baseEdge, curEdge] of [
            [baseB.minX, curB.minX],
            [baseB.maxX, curB.maxX],
          ] as const) {
            const baseSpan = baseEdge - anchorX;
            if (Math.abs(baseSpan) < 10) continue;
            for (const tx of xTargets) {
              const d = Math.abs(tx - curEdge);
              if (d <= SNAP_TOL && d < bestDelta) {
                const candidateRatio = (tx - anchorX) / baseSpan;
                if (candidateRatio > 0.05) {
                  bestDelta = d;
                  bestSnapRatio = candidateRatio;
                  snapGuideAxis = 'x';
                  snapGuideVal = tx;
                }
              }
            }
          }

          for (const [baseEdge, curEdge] of [
            [baseB.minY, curB.minY],
            [baseB.maxY, curB.maxY],
          ] as const) {
            const baseSpan = baseEdge - anchorY;
            if (Math.abs(baseSpan) < 10) continue;
            for (const ty of yTargets) {
              const d = Math.abs(ty - curEdge);
              if (d <= SNAP_TOL && d < bestDelta) {
                const candidateRatio = (ty - anchorY) / baseSpan;
                if (candidateRatio > 0.05) {
                  bestDelta = d;
                  bestSnapRatio = candidateRatio;
                  snapGuideAxis = 'y';
                  snapGuideVal = ty;
                }
              }
            }
          }

          if (bestSnapRatio !== null && snapGuideAxis !== null) {
            ratio = Math.max(0.05, Number(bestSnapRatio.toFixed(4)));
            if (snapGuideAxis === 'x') activeGuidesX.push(snapGuideVal);
            else activeGuidesY.push(snapGuideVal);
          }
        }
      }

      setSmartGuides({ x: activeGuidesX, y: activeGuidesY });
      setGlyphs((prev) => {
        const cur = prev[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        return {
          ...prev,
          [activeChar]: {
            ...cur,
            pieces: cur.pieces.map((p) => {
              const orig = drag.origPieces.get(p.uid);
              if (!orig) return p;
              return {
                ...p,
                scale: Math.max(0.05, Number((orig.scale * ratio).toFixed(4))),
                x: anchorX + (orig.x - anchorX) * ratio,
                y: anchorY + (orig.y - anchorY) * ratio,
              };
            }),
          },
        };
      });
    } else if (drag.mode === 'advance') {
      const rawAdv = drag.origAdvance + (sx - drag.startSvgX);
      const nextAdv = Math.max(200, Math.min(780, snapVal(rawAdv, useSnap, 20)));
      setGlyphs((prev) => {
        const cur = prev[activeChar] ?? { advanceWidth: DEFAULT_ADVANCE, pieces: [] };
        return {
          ...prev,
          [activeChar]: { ...cur, advanceWidth: nextAdv },
        };
      });
    }
  };

  const onCanvasPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      setSmartGuides({ x: [], y: [] });
      setMarqueeRect(null);
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    }
  };

  const onCanvasKeyDown = (e: ReactKeyboardEvent<SVGSVGElement>) => {
    if (e.metaKey || e.ctrlKey) return; // Handled by global builder shortcut listener
    if (!hasSelection) return;

    // Fine arrow-key nudge: 5 UPM default, 1 UPM with Shift
    const step = e.shiftKey ? 1 : 5;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: cur.pieces.map((p) => (selectedSet.has(p.uid) ? { ...p, x: p.x - step } : p)),
      }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: cur.pieces.map((p) => (selectedSet.has(p.uid) ? { ...p, x: p.x + step } : p)),
      }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: cur.pieces.map((p) => (selectedSet.has(p.uid) ? { ...p, y: p.y - step } : p)),
      }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateActiveGlyph((cur) => ({
        ...cur,
        pieces: cur.pieces.map((p) => (selectedSet.has(p.uid) ? { ...p, y: p.y + step } : p)),
      }));
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      handleDeleteSelected();
    } else if (e.code === 'KeyR') {
      e.preventDefault();
      handleRotate(e.shiftKey ? 15 : 90);
    } else if (e.code === 'KeyH') {
      e.preventDefault();
      handleFlipX();
    } else if (e.code === 'KeyV') {
      e.preventDefault();
      handleFlipY();
    } else if (e.code === 'KeyD') {
      e.preventDefault();
      handleDuplicate();
    }
  };

  const bumpTypingSolid = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 480);
  }, []);

  const syncSpecimenCaret = useCallback(() => {
    const el = specimenInputRef.current;
    if (!el) return;
    setCaretPos(el.selectionStart ?? previewText.length);
  }, [previewText.length]);

  const focusSpecimenAt = (pos?: number) => {
    const el = specimenInputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const nextPos = pos ?? previewText.length;
    el.setSelectionRange(nextPos, nextPos);
    setCaretPos(nextPos);
  };

  const handleDownloadOtf = () => {
    if (builtCount === 0 || moduleIndex.size === 0) return;
    try {
      const buffer = buildSuperVelozOtf(glyphs, moduleIndex, 'Super-Veloz Custom');
      const blob = new Blob([buffer], { type: 'font/otf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SuperVeloz-Custom.otf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 2500);
      setExportNotice({ kind: 'saved', count: builtCount });
      window.setTimeout(() => setExportNotice(null), 2200);
    } catch {
      setExportNotice({ kind: 'error' });
      window.setTimeout(() => setExportNotice(null), 2200);
    }
  };

  const handleResetTester = () => {
    setPreviewText('SUPER VELOZ');
    setCaretPos('SUPER VELOZ'.length);
    setPreviewSize(72);
    setPreviewTracking(0);
  };

  const visibleChars =
    charsetTab === 'latin'
      ? LATIN_CHARS
      : charsetTab === 'cyrillic'
        ? CYRILLIC_CHARS
        : DIGIT_CHARS;

  const svFamilies = useMemo(
    () =>
      SV_FAMILIES.map((fam) => ({
        ...fam,
        displayLabel: lang === 'ru' ? fam.labelRu : fam.labelEn,
      })),
    [lang],
  );

  const exportNoticeText =
    exportNotice?.kind === 'saved'
      ? t(`Сохранено (${exportNotice.count})`, `Saved (${exportNotice.count})`)
      : exportNotice?.kind === 'error'
        ? t('Ошибка экспорта', 'Export failed')
        : null;

  const selectedBounds = useMemo(
    () => getCombinedBounds(selectedPieces, moduleIndex),
    [selectedPieces, moduleIndex],
  );

  const sizePct = `${(((previewSize - PREVIEW_SIZE_MIN) / (PREVIEW_SIZE_MAX - PREVIEW_SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((previewTracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(previewTracking * 100);
  const rsbX = LSB_X + activeGlyph.advanceWidth;
  const yXHeight = ASCENDER - xHeight;
  const clampedCaret = Math.max(0, Math.min(caretPos, previewText.length));

  const renderSpecimenChars = (chars: string, offset: number) =>
    chars.split('').map((rawChar, idx) => {
      const charIndex = offset + idx;
      if (rawChar === ' ') {
        return (
          <span
            key={charIndex}
            className="svb__specimen-space"
            style={{ width: `${(previewSize * 0.34).toFixed(1)}px` }}
            onClick={(e) => {
              e.stopPropagation();
              focusSpecimenAt(charIndex + 1);
            }}
          />
        );
      }
      const upper = rawChar.toUpperCase();
      const design = glyphs[rawChar] ?? glyphs[upper];
      const hasPieces = Boolean(design && design.pieces.length > 0);

      if (!hasPieces) {
        return (
          <span
            key={charIndex}
            className="svb__specimen-fallback"
            onClick={(e) => {
              e.stopPropagation();
              focusSpecimenAt(charIndex + 1);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              handleSelectChar(upper);
            }}
            title={t(
              `Двойной клик — собрать «${upper}»`,
              `Double-click to build “${upper}”`,
            )}
          >
            {rawChar}
          </span>
        );
      }

      const widthPx = (design.advanceWidth / UPM) * previewSize;
      return (
        <span
          key={charIndex}
          className={`svb__specimen-glyph${upper === activeChar ? ' is-editing' : ''}`}
          style={{ width: `${widthPx.toFixed(1)}px`, height: `${previewSize}px` }}
          onClick={(e) => {
            e.stopPropagation();
            focusSpecimenAt(charIndex + 1);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleSelectChar(upper);
          }}
          title={t(
            `Двойной клик — редактировать «${upper}»`,
            `Double-click to edit “${upper}”`,
          )}
        >
          <svg
            viewBox={`${LSB_X} 0 ${design.advanceWidth} ${UPM}`}
            className="svb__specimen-svg"
            aria-hidden="true"
          >
            {design.pieces.map((piece) => {
              const mod = moduleIndex.get(piece.moduleId);
              if (!mod) return null;
              return (
                <g key={piece.uid} transform={getPieceSvgTransform(piece, mod)}>
                  <path d={mod.d} fill="currentColor" fillRule="nonzero" />
                </g>
              );
            })}
          </svg>
        </span>
      );
    });

  return (
    <div
      ref={rootRef}
      className={`svb${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Модульный конструктор шрифта Super-Veloz',
        'Modular Super-Veloz type builder',
      )}
    >
      {/* Top Bar — identical visual grammar to TypeTester */}
      <div className="svb__top">
        <div className="svb__identity">
          <span className="svb__name">Super-Veloz</span>
          <span className="svb__subtitle">{t('Жоан Трошут', 'Joan Trochut')}</span>
        </div>

        <div className="svb__actions">
          <button
            type="button"
            className="svb__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема конструктора', 'Light builder theme')
                : t('Тёмная тема конструктора', 'Dark builder theme')
            }
            title={
              isDark
                ? t('Светлая тема', 'Light theme')
                : t('Тёмная тема', 'Dark theme')
            }
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1.75A6.25 6.25 0 0 1 8 14.25V1.75Z" fill="currentColor" />
            </svg>
          </button>

          <button
            type="button"
            className="svb__download-btn"
            onClick={handleDownloadOtf}
            disabled={builtCount === 0 || modules.length === 0}
          >
            <span>{exportNoticeText ?? t('Скачать .otf', 'Download .otf')}</span>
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

      {/* Character Strip */}
      <div className="svb__charbar">
        <div className="svb__script-tabs" role="tablist" aria-label={t('Набор символов', 'Character set')}>
          {(
            [
              ['latin', 'A–Z'],
              ['cyrillic', 'А–Я'],
              ['digits', '0–9'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={charsetTab === id}
              className={`svb__pill-tab${charsetTab === id ? ' is-active' : ''}`}
              onClick={() => setCharsetTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="svb__chars" role="listbox" aria-label={t('Выбор глифа', 'Glyph selector')}>
          {visibleChars.map((ch) => {
            const hasPieces = (glyphs[ch]?.pieces.length ?? 0) > 0;
            const active = ch === activeChar;
            return (
              <button
                key={ch}
                type="button"
                role="option"
                aria-selected={active}
                className={`svb__char-btn${active ? ' is-active' : ''}${hasPieces ? ' has-glyph' : ''}`}
                onClick={() => handleSelectChar(ch)}
              >
                <span>{ch}</span>
                {hasPieces && <span className="svb__char-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column Workspace: Wide Assembly Artboard + Compact Module Tray */}
      <div className="svb__workspace">
        <div className="svb__editor-col">
          <div className="svb__canvas-shell">
            <svg
              ref={svgRef}
              viewBox={`${VIEWBOX_X} 0 ${VIEWBOX_W} ${UPM}`}
              className="svb__canvas"
              tabIndex={0}
              aria-label={t(
                `Область сборки глифа ${activeChar}`,
                `Glyph assembly canvas for ${activeChar}`,
              )}
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              onPointerCancel={onCanvasPointerUp}
              onKeyDown={onCanvasKeyDown}
            >
              <defs>
                <pattern
                  id="svb-grid-pattern"
                  width={GRID_STEP}
                  height={GRID_STEP}
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="0.8" cy="0.8" r="1.5" className="svb__grid-dot" />
                </pattern>
              </defs>

              {snapGrid && (
                <rect
                  x={VIEWBOX_X}
                  y="0"
                  width={VIEWBOX_W}
                  height={UPM}
                  fill="url(#svb-grid-pattern)"
                />
              )}

              {/* Typographic Metric Guidelines */}
              <g className="svb__guides" aria-hidden="true">
                <line
                  x1={VIEWBOX_X}
                  y1={Y_CAP}
                  x2={VIEWBOX_X + VIEWBOX_W}
                  y2={Y_CAP}
                  className="svb__guide-line"
                />
                <text x={VIEWBOX_X + 18} y={Y_CAP - 10} className="svb__guide-label">
                  Cap 700
                </text>

                <line
                  x1={VIEWBOX_X}
                  y1={yXHeight}
                  x2={VIEWBOX_X + VIEWBOX_W}
                  y2={yXHeight}
                  className="svb__guide-line svb__guide-line--dashed"
                />
                <text x={VIEWBOX_X + 18} y={yXHeight - 10} className="svb__guide-label">
                  x-height {xHeight}
                </text>

                <line
                  x1={VIEWBOX_X}
                  y1={Y_BASELINE}
                  x2={VIEWBOX_X + VIEWBOX_W}
                  y2={Y_BASELINE}
                  className="svb__guide-line svb__guide-line--baseline"
                />
                <text
                  x={VIEWBOX_X + 18}
                  y={Y_BASELINE - 10}
                  className="svb__guide-label svb__guide-label--strong"
                >
                  Baseline 0
                </text>

                <line
                  x1={VIEWBOX_X}
                  y1={Y_DESCENDER - 1}
                  x2={VIEWBOX_X + VIEWBOX_W}
                  y2={Y_DESCENDER - 1}
                  className="svb__guide-line svb__guide-line--dashed"
                />
                <text x={VIEWBOX_X + 18} y={Y_DESCENDER - 14} className="svb__guide-label">
                  Desc −200
                </text>

                <line
                  x1={LSB_X}
                  y1="0"
                  x2={LSB_X}
                  y2={UPM}
                  className="svb__guide-line svb__guide-line--vertical"
                />

                <line
                  x1={rsbX}
                  y1="0"
                  x2={rsbX}
                  y2={UPM}
                  className="svb__guide-line svb__guide-line--vertical"
                />
              </g>

              {/* Active Illustrator-style Smart Guides */}
              {(smartGuides.x.length > 0 || smartGuides.y.length > 0) && (
                <g className="svb__smart-guides" aria-hidden="true">
                  {smartGuides.x.map((gx, i) => (
                    <line
                      key={`gx-${i}`}
                      x1={gx}
                      y1="0"
                      x2={gx}
                      y2={UPM}
                      className="svb__smart-guide-line"
                    />
                  ))}
                  {smartGuides.y.map((gy, i) => (
                    <line
                      key={`gy-${i}`}
                      x1={VIEWBOX_X}
                      y1={gy}
                      x2={VIEWBOX_X + VIEWBOX_W}
                      y2={gy}
                      className="svb__smart-guide-line"
                    />
                  ))}
                </g>
              )}

              {/* Balanced Draggable Advance Width Handle (matching SVG arrow) */}
              <g
                className="svb__metric-handle svb__metric-handle--ew"
                transform={`translate(${rsbX}, 30)`}
                onPointerDown={onAdvanceHandleDown}
              >
                <rect x="-48" y="-17" width="96" height="34" rx="17" className="svb__metric-pill" />
                <path
                  d="M-34 0h15M-29.5 -4.2L-34 0l4.5 4.2M-23.5 -4.2L-19 0l-4.5 4.2"
                  className="svb__metric-arrow"
                />
                <text
                  x="13"
                  y="0"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="svb__metric-text"
                >
                  {activeGlyph.advanceWidth}
                </text>
              </g>

              {/* Balanced Draggable x-height Handle (identical SVG arrow rotated 90°) */}
              <g
                className="svb__metric-handle svb__metric-handle--ns"
                transform={`translate(${VIEWBOX_X + VIEWBOX_W - 64}, ${yXHeight})`}
                onPointerDown={onXHeightHandleDown}
              >
                <rect x="-48" y="-17" width="96" height="34" rx="17" className="svb__metric-pill" />
                <path
                  d="M-26.5 -7.5v15M-30.7 -3L-26.5 -7.5l4.2 4.5M-30.7 3L-26.5 7.5l4.2 -4.5"
                  className="svb__metric-arrow"
                />
                <text
                  x="13"
                  y="0"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="svb__metric-text"
                >
                  {xHeight}
                </text>
              </g>

              {/* Faint Ghost Reference Letter */}
              {showGhost && (
                <text
                  x={LSB_X + activeGlyph.advanceWidth * 0.5}
                  y={Y_BASELINE}
                  textAnchor="middle"
                  className="svb__ghost-char"
                  aria-hidden="true"
                >
                  {activeChar}
                </text>
              )}

              {/* Assembled Super-Veloz Modules */}
              <g className="svb__pieces-layer">
                {activeGlyph.pieces.map((piece) => {
                  const mod = moduleIndex.get(piece.moduleId);
                  if (!mod) return null;
                  const isSel = selectedSet.has(piece.uid);
                  return (
                    <g
                      key={piece.uid}
                      className={`svb__piece${isSel ? ' is-selected' : ''}`}
                      transform={getPieceSvgTransform(piece, mod)}
                      onPointerDown={(e) => onPiecePointerDown(e, piece)}
                    >
                      <path d={mod.d} fill="currentColor" fillRule="nonzero" />
                    </g>
                  );
                })}
              </g>

              {/* Combined Selection Bounding Box & Corner Scale Handles */}
              {hasSelection && selectedBounds && (
                <g className="svb__selection">
                  <rect
                    x={selectedBounds.minX - 6}
                    y={selectedBounds.minY - 6}
                    width={selectedBounds.width + 12}
                    height={selectedBounds.height + 12}
                    className="svb__selection-box"
                  />
                  {(
                    [
                      [
                        selectedBounds.minX - 6,
                        selectedBounds.minY - 6,
                        selectedBounds.maxX + 6,
                        selectedBounds.maxY + 6,
                      ],
                      [
                        selectedBounds.maxX + 6,
                        selectedBounds.minY - 6,
                        selectedBounds.minX - 6,
                        selectedBounds.maxY + 6,
                      ],
                      [
                        selectedBounds.maxX + 6,
                        selectedBounds.maxY + 6,
                        selectedBounds.minX - 6,
                        selectedBounds.minY - 6,
                      ],
                      [
                        selectedBounds.minX - 6,
                        selectedBounds.maxY + 6,
                        selectedBounds.maxX + 6,
                        selectedBounds.minY - 6,
                      ],
                    ] as const
                  ).map(([hx, hy, ox, oy], idx) => (
                    <circle
                      key={idx}
                      cx={hx}
                      cy={hy}
                      r="10"
                      className="svb__selection-handle"
                      onPointerDown={(e) =>
                        onScaleHandleDown(e, hx, hy, ox, oy, selectedBounds)
                      }
                    />
                  ))}
                </g>
              )}

              {/* Marquee Area Selection Box */}
              {marqueeRect && (marqueeRect.width > 2 || marqueeRect.height > 2) && (
                <rect
                  x={marqueeRect.minX}
                  y={marqueeRect.minY}
                  width={marqueeRect.width}
                  height={marqueeRect.height}
                  className="svb__marquee-rect"
                />
              )}
            </svg>

            {activeGlyph.pieces.length === 0 && (
              <div className="svb__empty-hint" aria-hidden="true">
                {t(
                  `Перетащите или нажмите на модуль справа, чтобы собрать «${activeChar}»`,
                  `Drag or click a module on the right to build “${activeChar}”`,
                )}
              </div>
            )}
          </div>

          {/* Single-row Canvas Toolbar */}
          <div className="svb__toolbar">
            <div className="svb__toolbar-group">
              <button
                type="button"
                aria-pressed={snapGrid}
                className={`svb__tool-btn${snapGrid ? ' is-active' : ''}`}
                onClick={() => setSnapGrid((v) => !v)}
              >
                {t('Сетка', 'Grid')}
              </button>
              <button
                type="button"
                aria-pressed={showGhost}
                className={`svb__tool-btn${showGhost ? ' is-active' : ''}`}
                onClick={() => setShowGhost((v) => !v)}
              >
                {t('Контур', 'Outline')}
              </button>
            </div>

            <div className="svb__toolbar-sep" aria-hidden="true" />

            <div className="svb__toolbar-group">
              <button
                type="button"
                className="svb__tool-btn"
                disabled={!hasSelection}
                onClick={() => handleRotate(90)}
                title={t('Повернуть на 90° (R)', 'Rotate 90° (R)')}
              >
                ↻ 90°
              </button>
              <button
                type="button"
                className="svb__tool-btn"
                disabled={!hasSelection}
                onClick={() => handleRotate(15)}
                title={t('Повернуть на 15° (Shift+R)', 'Rotate 15° (Shift+R)')}
              >
                ↻ 15°
              </button>
              <button
                type="button"
                className="svb__tool-btn svb__tool-btn--icon"
                disabled={!hasSelection}
                onClick={handleFlipX}
                aria-label={t('Отразить по горизонтали', 'Flip horizontally')}
                title={t('Отразить по горизонтали (H)', 'Flip horizontally (H)')}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M2.25 7h9.5M4.5 4.75 2.25 7 4.5 9.25M9.5 4.75 11.75 7 9.5 9.25"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="svb__tool-btn svb__tool-btn--icon"
                disabled={!hasSelection}
                onClick={handleFlipY}
                aria-label={t('Отразить по вертикали', 'Flip vertically')}
                title={t('Отразить по вертикали (V)', 'Flip vertically (V)')}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M7 2.25v9.5M4.75 4.5 7 2.25 9.25 4.5M4.75 9.5 7 11.75 9.25 9.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="svb__tool-btn svb__tool-btn--icon svb__tool-btn--danger"
                disabled={!hasSelection}
                onClick={handleDeleteSelected}
                aria-label={t('Удалить выбранные модули', 'Delete selected modules')}
                title={t('Удалить (Delete)', 'Delete (Delete)')}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 2.5l7 7M9.5 2.5l-7 7"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="svb__toolbar-group svb__toolbar-group--right">
              <button
                type="button"
                className="svb__tool-btn"
                disabled={history.length === 0}
                onClick={handleUndo}
                title={t('Отменить (⌘Z)', 'Undo (⌘Z)')}
              >
                {t('Отменить', 'Undo')}
              </button>
              <button
                type="button"
                className="svb__tool-btn"
                disabled={activeGlyph.pieces.length === 0}
                onClick={handleClearGlyph}
              >
                {t('Очистить', 'Clear')}
              </button>
              <button
                type="button"
                className="svb__tool-btn svb__tool-btn--danger"
                disabled={builtCount === 0}
                onClick={() => setConfirmClearAll(true)}
              >
                {t('Очистить все', 'Clear all')}
              </button>
            </div>
          </div>

          {confirmClearAll && (
            <div
              className="svb__confirm-bar"
              role="alertdialog"
              aria-label={t('Подтверждение очистки всех глифов', 'Confirm clearing all glyphs')}
            >
              <span className="svb__confirm-text">
                {t(
                  'Очистить все собранные буквы? Вы уверены?',
                  'Clear all assembled letters? Are you sure?',
                )}
              </span>
              <div className="svb__confirm-actions">
                <button
                  type="button"
                  className="svb__tool-btn"
                  onClick={() => setConfirmClearAll(false)}
                >
                  {t('Отмена', 'Cancel')}
                </button>
                <button
                  type="button"
                  className="svb__tool-btn svb__tool-btn--confirm-danger"
                  onClick={handleConfirmClearAll}
                >
                  {t('Да, очистить все', 'Yes, clear all')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Compact Super-Veloz Module Tray (click OR drag onto canvas) */}
        <div className="svb__tray-col">
          <div
            className="svb__family-tabs"
            role="tablist"
            aria-label={t('Категории модулей Super-Veloz', 'Super-Veloz module categories')}
          >
            {svFamilies.map((fam) => (
              <button
                key={fam.id}
                type="button"
                role="tab"
                aria-selected={activeFamily === fam.id}
                className={`svb__pill-tab${activeFamily === fam.id ? ' is-active' : ''}`}
                onClick={() => setActiveFamily(fam.id)}
              >
                {fam.displayLabel}
              </button>
            ))}
          </div>

          <div
            className="svb__tray-grid"
            role="list"
            aria-label={t('Модули выбранной категории', 'Modules in selected category')}
          >
            {loadError ? (
              <p className="svb__tray-status">
                {t('Не удалось загрузить модули', 'Failed to load modules')}
              </p>
            ) : modules.length === 0 ? (
              <p className="svb__tray-status">
                {t('Загрузка модулей…', 'Loading modules…')}
              </p>
            ) : (
              familyModules.map((mod) => {
                const pad = Math.max(mod.w, mod.h) * 0.14;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="listitem"
                    className="svb__mod-tile"
                    onPointerDown={(e) => onTrayTilePointerDown(e, mod)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        addModuleAt(mod);
                      }
                    }}
                    title={t(
                      'Кликните или перетащите на область сборки',
                      'Click or drag onto the assembly canvas',
                    )}
                  >
                    <svg
                      viewBox={`${-pad} ${-pad} ${mod.w + pad * 2} ${mod.h + pad * 2}`}
                      className="svb__mod-svg"
                      aria-hidden="true"
                    >
                      <path d={mod.d} fill="currentColor" fillRule="nonzero" />
                    </svg>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Live Directly-Editable Specimen Stage (exact TypeTester UX) */}
      <div className="svb__tester">
        <div
          className="svb__specimen-stage"
          onClick={() => focusSpecimenAt(previewText.length)}
        >
          <input
            ref={specimenInputRef}
            type="text"
            value={previewText}
            onChange={(e) => {
              setPreviewText(e.target.value);
              setCaretPos(e.target.selectionStart ?? e.target.value.length);
              bumpTypingSolid();
            }}
            onSelect={syncSpecimenCaret}
            onKeyUp={syncSpecimenCaret}
            onFocus={syncSpecimenCaret}
            onBlur={() => setCaretPos(previewText.length)}
            aria-label={t(
              'Поле ввода для тестирования собранного шрифта Super-Veloz',
              'Text input for testing the assembled Super-Veloz font',
            )}
            className="svb__specimen-hidden-input"
            spellCheck={false}
          />

          <div
            className="svb__specimen"
            style={
              {
                '--svb-size': `${previewSize}px`,
                '--svb-track': `${previewTracking.toFixed(3)}em`,
              } as CSSProperties
            }
            aria-live="polite"
          >
            {renderSpecimenChars(previewText.slice(0, clampedCaret), 0)}
            <span
              className={`svb__caret${isTyping ? ' is-solid' : ''}`}
              style={{ height: `${(previewSize * 0.72).toFixed(1)}px` }}
              aria-hidden="true"
            />
            {renderSpecimenChars(previewText.slice(clampedCaret), clampedCaret)}
          </div>
        </div>

        {/* Footer — exact TypeTester typography & controls */}
        <div className="svb__footer">
          <p className="type-tester__copyright">
            {t('Super-Veloz © 1942 Жоан Трошут', 'Super-Veloz © 1942 Joan Trochut')}
          </p>

          <div className="svb__controls">
            <div className="svb__slider-group">
              <label htmlFor={sizeId} className="svb__slider-head">
                <span>{t('Размер', 'Size')}</span>
                <span className="svb__slider-val">{Math.round(previewSize)}px</span>
              </label>
              <input
                id={sizeId}
                type="range"
                min={PREVIEW_SIZE_MIN}
                max={PREVIEW_SIZE_MAX}
                step={1}
                value={previewSize}
                onChange={(e) => setPreviewSize(Number(e.target.value))}
                className="type-tester__range"
                style={{ '--slider-pct': sizePct } as CSSProperties}
              />
            </div>

            <div className="svb__slider-group">
              <label htmlFor={trackingId} className="svb__slider-head">
                <span>{t('Трекинг', 'Tracking')}</span>
                <span className="svb__slider-val">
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
              className="svb__reset-btn"
              onClick={handleResetTester}
              aria-label={t('Сбросить настройки тайптестера', 'Reset type tester settings')}
              title={t('Сбросить', 'Reset')}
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
      </div>

      {/* Floating Drag Ghost when dragging a module from the tray */}
      {trayDrag?.active && (
        <div
          className="svb__drag-ghost"
          style={{
            left: `${trayDrag.clientX}px`,
            top: `${trayDrag.clientY}px`,
          }}
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${trayDrag.mod.w} ${trayDrag.mod.h}`}
            className="svb__drag-ghost-svg"
          >
            <path d={trayDrag.mod.d} fill="currentColor" fillRule="nonzero" />
          </svg>
        </div>
      )}
    </div>
  );
}
