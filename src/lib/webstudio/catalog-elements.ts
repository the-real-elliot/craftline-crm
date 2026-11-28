import type { ElementType, NodeStyleMap, WebStudioNode } from '../types/webstudio.ts';
import { makeNodeId } from './history-manager.ts';

export interface ElementPaletteItem {
  type: ElementType;
  label: string;
  category: 'typography' | 'media' | 'shapes' | 'layout' | 'navigation' | 'forms' | 'blocks';
  description: string;
}

export const ELEMENT_PALETTE_CATEGORIES: { id: ElementPaletteItem['category']; label: string }[] = [
  { id: 'typography', label: 'Typography' },
  { id: 'media', label: 'Media & Graphics' },
  { id: 'navigation', label: 'Buttons & Navigation' },
  { id: 'layout', label: 'Layout Containers' },
  { id: 'shapes', label: 'Shapes & Lines' },
  { id: 'forms', label: 'Forms & Inputs' },
  { id: 'blocks', label: 'Smart Blocks' },
];

export const ELEMENT_PALETTE: ElementPaletteItem[] = [
  { type: 'heading', label: 'Heading', category: 'typography', description: 'H1-H4 display & section headings' },
  { type: 'paragraph', label: 'Text Paragraph', category: 'typography', description: 'Body copy with line & letter spacing' },
  { type: 'richtext', label: 'Rich Text', category: 'typography', description: 'Multi-formatted text block with highlights' },

  { type: 'image', label: 'Image', category: 'media', description: 'Responsive photo with crop & fit controls' },
  { type: 'video', label: 'Video', category: 'media', description: 'MP4/WebM or YouTube embed video' },
  { type: 'icon', label: 'Icon', category: 'media', description: 'Crisp scalable vector UI icon' },
  { type: 'svg', label: 'SVG Graphic', category: 'media', description: 'Custom inline vector artwork' },

  { type: 'button', label: 'Button', category: 'navigation', description: 'Interactive CTA button with hover states' },
  { type: 'link', label: 'Text Link', category: 'navigation', description: 'Internal page or external hyperlink' },
  { type: 'navigation', label: 'Navigation Bar', category: 'navigation', description: 'Multi-link responsive menu' },
  { type: 'header', label: 'Header', category: 'navigation', description: 'Brand logo, nav links & action CTA' },
  { type: 'footer', label: 'Footer', category: 'navigation', description: 'Multi-column footer with links' },

  { type: 'container', label: 'Container', category: 'layout', description: 'Freeform or auto-layout box' },
  { type: 'flex', label: 'Flex Stack', category: 'layout', description: 'Horizontal or vertical flexbox stack' },
  { type: 'grid', label: 'CSS Grid', category: 'layout', description: 'Multi-column responsive grid' },

  { type: 'rectangle', label: 'Rectangle', category: 'shapes', description: 'Rounded box, surface, or badge' },
  { type: 'circle', label: 'Circle', category: 'shapes', description: 'Circular badge, avatar frame, or orb' },
  { type: 'line', label: 'Line', category: 'shapes', description: 'Decorative horizontal or angled rule' },
  { type: 'divider', label: 'Divider', category: 'shapes', description: 'Subtle horizontal content separator' },

  { type: 'form', label: 'Form Container', category: 'forms', description: 'Interactive lead/contact form with fields' },
  { type: 'input', label: 'Input Field', category: 'forms', description: 'Labeled single-line text/email input' },
  { type: 'textarea', label: 'Textarea', category: 'forms', description: 'Multi-line message box' },
  { type: 'checkbox', label: 'Checkbox', category: 'forms', description: 'Consent or preference checkbox' },
  { type: 'dropdown', label: 'Dropdown Select', category: 'forms', description: 'Option selector input' },

  { type: 'card', label: 'Card', category: 'blocks', description: 'Structured card with title, text & action' },
  { type: 'gallery', label: 'Image Gallery', category: 'blocks', description: 'Multi-image responsive showcase grid' },
  { type: 'social', label: 'Social Links', category: 'blocks', description: 'Row of social profile icons & links' },
  { type: 'embed', label: 'HTML / Embed', category: 'blocks', description: 'Custom embed or iframe snippet' },
];

export const WEBSTUDIO_ICONS: Record<string, { label: string; paths: string[] }> = {
  sparkles: {
    label: 'Sparkles',
    paths: [
      'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z',
      'M5 3v4M3 5h4M19 17v4M17 19h4',
    ],
  },
  rocket: {
    label: 'Rocket',
    paths: [
      'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z',
      'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z',
    ],
  },
  shield: {
    label: 'Shield',
    paths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4'],
  },
  zap: {
    label: 'Lightning',
    paths: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
  },
  layers: {
    label: 'Layers',
    paths: [
      'M12 2L2 7l10 5 10-5-10-5z',
      'M2 17l10 5 10-5',
      'M2 12l10 5 10-5',
    ],
  },
  star: {
    label: 'Star',
    paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  },
  check: {
    label: 'Check Circle',
    paths: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'M22 4L12 14.01l-3-3'],
  },
  globe: {
    label: 'Globe',
    paths: [
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z',
      'M2 12h20',
      'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
    ],
  },
};

export function createPlaceholderImageSvg(
  title: string = 'Visual Asset',
  accent: string = '#433bff',
  bgStart: string = '#eef2ff',
  bgEnd: string = '#dbeafe'
): string {
  const safe = title.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgStart}"/><stop offset="100%" stop-color="${bgEnd}"/></linearGradient></defs><rect width="800" height="520" rx="20" fill="url(#g)"/><circle cx="630" cy="130" r="90" fill="${accent}" fill-opacity="0.14"/><circle cx="190" cy="390" r="120" fill="${accent}" fill-opacity="0.10"/><rect x="120" y="130" width="560" height="260" rx="16" fill="#ffffff" fill-opacity="0.88" stroke="${accent}" stroke-opacity="0.22"/><path d="M180 330l110-105 90 85 110-120 130 140H180z" fill="${accent}" fill-opacity="0.22"/><circle cx="290" cy="200" r="24" fill="${accent}" fill-opacity="0.45"/><text x="400" y="445" font-family="Inter,system-ui,sans-serif" font-size="18" font-weight="600" fill="#1e1b4b" text-anchor="middle">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEFAULT_SVG_ARTWORK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><rect width="160" height="160" rx="32" fill="#EEF2FF"/><path d="M40 108L80 42L120 108H40Z" fill="#433BFF" fill-opacity="0.85"/><circle cx="108" cy="54" r="16" fill="#38BDF8"/></svg>`;

export function createElementNode(
  type: ElementType,
  dropPos: { x: number; y: number } = { x: 80, y: 80 },
  options: {
    inFlowParent?: boolean;
    src?: string;
    alt?: string;
    name?: string;
    svgMarkup?: string;
  } = {}
): WebStudioNode {
  const x = Math.max(0, Math.round(dropPos.x));
  const y = Math.max(0, Math.round(dropPos.y));
  const positionMode = options.inFlowParent ? 'relative' : 'absolute';
  const baseGeo: Partial<NodeStyleMap> = options.inFlowParent
    ? { positionMode: 'relative' }
    : { positionMode, x, y };

  switch (type) {
    case 'heading':
      return {
        id: makeNodeId('heading'),
        type: 'heading',
        name: options.name ?? 'Heading',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '560px',
          height: 'auto',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 40,
          fontWeight: '700',
          lineHeight: 1.15,
          letterSpacing: -0.02,
          color: '#050315',
          textAlign: 'left',
        },
        responsive: {
          mobile_portrait: { fontSize: 28, width: '100%' },
        },
        props: {
          text: 'Design Websites With Canvas Precision',
          headingLevel: 'h2',
        },
        children: [],
      };

    case 'paragraph':
      return {
        id: makeNodeId('text'),
        type: 'paragraph',
        name: options.name ?? 'Text Paragraph',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '480px',
          height: 'auto',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 16,
          fontWeight: '400',
          lineHeight: 1.65,
          color: '#475569',
          textAlign: 'left',
        },
        props: {
          text: 'Craft responsive pages visually with Photoshop-grade canvas controls and clean semantic HTML export.',
        },
        children: [],
      };

    case 'richtext':
      return {
        id: makeNodeId('richtext'),
        type: 'richtext',
        name: options.name ?? 'Rich Text',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '520px',
          height: 'auto',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 16,
          lineHeight: 1.65,
          color: '#1e293b',
          paddingTop: 8,
          paddingRight: 8,
          paddingBottom: 8,
          paddingLeft: 8,
        },
        props: {
          text: 'Build faster with reusable design tokens, responsive breakpoints, and instant multi-page exports.',
          html: '<strong>Build faster</strong> with <em>reusable design tokens</em>, responsive breakpoints, and clean multi-page exports.',
        },
        children: [],
      };

    case 'image':
      return {
        id: makeNodeId('image'),
        type: 'image',
        name: options.name ?? 'Image',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '440px',
          height: '280px',
          borderRadius: 12,
          objectFit: 'cover',
          objectPosition: 'center center',
          imageScale: 1,
          overflow: 'hidden',
          boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.14)',
        },
        props: {
          src: options.src ?? createPlaceholderImageSvg(options.name ?? 'Studio Visual'),
          alt: options.alt ?? 'Website showcase visual',
        },
        children: [],
      };

    case 'video':
      return {
        id: makeNodeId('video'),
        type: 'video',
        name: options.name ?? 'Video Player',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '560px',
          height: '315px',
          borderRadius: 12,
          backgroundColor: '#0f172a',
          overflow: 'hidden',
        },
        props: {
          src: options.src ?? 'https://www.youtube.com/embed/dQw4w9WgXcQ',
          controls: true,
          autoplay: false,
          muted: false,
          loop: false,
          alt: 'Embedded product video',
        },
        children: [],
      };

    case 'button':
      return {
        id: makeNodeId('button'),
        type: 'button',
        name: options.name ?? 'Button',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '180px',
          height: '46px',
          backgroundColor: '#433bff',
          hoverBackgroundColor: '#2f27ce',
          color: '#ffffff',
          hoverColor: '#ffffff',
          hoverScale: 1.02,
          activeScale: 0.98,
          transitionMs: 180,
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 15,
          fontWeight: '600',
          borderRadius: 10,
          borderWidth: 0,
          textAlign: 'center',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 20px -6px rgba(67, 59, 255, 0.45)',
        },
        props: {
          text: 'Get Started',
          href: '#contact',
        },
        interactions: [{ trigger: 'click', action: 'none' }],
        children: [],
      };

    case 'link':
      return {
        id: makeNodeId('link'),
        type: 'link',
        name: options.name ?? 'Link',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '160px',
          height: '32px',
          color: '#433bff',
          hoverColor: '#2f27ce',
          fontSize: 15,
          fontWeight: '600',
          textDecoration: 'underline',
          display: 'inline-flex',
          alignItems: 'center',
        },
        props: {
          text: 'Learn more ->',
          href: '#',
        },
        children: [],
      };

    case 'icon':
      return {
        id: makeNodeId('icon'),
        type: 'icon',
        name: options.name ?? 'Icon',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '52px',
          height: '52px',
          color: '#433bff',
          backgroundColor: '#eef2ff',
          borderRadius: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        },
        props: {
          iconName: 'sparkles',
          alt: 'Feature icon',
        },
        children: [],
      };

    case 'svg':
      return {
        id: makeNodeId('svg'),
        type: 'svg',
        name: options.name ?? 'SVG Graphic',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '140px',
          height: '140px',
          borderRadius: 16,
        },
        props: {
          svgMarkup: options.svgMarkup ?? DEFAULT_SVG_ARTWORK,
          alt: 'Vector brand graphic',
        },
        children: [],
      };

    case 'rectangle':
      return {
        id: makeNodeId('rect'),
        type: 'rectangle',
        name: options.name ?? 'Rectangle',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '260px',
          height: '160px',
          backgroundColor: '#eef2ff',
          borderColor: '#c7d2fe',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 16,
        },
        props: {},
        children: [],
      };

    case 'circle':
      return {
        id: makeNodeId('circle'),
        type: 'circle',
        name: options.name ?? 'Circle',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '140px',
          height: '140px',
          backgroundColor: '#433bff',
          borderRadius: 9999,
          opacity: 0.9,
        },
        props: {},
        children: [],
      };

    case 'line':
      return {
        id: makeNodeId('line'),
        type: 'line',
        name: options.name ?? 'Line',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '320px',
          height: '4px',
          backgroundColor: '#433bff',
          borderRadius: 999,
        },
        props: {},
        children: [],
      };

    case 'divider':
      return {
        id: makeNodeId('divider'),
        type: 'divider',
        name: options.name ?? 'Divider',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '800px',
          height: '2px',
          backgroundColor: '#e2e8f0',
        },
        props: {},
        children: [],
      };

    case 'container':
      return {
        id: makeNodeId('container'),
        type: 'container',
        name: options.name ?? 'Container',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'flex',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          width: options.inFlowParent ? '100%' : '640px',
          height: 'auto',
          minHeight: '220px',
          backgroundColor: '#ffffff',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 16,
          paddingTop: 28,
          paddingRight: 28,
          paddingBottom: 28,
          paddingLeft: 28,
        },
        props: {},
        children: [],
      };

    case 'flex':
      return {
        id: makeNodeId('flex'),
        type: 'flex',
        name: options.name ?? 'Flex Stack',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'flex',
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 20,
          width: options.inFlowParent ? '100%' : '760px',
          height: 'auto',
          minHeight: '160px',
          backgroundColor: '#f8fafc',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'dashed',
          borderRadius: 14,
          paddingTop: 24,
          paddingRight: 24,
          paddingBottom: 24,
          paddingLeft: 24,
        },
        responsive: {
          mobile_portrait: { flexDirection: 'column', alignItems: 'stretch' },
        },
        props: {},
        children: [],
      };

    case 'grid':
      return {
        id: makeNodeId('grid'),
        type: 'grid',
        name: options.name ?? 'CSS Grid',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'grid',
          display: 'grid',
          gridColumns: 3,
          gap: 20,
          width: options.inFlowParent ? '100%' : '960px',
          height: 'auto',
          minHeight: '220px',
          backgroundColor: '#f8fafc',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'dashed',
          borderRadius: 14,
          paddingTop: 24,
          paddingRight: 24,
          paddingBottom: 24,
          paddingLeft: 24,
        },
        responsive: {
          tablet: { gridColumns: 2 },
          mobile_portrait: { gridColumns: 1 },
        },
        props: {},
        children: [],
      };

    case 'navigation':
      return {
        id: makeNodeId('nav'),
        type: 'navigation',
        name: options.name ?? 'Navigation Bar',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '720px',
          height: '56px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 28,
          backgroundColor: '#ffffff',
          borderRadius: 12,
          paddingLeft: 20,
          paddingRight: 20,
          color: '#0f172a',
          fontSize: 15,
          fontWeight: '500',
        },
        props: {
          navItems: [
            { id: 'n1', label: 'Features', href: '#features' },
            { id: 'n2', label: 'Pricing', href: '#pricing' },
            { id: 'n3', label: 'About', href: '#about' },
            { id: 'n4', label: 'Contact', href: '#contact' },
          ],
        },
        children: [],
      };

    case 'header':
      return {
        id: makeNodeId('header'),
        type: 'header',
        name: options.name ?? 'Site Header',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '1160px',
          height: '76px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#ffffff',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 14,
          paddingLeft: 28,
          paddingRight: 28,
          color: '#050315',
          fontSize: 15,
          fontWeight: '500',
        },
        props: {
          brandTitle: 'Craftline Studio',
          text: 'Get Started',
          href: '#contact',
          navItems: [
            { id: 'h1', label: 'Solutions', href: '#features' },
            { id: 'h2', label: 'Work', href: '#portfolio' },
            { id: 'h3', label: 'Pricing', href: '#pricing' },
            { id: 'h4', label: 'Contact', href: '#contact' },
          ],
        },
        children: [],
      };

    case 'footer':
      return {
        id: makeNodeId('footer'),
        type: 'footer',
        name: options.name ?? 'Site Footer',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '1160px',
          height: 'auto',
          minHeight: '180px',
          backgroundColor: '#050315',
          color: '#e2e8f0',
          borderRadius: 16,
          paddingTop: 40,
          paddingRight: 40,
          paddingBottom: 40,
          paddingLeft: 40,
        },
        props: {
          brandTitle: 'Craftline Studio',
          text: 'Modern visual experiences built cleanly with Craftline WebStudio.',
          navItems: [
            { id: 'f1', label: 'Home', href: '/' },
            { id: 'f2', label: 'Features', href: '#features' },
            { id: 'f3', label: 'Pricing', href: '#pricing' },
            { id: 'f4', label: 'Privacy', href: '#privacy' },
          ],
        },
        children: [],
      };

    case 'form':
      return {
        id: makeNodeId('form'),
        type: 'form',
        name: options.name ?? 'Contact Form',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'flex',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          width: options.inFlowParent ? '100%' : '480px',
          height: 'auto',
          backgroundColor: '#ffffff',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 16,
          paddingTop: 28,
          paddingRight: 28,
          paddingBottom: 28,
          paddingLeft: 28,
          boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.08)',
        },
        props: {
          submitLabel: 'Send Message',
          successMessage: 'Thank you! We received your submission.',
        },
        children: [
          createElementNode('input', { x: 0, y: 0 }, { inFlowParent: true, name: 'Full Name Input' }),
          {
            ...createElementNode('input', { x: 0, y: 0 }, { inFlowParent: true, name: 'Email Input' }),
            props: { label: 'Email Address', placeholder: 'you@company.com', inputType: 'email', inputName: 'email', required: true },
          },
          createElementNode('textarea', { x: 0, y: 0 }, { inFlowParent: true, name: 'Message Field' }),
        ],
      };

    case 'input':
      return {
        id: makeNodeId('input'),
        type: 'input',
        name: options.name ?? 'Input Field',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '320px',
          height: 'auto',
          fontSize: 14,
          color: '#0f172a',
        },
        props: {
          label: 'Full Name',
          placeholder: 'Alex Morgan',
          inputType: 'text',
          inputName: 'name',
          required: true,
        },
        children: [],
      };

    case 'textarea':
      return {
        id: makeNodeId('textarea'),
        type: 'textarea',
        name: options.name ?? 'Textarea',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '320px',
          height: 'auto',
          fontSize: 14,
          color: '#0f172a',
        },
        props: {
          label: 'Project Details',
          placeholder: 'Tell us about your timeline and goals…',
          inputName: 'message',
          required: false,
        },
        children: [],
      };

    case 'checkbox':
      return {
        id: makeNodeId('checkbox'),
        type: 'checkbox',
        name: options.name ?? 'Checkbox',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '280px',
          height: '32px',
          fontSize: 14,
          color: '#334155',
        },
        props: {
          label: 'I agree to receive project updates',
          inputName: 'consent',
          checked: false,
        },
        children: [],
      };

    case 'dropdown':
      return {
        id: makeNodeId('dropdown'),
        type: 'dropdown',
        name: options.name ?? 'Dropdown Select',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '320px',
          height: 'auto',
          fontSize: 14,
          color: '#0f172a',
        },
        props: {
          label: 'Inquiry Topic',
          inputName: 'topic',
          options: ['Website Design', 'Product Launch', 'Enterprise Plan', 'Other'],
        },
        children: [],
      };

    case 'card':
      return {
        id: makeNodeId('card'),
        type: 'card',
        name: options.name ?? 'Feature Card',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'flex',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          width: options.inFlowParent ? '100%' : '340px',
          height: 'auto',
          backgroundColor: '#ffffff',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 16,
          paddingTop: 24,
          paddingRight: 24,
          paddingBottom: 24,
          paddingLeft: 24,
          boxShadow: '0 8px 24px -10px rgba(15, 23, 42, 0.08)',
        },
        props: {},
        children: [
          createElementNode('icon', { x: 0, y: 0 }, { inFlowParent: true }),
          {
            ...createElementNode('heading', { x: 0, y: 0 }, { inFlowParent: true, name: 'Card Title' }),
            styles: { positionMode: 'relative', width: '100%', fontSize: 20, fontWeight: '700', color: '#050315' },
            props: { text: 'Visual Precision', headingLevel: 'h3' },
          },
          {
            ...createElementNode('paragraph', { x: 0, y: 0 }, { inFlowParent: true, name: 'Card Copy' }),
            styles: { positionMode: 'relative', width: '100%', fontSize: 15, lineHeight: 1.6, color: '#475569' },
            props: { text: 'Drag elements anywhere, align with smart guides, and refine spacing per device.' },
          },
        ],
      };

    case 'gallery':
      return {
        id: makeNodeId('gallery'),
        type: 'gallery',
        name: options.name ?? 'Image Gallery',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '960px',
          height: 'auto',
          gap: 16,
          gridColumns: 3,
        },
        responsive: {
          tablet: { gridColumns: 2 },
          mobile_portrait: { gridColumns: 1 },
        },
        props: {
          galleryItems: [
            { id: 'g1', src: createPlaceholderImageSvg('Showcase 01', '#433bff'), alt: 'Showcase 01', caption: 'Modern Dashboard' },
            { id: 'g2', src: createPlaceholderImageSvg('Showcase 02', '#0ea5e9'), alt: 'Showcase 02', caption: 'Brand Experience' },
            { id: 'g3', src: createPlaceholderImageSvg('Showcase 03', '#16a36a'), alt: 'Showcase 03', caption: 'Mobile Responsive' },
          ],
        },
        children: [],
      };

    case 'social':
      return {
        id: makeNodeId('social'),
        type: 'social',
        name: options.name ?? 'Social Links',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: '260px',
          height: '44px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: '#334155',
        },
        props: {
          socialLinks: [
            { id: 's1', network: 'twitter', url: 'https://x.com' },
            { id: 's2', network: 'linkedin', url: 'https://linkedin.com' },
            { id: 's3', network: 'github', url: 'https://github.com' },
            { id: 's4', network: 'instagram', url: 'https://instagram.com' },
          ],
        },
        children: [],
      };

    case 'embed':
      return {
        id: makeNodeId('embed'),
        type: 'embed',
        name: options.name ?? 'Custom Embed',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          width: options.inFlowParent ? '100%' : '520px',
          height: '200px',
          backgroundColor: '#f8fafc',
          borderColor: '#cbd5e1',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 12,
          paddingTop: 16,
          paddingRight: 16,
          paddingBottom: 16,
          paddingLeft: 16,
        },
        props: {
          embedHtml: '<div style="font-family:Inter,sans-serif;text-align:center;padding:24px;color:#334155;">Custom HTML / Widget Embed</div>',
        },
        children: [],
      };

    case 'group':
    default:
      return {
        id: makeNodeId('group'),
        type: 'group',
        name: options.name ?? 'Group',
        locked: false,
        visible: true,
        styles: {
          ...baseGeo,
          layoutMode: 'freeform',
          width: '400px',
          height: '240px',
        },
        props: {},
        children: [],
      };
  }
}
