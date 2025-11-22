import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  isActive: boolean;
  volume: number; // 0 to 1
}

const Visualizer: React.FC<VisualizerProps> = ({ isActive, volume }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    let phase = 0;

    const render = () => {
      // Resize
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      
      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      ctx.clearRect(0, 0, width, height);

      if (!isActive) {
        // Idle state: straight line
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(width, centerY);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        return;
      }

      // Active state: Sine waves
      // Base amplitude on volume, but keep a minimum movement so it looks "alive" even at low volume
      const amplitude = (volume * 100) + 10; 
      const frequency = 0.02;
      
      // Draw multiple waves for "neon" effect
      const colors = ['rgba(0, 245, 255, 0.8)', 'rgba(168, 85, 247, 0.6)', 'rgba(255, 255, 255, 0.3)'];
      
      colors.forEach((color, i) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3 - i;
        
        // Offset phase for each line
        const linePhase = phase + (i * 0.5);

        for (let x = 0; x < width; x++) {
          // Combine multiple sine waves for organic look
          const y = centerY + 
                    Math.sin(x * frequency + linePhase) * amplitude * Math.sin(x / width * Math.PI) +
                    Math.sin(x * frequency * 2 + linePhase) * (amplitude / 2) * Math.sin(x / width * Math.PI); // Envelope
          
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      phase += 0.15;
      animationId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animationId);
  }, [isActive, volume]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-24 rounded-xl bg-black/20 backdrop-blur-sm border border-white/5"
    />
  );
};

export default Visualizer;