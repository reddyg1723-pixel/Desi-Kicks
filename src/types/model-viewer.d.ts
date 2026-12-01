import type React from 'react';
import type { ModelViewerElement } from '@google/model-viewer';

export interface ModelViewerJSX
  extends React.DetailedHTMLProps<
    React.HTMLAttributes<ModelViewerElement>,
    ModelViewerElement
  > {
  src?: string;
  alt?: string;
  poster?: string;
  loading?: 'auto' | 'lazy' | 'eager';
  reveal?: 'auto' | 'manual';
  'with-credentials'?: boolean;
  'camera-controls'?: boolean;
  'disable-pan'?: boolean;
  'disable-tap'?: boolean;
  'disable-zoom'?: boolean;
  'touch-action'?: 'pan-y' | 'pan-x' | 'none';
  'auto-rotate'?: boolean;
  'auto-rotate-delay'?: number | string;
  'rotation-per-second'?: string;
  'interaction-prompt'?: 'auto' | 'none';
  'interaction-prompt-style'?: 'basic' | 'wiggle';
  'camera-orbit'?: string;
  'camera-target'?: string;
  'field-of-view'?: string;
  'min-camera-orbit'?: string;
  'max-camera-orbit'?: string;
  'min-field-of-view'?: string;
  'max-field-of-view'?: string;
  'orbit-sensitivity'?: number | string;
  'zoom-sensitivity'?: number | string;
  'shadow-intensity'?: number | string;
  'shadow-softness'?: number | string;
  exposure?: number | string;
  'environment-image'?: string;
  'skybox-image'?: string;
  'tone-mapping'?: 'neutral' | 'aces' | 'agx' | 'commerce';
  scale?: string;
  orientation?: string;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': ModelViewerJSX;
    }
  }
}
