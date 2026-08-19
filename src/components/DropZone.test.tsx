import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DropZone } from './DropZone';

function audioFile(name: string, type = 'audio/mpeg'): File {
  return new File(['sound'], name, { type });
}

describe('DropZone', () => {
  it('passes dropped audio files to the queue', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} />);

    const files = [audioFile('a.mp3'), audioFile('b.flac', '')];
    fireEvent.drop(screen.getByRole('button', { name: 'Add audio files' }), {
      dataTransfer: { files },
    });

    expect(onFiles).toHaveBeenCalledWith(files);
  });

  it('filters out non-audio files and says how many were skipped', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} />);

    const music = audioFile('track.wav', 'audio/wav');
    fireEvent.drop(screen.getByRole('button', { name: 'Add audio files' }), {
      dataTransfer: {
        files: [music, new File(['x'], 'notes.txt', { type: 'text/plain' })],
      },
    });

    expect(onFiles).toHaveBeenCalledWith([music]);
    expect(screen.getByText(/Skipped 1 file/)).toBeInTheDocument();
  });

  it('highlights the target while dragging', () => {
    render(<DropZone onFiles={vi.fn()} />);
    const zone = screen.getByRole('button', { name: 'Add audio files' });

    fireEvent.dragOver(zone);
    expect(screen.getByText('Drop to add to the queue')).toBeInTheDocument();

    fireEvent.dragLeave(zone);
    expect(screen.getByText('Drop audio files here')).toBeInTheDocument();
  });

  it('ignores drops while a batch is running', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} disabled />);

    fireEvent.drop(screen.getByRole('button', { name: 'Add audio files' }), {
      dataTransfer: { files: [audioFile('a.mp3')] },
    });

    expect(onFiles).not.toHaveBeenCalled();
  });
});
