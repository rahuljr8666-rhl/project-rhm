import React, { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, X, ArrowLeft } from 'lucide-react';
import FileInput from '../FileInput';
import Button from './common/Button';
import Spinner from './common/Spinner';
import ErrorDisplay from './common/ErrorDisplay';
import { fileToGenerativePart, recolorGarment, generateRecolorPhotoshoot } from '../services/geminiService';
import { RecolorResult, GeneratedImage, ModuleProps, Page } from '../types';
import AdvancedColorPicker from './common/AdvancedColorPicker';
import DownloadButton from './common/DownloadButton';

const RecolorModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [garmentFile, setGarmentFile] = useState<File | null>(null);
  const [targetColor, setTargetColor] = useState<string>('#4338CA');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isRecolorLoading, setIsRecolorLoading] = useState<boolean>(false);
  const [isPhotoshootLoading, setIsPhotoshootLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<RecolorResult | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const [zoomedImage, setZoomedImage] = useState<GeneratedImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const imageRef = useRef<HTMLImageElement>(null);

  const handleRecolor = async () => {
    if (!garmentFile) {
      setError('Please upload a garment photo.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsRecolorLoading(true);
    setResult(null);

    try {
      const garmentImagePart = await fileToGenerativePart(garmentFile);
      const response = await recolorGarment(garmentImagePart);
      setResult({
        recoloredImages: response.recoloredImages.map((img, i) => ({
          src: `data:image/png;base64,${img}`,
          alt: `Recolored Garment ${i + 1}`
        })),
        colorSuggestions: response.colorSuggestions,
      });
    } catch (err) {
      const friendlyError = "The AI couldn't generate new color variations. The uploaded image might be too complex. Please try again or use a different photo.";
      setError(friendlyError);
      setRetryAction(() => handleRecolor);
      console.error(err);
    } finally {
      setIsRecolorLoading(false);
    }
  };

  const handleGeneratePhotoshoot = async () => {
    if (!garmentFile) {
      setError('Please upload a garment photo.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsPhotoshootLoading(true);
    setResult(prev => prev ? { ...prev, photoshootImage: null } : null);

    try {
        const garmentImagePart = await fileToGenerativePart(garmentFile);
        const response = await generateRecolorPhotoshoot(garmentImagePart, targetColor);
        
        if (!response) {
            throw new Error('AI could not generate a photoshoot for this image and color.');
        }

        setResult(prevResult => ({
            recoloredImages: prevResult?.recoloredImages || [],
            colorSuggestions: prevResult?.colorSuggestions || '',
            photoshootImage: { src: `data:image/png;base64,${response}`, alt: `Model photoshoot in ${targetColor}` }
        }));
    } catch (err) {
        const friendlyError = `The AI failed to generate a photoshoot for the color ${targetColor}. This can sometimes happen with unusual colors or complex garments. Please try again.`;
        setError(friendlyError);
        setRetryAction(() => handleGeneratePhotoshoot);
        console.error(err);
    } finally {
        setIsPhotoshootLoading(false);
    }
  };
  
  const isLoading = isRecolorLoading || isPhotoshootLoading;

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
                <h2 className="text-3xl font-bold text-white">Garment Recoloring & Photoshoot</h2>
                <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Upload a garment, pick a color, and generate a realistic model photoshoot. Or, let AI suggest new color variations.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <FileInput onFileChange={setGarmentFile} acceptedFileTypes="image/*" label="Upload Garment Photo" />
                <div className="flex flex-col justify-center items-center gap-3 p-6 bg-gray-800 rounded-lg border-2 border-dashed border-gray-600">
                    <label className="font-semibold text-gray-400">Select Target Color</label>
                    <div className="relative">
                        <button
                            onClick={() => setIsPickerOpen(prev => !prev)}
                            className="w-24 h-12 p-1 bg-gray-700 border border-gray-600 rounded-md cursor-pointer shadow-inner"
                            style={{ backgroundColor: targetColor }}
                            aria-label={`Current color is ${targetColor}. Click to open color picker.`}
                        >
                            <span className="font-mono text-xs uppercase mix-blend-difference text-white pointer-events-none">{targetColor}</span>
                        </button>
                        {isPickerOpen && (
                            <AdvancedColorPicker 
                                color={targetColor}
                                onChange={setTargetColor}
                                onClose={() => setIsPickerOpen(false)}
                            />
                        )}
                    </div>
                </div>
            </div>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
                <Button onClick={handleGeneratePhotoshoot} isLoading={isPhotoshootLoading} disabled={!garmentFile || isLoading}>
                Generate Photoshoot
                </Button>
                <Button onClick={handleRecolor} isLoading={isRecolorLoading} disabled={!garmentFile || isLoading} variant="secondary">
                Suggest Color Variations
                </Button>
            </div>

            <ErrorDisplay message={error} onRetry={retryAction || undefined} />
            
            {isLoading && (
                <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
                <Spinner size={48} />
                {isPhotoshootLoading && <p className="text-lg text-indigo-300">Generating your photoshoot, please wait...</p>}
                {isRecolorLoading && <p className="text-lg text-indigo-300">AI is trying on new colors...</p>}
                </div>
            )}

            {result?.photoshootImage && (
                <div className="mt-10">
                    <div className="flex justify-between items-center mb-6 max-w-2xl mx-auto">
                    <h3 className="text-2xl font-bold">Generated Photoshoot</h3>
                    {result.photoshootImage && <DownloadButton imageUrl={result.photoshootImage.src} fileNamePrefix="recolored-photoshoot" />}
                    </div>
                    <div className="max-w-2xl mx-auto bg-gray-800 p-4 rounded-lg shadow-2xl">
                    <div className="relative group cursor-pointer" onClick={() => openZoomModal(result.photoshootImage!)}>
                        <img src={result.photoshootImage.src} alt={result.photoshootImage.alt} className="w-full h-auto object-cover rounded-md" />
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-md">
                            <ZoomIn className="text-white" size={48} />
                        </div>
                    </div>
                    </div>
                </div>
                )}

            {result && result.recoloredImages.length > 0 && (
                <div className="mt-10">
                <h3 className="text-2xl font-bold text-center mb-6">Generated Color Variations</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {result.recoloredImages.map((image, index) => (
                    <div key={index} className="bg-gray-800 p-3 rounded-lg shadow-lg flex flex-col gap-3">
                        <div className="relative group cursor-pointer" onClick={() => openZoomModal(image)}>
                        <img src={image.src} alt={image.alt} className="w-full h-auto object-cover rounded-md" />
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-md">
                            <ZoomIn className="text-white" size={48} />
                        </div>
                        </div>
                        <div className="flex justify-center">
                            <DownloadButton imageUrl={image.src} fileNamePrefix={`color-variation-${index+1}`} />
                        </div>
                    </div>
                    ))}
                </div>
                <div className="mt-8 bg-gray-800 p-4 rounded-lg">
                    <h4 className="font-semibold mb-4 text-lg text-center">Suggested Colors</h4>
                    <p className="text-center text-gray-300">{result.colorSuggestions}</p>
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

export default RecolorModule;
