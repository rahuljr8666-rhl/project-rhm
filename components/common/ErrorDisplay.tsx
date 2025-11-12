import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from './Button';

interface ErrorDisplayProps {
  message: string;
  onRetry?: () => void;
}

const ErrorDisplay: React.FC<ErrorDisplayProps> = ({ message, onRetry }) => {
  if (!message) return null;

  return (
    <div className="mt-6 p-4 bg-red-900/50 border border-red-700 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3">
        <AlertTriangle className="text-red-400 flex-shrink-0 mt-1 sm:mt-0" size={20} />
        <div>
          <h3 className="font-semibold text-red-300">An Error Occurred</h3>
          <p className="text-red-400 text-sm">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button 
          onClick={onRetry} 
          variant="secondary" 
          className="px-4 py-2 text-sm h-auto bg-red-800/70 hover:bg-red-700 focus:ring-red-500 text-white flex-shrink-0 w-full sm:w-auto"
        >
          Retry
        </Button>
      )}
    </div>
  );
};

export default ErrorDisplay;
