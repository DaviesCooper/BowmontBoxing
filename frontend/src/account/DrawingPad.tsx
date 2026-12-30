import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useEffect, useRef } from 'react';
import SignaturePad from 'signature_pad';

/** A box to draw in with a finger, a pen or a mouse. Gives the drawing as a PNG data URL, or '' if empty. */
export function DrawingPad({
  label,
  height,
  onChange,
}: {
  label: string;
  height: number;
  onChange: (drawing: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<SignaturePad | null>(null);
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    const element = canvas.current!;
    const drawing = new SignaturePad(element, { penColor: '#0d0606' });
    pad.current = drawing;
    drawing.addEventListener('endStroke', () => report.current(drawing.toDataURL()));

    // A canvas has its own size in pixels, and setting that empties it. So draw again
    // what was there when the box changes size, such as when a phone is turned.
    const observer = new ResizeObserver(() => {
      const strokes = drawing.toData();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      element.width = element.offsetWidth * scale;
      element.height = element.offsetHeight * scale;
      element.getContext('2d')!.scale(scale, scale);
      drawing.fromData(strokes);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      drawing.off();
    };
  }, []);

  return (
    <div>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
        <Button
          size="small"
          aria-label={`Clear: ${label}`}
          onClick={() => {
            pad.current?.clear();
            onChange('');
          }}
        >
          Clear
        </Button>
      </Box>
      <Box
        component="canvas"
        ref={canvas}
        role="img"
        aria-label={label}
        sx={{
          display: 'block',
          width: '100%',
          height,
          bgcolor: '#fff',
          border: '1px solid rgba(13, 6, 6, 0.4)',
          borderRadius: 1,
          cursor: 'crosshair',
          touchAction: 'none',
        }}
      />
    </div>
  );
}
