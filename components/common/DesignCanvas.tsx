import React, { useRef, useEffect, useState, useLayoutEffect, useCallback } from 'react';
import { Pencil, Square, Circle, Undo, Redo, Palette, Trash2, Save, Type as TypeIcon, PaintBucket, Star, Flower2, Layers, Eye, EyeOff, GripVertical, Spline, Check, X, SeparatorVertical, SeparatorHorizontal, LayoutGrid, ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import Button from './Button';
import AdvancedColorPicker from './AdvancedColorPicker';

interface DesignCanvasProps {
  baseImageSrc: string;
  onSave: (dataUrl: string) => void;
  canvasMode?: 'sketch' | 'mask';
  title?: string;
}

type DrawingMode = 'pencil' | 'rectangle' | 'circle' | 'text' | 'fill' | 'star' | 'flower' | 'curve';
type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quad';

interface Layer {
  id: string;
  name: string;
  isVisible: boolean;
}

interface CurvePoint {
    x: number;
    y: number;
    isCorner: boolean;
}

const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
};

const DesignCanvas: React.FC<DesignCanvasProps> = ({ baseImageSrc, onSave, canvasMode = 'sketch', title = 'Edit Sketch' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null); // This is the visible canvas
  const mainContextRef = useRef<CanvasRenderingContext2D | null>(null);

  // State for layers and drawing
  const [layers, setLayers] = useState<Layer[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const layerCanvasRefs = useRef<Record<string, HTMLCanvasElement>>({});
  const thumbnailCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  
  // History management
  const history = useRef<Record<string, ImageData[]>>({});
  const historyIndex = useRef<Record<string, number>>({});
  const [undoRedoState, setUndoRedoState] = useState({ canUndo: false, canRedo: false });

  const [isDrawing, setIsDrawing] = useState(false);
  const [mode, setMode] = useState<DrawingMode>('pencil');
  const [strokeColor, setStrokeColor] = useState(canvasMode === 'mask' ? '#FFFFFF' : '#FF0000');
  const [lineWidth, setLineWidth] = useState(5);
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
  const lastPoint = useRef({ x: 0, y: 0 });
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);

  // State for text tool
  const [isTextModalOpen, setIsTextModalOpen] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [textFont, setTextFont] = useState('Arial');
  const [textSize, setTextSize] = useState(24);
  const [textPosition, setTextPosition] = useState<{ x: number; y: number } | null>(null);

  // State for drag-and-drop
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  // State for Curve Tool
  const [curvePoints, setCurvePoints] = useState<CurvePoint[]>([]);
  const curveHistory = useRef<CurvePoint[][]>([[]]);
  const curveHistoryIndex = useRef<number>(0);
  const [isCurveClosed, setIsCurveClosed] = useState(false);
  const [draggedPointIndex, setDraggedPointIndex] = useState<number | null>(null);
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);
  const [mousePosition, setMousePosition] = useState<{x: number, y: number} | null>(null);
  const lastClickTime = useRef(0);
  
  const isFinalizingCurve = useRef(false);

  // State for Zoom and Pan
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0 });
  const POINT_HIT_RADIUS = 8;

  const getMousePos = (e: React.MouseEvent<HTMLCanvasElement> | MouseEvent | React.WheelEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return {
        x: (x - offset.x) / scale,
        y: (y - offset.y) / scale,
    };
  };

  const getTransformedCoordinates = (x: number, y: number, canvas: HTMLCanvasElement | null) => {
    if (!canvas || symmetryMode === 'none' || mode === 'curve') return [{x, y}];
    const { width, height } = canvas;
    const coords = [{x, y}];

    switch (symmetryMode) {
        case 'vertical':
            coords.push({ x: width - x, y });
            break;
        case 'horizontal':
            coords.push({ x, y: height - y });
            break;
        case 'quad':
            coords.push({ x: width - x, y });
            coords.push({ x, y: height - y });
            coords.push({ x: width - x, y: height - y });
            break;
    }
    return coords;
  };

  const updateUndoRedoState = useCallback(() => {
    if (mode === 'curve') {
        setUndoRedoState({
            canUndo: curveHistoryIndex.current > 0,
            canRedo: curveHistoryIndex.current < curveHistory.current.length - 1,
        });
        return;
    }
    if (!activeLayerId) {
        setUndoRedoState({ canUndo: false, canRedo: false });
        return;
    }
    const currentIndex = historyIndex.current[activeLayerId] ?? -1;
    const historyLength = history.current[activeLayerId]?.length ?? 0;

    setUndoRedoState({
        canUndo: currentIndex > 0,
        canRedo: currentIndex < historyLength - 1,
    });
  }, [activeLayerId, mode]);

  useEffect(() => {
    updateUndoRedoState();
  }, [activeLayerId, layers, updateUndoRedoState, curvePoints, mode]);

  const handleFinalizeCurve = useCallback(() => {
    if (curvePoints.length < 2) {
        handleClearCurve();
        return;
    }
    isFinalizingCurve.current = true;
    const ctx = getActiveLayerContext();
    if (ctx) {
        ctx.save();
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = strokeColor;
        drawSpline(ctx, curvePoints, isCurveClosed);
        ctx.stroke();
        ctx.restore();
        saveHistory();
        updateLayerThumbnail(activeLayerId!);
    }
    handleClearCurve();
    setTimeout(() => { isFinalizingCurve.current = false; }, 100);
  }, [curvePoints, isCurveClosed, lineWidth, strokeColor, activeLayerId]);

  useEffect(() => {
    if (mode !== 'curve' && curvePoints.length > 0 && !isFinalizingCurve.current) {
        handleFinalizeCurve();
    }
  }, [mode, curvePoints, handleFinalizeCurve]);

  const saveCurveHistory = (points: CurvePoint[]) => {
    const newHistory = curveHistory.current.slice(0, curveHistoryIndex.current + 1);
    newHistory.push(points);
    curveHistory.current = newHistory;
    curveHistoryIndex.current = newHistory.length - 1;
    updateUndoRedoState();
  };
  
  const getActiveLayerContext = (): CanvasRenderingContext2D | null => {
      if (!activeLayerId) return null;
      const activeCanvas = layerCanvasRefs.current[activeLayerId];
      return activeCanvas ? activeCanvas.getContext('2d') : null;
  }

  const saveHistory = () => {
    const context = getActiveLayerContext();
    if(!context || !activeLayerId) return;
    const activeCanvas = layerCanvasRefs.current[activeLayerId];
    
    const currentHistory = history.current[activeLayerId] || [];
    const currentIndex = historyIndex.current[activeLayerId] ?? -1;

    // If we have undone actions, slice the history to remove the "redo" path
    const newHistory = currentHistory.slice(0, currentIndex + 1);
    
    const newImageData = context.getImageData(0, 0, activeCanvas.width, activeCanvas.height);
    newHistory.push(newImageData);

    history.current[activeLayerId] = newHistory;
    historyIndex.current[activeLayerId] = newHistory.length - 1;
    updateUndoRedoState();
  };
  
  const updateLayerThumbnail = (layerId: string) => {
    if (canvasMode === 'mask') return;
    const layerCanvas = layerCanvasRefs.current[layerId];
    const thumbCanvas = thumbnailCanvasRefs.current[layerId];

    if (layerCanvas && thumbCanvas) {
      const thumbCtx = thumbCanvas.getContext('2d');
      if (thumbCtx) {
        thumbCanvas.width = 48;
        thumbCanvas.height = 36;
        
        // Draw a checkerboard pattern for transparency
        thumbCtx.fillStyle = '#cdd1d5';
        thumbCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
        thumbCtx.fillStyle = '#ffffff';
        const checkerSize = 4;
        for (let y = 0; y < thumbCanvas.height; y += checkerSize) {
          for (let x = 0; x < thumbCanvas.width; x += checkerSize) {
            if (((x / checkerSize) + (y / checkerSize)) % 2 === 0) {
              thumbCtx.fillRect(x, y, checkerSize, checkerSize);
            }
          }
        }
        
        thumbCtx.drawImage(layerCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      }
    }
  };

  // --- CURVE TOOL LOGIC ---

  const drawSpline = (ctx: CanvasRenderingContext2D, points: CurvePoint[], closed: boolean) => {
    if (points.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    const tension = 1; // Use a constant tension for Cardinal spline

    for (let i = 0; i < points.length - 1; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];

        if (p1.isCorner) {
            ctx.lineTo(p2.x, p2.y);
            continue;
        }

        const p0 = i > 0 ? points[i - 1] : p1;
        const p3 = i < points.length - 2 ? points[i + 2] : p2;

        const cp1x = p1.x + (p2.x - p0.x) / 6 * tension;
        const cp1y = p1.y + (p2.y - p0.y) / 6 * tension;

        const cp2x = p2.x - (p3.x - p1.x) / 6 * tension;
        const cp2y = p2.y - (p3.y - p1.y) / 6 * tension;

        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
    
    if (closed && points.length > 2) {
        ctx.closePath();
    }
  };

  const drawCurvePreview = (ctx: CanvasRenderingContext2D) => {
      // Draw the curve
      ctx.save();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = strokeColor;
      drawSpline(ctx, curvePoints, isCurveClosed);
      ctx.stroke();

      // Draw line to mouse if not closed
      if (!isCurveClosed && curvePoints.length > 0 && mousePosition) {
          ctx.beginPath();
          ctx.moveTo(curvePoints[curvePoints.length - 1].x, curvePoints[curvePoints.length - 1].y);
          ctx.lineTo(mousePosition.x, mousePosition.y);
          ctx.strokeStyle = 'rgba(200, 200, 200, 0.5)';
          ctx.stroke();
      }
      ctx.restore();

      // Draw points
      curvePoints.forEach((p, i) => {
          ctx.beginPath();
          if (p.isCorner) {
              ctx.rect(p.x - 4, p.y - 4, 8, 8);
          } else {
              ctx.arc(p.x, p.y, 4, 0, 2 * Math.PI);
          }
          ctx.fillStyle = (i === hoveredPointIndex || i === draggedPointIndex) ? 'cyan' : 'white';
          ctx.fill();
          ctx.strokeStyle = 'black';
          ctx.stroke();
      });
  };

  const handleClearCurve = () => {
      setCurvePoints([]);
      setIsCurveClosed(false);
      curveHistory.current = [[]];
      curveHistoryIndex.current = 0;
      updateUndoRedoState();
  };

  const drawStar = (ctx: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outerRadius: number, innerRadius: number) => {
      let rot = Math.PI / 2 * 3;
      let x = cx;
      let y = cy;
      let step = Math.PI / spikes;

      ctx.beginPath();
      ctx.moveTo(cx, cy - outerRadius);
      for (let i = 0; i < spikes; i++) {
          x = cx + Math.cos(rot) * outerRadius;
          y = cy + Math.sin(rot) * outerRadius;
          ctx.lineTo(x, y);
          rot += step;

          x = cx + Math.cos(rot) * innerRadius;
          y = cy + Math.sin(rot) * innerRadius;
          ctx.lineTo(x, y);
          rot += step;
      }
      ctx.lineTo(cx, cy - outerRadius);
      ctx.closePath();
  }

  const drawFlower = (ctx: CanvasRenderingContext2D, cx: number, cy: number, petals: number, radius: number) => {
      const petalRadius = radius / 2;
      ctx.beginPath();
      for (let i = 0; i < petals; i++) {
          const angle = (i / petals) * 2 * Math.PI;
          const petalX = cx + Math.cos(angle) * petalRadius;
          const petalY = cy + Math.sin(angle) * petalRadius;
          ctx.moveTo(petalX + petalRadius, petalY);
          ctx.arc(petalX, petalY, petalRadius, 0, 2 * Math.PI);
      }
      ctx.closePath();
  }
  
  const drawShape = (ctx: CanvasRenderingContext2D, sPoint: {x: number, y: number}, currentPoint: {x: number, y: number}) => {
    ctx.beginPath();
    const width = currentPoint.x - sPoint.x;
    const height = currentPoint.y - sPoint.y;
    
    switch (mode) {
        case 'rectangle':
            ctx.rect(sPoint.x, sPoint.y, width, height);
            break;
        case 'circle':
            const radius = Math.sqrt(width ** 2 + height ** 2);
            ctx.arc(sPoint.x, sPoint.y, radius, 0, 2 * Math.PI);
            break;
        case 'star':
            const starRadius = Math.sqrt(width ** 2 + height ** 2);
            drawStar(ctx, sPoint.x, sPoint.y, 5, starRadius, starRadius/2);
            break;
        case 'flower':
             const flowerRadius = Math.sqrt(width ** 2 + height ** 2);
            drawFlower(ctx, sPoint.x, sPoint.y, 6, flowerRadius);
            break;
    }
  }

  // Effect to set up canvas, image and initial layer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    mainContextRef.current = canvas.getContext('2d');
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = baseImageSrc;

    image.onload = () => {
      const { clientWidth, clientHeight } = container;
      const aspect = image.naturalWidth / image.naturalHeight;
      let newWidth, newHeight;
      
      if (clientWidth / clientHeight > aspect) {
        newHeight = clientHeight;
        newWidth = newHeight * aspect;
      } else {
        newWidth = clientWidth;
        newHeight = newWidth / aspect;
      }

      canvas.width = newWidth;
      canvas.height = newHeight;
      
      const newLayerId = `layer-${Date.now()}`;
      const newLayerCanvas = document.createElement('canvas');
      newLayerCanvas.width = image.naturalWidth;
      newLayerCanvas.height = image.naturalHeight;
      layerCanvasRefs.current[newLayerId] = newLayerCanvas;

      setLayers([{ id: newLayerId, name: 'Layer 1', isVisible: true }]);
      setActiveLayerId(newLayerId);
      
      const ctx = newLayerCanvas.getContext('2d');
      if (ctx) {
        history.current[newLayerId] = [ctx.getImageData(0, 0, newLayerCanvas.width, newLayerCanvas.height)];
        historyIndex.current[newLayerId] = 0;
      }
      updateUndoRedoState();
      
      if (canvasMode === 'mask') {
          setMode('pencil');
          setStrokeColor('#FFFFFF');
          setLineWidth(20);
      }
    };
    
    const handleResize = () => {
        // Simple resize logic, could be improved to maintain zoom/pan
        if (container && canvas) {
            const { clientWidth, clientHeight } = container;
             const imageElem = new Image();
             imageElem.src = baseImageSrc;
             imageElem.onload = () => {
                const aspect = imageElem.naturalWidth / imageElem.naturalHeight;
                let newWidth, newHeight;
                if (clientWidth / clientHeight > aspect) {
                    newHeight = clientHeight;
                    newWidth = newHeight * aspect;
                } else {
                    newWidth = clientWidth;
                    newHeight = newWidth / aspect;
                }
                canvas.width = newWidth;
                canvas.height = newHeight;
             }
        }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);

  }, [baseImageSrc, canvasMode]);

  // Main drawing effect
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = mainContextRef.current;
    if (!context || !canvas) return;

    context.save();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(scale, 0, 0, scale, offset.x, offset.y);

    const image = new Image();
    image.src = baseImageSrc;
    if (image.complete) {
        const activeCanvas = getActiveLayerContext()?.canvas;
        const naturalWidth = activeCanvas?.width || image.naturalWidth;
        const naturalHeight = activeCanvas?.height || image.naturalHeight;
        
        context.drawImage(image, 0, 0, naturalWidth, naturalHeight);

        layers.forEach(layer => {
            if (layer.isVisible) {
                const layerCanvas = layerCanvasRefs.current[layer.id];
                if (layerCanvas) {
                    context.drawImage(layerCanvas, 0, 0);
                }
            }
        });
        
        if (symmetryMode !== 'none') {
            context.save();
            context.setLineDash([5, 5]);
            context.strokeStyle = 'rgba(200, 200, 200, 0.7)';
            context.lineWidth = 1 / scale;
            if (symmetryMode === 'vertical' || symmetryMode === 'quad') {
                context.beginPath();
                context.moveTo(naturalWidth / 2, 0);
                context.lineTo(naturalWidth / 2, naturalHeight);
                context.stroke();
            }
            if (symmetryMode === 'horizontal' || symmetryMode === 'quad') {
                context.beginPath();
                context.moveTo(0, naturalHeight / 2);
                context.lineTo(naturalWidth, naturalHeight / 2);
                context.stroke();
            }
            context.restore();
        }
        
        if (mode === 'curve') {
          drawCurvePreview(context);
        }
    }
    context.restore();
  }, [layers, baseImageSrc, scale, offset, curvePoints, isCurveClosed, mousePosition, mode, symmetryMode]);

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (e.button === 1 || (e.button === 0 && e.nativeEvent.ctrlKey)) { // Middle mouse button or Ctrl+Click
            setIsPanning(true);
            panStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
            return;
        }

        const { x, y } = getMousePos(e);
        
        if (mode === 'curve') {
            // Check for point drag
            const pointIndex = curvePoints.findIndex(p => Math.sqrt((p.x - x)**2 + (p.y - y)**2) < POINT_HIT_RADIUS / scale);
            if (pointIndex !== -1) {
                setDraggedPointIndex(pointIndex);
                return;
            }
            
            const now = Date.now();
            if (now - lastClickTime.current < 300) { // Double click
                if (curvePoints.length > 2) {
                    setIsCurveClosed(true);
                    saveCurveHistory([...curvePoints]);
                }
            } else {
                 if (!isCurveClosed) {
                    const newPoint: CurvePoint = { x, y, isCorner: e.nativeEvent.altKey };
                    const newPoints = [...curvePoints, newPoint];
                    setCurvePoints(newPoints);
                    saveCurveHistory(newPoints);
                }
            }
            lastClickTime.current = now;
            return;
        }

        setIsDrawing(true);
        setStartPoint({ x, y });
        lastPoint.current = { x, y };

        const ctx = getActiveLayerContext();
        if (!ctx) return;
        
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = strokeColor;
        ctx.fillStyle = strokeColor;

        if (mode === 'pencil') {
            ctx.beginPath();
            getTransformedCoordinates(x, y, ctx.canvas).forEach(p => {
                ctx.moveTo(p.x, p.y);
            });
        } else if (mode === 'text') {
            setTextPosition({x, y});
            setIsTextModalOpen(true);
        }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const pos = getMousePos(e);
        setMousePosition(pos);
        
        if (isPanning) {
            setOffset({
                x: e.clientX - panStart.current.x,
                y: e.clientY - panStart.current.y
            });
            return;
        }

        const ctx = getActiveLayerContext();
        if (!ctx) return;

        if (mode === 'curve') {
            if (draggedPointIndex !== null) {
                const newPoints = [...curvePoints];
                newPoints[draggedPointIndex] = { ...newPoints[draggedPointIndex], x: pos.x, y: pos.y };
                setCurvePoints(newPoints);
            } else {
                const pointIndex = curvePoints.findIndex(p => Math.sqrt((p.x - pos.x)**2 + (p.y - pos.y)**2) < POINT_HIT_RADIUS / scale);
                setHoveredPointIndex(pointIndex !== -1 ? pointIndex : null);
            }
            return;
        }
        
        if (!isDrawing) return;
        
        if (mode === 'pencil') {
            getTransformedCoordinates(lastPoint.current.x, lastPoint.current.y, ctx.canvas).forEach((startP, i) => {
                const endP = getTransformedCoordinates(pos.x, pos.y, ctx.canvas)[i];
                ctx.beginPath();
                ctx.moveTo(startP.x, startP.y);
                ctx.lineTo(endP.x, endP.y);
                ctx.stroke();
            });
            lastPoint.current = pos;
        } else if (['rectangle', 'circle', 'star', 'flower'].includes(mode)) {
            // For shape drawing, we can draw on a temporary canvas and then commit, or redraw the entire layer with the shape preview.
            // For simplicity, we won't show a live preview on mouse move here, the shape appears on mouse up.
        }
    };

    const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
        setIsDrawing(false);
        setIsPanning(false);

        const ctx = getActiveLayerContext();
        if (!ctx) return;

        if (mode === 'curve') {
            if (draggedPointIndex !== null) {
                saveCurveHistory(curvePoints);
                setDraggedPointIndex(null);
            }
            return;
        }

        const { x, y } = getMousePos(e);
        
        getTransformedCoordinates(startPoint.x, startPoint.y, ctx.canvas).forEach((sP, i) => {
            const eP = getTransformedCoordinates(x, y, ctx.canvas)[i];
            
            if (['rectangle', 'circle', 'star', 'flower'].includes(mode)) {
                drawShape(ctx, sP, eP);
                ctx.fill();
            }
        });

        if (mode === 'fill') {
            // Flood fill is complex, especially with anti-aliasing. A simple version:
            floodFill(ctx, Math.round(x), Math.round(y), hexToRgb(strokeColor));
        }
        
        saveHistory();
        updateLayerThumbnail(activeLayerId!);
    };
    
    const floodFill = (ctx: CanvasRenderingContext2D, x: number, y: number, fillColor: {r:number, g:number, b:number} | null) => {
        if (!fillColor) return;
        
        const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        const { width, height } = imageData;
        const data = imageData.data;
        const stack = [[x, y]];
        const startIndex = (y * width + x) * 4;
        const startColor = [data[startIndex], data[startIndex + 1], data[startIndex + 2], data[startIndex + 3]];

        if (startColor[0] === fillColor.r && startColor[1] === fillColor.g && startColor[2] === fillColor.b) {
            return; // Clicked on same color
        }

        while (stack.length) {
            const [cx, cy] = stack.pop()!;
            if (cx < 0 || cx >= width || cy < 0 || cy >= height) continue;

            const index = (cy * width + cx) * 4;
            if (data[index] === startColor[0] && data[index + 1] === startColor[1] && data[index + 2] === startColor[2] && data[index + 3] === startColor[3]) {
                data[index] = fillColor.r;
                data[index + 1] = fillColor.g;
                data[index + 2] = fillColor.b;
                data[index + 3] = 255;
                
                stack.push([cx + 1, cy]);
                stack.push([cx - 1, cy]);
                stack.push([cx, cy + 1]);
                stack.push([cx, cy - 1]);
            }
        }
        ctx.putImageData(imageData, 0, 0);
    }
    
    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        e.preventDefault();
        const { x, y } = getMousePos(e);
        const zoom = e.deltaY > 0 ? 0.9 : 1.1;
        
        const newScale = Math.max(0.1, Math.min(scale * zoom, 10));
        
        const newOffsetX = offset.x - (x - (x / scale) * newScale - (offset.x / scale) * newScale);
        const newOffsetY = offset.y - (y - (y / scale) * newScale - (offset.y / scale) * newScale);
        
        setOffset({
            x: offset.x - (e.clientX - offset.x) * (zoom - 1),
            y: offset.y - (e.clientY - offset.y) * (zoom - 1)
        });
        setScale(scale * zoom);
    };
    
    const resetZoomPan = () => {
        setScale(1);
        setOffset({ x: 0, y: 0 });
    };

    const handleSave = () => {
        const activeCanvas = getActiveLayerContext()?.canvas;
        if (!activeCanvas) return;
        
        const saveCanvas = document.createElement('canvas');
        saveCanvas.width = activeCanvas.width;
        saveCanvas.height = activeCanvas.height;
        const saveCtx = saveCanvas.getContext('2d');
        if (!saveCtx) return;

        if (canvasMode === 'mask') {
            saveCtx.fillStyle = '#000000';
            saveCtx.fillRect(0, 0, saveCanvas.width, saveCanvas.height);
        } else {
             const image = new Image();
             image.src = baseImageSrc;
             saveCtx.drawImage(image, 0, 0);
        }

        layers.forEach(layer => {
            if (layer.isVisible) {
                const layerCanvas = layerCanvasRefs.current[layer.id];
                if (layerCanvas) {
                    saveCtx.drawImage(layerCanvas, 0, 0);
                }
            }
        });
        onSave(saveCanvas.toDataURL('image/png'));
    };
    
    const handleUndo = () => {
        if (mode === 'curve') {
             if (curveHistoryIndex.current > 0) {
                curveHistoryIndex.current--;
                const prevPoints = curveHistory.current[curveHistoryIndex.current];
                setCurvePoints(prevPoints);
                setIsCurveClosed(false); // Can't easily know if previous state was closed
                updateUndoRedoState();
            }
            return;
        }
        if (!activeLayerId) return;
        const currentIndex = historyIndex.current[activeLayerId];
        if (currentIndex > 0) {
            const newIndex = currentIndex - 1;
            historyIndex.current[activeLayerId] = newIndex;
            const imageData = history.current[activeLayerId][newIndex];
            const ctx = getActiveLayerContext();
            if (ctx) {
                ctx.putImageData(imageData, 0, 0);
                updateLayerThumbnail(activeLayerId);
            }
            updateUndoRedoState();
        }
    };
    
    const handleRedo = () => {
        if (mode === 'curve') {
            if (curveHistoryIndex.current < curveHistory.current.length - 1) {
                curveHistoryIndex.current++;
                const nextPoints = curveHistory.current[curveHistoryIndex.current];
                setCurvePoints(nextPoints);
                updateUndoRedoState();
            }
            return;
        }
        if (!activeLayerId) return;
        const currentIndex = historyIndex.current[activeLayerId];
        const historyLength = history.current[activeLayerId].length;
        if (currentIndex < historyLength - 1) {
            const newIndex = currentIndex + 1;
            historyIndex.current[activeLayerId] = newIndex;
            const imageData = history.current[activeLayerId][newIndex];
            const ctx = getActiveLayerContext();
            if (ctx) {
                ctx.putImageData(imageData, 0, 0);
                updateLayerThumbnail(activeLayerId);
            }
            updateUndoRedoState();
        }
    };
    
    const handleClearLayer = () => {
        const ctx = getActiveLayerContext();
        if (ctx) {
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            saveHistory();
            updateLayerThumbnail(activeLayerId!);
        }
    };
    
    // LAYER MANAGEMENT
    const addLayer = () => {
        const activeCanvas = getActiveLayerContext()?.canvas;
        if (!activeCanvas) return;
        
        const newLayerId = `layer-${Date.now()}`;
        const newLayerCanvas = document.createElement('canvas');
        newLayerCanvas.width = activeCanvas.width;
        newLayerCanvas.height = activeCanvas.height;
        layerCanvasRefs.current[newLayerId] = newLayerCanvas;
        
        const newLayer: Layer = { id: newLayerId, name: `Layer ${layers.length + 1}`, isVisible: true };
        const newLayers = [...layers, newLayer];
        setLayers(newLayers);
        setActiveLayerId(newLayerId);
        
        const ctx = newLayerCanvas.getContext('2d');
        if(ctx) {
            history.current[newLayerId] = [ctx.getImageData(0,0,newLayerCanvas.width, newLayerCanvas.height)];
            historyIndex.current[newLayerId] = 0;
        }
    };

    const deleteLayer = (layerId: string) => {
        if (layers.length <= 1) return; // Cannot delete the last layer
        
        const newLayers = layers.filter(l => l.id !== layerId);
        setLayers(newLayers);
        
        if (activeLayerId === layerId) {
            setActiveLayerId(newLayers[newLayers.length - 1].id);
        }
        
        delete layerCanvasRefs.current[layerId];
        delete history.current[layerId];
        delete historyIndex.current[layerId];
    };
    
    const toggleLayerVisibility = (layerId: string) => {
        setLayers(layers.map(l => l.id === layerId ? { ...l, isVisible: !l.isVisible } : l));
    };

    const handleDrawText = () => {
        const ctx = getActiveLayerContext();
        if (!ctx || !textPosition) return;
        
        ctx.font = `${textSize}px ${textFont}`;
        ctx.fillStyle = strokeColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        getTransformedCoordinates(textPosition.x, textPosition.y, ctx.canvas).forEach(p => {
             ctx.fillText(textInput, p.x, p.y);
        });
       
        saveHistory();
        updateLayerThumbnail(activeLayerId!);
        setIsTextModalOpen(false);
        setTextInput('');
    };

  const ToolButton = ({ modeName, icon, title }: {modeName: DrawingMode, icon: React.ReactNode, title: string}) => (
    <button
      onClick={() => setMode(modeName)}
      className={`p-2 rounded-md ${mode === modeName ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'} disabled:opacity-50 disabled:cursor-not-allowed`}
      title={title}
      disabled={canvasMode === 'mask' && !['pencil', 'fill', 'rectangle', 'circle'].includes(modeName)}
    >
      {icon}
    </button>
  );

  const SymmetryButton = ({ symmMode, icon, title }: {symmMode: SymmetryMode, icon: React.ReactNode, title: string}) => (
      <button
          onClick={() => setSymmetryMode(symmMode)}
          className={`p-2 rounded-md ${symmetryMode === symmMode ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'} disabled:opacity-50 disabled:cursor-not-allowed`}
          title={title}
          disabled={mode === 'curve'}
      >
          {icon}
      </button>
  );

  return (
    <div className="w-full h-full flex flex-col bg-gray-900">
      {isTextModalOpen && (
        <div className="absolute inset-0 bg-black/50 z-30 flex items-center justify-center">
            <div className="bg-gray-800 p-6 rounded-lg shadow-xl border border-gray-700 space-y-4">
                <h3 className="text-lg font-semibold">Enter Text</h3>
                <input type="text" value={textInput} onChange={e => setTextInput(e.target.value)} className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500"/>
                <div className="flex gap-4">
                    <input type="number" value={textSize} onChange={e => setTextSize(parseInt(e.target.value, 10))} className="w-20 bg-gray-700 p-2 rounded-md border border-gray-600"/>
                    <select value={textFont} onChange={e => setTextFont(e.target.value)} className="bg-gray-700 p-2 rounded-md border border-gray-600">
                        <option>Arial</option>
                        <option>Verdana</option>
                        <option>Times New Roman</option>
                        <option>Courier New</option>
                    </select>
                </div>
                <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setIsTextModalOpen(false)}>Cancel</Button>
                    <Button onClick={handleDrawText}>Add Text</Button>
                </div>
            </div>
        </div>
      )}
      {/* Top Toolbar */}
      <div className="flex-shrink-0 bg-gray-800 p-2 flex items-center justify-between gap-2 border-b border-gray-700 z-10">
        <div className="flex items-center gap-2">
            <ToolButton modeName="pencil" icon={<Pencil size={20}/>} title="Pencil"/>
            <ToolButton modeName="curve" icon={<Spline size={20}/>} title="Curve Tool"/>
            <ToolButton modeName="rectangle" icon={<Square size={20}/>} title="Rectangle"/>
            <ToolButton modeName="circle" icon={<Circle size={20}/>} title="Circle"/>
            <ToolButton modeName="star" icon={<Star size={20}/>} title="Star"/>
            <ToolButton modeName="flower" icon={<Flower2 size={20}/>} title="Flower"/>
            <ToolButton modeName="text" icon={<TypeIcon size={20}/>} title="Text"/>
            <ToolButton modeName="fill" icon={<PaintBucket size={20}/>} title="Fill"/>
            <div className="w-px h-6 bg-gray-600 mx-2"></div>
            <div className="relative">
                <button
                    onClick={() => setIsColorPickerOpen(p => !p)}
                    className="p-2 rounded-md bg-gray-700"
                    title="Stroke Color"
                >
                    <Palette size={20} style={{ color: strokeColor }}/>
                </button>
                 {isColorPickerOpen && (
                    <AdvancedColorPicker
                        color={strokeColor}
                        onChange={setStrokeColor}
                        onClose={() => setIsColorPickerOpen(false)}
                    />
                )}
            </div>
            <div className="flex items-center gap-1 bg-gray-700 p-1 rounded-md">
              <label htmlFor="lineWidth" className="text-xs text-gray-400 ml-1">Size:</label>
              <input
                id="lineWidth"
                type="range"
                min="1"
                max="100"
                value={lineWidth}
                onChange={(e) => setLineWidth(parseInt(e.target.value, 10))}
                className="w-24"
              />
            </div>
             <div className="w-px h-6 bg-gray-600 mx-2"></div>
            <SymmetryButton symmMode="none" icon={<X size={20} />} title="No Symmetry" />
            <SymmetryButton symmMode="vertical" icon={<SeparatorVertical size={20} />} title="Vertical Symmetry" />
            <SymmetryButton symmMode="horizontal" icon={<SeparatorHorizontal size={20} />} title="Horizontal Symmetry" />
            <SymmetryButton symmMode="quad" icon={<LayoutGrid size={20} />} title="Quad Symmetry" />
        </div>

        <div className="flex items-center gap-2">
          {mode === 'curve' && (
             <Button variant="secondary" onClick={handleFinalizeCurve} disabled={curvePoints.length < 2} className="px-3 py-1 text-sm h-auto"><Check size={16}/> Finalize</Button>
          )}
          <button onClick={handleUndo} disabled={!undoRedoState.canUndo} className="p-2 rounded-md bg-gray-700 text-gray-300 hover:bg-gray-600 disabled:opacity-50"><Undo size={20}/></button>
          <button onClick={handleRedo} disabled={!undoRedoState.canRedo} className="p-2 rounded-md bg-gray-700 text-gray-300 hover:bg-gray-600 disabled:opacity-50"><Redo size={20}/></button>
          <button onClick={handleClearLayer} disabled={!activeLayerId} className="p-2 rounded-md bg-gray-700 text-gray-300 hover:bg-gray-600 disabled:opacity-50"><Trash2 size={20}/></button>
           <div className="w-px h-6 bg-gray-600 mx-2"></div>
          <Button onClick={handleSave} className="px-4 py-2 text-sm h-auto"><Save size={16}/> {canvasMode === 'mask' ? 'Confirm Area' : 'Save Changes'}</Button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Main canvas area */}
        <div ref={containerRef} className="flex-1 relative bg-gray-900 overflow-hidden cursor-crosshair" onWheel={handleWheel}>
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${isPanning ? 'cursor-grabbing' : ''}`}
          />
           <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-gray-800/80 p-1 rounded-lg">
                <button onClick={() => setScale(s => s * 0.9)} className="p-1.5 hover:bg-gray-700 rounded"><ZoomOut size={18} /></button>
                <button onClick={resetZoomPan} className="px-2 text-xs font-semibold hover:bg-gray-700 rounded">{Math.round(scale * 100)}%</button>
                <button onClick={() => setScale(s => s * 1.1)} className="p-1.5 hover:bg-gray-700 rounded"><ZoomIn size={18} /></button>
            </div>
        </div>

        {/* Layers Panel */}
        {canvasMode === 'sketch' && (
        <div className="w-64 flex-shrink-0 bg-gray-800 border-l border-gray-700 flex flex-col">
            <div className="p-2 border-b border-gray-700 flex justify-between items-center">
                <h3 className="font-semibold text-sm">Layers</h3>
                <button onClick={addLayer} className="p-1 rounded-md bg-gray-700 text-gray-300 hover:bg-gray-600"><Layers size={16}/></button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {layers.slice().reverse().map((layer, index) => (
                <div
                  key={layer.id}
                  onClick={() => setActiveLayerId(layer.id)}
                  className={`flex items-center gap-2 p-2 cursor-pointer border-b border-gray-700 ${activeLayerId === layer.id ? 'bg-indigo-900/50' : 'hover:bg-gray-700/50'}`}
                >
                  <button onClick={(e) => { e.stopPropagation(); toggleLayerVisibility(layer.id); }} className="p-1">
                    {layer.isVisible ? <Eye size={16}/> : <EyeOff size={16} className="text-gray-500"/>}
                  </button>
                  <canvas ref={ref => { thumbnailCanvasRefs.current[layer.id] = ref; }} width="48" height="36" className="bg-white rounded-sm border border-gray-600"></canvas>
                  <span className="flex-1 text-sm truncate">{layer.name}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); if (window.confirm('Are you sure you want to delete this layer?')) deleteLayer(layer.id); }}
                    disabled={layers.length <= 1}
                    className="p-1 text-gray-400 hover:text-red-400 disabled:opacity-30"
                  >
                    <Trash2 size={16}/>
                  </button>
                </div>
              ))}
            </div>
        </div>
        )}
      </div>
    </div>
  );
};

export default DesignCanvas;
