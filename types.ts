
// FIX: Removed circular import of 'Page' which was causing declaration conflicts.
export enum Page {
  Home = 'Home',
  Embroidery = 'Embroidery',
  Recolor = 'Fabric Color',
  Design = 'New Design',
  Pattern = 'Pattern',
  FashionCreator = 'Create Your Fashion',
  ThreeDVisualization = '3D Visualization',
}

export interface ModuleProps {
  onNavigate: (page: Page) => void;
}

export interface GeneratedImage {
  src: string;
  alt: string;
}

export interface Color {
  name: string;
  hex: string;
}

export interface ColorPalette {
  name: string;
  colors: Color[];
}

export interface EmbroiderySuggestionPayload {
  palettes: ColorPalette[];
}

export interface EmbroideryResult {
  stitchedImage: GeneratedImage | null;
  colorSuggestions: EmbroiderySuggestionPayload;
  photoshootImage: GeneratedImage | null;
}

export interface RecolorResult {
  recoloredImages: GeneratedImage[];
  colorSuggestions: string;
  photoshootImage?: GeneratedImage | null;
}

export interface DesignResult {
  designImage: GeneratedImage | null;
}

export interface PatternPiece {
  id: string;
  name: string;
  cut: number;
  onFold: boolean;
  path: string; // SVG path data string, e.g., "M10 10 L20 20..."
  grainline?: {
    start: { x: number; y: number };
    end: { x: number; y: number };
  };
  notches?: {
    position: { x: number; y: number };
    angle: number;
  }[];
  annotations?: {
    position: { x: number; y: number };
    text: string;
  }[];
}

export interface PatternData {
  garmentType: string;
  size: string;
  units: 'cm' | 'in';
  pieces: PatternPiece[];
}

export interface YieldResult {
  requiredLengthMeters: number;
  explanation: string;
  layoutImage: GeneratedImage | null;
}

export interface ThreeDResult {
  renderedImages: GeneratedImage[];
}

export interface GarmentSpec {
  type: string;
  fit: 'regular' | 'relaxed' | 'slim';
  length_cm: number;
  neckline: 'crew' | 'v' | 'boat' | 'mandarin' | 'collar';
  sleeve: {
    type: 'cap' | 'short' | '3/4' | 'long' | 'kimono' | 'raglan';
    length_cm: number;
  };
  hem: 'straight' | 'rounded' | 'high-low' | 'asym';
  details: string[];
}

export interface FabricSpec {
  material: 'cotton' | 'rayon' | 'denim' | 'chiffon' | 'satin' | 'silk' | 'knit' | 'georgette' | 'jacquard';
  base_color_hex: string;
  print?: {
    type: 'placement' | 'all-over';
    repeat: 'tile' | 'half-drop' | 'brick';
    scale_cm: number;
    tile_asset_path?: string;
  };
}

export interface EmbroiderySpec {
  name: string;
  placement: 'yoke' | 'cuff' | 'hem' | 'chest' | 'back' | 'collar' | 'placket' | 'all-over';
  stitches: 'satin' | 'fill' | 'run' | 'chain';
  threads_hex: string[];
  svg_asset_path?: string;
}

export interface SpecExports {
  preview_front_png?: string;
  preview_back_png?: string;
  flats_pdf?: string;
  repeat_tile_png?: string;
  embroidery_svg?: string[];
}

export interface SpecJSON {
  project_name: string;
  garment: GarmentSpec;
  fabric: FabricSpec;
  embroidery?: EmbroiderySpec[];
  colorways?: string[];
  exports?: SpecExports;
  notes?: string;
}