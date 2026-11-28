export type BreakpointId =
  | 'desktop'
  | 'laptop'
  | 'tablet'
  | 'mobile_landscape'
  | 'mobile_portrait';

export interface BreakpointConfig {
  id: BreakpointId;
  label: string;
  shortLabel: string;
  width: number;
  maxMediaWidth: number | null; // null for base desktop
}

export const WEBSTUDIO_BREAKPOINTS: BreakpointConfig[] = [
  { id: 'desktop', label: 'Desktop (Base)', shortLabel: 'Desktop', width: 1280, maxMediaWidth: null },
  { id: 'laptop', label: 'Laptop', shortLabel: 'Laptop', width: 1024, maxMediaWidth: 1199 },
  { id: 'tablet', label: 'Tablet', shortLabel: 'Tablet', width: 768, maxMediaWidth: 991 },
  {
    id: 'mobile_landscape',
    label: 'Mobile Landscape',
    shortLabel: 'Mob L',
    width: 568,
    maxMediaWidth: 767,
  },
  {
    id: 'mobile_portrait',
    label: 'Mobile Portrait',
    shortLabel: 'Mobile',
    width: 390,
    maxMediaWidth: 479,
  },
];

export const BREAKPOINT_CASCADE_ORDER: BreakpointId[] = [
  'desktop',
  'laptop',
  'tablet',
  'mobile_landscape',
  'mobile_portrait',
];

export type ElementType =
  | 'heading'
  | 'paragraph'
  | 'richtext'
  | 'image'
  | 'video'
  | 'button'
  | 'link'
  | 'icon'
  | 'svg'
  | 'rectangle'
  | 'circle'
  | 'line'
  | 'divider'
  | 'container'
  | 'grid'
  | 'flex'
  | 'navigation'
  | 'header'
  | 'footer'
  | 'form'
  | 'input'
  | 'textarea'
  | 'checkbox'
  | 'dropdown'
  | 'card'
  | 'gallery'
  | 'social'
  | 'embed'
  | 'group';

export type LayoutMode = 'freeform' | 'flex' | 'grid';

export interface NodeStyleMap {
  // Position & Geometry (used seamlessly in Freeform OR auto-flow in Flex/Grid)
  positionMode?: 'absolute' | 'relative';
  x?: number;
  y?: number;
  width?: string; // e.g. '320px', '100%', 'auto'
  height?: string;
  minWidth?: string;
  maxWidth?: string;
  minHeight?: string;
  maxHeight?: string;
  rotation?: number; // degrees
  zIndex?: number;

  // Layout (Container / Flex / Grid / Section)
  layoutMode?: LayoutMode;
  display?: 'block' | 'flex' | 'grid' | 'inline-flex' | 'none';
  flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  flexWrap?: 'nowrap' | 'wrap';
  justifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around';
  alignItems?: 'flex-start' | 'center' | 'flex-end' | 'stretch';
  gridColumns?: number;
  gap?: number;

  // Spacing
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;

  // Typography
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  color?: string;
  textDecoration?: 'none' | 'underline' | 'line-through';
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  textShadow?: string;
  paragraphSpacing?: number;
  textBackground?: string;

  // Appearance & Effects
  backgroundColor?: string;
  backgroundGradient?: string;
  opacity?: number; // 0-1
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none';
  borderColor?: string;
  borderRadius?: number;
  boxShadow?: string;
  blur?: number;
  brightness?: number;
  contrast?: number;
  saturate?: number;
  overflow?: 'visible' | 'hidden' | 'auto';

  // Image / Media
  objectFit?: 'cover' | 'contain' | 'fill' | 'none';
  objectPosition?: string;
  imageScale?: number; // zoom crop factor e.g. 1..2.5

  // Responsive visibility & Interactive states
  hidden?: boolean;
  hoverBackgroundColor?: string;
  hoverColor?: string;
  hoverScale?: number;
  hoverShadow?: string;
  activeScale?: number;
  transitionMs?: number;
}

export type AnimationType =
  | 'none'
  | 'fade-in'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom-in'
  | 'parallax';

export type AnimationTrigger = 'on-load' | 'on-scroll' | 'on-hover' | 'on-click';

export interface NodeAnimationConfig {
  type: AnimationType;
  trigger: AnimationTrigger;
  durationMs: number;
  delayMs: number;
  easing: 'ease-out' | 'ease-in-out' | 'linear' | 'cubic-bezier(0.22, 1, 0.36, 1)';
  repeat: boolean;
  direction?: 'normal' | 'alternate';
  parallaxSpeed?: number; // -0.5 to 0.5
}

export type InteractionAction =
  | 'none'
  | 'navigate_page'
  | 'external_url'
  | 'scroll_to_node'
  | 'toggle_visibility';

export interface NodeInteractionConfig {
  trigger: 'click' | 'hover';
  action: InteractionAction;
  targetPageId?: string;
  externalUrl?: string;
  openInNewTab?: boolean;
  targetNodeId?: string;
}

export interface WebStudioLinkItem {
  id: string;
  label: string;
  href: string;
  targetPageId?: string;
}

export interface WebStudioGalleryItem {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  assetId?: string;
}

export interface WebStudioNodeProps {
  text?: string;
  html?: string; // sanitized rich inline markup for richtext
  headingLevel?: 'h1' | 'h2' | 'h3' | 'h4';
  src?: string;
  assetId?: string;
  alt?: string;
  iconName?: string;
  svgMarkup?: string;
  videoPoster?: string;
  controls?: boolean;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  href?: string;
  targetPageId?: string;
  openInNewTab?: boolean;
  navItems?: WebStudioLinkItem[];
  brandTitle?: string;
  socialLinks?: { id: string; network: 'twitter' | 'linkedin' | 'github' | 'instagram' | 'youtube' | 'globe'; url: string }[];
  galleryItems?: WebStudioGalleryItem[];
  embedHtml?: string;
  // Form & Inputs
  placeholder?: string;
  inputType?: 'text' | 'email' | 'tel' | 'number' | 'password' | 'url';
  inputName?: string;
  label?: string;
  required?: boolean;
  checked?: boolean;
  options?: string[];
  submitLabel?: string;
  successMessage?: string;
}

export interface WebStudioNode {
  id: string;
  type: ElementType;
  name: string;
  locked: boolean;
  visible: boolean;
  componentId?: string | null; // Reference to shared WebStudioComponent
  styles: NodeStyleMap; // Base Desktop styles
  responsive?: Partial<Record<Exclude<BreakpointId, 'desktop'>, Partial<NodeStyleMap>>>;
  props: WebStudioNodeProps;
  animation?: NodeAnimationConfig;
  interactions?: NodeInteractionConfig[];
  children: WebStudioNode[];
}

export interface PageSeoConfig {
  title: string;
  description: string;
  ogImage?: string;
  noIndex?: boolean;
}

export interface WebStudioPage {
  id: string;
  name: string;
  slug: string; // e.g. '/' or 'about'
  isHome: boolean;
  order: number;
  backgroundColor: string;
  canvasHeight: number; // default canvas page height in px (auto expands with content)
  seo: PageSeoConfig;
  nodes: WebStudioNode[];
}

export interface WebStudioColorToken {
  id: string;
  name: string;
  value: string;
}

export interface WebStudioGradientToken {
  id: string;
  name: string;
  value: string;
}

export interface WebStudioTypographyPreset {
  id: string;
  name: string;
  category: 'heading' | 'body';
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  lineHeight: number;
  letterSpacing: number;
}

export interface WebStudioCustomFont {
  id: string;
  family: string;
  sourceUrl: string; // Google Fonts CSS URL or WOFF2/TTF data URL
  format: 'google_css' | 'woff2' | 'ttf';
}

export interface WebStudioSpacingToken {
  id: string;
  name: string;
  valuePx: number;
}

export interface WebStudioDesignSystem {
  colors: WebStudioColorToken[];
  gradients: WebStudioGradientToken[];
  typographyPresets: WebStudioTypographyPreset[];
  customFonts: WebStudioCustomFont[];
  spacingTokens: WebStudioSpacingToken[];
}

export interface WebStudioComponent {
  id: string;
  name: string;
  category: 'button' | 'card' | 'header' | 'footer' | 'navigation' | 'section' | 'custom';
  rootNode: WebStudioNode;
  updatedAt: string;
}

export interface WebStudioGlobalSettings {
  siteTitle: string;
  faviconUrl?: string;
  sharedHeaderComponentId?: string | null;
  sharedFooterComponentId?: string | null;
}

export interface WebStudioProject {
  id: string;
  organizationId: string;
  workspaceId: string;
  name: string;
  description: string;
  templateId?: string | null;
  activePageId: string;
  pages: WebStudioPage[];
  components: WebStudioComponent[];
  designSystem: WebStudioDesignSystem;
  globalSettings: WebStudioGlobalSettings;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type WebStudioAssetKind = 'image' | 'svg' | 'video' | 'font';

export interface WebStudioAsset {
  id: string;
  organizationId: string;
  workspaceId: string;
  projectId: string | null; // workspace-wide or project-scoped
  name: string;
  kind: WebStudioAssetKind;
  mimeType: string;
  urlOrData: string; // URL, Data URL, SVG markup, or `idb://<blobId>` reference for large files
  width: number | null;
  height: number | null;
  sizeBytes: number;
  altText: string;
  tags: string[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebStudioVersion {
  id: string;
  projectId: string;
  workspaceId: string;
  organizationId: string;
  label: string;
  summary: string;
  snapshotJson: string;
  createdBy: string;
  createdAt: Date;
}

/**
 * Resolves effective CSS styles for a node at a given breakpoint using desktop-down cascade:
 * desktop -> laptop -> tablet -> mobile_landscape -> mobile_portrait
 */
export function resolveNodeStyles(node: WebStudioNode, breakpoint: BreakpointId): NodeStyleMap {
  const idx = BREAKPOINT_CASCADE_ORDER.indexOf(breakpoint);
  let resolved: NodeStyleMap = { ...node.styles };
  for (let i = 1; i <= idx; i++) {
    const bp = BREAKPOINT_CASCADE_ORDER[i] as Exclude<BreakpointId, 'desktop'>;
    const override = node.responsive?.[bp];
    if (override) {
      resolved = { ...resolved, ...override };
    }
  }
  return resolved;
}

/**
 * Checks whether a specific style key has an explicit override at the active breakpoint.
 */
export function hasBreakpointOverride<K extends keyof NodeStyleMap>(
  node: WebStudioNode,
  key: K,
  breakpoint: BreakpointId
): boolean {
  if (breakpoint === 'desktop') return false;
  const override = node.responsive?.[breakpoint];
  return Boolean(override && override[key] !== undefined);
}

export const DEFAULT_DESIGN_SYSTEM: WebStudioDesignSystem = {
  colors: [
    { id: 'c-primary', name: 'Craftline Primary', value: '#433bff' },
    { id: 'c-deep', name: 'Craftline Deep', value: '#2f27ce' },
    { id: 'c-ink', name: 'Ink Dark', value: '#050315' },
    { id: 'c-muted', name: 'Slate Muted', value: '#5b6472' },
    { id: 'c-surface', name: 'Surface White', value: '#ffffff' },
    { id: 'c-bg', name: 'Canvas Tint', value: '#fbfbfe' },
    { id: 'c-accent', name: 'Sky Accent', value: '#89cff0' },
    { id: 'c-success', name: 'Emerald Success', value: '#16a36a' },
  ],
  gradients: [
    {
      id: 'g-brand',
      name: 'Craftline Horizon',
      value: 'linear-gradient(135deg, #433bff 0%, #6366f1 55%, #38bdf8 100%)',
    },
    {
      id: 'g-soft',
      name: 'Soft Lavender Mist',
      value: 'linear-gradient(180deg, #ffffff 0%, #eef2ff 100%)',
    },
    {
      id: 'g-midnight',
      name: 'Midnight Ink',
      value: 'linear-gradient(135deg, #050315 0%, #1e1b4b 100%)',
    },
  ],
  typographyPresets: [
    {
      id: 'tp-h1',
      name: 'Display Hero H1',
      category: 'heading',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 48,
      fontWeight: '700',
      lineHeight: 1.12,
      letterSpacing: -0.025,
    },
    {
      id: 'tp-h2',
      name: 'Section Title H2',
      category: 'heading',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 32,
      fontWeight: '700',
      lineHeight: 1.2,
      letterSpacing: -0.02,
    },
    {
      id: 'tp-body',
      name: 'Body Copy',
      category: 'body',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 16,
      fontWeight: '400',
      lineHeight: 1.6,
      letterSpacing: 0,
    },
    {
      id: 'tp-caption',
      name: 'Caption / Label',
      category: 'body',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 13,
      fontWeight: '500',
      lineHeight: 1.4,
      letterSpacing: 0.01,
    },
  ],
  customFonts: [
    { id: 'f-inter', family: 'Inter', sourceUrl: '', format: 'google_css' },
    { id: 'f-playfair', family: 'Playfair Display', sourceUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;700&display=swap', format: 'google_css' },
    { id: 'f-jakarta', family: 'Plus Jakarta Sans', sourceUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap', format: 'google_css' },
    { id: 'f-mono', family: 'JetBrains Mono', sourceUrl: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&display=swap', format: 'google_css' },
  ],
  spacingTokens: [
    { id: 'sp-xs', name: 'XS (8px)', valuePx: 8 },
    { id: 'sp-sm', name: 'SM (16px)', valuePx: 16 },
    { id: 'sp-md', name: 'MD (24px)', valuePx: 24 },
    { id: 'sp-lg', name: 'LG (48px)', valuePx: 48 },
    { id: 'sp-xl', name: 'XL (80px)', valuePx: 80 },
  ],
};
