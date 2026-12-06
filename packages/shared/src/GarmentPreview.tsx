import React, { useEffect, useRef, useState } from 'react';
import { loadGarment, recolorGarment, unpackMask, type ColorDesign } from './garment';

export function GarmentPreview({ design, imageUrl }: { design: ColorDesign; imageUrl: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    loadGarment(imageUrl, design.width, design.height).then(source => {
      if (!active || !canvas.current) return;
      canvas.current.width = source.width; canvas.current.height = source.height;
      canvas.current.getContext('2d')?.putImageData(recolorGarment(source, unpackMask(design), design.color), 0, 0);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [design, imageUrl]);
  return <figure style={{ margin: '8px 0', maxWidth: 240 }}>
    {!error && <canvas ref={canvas} role="img" aria-label={`Prenda personalizada en ${design.color}`}
      style={{ maxWidth: '100%', height: 'auto', borderRadius: 12 }} />}
    <figcaption><span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 14, background: design.color, border: '1px solid #71828a', marginRight: 6 }} />
      Color solicitado: {design.color}{error && ' · Vista previa no disponible'}</figcaption>
  </figure>;
}
