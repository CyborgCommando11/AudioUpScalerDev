import { Download, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { ProcessingStatus as ProcessingStatusType } from '../types/audio';

interface ProcessingStatusProps {
  status: ProcessingStatusType;
  onDownload?: () => void;
}

export function ProcessingStatus({ status, onDownload }: ProcessingStatusProps) {
  if (status.status === 'idle') {
    return null;
  }

  return (
    <div className="w-full">
      {status.status === 'loading' && (
        <div className="flex items-center justify-center space-x-3 p-6 bg-blue-50 rounded-lg border border-blue-200">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          <span className="text-blue-900 font-medium">{status.message}</span>
        </div>
      )}

      {status.status === 'processing' && (
        <div className="p-6 bg-blue-50 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between mb-3">
            <span className="text-blue-900 font-medium">{status.message}</span>
            <span className="text-blue-700 font-semibold">{status.progress}%</span>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-500 to-indigo-600 h-full rounded-full transition-all duration-300 ease-out"
              style={{ width: `${status.progress}%` }}
            />
          </div>
        </div>
      )}

      {status.status === 'complete' && (
        <div className="p-6 bg-green-50 rounded-lg border border-green-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <CheckCircle className="w-6 h-6 text-green-600" />
              <div>
                <p className="text-green-900 font-medium">{status.message}</p>
                {status.outputName && (
                  <p className="text-sm text-green-700 mt-1">{status.outputName}</p>
                )}
              </div>
            </div>
            {onDownload && (
              <button
                onClick={onDownload}
                className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all shadow-lg hover:shadow-xl"
              >
                <Download className="w-5 h-5" />
                <span className="font-medium">Download</span>
              </button>
            )}
          </div>
        </div>
      )}

      {status.status === 'error' && (
        <div className="flex items-center space-x-3 p-6 bg-red-50 rounded-lg border border-red-200">
          <AlertCircle className="w-6 h-6 text-red-600" />
          <div>
            <p className="text-red-900 font-medium">Processing Error</p>
            <p className="text-sm text-red-700 mt-1">{status.message}</p>
          </div>
        </div>
      )}
    </div>
  );
}
