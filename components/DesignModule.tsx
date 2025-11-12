import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import FileInput from '../FileInput';
import Button from './common/Button';
import Spinner from './common/Spinner';
import ErrorDisplay from './common/ErrorDisplay';
import { fileToGenerativePart, createDesignFromFabric } from '../services/geminiService';
import { DesignResult, ModuleProps, Page } from '../types';
import DownloadButton from './common/DownloadButton';

const garmentTypes = ["Kurti", "Frock", "Top", "Dress", "Short Kurti", "Long Kurti"];

const DesignModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [fabricFile, setFabricFile] = useState<File | null>(null);
  const [garmentType, setGarmentType] = useState<string>(garmentTypes[0]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<DesignResult | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const handleGenerate = async () => {
    if (!fabricFile) {
      setError('Please upload a fabric photo.');
      return;
    }
    setError('');
    setRetryAction(null);
    setIsLoading(true);
    setResult(null);

    try {
      const fabricImagePart = await fileToGenerativePart(fabricFile);
      const response = await createDesignFromFabric(fabricImagePart, garmentType);
      setResult({
        designImage: response ? { src: `data:image/png;base64,${response}`, alt: `AI-generated ${garmentType} design` } : null
      });
    } catch (err) {
      const friendlyError = "The AI had trouble creating a design from this fabric. Please try again or use a clearer fabric image.";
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
                <h2 className="text-3xl font-bold text-white">New Design from Fabric</h2>
                <p className="mt-2 text-gray-400 max-w-2xl mx-auto">Provide a fabric photo. AI will generate a photorealistic garment design that suits the fabric's properties.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <FileInput onFileChange={setFabricFile} acceptedFileTypes="image/*" label="Upload Fabric Photo" />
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
                <Button onClick={handleGenerate} isLoading={isLoading} disabled={!fabricFile}>
                Create New Design
                </Button>
            </div>

            <ErrorDisplay message={error} onRetry={retryAction || undefined} />

            {isLoading && (
                <div className="text-center mt-8 flex flex-col items-center justify-center gap-4">
                <Spinner size={48} />
                <p className="text-lg text-indigo-300">AI is sketching a new design...</p>
                </div>
            )}

            {result && result.designImage && (
                <div className="mt-10">
                <div className="flex justify-between items-center mb-6 max-w-2xl mx-auto">
                    <h3 className="text-2xl font-bold">Generated Design</h3>
                    <DownloadButton imageUrl={result.designImage.src} fileNamePrefix="new-design" />
                </div>
                <div className="max-w-2xl mx-auto bg-gray-800 p-4 rounded-lg shadow-lg">
                    <img src={result.designImage.src} alt={result.designImage.alt} className="w-full h-auto object-cover rounded-md" />
                </div>
                </div>
            )}
        </div>
    </div>
  );
};

export default DesignModule;
