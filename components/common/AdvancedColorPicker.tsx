import React, { useState, useEffect, useRef, useCallback } from 'react';

// --- Helper Functions ---
const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
};

const rgbToHsl = (r: number, g: number, b: number) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
};

const hslToRgb = (h: number, s: number, l: number) => {
  h /= 360; s /= 100; l /= 100;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
};

const componentToHex = (c: number) => {
  const hex = c.toString(16);
  return hex.length === 1 ? "0" + hex : hex;
};

const rgbToHex = (r: number, g: number, b: number) => `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`;
// --- End Helper Functions ---

interface AdvancedColorPickerProps {
  color: string;
  onChange: (newColor: string) => void;
  onClose: () => void;
}

const AdvancedColorPicker: React.FC<AdvancedColorPickerProps> = ({ color, onChange, onClose }) => {
  const pickerRef = useRef<HTMLDivElement>(null);
  const slCanvasRef = useRef<HTMLCanvasElement>(null);
  const hueCanvasRef = useRef<HTMLCanvasElement>(null);
  const [hsl, setHsl] = useState({ h: 0, s: 100, l: 50 });
  const [hexInput, setHexInput] = useState(color);

  useEffect(() => {
    // Sync external color changes to internal state and hex input
    setHexInput(color);
    const rgb = hexToRgb(color);
    if (rgb) {
      const newHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
      setHsl(newHsl);
    }
  }, [color]);
  
  const drawSlCanvas = useCallback(() => {
    const canvas = slCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = `hsl(${hsl.h}, 100%, 50%)`;
    ctx.fillRect(0, 0, width, height);

    const whiteGradient = ctx.createLinearGradient(0, 0, width, 0);
    whiteGradient.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGradient;
    ctx.fillRect(0, 0, width, height);

    const blackGradient = ctx.createLinearGradient(0, 0, 0, height);
    blackGradient.addColorStop(0, 'rgba(0,0,0,0)');
    blackGradient.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackGradient;
    ctx.fillRect(0, 0, width, height);
  }, [hsl.h]);

  const drawHueCanvas = useCallback(() => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    for (let i = 0; i <= 1; i += 0.05) {
      gradient.addColorStop(i, `hsl(${i * 360}, 100%, 50%)`);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }, []);

  useEffect(() => {
    drawSlCanvas();
  }, [hsl.h, drawSlCanvas]);

  useEffect(() => {
    drawHueCanvas();
  }, [drawHueCanvas]);
  
  const handleHslChange = (newHsl: { h?: number, s?: number, l?: number }) => {
    const updatedHsl = { ...hsl, ...newHsl };
    setHsl(updatedHsl);
    const { r, g, b } = hslToRgb(updatedHsl.h, updatedHsl.s, updatedHsl.l);
    const newHex = rgbToHex(r, g, b);
    setHexInput(newHex);
    onChange(newHex);
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      let value = e.target.value;
      if (!value.startsWith('#')) {
          value = '#' + value;
      }
      setHexInput(value);
      if (/^#[0-9a-f]{6}$/i.test(value)) {
          onChange(value);
      }
  };

  const handleSlInteraction = (e: React.MouseEvent<HTMLCanvasElement> | MouseEvent) => {
    const canvas = slCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Clamp values between 0 and canvas dimensions
    const clampedX = Math.max(0, Math.min(x, canvas.width));
    const clampedY = Math.max(0, Math.min(y, canvas.height));
    const s = (clampedX / canvas.width) * 100;
    const l = 100 - (clampedY / canvas.height) * 100;
    handleHslChange({ s, l });
  };
  
  const handleHueInteraction = (e: React.MouseEvent<HTMLCanvasElement> | MouseEvent) => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const clampedY = Math.max(0, Math.min(y, canvas.height));
    const h = (clampedY / canvas.height) * 360;
    handleHslChange({ h });
  };

  const handleMouseDown = (handler: (e: MouseEvent) => void) => (e: React.MouseEvent<HTMLCanvasElement>) => {
    handler(e.nativeEvent); // Pass native event
    const mouseMove = (moveEvent: MouseEvent) => {
        handler(moveEvent);
    };
    const mouseUp = () => {
        document.removeEventListener('mousemove', mouseMove);
        document.removeEventListener('mouseup', mouseUp);
    };
    document.addEventListener('mousemove', mouseMove);
    document.addEventListener('mouseup', mouseUp);
  };
  
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
            onClose();
        }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  const slIndicatorX = (hsl.s / 100) * 150;
  const slIndicatorY = (1 - hsl.l / 100) * 150;
  const hueIndicatorY = (hsl.h / 360) * 150;

  return (
    <div ref={pickerRef} className="absolute z-10 bg-gray-800 p-4 rounded-lg border border-gray-600 shadow-2xl w-56 mt-2" onClick={e => e.stopPropagation()}>
        <div className="flex gap-3">
            <div className="relative">
                <canvas ref={slCanvasRef} width="150" height="150" className="cursor-pointer rounded" onMouseDown={handleMouseDown(handleSlInteraction)} />
                <div className="absolute pointer-events-none rounded-full w-3 h-3 border-2 border-white -translate-x-1/2 -translate-y-1/2" style={{ left: slIndicatorX, top: slIndicatorY, backgroundColor: color, mixBlendMode: 'difference' }}></div>
            </div>
            <div className="relative">
                <canvas ref={hueCanvasRef} width="20" height="150" className="cursor-pointer rounded" onMouseDown={handleMouseDown(handleHueInteraction)} />
                <div className="absolute pointer-events-none w-full h-1 bg-white rounded-sm -translate-y-1/2" style={{ top: hueIndicatorY, left: -2, right: -2, width: 'calc(100% + 4px)' }}></div>
            </div>
        </div>
        <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-400 w-5">H</span>
                <input type="range" min="0" max="360" value={hsl.h} onChange={e => handleHslChange({ h: +e.target.value })} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-400 w-5">S</span>
                <input type="range" min="0" max="100" value={hsl.s} onChange={e => handleHslChange({ s: +e.target.value })} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-400 w-5">L</span>
                <input type="range" min="0" max="100" value={hsl.l} onChange={e => handleHslChange({ l: +e.target.value })} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
            </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
            <div className="w-8 h-8 rounded border border-gray-600" style={{ backgroundColor: color }}></div>
            <input 
                type="text" 
                value={hexInput} 
                onChange={handleHexInputChange}
                className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white font-mono text-sm"
            />
        </div>
    </div>
  );
};

export default AdvancedColorPicker;
