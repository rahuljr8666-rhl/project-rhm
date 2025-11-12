import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { PatternData, PatternPiece } from '../types';
import { MousePointer, Pen, Scissors, Ruler, Plus, Milestone, Text, ZoomIn, ZoomOut, Move, Download, FileJson, Save, GripVertical } from 'lucide-react';
import Button from './common/Button';

interface PatternEditorProps {
    initialData: PatternData;
    garmentImage: File | null;
    onSaveAndExit: (data: PatternData) => void;
}

type Tool = 'select' | 'pen' | 'seam' | 'measure' | 'notch' | 'text' | 'pan';

const PatternEditor: React.FC<PatternEditorProps> = ({ initialData, garmentImage, onSaveAndExit }) => {
    const [patternData, setPatternData] = useState<PatternData>(initialData);
    const [activePieceId, setActivePieceId] = useState<string | null>(initialData.pieces[0]?.id || null);
    const [activeTool, setActiveTool] = useState<Tool>('select');
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 50, y: 50 }); // Initial pan to center the piece
    const [isPanning, setIsPanning] = useState(false);
    const panStartRef = useRef({ x: 0, y: 0 });

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const garmentImagePreview = garmentImage ? URL.createObjectURL(garmentImage) : null;

    const getActivePiece = (): PatternPiece | undefined => {
        return patternData.pieces.find(p => p.id === activePieceId);
    };

    const getCursorForTool = (tool: Tool): string => {
        switch (tool) {
            case 'select': return 'default';
            case 'pen': return 'crosshair';
            case 'seam': return 'copy';
            case 'measure': return 'crosshair';
            case 'notch': return 'cell';
            case 'text': return 'text';
            case 'pan': return isPanning ? 'grabbing' : 'grab';
            default: return 'default';
        }
    };

    // Main drawing loop
    useLayoutEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!ctx || !canvas) return;
        
        const activePiece = getActivePiece();

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // --- Draw Grid ---
        ctx.save();
        ctx.strokeStyle = '#4A5568'; // gray-700
        ctx.lineWidth = 0.5;
        const gridSize = 50 * zoom;
        const offsetX = pan.x % gridSize;
        const offsetY = pan.y % gridSize;

        for (let x = offsetX; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = offsetY; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
        ctx.restore();

        if (activePiece) {
            ctx.save();
            ctx.translate(pan.x, pan.y);
            ctx.scale(zoom, zoom);

            // --- Draw Piece Path ---
            const path = new Path2D(activePiece.path);
            ctx.fillStyle = '#2D3748'; // gray-800
            ctx.strokeStyle = '#A0AEC0'; // gray-400
            ctx.lineWidth = 2 / zoom;
            ctx.fill(path);
            ctx.stroke(path);

            // --- Draw Grainline ---
            if (activePiece.grainline && activePiece.grainline.start && activePiece.grainline.end) {
                ctx.save();
                ctx.strokeStyle = '#FBBF24'; // amber-400
                ctx.lineWidth = 1.5 / zoom;
                ctx.beginPath();
                ctx.moveTo(activePiece.grainline.start.x, activePiece.grainline.start.y);
                ctx.lineTo(activePiece.grainline.end.x, activePiece.grainline.end.y);
                // Arrow heads
                const angle = Math.atan2(activePiece.grainline.end.y - activePiece.grainline.start.y, activePiece.grainline.end.x - activePiece.grainline.start.x);
                ctx.moveTo(activePiece.grainline.end.x, activePiece.grainline.end.y);
                ctx.lineTo(activePiece.grainline.end.x - 10 / zoom * Math.cos(angle - Math.PI / 6), activePiece.grainline.end.y - 10 / zoom * Math.sin(angle - Math.PI / 6));
                ctx.moveTo(activePiece.grainline.end.x, activePiece.grainline.end.y);
                ctx.lineTo(activePiece.grainline.end.x - 10 / zoom * Math.cos(angle + Math.PI / 6), activePiece.grainline.end.y - 10 / zoom * Math.sin(angle + Math.PI / 6));
                ctx.stroke();
                ctx.restore();
            }

            // --- Draw Annotations ---
            activePiece.annotations?.forEach(ann => {
                if (ann.position) {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.font = `${14 / zoom}px sans-serif`;
                    ctx.fillText(ann.text, ann.position.x, ann.position.y);
                }
            });

            ctx.restore();
        }

    }, [patternData, activePieceId, zoom, pan]);
    
    // Resize handler
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const parent = canvas.parentElement;
        if(!parent) return;

        const resizeObserver = new ResizeObserver(entries => {
            for(let entry of entries) {
                const { width, height } = entry.contentRect;
                canvas.width = width;
                canvas.height = height;
            }
        });
        resizeObserver.observe(parent);
        return () => resizeObserver.disconnect();
    }, []);

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (e.button === 1 || activeTool === 'pan') {
            setIsPanning(true);
            panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }
    };
    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (isPanning) {
            setPan({
                x: e.clientX - panStartRef.current.x,
                y: e.clientY - panStartRef.current.y
            });
        }
    };
    const handleMouseUp = () => {
        setIsPanning(false);
    };
     const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        const scaleAmount = 1.1;
        const newZoom = e.deltaY > 0 ? zoom / scaleAmount : zoom * scaleAmount;
        setZoom(Math.max(0.1, Math.min(newZoom, 10)));
    };
    
    const handleExportSVG = () => {
        const activePiece = getActivePiece();
        if(!activePiece) return;
        
        const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
            <path d="${activePiece.path}" fill="none" stroke="black" stroke-width="1"/>
        </svg>`;
        
        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${activePiece.name.replace(/\s+/g, '_')}.svg`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const ToolButton = ({ tool, icon, label }: { tool: Tool, icon: React.ReactNode, label: string }) => (
        <button
            onClick={() => setActiveTool(tool)}
            className={`flex items-center gap-3 w-full p-3 rounded-lg transition-colors ${activeTool === tool ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700'}`}
            title={label}
        >
            {icon}
            <span className="font-semibold">{label}</span>
        </button>
    );

    return (
        <div className="fixed inset-0 bg-gray-900 text-white flex flex-col z-50">
            {/* Header */}
            <header className="flex-shrink-0 h-16 bg-gray-800/50 border-b border-gray-700 flex items-center justify-between px-4">
                <div>
                    <h2 className="text-xl font-bold">Pattern Editor</h2>
                    <p className="text-sm text-gray-400">{initialData.garmentType} - Size: {initialData.size}</p>
                </div>
                <div className="flex items-center gap-4">
                     <Button variant="secondary" className="h-auto py-2 px-4"><FileJson size={16} /> Calculate Yield</Button>
                     <Button onClick={handleExportSVG} className="h-auto py-2 px-4"><Download size={16} /> Export SVG</Button>
                    <Button onClick={() => onSaveAndExit(patternData)} variant="secondary" className="h-auto py-2 px-4"><Save size={16} /> Save & Exit</Button>
                </div>
            </header>
            
            <div className="flex-1 flex overflow-hidden">
                {/* Toolbar */}
                <aside className="w-60 bg-gray-800 p-4 space-y-2 border-r border-gray-700">
                    <ToolButton tool="select" icon={<MousePointer size={20}/>} label="Select" />
                    <ToolButton tool="pen" icon={<Pen size={20}/>} label="Edit Path" />
                    <ToolButton tool="seam" icon={<Plus size={20}/>} label="Seam Allowance" />
                    <ToolButton tool="measure" icon={<Ruler size={20}/>} label="Measure" />
                    <ToolButton tool="notch" icon={<Milestone size={20}/>} label="Add Notch" />
                    <ToolButton tool="text" icon={<Text size={20}/>} label="Annotate" />
                    <ToolButton tool="pan" icon={<Move size={20}/>} label="Pan" />
                </aside>

                {/* Canvas */}
                <main className="flex-1 relative bg-gray-900">
                    <div className="absolute inset-0 w-full h-full" style={{ cursor: getCursorForTool(activeTool) }}>
                        <canvas
                            ref={canvasRef}
                            onMouseDown={handleMouseDown}
                            onMouseMove={handleMouseMove}
                            onMouseUp={handleMouseUp}
                            onMouseLeave={handleMouseUp}
                            onWheel={handleWheel}
                        />
                    </div>
                    <div className="absolute top-2 left-2 bg-gray-800/80 p-1 rounded-lg flex items-center gap-1">
                        <button onClick={() => setZoom(z => Math.max(0.1, z - 0.1))} className="p-2 hover:bg-gray-700 rounded"><ZoomOut size={18} /></button>
                        <span className="px-2 text-sm w-16 text-center">{Math.round(zoom * 100)}%</span>
                        <button onClick={() => setZoom(z => Math.min(10, z + 0.1))} className="p-2 hover:bg-gray-700 rounded"><ZoomIn size={18} /></button>
                    </div>
                </main>

                {/* Properties & Pieces Panel */}
                <aside className="w-72 bg-gray-800 border-l border-gray-700 flex flex-col">
                     <div className="p-4 border-b border-gray-700">
                        <h3 className="font-bold text-lg mb-2">Pattern Pieces</h3>
                        {garmentImagePreview && <img src={garmentImagePreview} alt="Original Garment" className="rounded-md mb-2 w-full object-cover max-h-32" />}
                     </div>
                     <div className="flex-1 overflow-y-auto">
                        {patternData.pieces.map(piece => (
                            <button
                                key={piece.id}
                                onClick={() => setActivePieceId(piece.id)}
                                className={`flex items-center w-full text-left p-3 gap-3 border-b border-gray-700 ${activePieceId === piece.id ? 'bg-indigo-900/50' : 'hover:bg-gray-700/50'}`}
                            >
                                <GripVertical size={20} className="text-gray-500" />
                                <div className="flex-1">
                                    <p className="font-semibold">{piece.name}</p>
                                    <p className="text-xs text-gray-400">Cut: {piece.cut}{piece.onFold ? ' on fold' : ''}</p>
                                </div>
                                <Scissors size={18} className="text-gray-400" />
                            </button>
                        ))}
                     </div>
                     <div className="p-4 border-t border-gray-700">
                         <h3 className="font-bold text-lg mb-4">Properties</h3>
                         {getActivePiece() ? (
                            <div className="space-y-3 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-gray-400">Name</span>
                                    <span>{getActivePiece()?.name}</span>
                                </div>
                                 <div className="flex justify-between">
                                    <span className="text-gray-400">ID</span>
                                    <span className="font-mono text-xs">{getActivePiece()?.id}</span>
                                </div>
                                 <div className="flex justify-between">
                                    <span className="text-gray-400">Units</span>
                                    <span>{patternData.units}</span>
                                </div>
                            </div>
                         ) : (
                            <p className="text-sm text-gray-500">No piece selected.</p>
                         )}
                     </div>
                </aside>
            </div>
        </div>
    );
};

export default PatternEditor;