import { Clock, Music } from 'lucide-react';
import { ProcessingHistory as ProcessingHistoryType } from '../types/audio';

interface ProcessingHistoryProps {
  history: ProcessingHistoryType[];
}

export function ProcessingHistory({ history }: ProcessingHistoryProps) {
  if (history.length === 0) {
    return null;
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  return (
    <div className="w-full">
      <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center space-x-2">
        <Clock className="w-5 h-5" />
        <span>Processing History</span>
      </h2>
      <div className="space-y-3">
        {history.map((item) => (
          <div
            key={item.id}
            className="p-4 bg-white rounded-lg border border-gray-200 hover:border-blue-300 transition-colors"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start space-x-3 flex-1 min-w-0">
                <Music className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {item.original_filename}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-1">
                    → {item.output_filename}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                      {item.codec.toUpperCase()}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                      {item.channels}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                      {item.bitrate}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-800">
                      {parseInt(item.sample_rate) / 1000} kHz
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right ml-4 flex-shrink-0">
                <p className="text-xs text-gray-500">{formatFileSize(item.file_size)}</p>
                <p className="text-xs text-gray-400 mt-1">{formatDate(item.processed_at)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
