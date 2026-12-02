export type PastelColorKey =
  | 'cream'
  | 'strawberry'
  | 'honey'
  | 'peach'
  | 'mint'
  | 'lavender';

export interface PastelSwatch {
  key: PastelColorKey;
  label: string;
  hex: string;
  borderHex: string;
  accentHex: string;
}

export const PASTEL_PALETTE: PastelSwatch[] = [
  {
    key: 'cream',
    label: 'Crema Doypack Pastel',
    hex: '#FFFBEB',
    borderHex: '#FDE68A',
    accentHex: '#312E81',
  },
  {
    key: 'strawberry',
    label: 'Rosa Fresa Suave',
    hex: '#FCE7F3',
    borderHex: '#FBCFE8',
    accentHex: '#9D174D',
  },
  {
    key: 'honey',
    label: 'Amarillo Miel Pastel',
    hex: '#FEF3C7',
    borderHex: '#FCD34D',
    accentHex: '#9D174D',
  },
  {
    key: 'peach',
    label: 'Durazno Cereal Pastel',
    hex: '#FFEDD5',
    borderHex: '#FED7AA',
    accentHex: '#9D174D',
  },
  {
    key: 'mint',
    label: 'Verde Nutrición Menta',
    hex: '#D1FAE5',
    borderHex: '#A7F3D0',
    accentHex: '#312E81',
  },
  {
    key: 'lavender',
    label: 'Lavanda Suave',
    hex: '#EDE9FE',
    borderHex: '#DDD6FE',
    accentHex: '#312E81',
  },
];

export type SlideElementType =
  | 'card'
  | 'text'
  | 'image'
  | 'table'
  | 'bars'
  | 'linkCard';

export interface TableData {
  headers: string[];
  rows: string[][];
}

export interface PriceBarItem {
  id: string;
  label: string;
  packInfo: string;
  packPrice: string;
  discount: string;
  per100gText: string;
  per100gValue: number;
  barColor: string;
}

export interface SlideElement {
  id: string;
  type: SlideElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  bgColor: string;
  titleColor?: string;
  title?: string;
  body?: string;
  titleSize?: 'xl' | 'lg' | 'md' | 'sm';
  bodySize?: 'lg' | 'md' | 'sm' | 'xs';
  textAlign?: 'left' | 'center';
  imageSrc?: string;
  imageFit?: 'cover' | 'contain';
  imageCaption?: string;
  tableData?: TableData;
  barsData?: PriceBarItem[];
  linkUrl?: string;
  linkLabel?: string;
  zIndex: number;
}

export interface Slide {
  id: string;
  name: string;
  backgroundImage: string;
  elements: SlideElement[];
}

export interface PresentationProject {
  version: number;
  brand: string;
  updatedAt: string;
  slides: Slide[];
}

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
