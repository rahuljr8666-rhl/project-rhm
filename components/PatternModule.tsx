import React, { useState, useEffect } from 'react';
import { Shirt, ArrowLeft, Edit, Percent, Download } from 'lucide-react';
import { Part } from '@google/genai';
import FileInput from '../FileInput';
import Button from './common/Button';
import Spinner from './common/Spinner';
import ErrorDisplay from './common/ErrorDisplay';
import { fileToGenerativePart, identifyGarmentType, generateEditablePatternData, generateYieldAndVisualization } from '../services/geminiService';
import { ModuleProps, Page, PatternData, YieldResult } from '../types';
import PatternEditor from './PatternEditor';
import DownloadButton from './common/DownloadButton';

// Generates a composite image of all pattern pieces to be sent to the AI for yield calculation.
const generateLayoutImageFromPatternData = async (data: PatternData): Promise<Part> => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Cannot get canvas context");
    
    const PADDING = 20;
    const CANVAS_WIDTH_TARGET = 1024;
    
    const piecesWithBounds = data.pieces.map(piece => {
        // Estimate bounding box from path data. This is not perfect but gives a rough idea for layout.
        const points = piece.path.split(/[MLHVCSQTAZmlhvcsqtaz\s,]+/).filter(Boolean).map(parseFloat);
        let maxX = 0;
        let maxY = 0;
        for (let i = 0; i < points.length; i += 2) {
            if (!isNaN(points[i])) maxX = Math.max(maxX, points[i]);
            if (!isNaN(points[i+1])) maxY = Math.max(maxY, points[i+1]);
        }
        return { piece, width: maxX || 200, height: maxY || 300 }; // Use a fallback size if parsing fails
    });

    let currentX = PADDING;
    let currentY = PADDING;
    let rowMaxHeight = 0;

    // Determine required canvas height
    piecesWithBounds.forEach(item => {
        if (currentX + item.width + PADDING > CANVAS_WIDTH_TARGET) {
            currentX = PADDING;
            currentY += rowMaxHeight + PADDING;
            rowMaxHeight = 0;
        }
        currentX += item.width + PADDING;
        rowMaxHeight = Math.max(rowMaxHeight, item.height);
    });
    
    canvas.width = CANVAS_WIDTH_TARGET;
    canvas.height = currentY + rowMaxHeight + PADDING;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Reset and draw
    currentX = PADDING;
    currentY = PADDING;
    rowMaxHeight = 0;

    piecesWithBounds.forEach(item => {
        if (currentX + item.width + PADDING > CANVAS_WIDTH_TARGET) {
            currentX = PADDING;
            currentY += rowMaxHeight + PADDING;
            rowMaxHeight = 0;
        }
        ctx.save();
        ctx.translate(currentX, currentY);
        const path = new Path2D(item.piece.path);
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 1;
        ctx.stroke(path);
        ctx.fillStyle = 'rgba(200, 200, 200, 0.2)';
        ctx.fill(path);
        ctx.fillStyle = 'black';
        ctx.font = '12px sans-serif';
        ctx.fillText(`${item.piece.name} - Cut ${item.piece.cut}`, 0, -5);
        ctx.restore();
        currentX += item.width + PADDING;
        rowMaxHeight = Math.max(rowMaxHeight, item.height);
    });

    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.split(',')[1];
    return { inlineData: { data: base64Data, mimeType: 'image/png' } };
};


const PatternModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [garmentFile, setGarmentFile] = useState<File | null>(null);
  const [garmentSize, setGarmentSize] = useState<string>('Medium');
  
  // Step 1: Identification
  const [isIdentifying, setIsIdentifying] = useState<boolean>(false);
  const [identifiedGarmentType, setIdentifiedGarmentType] = useState<string | null>(null);

  // Step 2: Pattern Generation & Editing
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [patternData, setPatternData] = useState<PatternData | null>(null);
  const [editedPatternData, setEditedPatternData] = useState<PatternData | null>(null);

  // Step 3: Yield Calculation
  const [fabricWidth, setFabricWidth] = useState<string>('140');
  const [numGarments, setNumGarments] = useState<number>(1);
  const [isCalculatingYield, setIsCalculatingYield] = useState<boolean>(false);
  const [yieldResult, setYieldResult] = useState<YieldResult | null>(null);

  const [error, setError] = useState<string>('');
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);
  
  const isLoading = isIdentifying || isGenerating || isCalculatingYield;

  useEffect(() => {
    const handleIdentifyGarment = async () => {
      if (!garmentFile) return;
      
      // Reset subsequent steps
      setIdentifiedGarmentType(null);
      setEditedPatternData(null);
      setYieldResult(null);
      setError('');
      setRetryAction(null);
      setIsIdentifying(true);
      
      try {
        const garmentImagePart = await fileToGenerativePart(garmentFile);
        const type = await identifyGarmentType(garmentImagePart);
        setIdentifiedGarmentType(type);
      } catch (err) {
        setError("The AI couldn't identify the garment type from this photo. Please try a clearer image.");
        console.error(err);
      } finally {
        setIsIdentifying(false);
      }
    };

    handleIdentifyGarment();
  }, [garmentFile]);

  const handleGenerate = async () => {
    if (!garmentFile || !identifiedGarmentType) {
      setError('Please upload a garment photo and wait for identification.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsGenerating(true);
    setPatternData(null);
    setEditedPatternData(null);
    setYieldResult(null);

    try {
      const garmentImagePart = await fileToGenerativePart(garmentFile);
      const data = await generateEditablePatternData(garmentImagePart, identifiedGarmentType, garmentSize);
      setPatternData(data);
      setIsEditing(true);
    } catch (err) {
      const friendlyError = "The AI had trouble generating the pattern data. This can happen with very complex or unusual garments. Please try again.";
      setError(friendlyError);
      setRetryAction(() => handleGenerate);
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };
  
  const handleCalculateYield = async () => {
    if (!editedPatternData) return;
    setIsCalculatingYield(true);
    setError('');
    setRetryAction(null);
    setYieldResult(null);
    try {
        const layoutImagePart = await generateLayoutImageFromPatternData(editedPatternData);
        const widthCm = parseInt(fabricWidth, 10);
        if (isNaN(widthCm) || widthCm <= 0) {
            setError("Please enter a valid fabric width in centimeters.");
            setIsCalculatingYield(false);
            return;
        }

        const result = await generateYieldAndVisualization(layoutImagePart, fabricWidth, numGarments);

        setYieldResult({
            requiredLengthMeters: result.requiredLengthMeters,
            explanation: result.explanation,
            layoutImage: result.layoutImage ? { src: `data:image/png;base64,${result.layoutImage}`, alt: 'Fabric Yield Layout' } : null
        });
    } catch (err) {
        const friendlyError = "The AI failed to calculate the fabric yield. This can be due to complex pattern shapes. Please try again.";
        setError(friendlyError);
        setRetryAction(() => handleCalculateYield);
        console.error(err);
    } finally {
        setIsCalculatingYield(false);
    }
  };


  if (isEditing && patternData) {
    return <PatternEditor
        initialData={patternData}
        onSaveAndExit={(editedData) => {
            setEditedPatternData(editedData);
            setPatternData(null);
            setIsEditing(false);
        }}
        garmentImage={garmentFile}
    />;
  }

  return (
    <div className="max-w-7xl mx-auto">
        <button onClick={() => onNavigate(Page.Home)} className="flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 transition-colors mb-6">
            <ArrowLeft size={18} />
            Back to All Tools
        </button>
        <div className="bg-gray-800/50 p-6 sm:p-8 rounded-2xl border border-gray-700 shadow-2xl">
            <div className="mb-8 text-center">
                <h2 className="text-3xl font-bold text-white">Intelligent Garment Pattern Generation</h2>
                <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Upload a garment photo. AI will create a professional, editable CAD pattern. Refine, grade, and export for production.</p>
            </div>
        
            {/* Step 1 & 2 Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <FileInput onFileChange={setGarmentFile} acceptedFileTypes="image/*" label="Step 1: Upload Garment Photo" />
                <div className="flex flex-col justify-center items-center gap-3 p-6 bg-gray-800 rounded-lg border-2 border-dashed border-gray-600">
                    {isIdentifying ? (
                        <>
                            <Spinner size={32} />
                            <span className="font-semibold text-indigo-300">AI is identifying your garment...</span>
                        </>
                    ) : identifiedGarmentType ? (
                        <>
                            <Shirt size={32} className="text-green-400" />
                            <span className="font-semibold text-gray-400">Identified Garment Type:</span>
                            <p className="text-lg font-bold text-white text-center">{identifiedGarmentType}</p>
                        </>
                    ) : (
                        <>
                            <Shirt size={32} className="text-gray-500" />
                            <span className="font-semibold text-gray-400">Upload a photo to begin</span>
                            <span className="text-sm text-gray-500">The AI will automatically detect the garment type.</span>
                        </>
                    )}
                </div>
            </div>

            <div className="max-w-3xl mx-auto mb-8 bg-gray-900/50 p-6 rounded-lg border border-gray-700">
                <label htmlFor="garmentSize" className="block text-sm font-medium text-gray-300 mb-2">Step 2: Specify Garment Size</label>
                <input
                type="text"
                id="garmentSize"
                value={garmentSize}
                onChange={(e) => setGarmentSize(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g., Medium, Size 12, Chest 40in"
                />
            </div>
            
            <div className="text-center">
                <Button onClick={handleGenerate} isLoading={isGenerating} disabled={!garmentFile || !identifiedGarmentType || isIdentifying}>
                  <Edit size={18} />
                  Generate & Edit Pattern
                </Button>
            </div>

            <ErrorDisplay message={error} onRetry={retryAction || undefined} />

            {isGenerating && (
                <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
                <Spinner size={48} />
                <p className="text-lg text-indigo-300">AI is drafting the editable pattern... this may take a moment.</p>
                </div>
            )}
            
            {/* Step 3: Yield Calculation */}
            {editedPatternData && (
                <div className="mt-12 pt-8 border-t-2 border-dashed border-gray-700">
                    <div className="mb-8 text-center">
                        <h2 className="text-3xl font-bold text-white">Step 3: Fabric Yield Calculation</h2>
                        <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Your pattern is ready. Now, let's determine how much fabric you'll need.</p>
                    </div>

                    <div className="max-w-3xl mx-auto bg-gray-900/50 p-6 rounded-lg border border-gray-700 grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 items-end">
                        <div>
                            <label htmlFor="fabricWidth" className="block text-sm font-medium text-gray-300 mb-2">Fabric Width (cm)</label>
                            <input
                            type="number"
                            id="fabricWidth"
                            value={fabricWidth}
                            onChange={(e) => setFabricWidth(e.target.value)}
                            className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div>
                            <label htmlFor="numGarments" className="block text-sm font-medium text-gray-300 mb-2">Number of Garments</label>
                            <input
                            type="number"
                            id="numGarments"
                            min="1"
                            value={numGarments}
                            onChange={(e) => setNumGarments(parseInt(e.target.value, 10) || 1)}
                            className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div className="md:col-span-2 text-center mt-4">
                            <Button onClick={handleCalculateYield} isLoading={isCalculatingYield} disabled={isLoading}>
                                <Percent size={18} />
                                Calculate Fabric Yield
                            </Button>
                        </div>
                    </div>

                    {isCalculatingYield && (
                         <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
                            <Spinner size={48} />
                            <p className="text-lg text-indigo-300">AI is creating an optimal layout... this can take a minute.</p>
                        </div>
                    )}

                    {yieldResult && (
                        <div className="mt-10 max-w-4xl mx-auto">
                            <h3 className="text-2xl font-bold text-center mb-6">Yield Calculation Result</h3>
                            <div className="bg-gray-800 p-6 rounded-lg shadow-xl grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                                <div className="md:col-span-1 text-center">
                                    <p className="text-lg text-gray-400">Required Fabric</p>
                                    <p className="text-5xl font-bold text-indigo-400 my-2">{yieldResult.requiredLengthMeters.toFixed(2)}</p>
                                    <p className="text-lg text-gray-400">meters</p>
                                    <p className="text-sm text-gray-500 mt-4">{yieldResult.explanation}</p>
                                </div>
                                <div className="md:col-span-2">
                                    {yieldResult.layoutImage ? (
                                        <div>
                                            <div className="flex justify-between items-center mb-2">
                                                <h4 className="font-semibold text-white">AI Generated Marker Layout</h4>
                                                <DownloadButton imageUrl={yieldResult.layoutImage.src} fileNamePrefix="fabric-layout" />
                                            </div>
                                            <img src={yieldResult.layoutImage.src} alt={yieldResult.layoutImage.alt} className="w-full h-auto object-contain rounded-md border border-gray-700" />
                                        </div>
                                    ) : (
                                        <p className="text-center text-gray-500">No layout image was generated.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    </div>
  );
};

export default PatternModule;