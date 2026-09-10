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
    fireEvent.drop(screen.getByRole('button', { name: /Add audio files/ }), {
      dataTransfer: { files },
    });

    expect(onFiles).toHaveBeenCalledWith(files);
  });

  it('filters out non-audio files and says how many were skipped', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} />);

    const music = audioFile('track.wav', 'audio/wav');
    fireEvent.drop(screen.getByRole('button', { name: /Add audio files/ }), {
      dataTransfer: {
        files: [music, new File(['x'], 'notes.txt', { type: 'text/plain' })],
      },
    });

    expect(onFiles).toHaveBeenCalledWith([music]);
    expect(screen.getByText(/Skipped 1 file/)).toBeInTheDocument();
  });

  it('highlights the target while dragging', () => {
    render(<DropZone onFiles={vi.fn()} />);
    const zone = screen.getByRole('button', { name: /Add audio files/ });

    fireEvent.dragOver(zone);
    expect(screen.getByText('Drop to add to the queue')).toBeInTheDocument();

    fireEvent.dragLeave(zone);
    expect(screen.getByText('Drop audio files here')).toBeInTheDocument();
  });

  it('ignores drops while a batch is running', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} disabled />);

    fireEvent.drop(screen.getByRole('button', { name: /Add audio files/ }), {
      dataTransfer: { files: [audioFile('a.mp3')] },
    });

    expect(onFiles).not.toHaveBeenCalled();
  });

  it('passes files chosen in the file picker change event', () => {
    const onFiles = vi.fn();
    const { container } = render(<DropZone onFiles={onFiles} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const picked = audioFile('picked.wav', 'audio/wav');

    fireEvent.change(input, { target: { files: [picked] } });

    expect(onFiles).toHaveBeenCalledWith([picked]);
    expect(input.value).toBe('');
  });

  it('can pick the same file twice because the input value is cleared', () => {
    const onFiles = vi.fn();
    const { container } = render(<DropZone onFiles={onFiles} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const picked = audioFile('again.mp3');

    fireEvent.change(input, { target: { files: [picked] } });
    fireEvent.change(input, { target: { files: [picked] } });

    expect(onFiles).toHaveBeenCalledTimes(2);
  });

  it('opens the hidden picker once from the button and does not enqueue on click', () => {
    const onFiles = vi.fn();
    const { container } = render(<DropZone onFiles={onFiles} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');

    fireEvent.click(screen.getByRole('button', { name: /Add audio files/ }));

    expect(click).toHaveBeenCalledTimes(1);
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('prevents the browser from navigating when a file is dropped on the page', () => {
    render(<DropZone onFiles={vi.fn()} />);

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    const dragover = new Event('dragover', { bubbles: true, cancelable: true });
    window.dispatchEvent(dragover);
    window.dispatchEvent(drop);

    expect(dragover.defaultPrevented).toBe(true);
    expect(drop.defaultPrevented).toBe(true);
  });
});
