import { Upload, X } from 'lucide-react';
import { AudioFile } from '../types/audio';

interface AudioUploaderProps {
  onFileSelect: (file: AudioFile) => void;
  selectedFile: AudioFile | null;
  onClear: () => void;
  disabled?: boolean;
}

export function AudioUploader({ onFileSelect, selectedFile, onClear, disabled }: AudioUploaderProps) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const audioFile: AudioFile = {
        id: Math.random().toString(36).substring(7),
        name: file.name,
        size: file.size,
        file,
      };
      onFileSelect(audioFile);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="w-full">
      {!selectedFile ? (
        <label
          className={`flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-lg cursor-pointer transition-all ${
            disabled
              ? 'border-gray-300 bg-gray-50 cursor-not-allowed'
              : 'border-blue-300 bg-blue-50 hover:bg-blue-100 hover:border-blue-400'
          }`}
        >
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <Upload className={`w-12 h-12 mb-3 ${disabled ? 'text-gray-400' : 'text-blue-500'}`} />
            <p className="mb-2 text-sm text-gray-700 font-medium">
              <span className="font-semibold">Click to upload</span> or drag and drop
            </p>
            <p className="text-xs text-gray-500">Audio files (MP3, WAV, FLAC, M4A, OGG, etc.)</p>
          </div>
          <input
            type="file"
            className="hidden"
            accept="audio/*"
            onChange={handleFileChange}
            disabled={disabled}
          />
        </label>
      ) : (
        <div className="flex items-center justify-between p-4 bg-white border-2 border-blue-400 rounded-lg">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{selectedFile.name}</p>
            <p className="text-sm text-gray-500">{formatFileSize(selectedFile.size)}</p>
          </div>
          <button
            onClick={onClear}
            disabled={disabled}
            className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
