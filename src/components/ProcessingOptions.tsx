import { ProcessingOptions as ProcessingOptionsType } from '../types/audio';

interface ProcessingOptionsProps {
  options: ProcessingOptionsType;
  onChange: (options: ProcessingOptionsType) => void;
  disabled?: boolean;
}

export function ProcessingOptions({ options, onChange, disabled }: ProcessingOptionsProps) {
  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Lossless Codec
        </label>
        <select
          value={options.codec}
          onChange={(e) => onChange({ ...options, codec: e.target.value as ProcessingOptionsType['codec'] })}
          disabled={disabled}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
        >
          <option value="flac">FLAC (Free Lossless Audio Codec)</option>
          <option value="alac">ALAC (Apple Lossless)</option>
          <option value="wav">WAV (Uncompressed PCM)</option>
        </select>
        <p className="mt-1 text-xs text-gray-500">
          {options.codec === 'flac' && 'Best compression with maximum quality'}
          {options.codec === 'alac' && 'Apple ecosystem compatible lossless'}
          {options.codec === 'wav' && 'Uncompressed, largest file size'}
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Sample Rate
        </label>
        <select
          value={options.sampleRate}
          onChange={(e) => onChange({ ...options, sampleRate: e.target.value })}
          disabled={disabled}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
        >
          <option value="44100">44.1 kHz (CD Quality)</option>
          <option value="48000">48 kHz (DVD Quality)</option>
          <option value="88200">88.2 kHz (High Resolution)</option>
          <option value="96000">96 kHz (Studio Quality)</option>
          <option value="176400">176.4 kHz (Ultra High Resolution)</option>
          <option value="192000">192 kHz (Maximum Quality)</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Target Bitrate
        </label>
        <select
          value={options.bitrate}
          onChange={(e) => onChange({ ...options, bitrate: e.target.value })}
          disabled={disabled}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
        >
          <option value="320k">320 kbps (High Quality)</option>
          <option value="512k">512 kbps (Very High Quality)</option>
          <option value="1411k">1411 kbps (CD Quality Equivalent)</option>
          <option value="2116k">2116 kbps (Studio Master)</option>
          <option value="4608k">4608 kbps (Maximum Quality)</option>
        </select>
      </div>

      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border border-blue-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Channel Configuration
        </label>
        <div className="flex items-center space-x-3">
          <div className="flex-1">
            <div className="text-lg font-semibold text-blue-900">7.1 Surround Sound</div>
            <div className="text-xs text-gray-600 mt-1">
              8 Channels: FL, FR, FC, LFE, BL, BR, SL, SR
            </div>
          </div>
          <div className="text-4xl">🔊</div>
        </div>
      </div>
    </div>
  );
}
