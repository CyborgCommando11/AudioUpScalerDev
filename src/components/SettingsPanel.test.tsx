import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsPanel } from './SettingsPanel';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { ProcessingOptions } from '../types/audio';

function renderPanel(patch: Partial<ProcessingOptions> = {}, extra = {}) {
  const onChange = vi.fn();
  const options = { ...DEFAULT_OPTIONS, ...patch };

  const view = render(<SettingsPanel options={options} onChange={onChange} {...extra} />);
  return { onChange, options, unmount: view.unmount };
}

describe('SettingsPanel', () => {
  it('shows the uncompressed bitrate of the selected format', () => {
    renderPanel();
    expect(screen.getByText('18.43 Mbps')).toBeInTheDocument();
  });

  it('offers a one-click fix for an unsupported codec and layout pairing', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel({ codec: 'alac', layout: '7.1' });

    expect(screen.getByText(/cannot carry a 7.1 Surround stream/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch to 5.1 Surround' }));
    expect(onChange).toHaveBeenCalledWith({ layout: '5.1' });
  });

  it('emits only the fields that changed so rapid edits cannot clobber each other', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    await user.click(screen.getByRole('button', { name: /5.1 Surround/ }));
    await user.click(screen.getByRole('button', { name: /^Matrix decode/ }));

    expect(onChange).toHaveBeenNthCalledWith(1, { layout: '5.1' });
    expect(onChange).toHaveBeenNthCalledWith(2, { preset: 'matrix' });
  });

  it('swaps the bit depth control for a bitrate control on lossy codecs', () => {
    const { unmount } = render(
      <SettingsPanel options={{ ...DEFAULT_OPTIONS }} onChange={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: '24-bit' })).toBeInTheDocument();
    unmount();

    renderPanel({ codec: 'aac' });
    expect(screen.queryByRole('button', { name: '24-bit' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Target bitrate')).toBeInTheDocument();
  });

  it('only lists the sample rates the chosen encoder accepts', () => {
    renderPanel({ codec: 'mp3', layout: 'stereo', sampleRate: 48000 });

    const select = screen.getByLabelText('Sample rate') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      '44.1 kHz',
      '48 kHz',
    ]);
  });

  it('marks encoders that the running FFmpeg build does not provide', () => {
    renderPanel({}, { availableEncoders: ['pcm_s24le'] });

    expect(screen.getByRole('option', { name: /FLAC.*unavailable/ })).toBeInTheDocument();
    expect(screen.getByText(/not compiled into this FFmpeg build/i)).toBeInTheDocument();
  });

  it('offers 4.0 and 5.0 layouts as patches', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    await user.click(screen.getByRole('button', { name: /4.0 Surround/ }));
    await user.click(screen.getByRole('button', { name: /5.0 Surround/ }));
    expect(onChange).toHaveBeenNthCalledWith(1, { layout: '4.0' });
    expect(onChange).toHaveBeenNthCalledWith(2, { layout: '5.0' });
  });

  it('emits house-curve patches and explains a missing equalizer filter', async () => {
    const user = userEvent.setup();
    const { onChange, unmount } = renderPanel();

    await user.click(screen.getByLabelText('House curve off'));
    expect(onChange).toHaveBeenCalledWith({ eqEnabled: true });
    unmount();

    renderPanel({ eqEnabled: true }, { availableFilters: ['volume'] });
    expect(screen.getByRole('status')).toHaveTextContent(/does not include the/i);
    expect(screen.queryByLabelText('House curve on')).not.toBeInTheDocument();
  });

  it('hides the upmix engine when the target is stereo', () => {
    renderPanel({ layout: 'stereo' });
    expect(screen.queryByText('Upmix engine')).not.toBeInTheDocument();
  });

  it('reveals the spatial controls on demand', async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(screen.queryByLabelText('LFE low-pass')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));
    expect(screen.getByLabelText('LFE low-pass')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Film' })).toBeInTheDocument();
  });

  it('applies a named spatial snapshot as a patch', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));
    await user.click(screen.getByRole('button', { name: /^Dialogue$/ }));

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ spatialSnapshotId: 'dialogue', centerLevel: 1 })
    );
    expect(onChange.mock.calls[0][0].codec).toBeUndefined();
  });

  it('resets engine spatial knobs and all spatial as patches', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel({ preset: 'cinematic', rearDelayMs: 40 });

    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));
    await user.click(screen.getByRole('button', { name: 'Reset this engine' }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ rearDelayMs: 18, spatialSnapshotId: null })
    );

    await user.click(screen.getByRole('button', { name: 'Reset all spatial' }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ spatialSnapshotId: 'film', centerLevel: 0.7 })
    );
  });

  it('keeps matrix delay knobs disabled and polarity available', async () => {
    const user = userEvent.setup();
    renderPanel({ preset: 'matrix' });

    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));

    expect(screen.getByLabelText('Rear delay')).toBeDisabled();
    expect(screen.getByLabelText('Surround echo')).toBeDisabled();
    expect(screen.getByLabelText('Rear level')).not.toBeDisabled();
    expect(screen.getByLabelText('Invert surround polarity')).not.toBeDisabled();
    expect(
      screen.getByText(/Delay, crossovers and echo need a branched engine/)
    ).toBeInTheDocument();
  });

  it('lists the new engines and emits a preset patch', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    expect(screen.getByRole('button', { name: /Dialogue \/ Night/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Music \/ Concert/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Decorrelated ambient/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bass-managed Direct/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Downmix-safe/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Passthrough remix/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Custom/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Dialogue \/ Night/ }));
    expect(onChange).toHaveBeenCalledWith({ preset: 'dialogue' });
  });

  it('enables spatial knobs only for what the selected engine reads', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <SettingsPanel options={{ ...DEFAULT_OPTIONS, preset: 'passthrough' }} onChange={vi.fn()} />
    );

    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));
    expect(screen.getByLabelText('Rear delay')).toBeDisabled();
    expect(screen.getByLabelText('LFE low-pass')).toBeDisabled();
    expect(screen.getByText(/Mix-desk knobs do not apply/)).toBeInTheDocument();
    unmount();

    renderPanel({ preset: 'bassDirect' });
    await user.click(screen.getByRole('button', { name: /Spatial fine-tuning/ }));
    expect(screen.getByLabelText('LFE low-pass')).not.toBeDisabled();
    expect(screen.getByLabelText('Rear delay')).toBeDisabled();
    expect(screen.getByLabelText('Centre level')).not.toBeDisabled();
  });

  it('offers preview lengths and explains what the current one does', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    expect(screen.getByText(/Full-length encode runs after this file is paid/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '30s' }));
    expect(onChange).toHaveBeenCalledWith({ previewSeconds: 30 });
  });

  it('describes an active preview limit', () => {
    renderPanel({ previewSeconds: 15 });
    expect(
      screen.getByText(/Encodes only the first 15 seconds/)
    ).toBeInTheDocument();
  });

  it('estimates the output size once durations are known', () => {
    renderPanel({}, { totalDurationSeconds: 120 });
    expect(screen.getByText('Estimated output')).toBeInTheDocument();
  });

  it('saves and applies a named recipe as a patch', async () => {
    const user = userEvent.setup();
    const onSavePreset = vi.fn();
    const onApplyPreset = vi.fn();
    const onCopyShareUrl = vi.fn();
    const preset = {
      id: 'p1',
      name: 'Night mix',
      createdAt: 1,
      updatedAt: 1,
      options: { ...DEFAULT_OPTIONS, preset: 'dialogue' as const },
    };

    render(
      <SettingsPanel
        options={{ ...DEFAULT_OPTIONS }}
        onChange={vi.fn()}
        presets={[preset]}
        onSavePreset={onSavePreset}
        onApplyPreset={onApplyPreset}
        onCopyShareUrl={onCopyShareUrl}
      />
    );

    expect(screen.getByText('Recipes')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Recipe name'), 'Club');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSavePreset).toHaveBeenCalledWith('Club');

    await user.click(screen.getByRole('button', { name: 'Night mix' }));
    expect(onApplyPreset).toHaveBeenCalledWith(preset);

    await user.click(screen.getByRole('button', { name: 'Copy share URL' }));
    expect(onCopyShareUrl).toHaveBeenCalledTimes(1);
  });
});
