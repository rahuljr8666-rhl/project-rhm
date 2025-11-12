import React, { useState, useRef, useEffect } from 'react';
import { Download, ChevronDown } from 'lucide-react';
import { downloadImage } from '../../services/downloadService';

interface DownloadButtonProps {
  imageUrl: string;
  fileNamePrefix: string;
  compact?: boolean;
}

const DownloadButton: React.FC<DownloadButtonProps> = ({ imageUrl, fileNamePrefix, compact = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  
  const handleSelectFormat = (format: 'png' | 'jpeg') => {
      downloadImage(imageUrl, fileNamePrefix, format);
      setIsOpen(false);
  }

  if (compact) {
    return (
      <div className="relative inline-block text-left" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 text-sm font-medium text-white bg-gray-700/80 border border-gray-600 rounded-md hover:bg-gray-600/80 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-indigo-500"
          title="Download Image"
        >
          <Download size={16} />
        </button>

        {isOpen && (
          <div className="origin-top-right absolute right-0 mt-2 w-40 rounded-md shadow-lg bg-gray-800 ring-1 ring-black ring-opacity-5 z-20">
            <div className="py-1" role="menu" aria-orientation="vertical" aria-labelledby="options-menu">
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); handleSelectFormat('png'); }}
                className="block px-4 py-2 text-sm text-gray-200 hover:bg-gray-700"
                role="menuitem"
              >
                Save as PNG
              </a>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); handleSelectFormat('jpeg'); }}
                className="block px-4 py-2 text-sm text-gray-200 hover:bg-gray-700"
                role="menuitem"
              >
                Save as JPG
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gray-700 border border-gray-600 rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-indigo-500"
      >
        <Download size={16} />
        Download
        <ChevronDown size={16} className={`-mr-1 ml-1 h-5 w-5 transform transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="origin-top-right absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-gray-800 ring-1 ring-black ring-opacity-5 z-10">
          <div className="py-1" role="menu" aria-orientation="vertical" aria-labelledby="options-menu">
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); handleSelectFormat('png'); }}
              className="block px-4 py-2 text-sm text-gray-200 hover:bg-gray-700"
              role="menuitem"
            >
              Save as PNG
            </a>
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); handleSelectFormat('jpeg'); }}
              className="block px-4 py-2 text-sm text-gray-200 hover:bg-gray-700"
              role="menuitem"
            >
              Save as JPG
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

export default DownloadButton;
