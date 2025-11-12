import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import FileInput from '../FileInput';
import Button from './common/Button';
import Spinner from './common/Spinner';
import ErrorDisplay from './common/ErrorDisplay';
import { fileToGenerativePart, generate3DViews } from '../services/geminiService';
import { ThreeDResult, ModuleProps, Page } from '../types';
import DownloadButton from './common/DownloadButton';

const ThreeDModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState<string>('Generate front, back, and side views.');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<ThreeDResult | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const handleGenerate = async () => {
    if (!modelFile) {
      setError('Please upload a 3D model file.');
      return;
    }
     if (!prompt.trim()) {
      setError('Please provide a description of what you want to see.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsLoading(true);
    setResult(null);

    try {
      const modelFilePart = await fileToGenerativePart(modelFile);
      const response = await generate3DViews(modelFilePart, prompt);
      setResult({
        renderedImages: response.map((img, i) => ({
          src: `data:image/png;base64,${img}`,
          alt: `AI-generated 3D render ${i + 1}`
        }))
      });
    } catch (err) {
      const friendlyError = "The AI had trouble rendering your 3D model. The model file might be corrupted or too complex. Please try again or use a different model.";
      setError(friendlyError);
      setRetryAction(() => handleGenerate);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
        <button onClick={() => onNavigate(Page.Home)} className="flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 transition-colors mb-6">
            <ArrowLeft size={18} />
            Back to All Tools
        </button>
        <div className="bg-gray-800/50 p-6 sm:p-8 rounded-2xl border border-gray-700 shadow-2xl">
            <div className="mb-8 text-center">
                <h2 className="text-3xl font-bold text-white">3D Garment Visualization</h2>
                <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Upload a 3D model (.glb, .gltf). The AI will generate photorealistic images based on your requests for different views, colors, or textures.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <FileInput 
                onFileChange={setModelFile} 
                acceptedFileTypes=".glb,.gltf,model/gltf-binary,model/gltf+json" 
                label="Upload 3D Model" 
                />
                <div className="flex flex-col justify-center items-start gap-3 p-6 bg-gray-800 rounded-lg border-2 border-dashed border-gray-600">
                <label htmlFor="prompt" className="font-semibold text-gray-400">Describe Your Request</label>
                <textarea
                    id="prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    className="w-full h-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="e.g., Apply a blue denim texture, or show a close-up of the collar"
                    rows={3}
                />
                </div>
            </div>
            <div className="text-center">
                <Button onClick={handleGenerate} isLoading={isLoading} disabled={!modelFile}>
                Generate Renders
                </Button>
            </div>

            <ErrorDisplay message={error} onRetry={retryAction || undefined} />

            {isLoading && (
                <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
                <Spinner size={48} />
                <p className="text-lg text-indigo-300">AI is rendering your 3D model... this may take a moment.</p>
                </div>
            )}

            {result && result.renderedImages.length > 0 && (
                <div className="mt-10">
                <h3 className="text-2xl font-bold text-center mb-6">Generated Renders</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {result.renderedImages.map((image, index) => (
                    <div key={index} className="bg-gray-800 p-3 rounded-lg shadow-lg flex flex-col gap-3">
                        <img src={image.src} alt={image.alt} className="w-full h-auto object-cover rounded-md" />
                        <div className="flex justify-center">
                            <DownloadButton imageUrl={image.src} fileNamePrefix={`3d-render-${index+1}`} />
                        </div>
                    </div>
                    ))}
                </div>
                </div>
            )}
        </div>
    </div>
  );
};

export default ThreeDModule;
