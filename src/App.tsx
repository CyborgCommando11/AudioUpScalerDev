import { useState, useEffect } from 'react';
import { Music2, Radio } from 'lucide-react';
import { AudioUploader } from './components/AudioUploader';
import { ProcessingOptions as ProcessingOptionsComponent } from './components/ProcessingOptions';
import { ProcessingStatus } from './components/ProcessingStatus';
import { ProcessingHistory } from './components/ProcessingHistory';
import { processAudioFile } from './utils/ffmpeg';
import { hasSupabaseConfig, supabase } from './lib/supabase';
import {
  AudioFile,
  ProcessingOptions,
  ProcessingStatus as ProcessingStatusType,
  ProcessingHistory as ProcessingHistoryType,
} from './types/audio';

function App() {
  const [selectedFile, setSelectedFile] = useState<AudioFile | null>(null);
  const [options, setOptions] = useState<ProcessingOptions>({
    codec: 'flac',
    bitrate: '1411k',
    sampleRate: '96000',
    channels: '7.1',
  });
  const [status, setStatus] = useState<ProcessingStatusType>({
    status: 'idle',
    progress: 0,
    message: '',
  });
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [history, setHistory] = useState<ProcessingHistoryType[]>([]);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    if (!supabase) {
      setHistory([]);
      return;
    }

    const { data, error } = await supabase
      .from('processing_history')
      .select('*')
      .order('processed_at', { ascending: false })
      .limit(10);

    if (!error && data) {
      setHistory(data);
    }
  };

  const handleProcess = async () => {
    if (!selectedFile) return;

    try {
      setStatus({
        status: 'loading',
        progress: 0,
        message: 'Loading FFmpeg...',
      });

      setOutputBlob(null);

      const result = await processAudioFile(
        selectedFile.file,
        options,
        (progress) => {
          setStatus({
            status: 'processing',
            progress,
            message: 'Processing audio to 7.1 surround sound...',
          });
        }
      );

      setOutputBlob(result.blob);
      setStatus({
        status: 'complete',
        progress: 100,
        message: 'Processing complete!',
        outputName: result.filename,
        outputUrl: URL.createObjectURL(result.blob),
      });

      if (supabase) {
        await supabase.from('processing_history').insert({
          original_filename: selectedFile.name,
          output_filename: result.filename,
          codec: options.codec,
          bitrate: options.bitrate,
          sample_rate: options.sampleRate,
          channels: options.channels,
          file_size: result.blob.size,
        });
      }

      await loadHistory();
    } catch (error) {
      console.error('Processing error:', error);
      setStatus({
        status: 'error',
        progress: 0,
        message: error instanceof Error ? error.message : 'An error occurred during processing',
      });
    }
  };

  const handleDownload = () => {
    if (!outputBlob || !status.outputName) return;

    const url = URL.createObjectURL(outputBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = status.outputName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setSelectedFile(null);
    setStatus({ status: 'idle', progress: 0, message: '' });
    setOutputBlob(null);
  };

  const isProcessing = status.status === 'loading' || status.status === 'processing';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <header className="text-center mb-12">
          <div className="flex items-center justify-center space-x-3 mb-4">
            <Radio className="w-12 h-12 text-blue-600" />
            <h1 className="text-4xl font-bold text-gray-900">Audio Upscaler Pro</h1>
          </div>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Transform your audio to lossless 7.1 surround sound with maximum bitrate and sample rate upscaling
          </p>
        </header>

        <div className="space-y-8">
          <div className="bg-white rounded-xl shadow-lg p-8">
            <div className="flex items-center space-x-2 mb-6">
              <Music2 className="w-6 h-6 text-blue-600" />
              <h2 className="text-2xl font-bold text-gray-900">Upload Audio</h2>
            </div>
            <AudioUploader
              onFileSelect={setSelectedFile}
              selectedFile={selectedFile}
              onClear={handleClear}
              disabled={isProcessing}
            />
          </div>

          {selectedFile && (
            <div className="bg-white rounded-xl shadow-lg p-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Processing Settings</h2>
              <ProcessingOptionsComponent
                options={options}
                onChange={setOptions}
                disabled={isProcessing}
              />
              <button
                onClick={handleProcess}
                disabled={isProcessing}
                className="w-full mt-6 px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-lg font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl"
              >
                {isProcessing ? 'Processing...' : 'Process to 7.1 Surround Sound'}
              </button>
            </div>
          )}

          {status.status !== 'idle' && (
            <div className="bg-white rounded-xl shadow-lg p-8">
              <ProcessingStatus status={status} onDownload={handleDownload} />
            </div>
          )}

          {hasSupabaseConfig && history.length > 0 && (
            <div className="bg-white rounded-xl shadow-lg p-8">
              <ProcessingHistory history={history} />
            </div>
          )}
        </div>

        <footer className="mt-12 text-center text-sm text-gray-500">
          <p>Powered by FFmpeg WebAssembly • All processing happens in your browser</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
