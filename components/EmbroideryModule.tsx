import React, { useState, useRef } from 'react';
import { Part } from '@google/genai';
import { ZoomIn, ZoomOut, X, ArrowLeft } from 'lucide-react';
import FileInput from '../FileInput';
import Button from './common/Button';
import Spinner from './common/Spinner';
import ErrorDisplay from './common/ErrorDisplay';
import { fileToGenerativePart, generateEmbroideryVisualization, generatePhotoshootForPalette } from '../services/geminiService';
import { EmbroideryResult, ColorPalette, GeneratedImage, ModuleProps, Page } from '../types';
import AdvancedColorPicker from './common/AdvancedColorPicker';
import DownloadButton from './common/DownloadButton';

const garmentTypes = ["Kurti", "Top", "Dress", "Pants", "Shirt", "Abaya"];

const EmbroideryModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [embroideryFile, setEmbroideryFile] = useState<File | null>(null);
  const [fabricColor, setFabricColor] = useState<string>('#ffffff');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [garmentType, setGarmentType] = useState<string>(garmentTypes[0]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<EmbroideryResult | null>(null);
  const [embroideryImagePart, setEmbroideryImagePart] = useState<Part | null>(null);
  const [generatingPaletteIndex, setGeneratingPaletteIndex] = useState<number | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const [zoomedImage, setZoomedImage] = useState<GeneratedImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const imageRef = useRef<HTMLImageElement>(null);

  const handleGenerate = async () => {
    if (!embroideryFile) {
      setError('Please upload an embroidery design image.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsLoading(true);
    setResult(null);
    setEmbroideryImagePart(null);

    try {
      const imagePart = await fileToGenerativePart(embroideryFile);
      setEmbroideryImagePart(imagePart);
      const response = await generateEmbroideryVisualization(imagePart, fabricColor, garmentType);
      setResult({
        colorSuggestions: response.colorSuggestions,
        stitchedImage: response.stitchedImage ? { src: `data:image/png;base64,${response.stitchedImage}`, alt: 'Stitched Embroidery Visualization' } : null,
        photoshootImage: response.photoshootImage ? { src: `data:image/png;base64,${response.photoshootImage}`, alt: 'Model Photoshoot' } : null
      });
    } catch (err) {
      const friendlyError = "The AI failed to generate the visualization. This can happen with complex images or high server load. Please try again.";
      setError(friendlyError);
      setRetryAction(() => handleGenerate);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };
  
  const handlePalettePhotoshoot = async (palette: ColorPalette, index: number) => {
    if (!embroideryImagePart) {
      setError('Embroidery image data is missing. Please try the initial generation again.');
      return;
    }
    setError('');
    setRetryAction(null);
    setGeneratingPaletteIndex(index);

    try {
      const newPhotoshootImage = await generatePhotoshootForPalette(embroideryImagePart, fabricColor, palette, garmentType);
      if (newPhotoshootImage) {
        setResult(prevResult => {
          if (!prevResult) return null;
          return {
            ...prevResult,
            photoshootImage: {
              src: `data:image/png;base64,${newPhotoshootImage}`,
              alt: `Model Photoshoot with ${palette.name} palette`
            }
          };
        });
      } else {
        throw new Error('The AI could not generate a new photoshoot image for this palette.');
      }
    } catch (err) {
      const friendlyError = `Failed to generate a photoshoot for the "${palette.name}" palette. The AI may have had trouble with this color combination. Please try again.`;
      setError(friendlyError);
      setRetryAction(() => () => handlePalettePhotoshoot(palette, index));
      console.error(err);
    } finally {
      setGeneratingPaletteIndex(null);
    }
  };

  const handleZoomIn = () => setZoom(z => Math.min(z + 0.2, 5));
  const handleZoomOut = () => setZoom(z => Math.max(z - 0.2, 0.5));
  const resetZoom = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  const handleMouseDown = (e: React.MouseEvent) => {
      if (zoom <= 1 || !imageRef.current) return;
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
      if (!isPanning || zoom <= 1) return;
      e.preventDefault();
      setPan({
          x: e.clientX - panStartRef.current.x,
          y: e.clientY - panStartRef.current.y
      });
  };
  const handleMouseUp = (e: React.MouseEvent) => {
      e.preventDefault();
      setIsPanning(false);
  };
  const handleWheel = (e: React.WheelEvent) => {
      e.preventDefault();
      if (e.deltaY < 0) {
          handleZoomIn();
      } else {
          handleZoomOut();
      }
  };
  const openZoomModal = (image: GeneratedImage) => {
      setZoomedImage(image);
      resetZoom();
  };
  const closeZoomModal = () => {
      setZoomedImage(null);
  };

  return (
    <div className="max-w-7xl mx-auto">
        <button onClick={() => onNavigate(Page.Home)} className="flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 transition-colors mb-6">
            <ArrowLeft size={18} />
            Back to All Tools
        </button>
        <div className="bg-gray-800/50 p-6 sm:p-8 rounded-2xl border border-gray-700 shadow-2xl">
        <div className="mb-8 text-center">
            <h2 className="text-3xl font-bold text-white">Embroidery Color & Visualization</h2>
            <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Upload an embroidery design and pick a fabric color. AI will suggest yarn colors and generate a realistic stitched preview.</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <FileInput onFileChange={setEmbroideryFile} acceptedFileTypes="image/*" label="Upload Embroidery Design" />
            <div className="flex flex-col justify-center items-center gap-3 p-6 bg-gray-800 rounded-lg border-2 border-dashed border-gray-600">
                <label className="font-semibold text-gray-400">Select Fabric Color</label>
                <div className="relative">
                    <button
                        onClick={() => setIsPickerOpen(prev => !prev)}
                        className="w-24 h-12 p-1 bg-gray-700 border border-gray-600 rounded-md cursor-pointer shadow-inner"
                        style={{ backgroundColor: fabricColor }}
                        aria-label={`Current color is ${fabricColor}. Click to open color picker.`}
                    >
                        <span className="font-mono text-xs uppercase mix-blend-difference text-white pointer-events-none">{fabricColor}</span>
                    </button>
                    {isPickerOpen && (
                        <AdvancedColorPicker 
                            color={fabricColor}
                            onChange={setFabricColor}
                            onClose={() => setIsPickerOpen(false)}
                        />
                    )}
                </div>
            </div>
            <div className="flex flex-col justify-center items-center gap-3 p-6 bg-gray-800 rounded-lg border-2 border-dashed border-gray-600">
            <label htmlFor="garmentType" className="font-semibold text-gray-400">Select Garment Type</label>
            <select
                id="garmentType"
                value={garmentType}
                onChange={(e) => setGarmentType(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
                {garmentTypes.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
            </div>
        </div>
        <div className="text-center">
            <Button onClick={handleGenerate} isLoading={isLoading} disabled={!embroideryFile}>
            Generate Visualization
            </Button>
        </div>

        <ErrorDisplay message={error} onRetry={retryAction || undefined} />

        {isLoading && (
            <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
            <Spinner size={48} />
            <p className="text-lg text-indigo-300">AI is creating your design... this involves multiple steps and may take a moment.</p>
            </div>
        )}

        {result && (
            <div className="mt-10">
            <h3 className="text-2xl font-bold text-center mb-6">Results</h3>
            
            {result.photoshootImage && (
                <div className="mb-8 bg-gray-800 p-4 rounded-lg max-w-3xl mx-auto shadow-2xl">
                <div className="flex justify-between items-center mb-3">
                    <h4 className="font-semibold text-lg text-white">Model Photoshoot</h4>
                    <DownloadButton imageUrl={result.photoshootImage.src} fileNamePrefix="model-photoshoot" />
                </div>
                <div className="relative group cursor-pointer" onClick={() => openZoomModal(result.photoshootImage!)}>
                    <img src={result.photoshootImage.src} alt={result.photoshootImage.alt} className="w-full h-auto object-cover rounded-md" />
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-md">
                        <ZoomIn className="text-white" size={48} />
                    </div>
                </div>
                </div>
            )}
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                <div className="bg-gray-800 p-4 rounded-lg">
                <h4 className="font-semibold mb-4 text-lg text-center">Suggested Yarn Palettes</h4>
                <div className="space-y-6">
                    {result.colorSuggestions.palettes.map((palette, index) => (
                        <div key={index} className="p-4 bg-gray-900/50 rounded-lg border border-gray-700 flex flex-col">
                            <div>
                                <h5 className="font-semibold text-center mb-4 text-indigo-300 tracking-wide">{palette.name}</h5>
                                <div className="flex flex-wrap justify-center gap-x-6 gap-y-4">
                                    {palette.colors.map((color, colorIndex) => (
                                        <div key={colorIndex} className="flex flex-col items-center gap-2">
                                            <div 
                                            className="w-16 h-16 rounded-lg border-2 border-gray-500 shadow-lg" 
                                            style={{ backgroundColor: color.hex }}
                                            title={`${color.name} (${color.hex})`}
                                            ></div>
                                            <div className="text-center">
                                            <p className="font-medium text-sm text-gray-200">{color.name}</p>
                                            <p className="font-mono text-xs text-gray-400 uppercase">{color.hex}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="text-center mt-6">
                                <Button
                                    onClick={() => handlePalettePhotoshoot(palette, index)}
                                    isLoading={generatingPaletteIndex === index}
                                    disabled={generatingPaletteIndex !== null}
                                    variant="secondary"
                                    className="w-full sm:w-auto"
                                >
                                    Create Photoshoot with this Palette
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
                </div>
                
                {result.stitchedImage && (
                <div className="bg-gray-800 p-4 rounded-lg">
                    <div className="flex justify-between items-center mb-2">
                    <h4 className="font-semibold text-lg">Stitched Preview (Close-up)</h4>
                    <DownloadButton imageUrl={result.stitchedImage.src} fileNamePrefix="stitched-preview" />
                    </div>
                    <div className="relative group cursor-pointer" onClick={() => openZoomModal(result.stitchedImage!)}>
                    <img src={result.stitchedImage.src} alt={result.stitchedImage.alt} className="w-full h-auto object-cover rounded-md shadow-lg" />
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-md">
                        <ZoomIn className="text-white" size={48} />
                    </div>
                    </div>
                </div>
                )}
            </div>
            </div>
        )}

        {zoomedImage && (
            <div className="fixed inset-0 bg-gray-900/90 backdrop-blur-sm z-50 flex items-center justify-center" onClick={closeZoomModal} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
                <div 
                    className="relative w-[90vw] h-[85vh] overflow-hidden rounded-lg" 
                    onClick={e => e.stopPropagation()}
                    onWheel={handleWheel}
                >
                    <img
                        ref={imageRef}
                        src={zoomedImage.src}
                        alt={zoomedImage.alt}
                        onMouseDown={handleMouseDown}
                        style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
                            cursor: isPanning ? 'grabbing' : (zoom > 1 ? 'grab' : 'default'),
                            transition: isPanning ? 'none' : 'transform 0.1s ease-out',
                        }}
                    />
                </div>
                
                <div className="absolute top-4 right-4 z-10">
                    <button onClick={closeZoomModal} className="p-2 bg-gray-800/80 rounded-full text-white hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-white">
                        <X size={24} />
                    </button>
                </div>
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-gray-800/80 p-2 rounded-xl flex items-center gap-2 z-10">
                    <button onClick={handleZoomOut} className="p-2 rounded-md hover:bg-gray-700 text-white"><ZoomOut size={20} /></button>
                    <button onClick={resetZoom} className="px-4 py-2 rounded-md hover:bg-gray-700 text-sm font-semibold text-white">{Math.round(zoom * 100)}%</button>
                    <button onClick={handleZoomIn} className="p-2 rounded-md hover:bg-gray-700 text-white"><ZoomIn size={20} /></button>
                </div>
            </div>
        )}
      </div>
    </div>
  );
};

export default EmbroideryModule;
