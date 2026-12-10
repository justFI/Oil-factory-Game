import React, { useEffect, useRef } from 'react';
import { DioramaEngine } from './DioramaEngine';

/**
 * Thin React mount shell for the pure vanilla Three.js DioramaEngine.
 * Runs completely outside React's reconciler for zero-stutter 60fps rendering & smart-pipe interactions.
 */
export const OilDioramaScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const overlay = overlayRef.current;
    if (!container || !overlay) return;

    const engine = new DioramaEngine(container, overlay);
    return () => {
      engine.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}
    >
      <div
        ref={overlayRef}
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: 2,
        }}
      />
    </div>
  );
};
