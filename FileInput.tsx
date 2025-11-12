
import React, { useRef, useState } from 'react';
import { UploadCloud, File as FileIcon, X } from 'lucide-react';

interface FileInputProps {
  onFileChange: (file: File | null) => void;
  acceptedFileTypes?: string;
  label: string;
}

const FileInput: React.FC<FileInputProps> = ({ onFileChange, acceptedFileTypes, label }) => {
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] || null;
    setFile(selectedFile);
    onFileChange(selectedFile);
  };

  const handleRemoveFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    onFileChange(null);
    if(inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const triggerFileSelect = () => inputRef.current?.click();

  return (
    <div
      onClick={triggerFileSelect}
      className="w-full p-6 border-2 border-dashed border-gray-600 rounded-lg cursor-pointer hover:border-indigo-500 hover:bg-gray-800/50 transition-all duration-300"
    >
      <input
        type="file"
        ref={inputRef}
        onChange={handleFileChange}
        accept={acceptedFileTypes}
        className="hidden"
      />
      {file ? (
        <div className="flex items-center justify-between text-gray-300">
          <div className="flex items-center gap-3">
            <FileIcon className="text-indigo-400" />
            <span className="font-medium truncate">{file.name}</span>
          </div>
          <button
            onClick={handleRemoveFile}
            className="p-1 rounded-full hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <X size={18} />
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
          <UploadCloud size={32} />
          <span className="font-semibold">{label}</span>
          <span className="text-sm">Click to browse or drag and drop</span>
        </div>
      )}
    </div>
  );
};

export default FileInput;
