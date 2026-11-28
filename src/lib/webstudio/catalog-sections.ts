import type { WebStudioNode } from '../types/webstudio.ts';
import { createElementNode, createPlaceholderImageSvg } from './catalog-elements.ts';
import { makeNodeId } from './history-manager.ts';

export type SectionCategory =
  | 'hero'
  | 'navigation'
  | 'features'
  | 'about'
  | 'services'
  | 'testimonials'
  | 'pricing'
  | 'statistics'
  | 'team'
  | 'portfolio'
  | 'galleries'
  | 'faq'
  | 'contact'
  | 'newsletter'
  | 'footer'
  | 'cta';

export interface SectionDefinition {
  id: string;
  category: SectionCategory;
  name: string;
  variation: string;
  description: string;
  build: (yOffset?: number) => WebStudioNode;
}

export const SECTION_CATEGORIES: { id: SectionCategory; label: string }[] = [
  { id: 'hero', label: 'Hero Sections' },
  { id: 'navigation', label: 'Navigation Bars' },
  { id: 'features', label: 'Features' },
  { id: 'about', label: 'About Us' },
  { id: 'services', label: 'Services' },
  { id: 'testimonials', label: 'Testimonials' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'team', label: 'Team' },
  { id: 'portfolio', label: 'Portfolio' },
  { id: 'galleries', label: 'Image Galleries' },
  { id: 'faq', label: 'FAQ' },
  { id: 'contact', label: 'Contact' },
  { id: 'newsletter', label: 'Newsletter' },
  { id: 'cta', label: 'CTA Sections' },
  { id: 'footer', label: 'Footers' },
];

function flowHeading(
  text: string,
  size: number,
  color = '#050315',
  align: 'left' | 'center' = 'left',
  level: 'h1' | 'h2' | 'h3' = 'h2'
): WebStudioNode {
  const n = createElementNode('heading', { x: 0, y: 0 }, { inFlowParent: true, name: text.slice(0, 28) });
  return {
    ...n,
    styles: {
      positionMode: 'relative',
      width: '100%',
      fontSize: size,
      fontWeight: '700',
      lineHeight: 1.15,
      letterSpacing: -0.02,
      color,
      textAlign: align,
    },
    responsive: {
      mobile_portrait: { fontSize: Math.max(22, Math.round(size * 0.68)) },
    },
    props: { text, headingLevel: level },
  };
}

function flowText(
  text: string,
  size = 16,
  color = '#475569',
  align: 'left' | 'center' = 'left'
): WebStudioNode {
  const n = createElementNode('paragraph', { x: 0, y: 0 }, { inFlowParent: true, name: 'Text' });
  return {
    ...n,
    styles: {
      positionMode: 'relative',
      width: '100%',
      fontSize: size,
      lineHeight: 1.65,
      color,
      textAlign: align,
    },
    props: { text },
  };
}

function flowButton(
  text: string,
  href = '#contact',
  bg = '#433bff',
  color = '#ffffff',
  borderColor?: string
): WebStudioNode {
  const n = createElementNode('button', { x: 0, y: 0 }, { inFlowParent: true, name: text });
  return {
    ...n,
    styles: {
      ...n.styles,
      positionMode: 'relative',
      width: 'auto',
      minWidth: '150px',
      height: '46px',
      paddingLeft: 24,
      paddingRight: 24,
      backgroundColor: bg,
      hoverBackgroundColor: bg === '#433bff' ? '#2f27ce' : bg,
      color,
      hoverColor: color,
      borderRadius: 10,
      ...(borderColor ? { borderWidth: 1, borderStyle: 'solid', borderColor, boxShadow: 'none' } : {}),
    },
    props: { text, href },
  };
}

function sectionWrapper(
  name: string,
  yOffset: number,
  bgColor: string,
  children: WebStudioNode[],
  extraStyles: Partial<WebStudioNode['styles']> = {}
): WebStudioNode {
  return {
    id: makeNodeId('sec'),
    type: 'container',
    name,
    locked: false,
    visible: true,
    styles: {
      positionMode: 'absolute',
      layoutMode: 'flex',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 24,
      x: 40,
      y: yOffset,
      width: '1200px',
      height: 'auto',
      backgroundColor: bgColor,
      borderRadius: 20,
      paddingTop: 56,
      paddingRight: 48,
      paddingBottom: 56,
      paddingLeft: 48,
      ...extraStyles,
    },
    responsive: {
      laptop: { width: '960px', x: 32 },
      tablet: { width: '704px', x: 32, paddingLeft: 28, paddingRight: 28 },
      mobile_landscape: { width: '520px', x: 24, paddingLeft: 20, paddingRight: 20 },
      mobile_portrait: { width: '358px', x: 16, paddingTop: 36, paddingBottom: 36, paddingLeft: 18, paddingRight: 18 },
    },
    props: {},
    children,
  };
}

export const SECTION_LIBRARY: SectionDefinition[] = [
  // 1. Hero Sections (2 variations)
  {
    id: 'hero-centered',
    category: 'hero',
    name: 'Hero — Centered Spotlight',
    variation: 'Centered Light',
    description: 'Clean centered headline, subtitle, CTA group, and showcase banner.',
    build: (y = 120) =>
      sectionWrapper('Hero Spotlight', y, '#ffffff', [
        flowHeading('Build modern web experiences at visual speed', 52, '#050315', 'center', 'h1'),
        flowText(
          'Design responsive multi-page websites with pixel-level precision, reusable design tokens, and instant clean exports.',
          18,
          '#475569',
          'center'
        ),
        {
          id: makeNodeId('flex'),
          type: 'flex',
          name: 'Hero Actions',
          locked: false,
          visible: true,
          styles: {
            positionMode: 'relative',
            layoutMode: 'flex',
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 14,
            width: '100%',
          },
          props: {},
          children: [
            flowButton('Start Building', '#pricing', '#433bff', '#ffffff'),
            flowButton('Explore Work', '#portfolio', '#ffffff', '#050315', '#cbd5e1'),
          ],
        },
        {
          ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true, name: 'Hero Preview' }),
          styles: {
            positionMode: 'relative',
            width: '100%',
            height: '360px',
            borderRadius: 16,
            objectFit: 'cover',
            boxShadow: '0 20px 50px -15px rgba(47, 39, 206, 0.2)',
          },
          props: {
            src: createPlaceholderImageSvg('Craftline Studio Preview', '#433bff', '#eef2ff', '#dbeafe'),
            alt: 'Platform showcase preview',
          },
        },
      ], { borderWidth: 1, borderStyle: 'solid', borderColor: '#e2e8f0' }),
  },
  {
    id: 'hero-split',
    category: 'hero',
    name: 'Hero — Split Product Showcase',
    variation: 'Split Gradient',
    description: 'Two-column hero pairing bold copy on the left with visual artwork on the right.',
    build: (y = 120) =>
      sectionWrapper(
        'Hero Split',
        y,
        '#050315',
        [
          {
            id: makeNodeId('grid'),
            type: 'grid',
            name: 'Hero Split Grid',
            locked: false,
            visible: true,
            styles: {
              positionMode: 'relative',
              layoutMode: 'grid',
              display: 'grid',
              gridColumns: 2,
              gap: 36,
              alignItems: 'center',
              width: '100%',
            },
            responsive: { mobile_portrait: { gridColumns: 1 } },
            props: {},
            children: [
              {
                id: makeNodeId('flex'),
                type: 'flex',
                name: 'Hero Left Copy',
                locked: false,
                visible: true,
                styles: {
                  positionMode: 'relative',
                  layoutMode: 'flex',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 18,
                  width: '100%',
                },
                props: {},
                children: [
                  flowHeading('Launch sharper digital flagship sites.', 44, '#ffffff', 'left', 'h1'),
                  flowText(
                    'Combine Figma-style freeform control with responsive flexbox and grid layouts inside one studio.',
                    17,
                    '#cbd5e1',
                    'left'
                  ),
                  flowButton('Book A Demo', '#contact', '#433bff', '#ffffff'),
                ],
              },
              {
                ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true, name: 'Split Visual' }),
                styles: {
                  positionMode: 'relative',
                  width: '100%',
                  height: '320px',
                  borderRadius: 16,
                  objectFit: 'cover',
                },
                props: {
                  src: createPlaceholderImageSvg('Product Flagship', '#38bdf8', '#1e1b4b', '#0f172a'),
                  alt: 'Split hero product visual',
                },
              },
            ],
          },
        ],
        {
          backgroundGradient: 'linear-gradient(135deg, #050315 0%, #1e1b4b 100%)',
        }
      ),
  },

  // 2. Navigation Bars (2 variations)
  {
    id: 'nav-classic',
    category: 'navigation',
    name: 'Navbar — Clean Brand + CTA',
    variation: 'Light Header',
    description: 'Brand logo left, centered links, primary action button right.',
    build: (y = 24) => ({
      ...createElementNode('header', { x: 40, y }, { name: 'Top Navigation' }),
      styles: {
        positionMode: 'absolute',
        x: 40,
        y,
        width: '1200px',
        height: '72px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#e2e8f0',
        borderRadius: 14,
        paddingLeft: 24,
        paddingRight: 24,
      },
      responsive: {
        laptop: { width: '960px', x: 32 },
        tablet: { width: '704px', x: 32 },
        mobile_portrait: { width: '358px', x: 16 },
      },
    }),
  },
  {
    id: 'nav-dark',
    category: 'navigation',
    name: 'Navbar — Midnight Pill',
    variation: 'Dark Floating',
    description: 'Floating high-contrast dark header bar with bright CTA pill.',
    build: (y = 24) => ({
      ...createElementNode('header', { x: 40, y }, { name: 'Dark Navigation' }),
      styles: {
        positionMode: 'absolute',
        x: 40,
        y,
        width: '1200px',
        height: '72px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#050315',
        color: '#ffffff',
        borderRadius: 16,
        paddingLeft: 28,
        paddingRight: 28,
      },
      props: {
        brandTitle: 'Craftline',
        text: 'Start Free',
        href: '#contact',
        navItems: [
          { id: 'dn1', label: 'Product', href: '#features' },
          { id: 'dn2', label: 'Services', href: '#services' },
          { id: 'dn3', label: 'Pricing', href: '#pricing' },
          { id: 'dn4', label: 'FAQ', href: '#faq' },
        ],
      },
      responsive: {
        laptop: { width: '960px', x: 32 },
        tablet: { width: '704px', x: 32 },
        mobile_portrait: { width: '358px', x: 16 },
      },
    }),
  },

  // 3. Features (2 variations)
  {
    id: 'features-grid-3',
    category: 'features',
    name: 'Features — 3-Column Bento Grid',
    variation: '3-Col Cards',
    description: 'Three feature cards with vector icons, headings, and descriptions.',
    build: (y = 740) =>
      sectionWrapper('Features Section', y, '#f8fafc', [
        flowHeading('Everything your team needs in one canvas', 34, '#050315', 'center', 'h2'),
        flowText('Switch effortlessly between freeform artboard design and responsive CSS grids.', 16, '#64748b', 'center'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Feature Cards Grid',
          locked: false,
          visible: true,
          styles: {
            positionMode: 'relative',
            layoutMode: 'grid',
            display: 'grid',
            gridColumns: 3,
            gap: 20,
            width: '100%',
          },
          responsive: {
            tablet: { gridColumns: 2 },
            mobile_portrait: { gridColumns: 1 },
          },
          props: {},
          children: [
            {
              ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Feature 1' }),
              children: [
                { ...createElementNode('icon', { x: 0, y: 0 }, { inFlowParent: true }), props: { iconName: 'zap' } },
                flowHeading('Instant Canvas Manipulation', 20, '#050315', 'left', 'h3'),
                flowText('Move, resize, rotate, group, and snap layers with sub-pixel smart guides.', 14, '#475569'),
              ],
            },
            {
              ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Feature 2' }),
              children: [
                { ...createElementNode('icon', { x: 0, y: 0 }, { inFlowParent: true }), props: { iconName: 'layers' } },
                flowHeading('Responsive Breakpoints', 20, '#050315', 'left', 'h3'),
                flowText('Desktop styles cascade cleanly to tablet and mobile without breaking your desktop view.', 14, '#475569'),
              ],
            },
            {
              ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Feature 3' }),
              children: [
                { ...createElementNode('icon', { x: 0, y: 0 }, { inFlowParent: true }), props: { iconName: 'shield' } },
                flowHeading('Clean Multi-Page Export', 20, '#050315', 'left', 'h3'),
                flowText('Package semantic HTML5, responsive CSS, JS interactions, and assets as a ZIP.', 14, '#475569'),
              ],
            },
          ],
        },
      ]),
  },
  {
    id: 'features-2col',
    category: 'features',
    name: 'Features — Highlight Split Cards',
    variation: '2-Col Spotlight',
    description: 'Two spacious comparison cards for core workflow capabilities.',
    build: (y = 740) =>
      sectionWrapper('Features Split', y, '#ffffff', [
        flowHeading('Built for designers and marketers alike', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: '2-Col Features',
          locked: false,
          visible: true,
          styles: {
            positionMode: 'relative',
            layoutMode: 'grid',
            display: 'grid',
            gridColumns: 2,
            gap: 24,
            width: '100%',
          },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            {
              ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Freeform Mode' }),
              styles: {
                positionMode: 'relative',
                layoutMode: 'flex',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                backgroundColor: '#eef2ff',
                borderRadius: 16,
                paddingTop: 28,
                paddingRight: 28,
                paddingBottom: 28,
                paddingLeft: 28,
              },
              children: [
                flowHeading('Freeform Artboard Mode', 22, '#2f27ce', 'left', 'h3'),
                flowText('Place headlines, badges, illustrations, and shapes anywhere with rotation and layer locking.', 15, '#334155'),
              ],
            },
            {
              ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Responsive Mode' }),
              styles: {
                positionMode: 'relative',
                layoutMode: 'flex',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderStyle: 'solid',
                borderColor: '#e2e8f0',
                borderRadius: 16,
                paddingTop: 28,
                paddingRight: 28,
                paddingBottom: 28,
                paddingLeft: 28,
              },
              children: [
                flowHeading('Flexbox & CSS Grid Mode', 22, '#050315', 'left', 'h3'),
                flowText('Arrange fluid rows, columns, and spacing gaps visually across desktop, tablet, and phone screens.', 15, '#475569'),
              ],
            },
          ],
        },
      ]),
  },

  // 4. About Us (2 variations)
  {
    id: 'about-story',
    category: 'about',
    name: 'About Us — Studio Story Split',
    variation: 'Image + Narrative',
    description: 'Company story section pairing photography on the left with mission copy on the right.',
    build: (y = 1200) =>
      sectionWrapper('About Us', y, '#ffffff', [
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'About Grid',
          locked: false,
          visible: true,
          styles: {
            positionMode: 'relative',
            layoutMode: 'grid',
            display: 'grid',
            gridColumns: 2,
            gap: 36,
            alignItems: 'center',
            width: '100%',
          },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            {
              ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true, name: 'Studio Team Photo' }),
              styles: { positionMode: 'relative', width: '100%', height: '300px', borderRadius: 16, objectFit: 'cover' },
              props: { src: createPlaceholderImageSvg('About Our Team', '#16a36a', '#ecfdf5', '#d1fae5'), alt: 'Our studio team' },
            },
            {
              id: makeNodeId('flex'),
              type: 'flex',
              name: 'About Narrative',
              locked: false,
              visible: true,
              styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'column', gap: 14, width: '100%' },
              props: {},
              children: [
                flowHeading('Crafted for teams shipping bold brand moments', 30, '#050315', 'left', 'h2'),
                flowText('Since 2021, we have helped ambitious startups and enterprises turn complex ideas into fast, accessible websites without engineering bottlenecks.', 16, '#475569'),
                flowButton('Meet Our Team', '#team', '#433bff', '#ffffff'),
              ],
            },
          ],
        },
      ]),
  },
  {
    id: 'about-centered',
    category: 'about',
    name: 'About Us — Minimal Mission Manifesto',
    variation: 'Centered Editorial',
    description: 'Centered editorial mission statement with subtle gradient panel.',
    build: (y = 1200) =>
      sectionWrapper('Mission Statement', y, '#eef2ff', [
        flowHeading('Software should amplify creative clarity, never slow it down.', 34, '#1e1b4b', 'center', 'h2'),
        flowText(
          'Our interdisciplinary crew combines systems design, accessible typography, and cloud engineering so your digital storefront looks effortless on every device.',
          17,
          '#334155',
          'center'
        ),
      ]),
  },

  // 5. Services (2 variations)
  {
    id: 'services-3col',
    category: 'services',
    name: 'Services — 3-Tier Offerings',
    variation: 'Service Cards',
    description: 'Clear breakdown of three core service pillars with learn-more links.',
    build: (y = 1600) =>
      sectionWrapper('Services', y, '#ffffff', [
        flowHeading('Services engineered for measurable growth', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Services Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 20, width: '100%' },
          responsive: { tablet: { gridColumns: 2 }, mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: ['Brand Identity & Design', 'Full-Stack Web Systems', 'Growth & Conversion CRO'].map((title, idx) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: `Service ${idx + 1}` }),
            children: [
              flowHeading(title, 20, '#050315', 'left', 'h3'),
              flowText('End-to-end delivery from wireframes to responsive launch packages and design tokens.', 14, '#475569'),
              { ...createElementNode('link', { x: 0, y: 0 }, { inFlowParent: true }), props: { text: 'Request scope ->', href: '#contact' } },
            ],
          })),
        },
      ]),
  },
  {
    id: 'services-list',
    category: 'services',
    name: 'Services — Compact Capabilities Row',
    variation: '2-Column Wide',
    description: 'Two wide horizontal service cards for agencies and studios.',
    build: (y = 1600) =>
      sectionWrapper('Capabilities', y, '#f8fafc', [
        flowHeading('How we partner with founders', 30, '#050315', 'left', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Capabilities Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 20, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: ['01 · Product Strategy & UX', '02 · Visual Design Systems'].map((title) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: title }),
            children: [
              flowHeading(title, 20, '#2f27ce', 'left', 'h3'),
              flowText('Rapid interactive sprints yielding clean multi-page designs ready for engineering.', 15, '#475569'),
            ],
          })),
        },
      ]),
  },

  // 6. Testimonials (2 variations)
  {
    id: 'testimonials-grid',
    category: 'testimonials',
    name: 'Testimonials — Customer Quotes Grid',
    variation: '3-Card Quotes',
    description: 'Three social-proof cards with customer quotes and role attribution.',
    build: (y = 2000) =>
      sectionWrapper('Testimonials', y, '#f8fafc', [
        flowHeading('Trusted by high-velocity product teams', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Quotes Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 20, width: '100%' },
          responsive: { tablet: { gridColumns: 2 }, mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { quote: 'We shipped our entire product marketing site in one afternoon instead of two sprints.', author: 'Elena Vance · VP Marketing, Northstar' },
            { quote: 'Having Figma freedom plus real CSS Grid export in one place eliminated handoff friction.', author: 'Marcus Chen · Design Lead, LatticeFlow' },
            { quote: 'Our mobile conversion rate jumped 28% after tuning the responsive breakpoint layout.', author: 'Priya Nair · Founder, Solis Health' },
          ].map((item, i) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: `Quote ${i + 1}` }),
            children: [
              flowText(`"${item.quote}"`, 15, '#1e293b'),
              flowText(item.author, 13, '#433bff'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'testimonial-spotlight',
    category: 'testimonials',
    name: 'Testimonials — Featured Dark Quote',
    variation: 'Featured Quote',
    description: 'Single oversized customer endorsement banner for landing pages.',
    build: (y = 2000) =>
      sectionWrapper('Featured Endorsement', y, '#050315', [
        flowHeading('"Craftline WebStudio replaced three separate prototyping and landing page tools on day one."', 28, '#ffffff', 'center', 'h2'),
        flowText('Devon Alvarez · Chief Product Officer, Horizon Cloud', 15, '#89cff0', 'center'),
      ]),
  },

  // 7. Pricing (2 variations)
  {
    id: 'pricing-3tier',
    category: 'pricing',
    name: 'Pricing — 3-Tier SaaS Cards',
    variation: 'Starter / Pro / Enterprise',
    description: 'Clean pricing comparison highlighting the Pro tier.',
    build: (y = 2400) =>
      sectionWrapper('Pricing', y, '#ffffff', [
        flowHeading('Transparent pricing that scales with you', 34, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Pricing Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 20, width: '100%' },
          responsive: { tablet: { gridColumns: 2 }, mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { tier: 'Starter', price: '$19/mo', desc: 'Up to 5 pages, full element library & ZIP export.', featured: false },
            { tier: 'Pro Studio', price: '$49/mo', desc: 'Unlimited pages, reusable components & version snapshots.', featured: true },
            { tier: 'Enterprise', price: '$129/mo', desc: 'Shared workspace tokens, RBAC & priority onboarding.', featured: false },
          ].map((plan) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: `${plan.tier} Tier` }),
            styles: {
              positionMode: 'relative',
              layoutMode: 'flex',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              backgroundColor: plan.featured ? '#eef2ff' : '#ffffff',
              borderWidth: plan.featured ? 2 : 1,
              borderStyle: 'solid',
              borderColor: plan.featured ? '#433bff' : '#e2e8f0',
              borderRadius: 16,
              paddingTop: 28,
              paddingRight: 24,
              paddingBottom: 28,
              paddingLeft: 24,
            },
            children: [
              flowHeading(plan.tier, 20, plan.featured ? '#2f27ce' : '#050315', 'left', 'h3'),
              flowHeading(plan.price, 36, '#050315', 'left', 'h2'),
              flowText(plan.desc, 14, '#475569'),
              flowButton(`Choose ${plan.tier}`, '#contact', plan.featured ? '#433bff' : '#050315', '#ffffff'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'pricing-2tier',
    category: 'pricing',
    name: 'Pricing — Simple Two Plan',
    variation: 'Monthly Comparison',
    description: 'Focused 2-column pricing table for lean products and agencies.',
    build: (y = 2400) =>
      sectionWrapper('Simple Plans', y, '#f8fafc', [
        flowHeading('Choose your plan', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: '2-Tier Pricing',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 24, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { title: 'Standard · $29/mo', copy: 'Everything needed for polished brand launches and multi-page exports.' },
            { title: 'Team Plus · $79/mo', copy: 'Multi-seat collaboration, shared design systems, and version history.' },
          ].map((p) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: p.title }),
            children: [
              flowHeading(p.title, 26, '#050315', 'left', 'h3'),
              flowText(p.copy, 15, '#475569'),
              flowButton('Get Started', '#contact', '#433bff', '#ffffff'),
            ],
          })),
        },
      ]),
  },

  // 8. Statistics (2 variations)
  {
    id: 'stats-4col',
    category: 'statistics',
    name: 'Statistics — 4 KPI Counter Row',
    variation: 'Dark Metrics Bar',
    description: 'Bold metric numbers highlighting scale, uptime, and customer impact.',
    build: (y = 2850) =>
      sectionWrapper('Key Metrics', y, '#050315', [
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Metrics Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 4, gap: 20, width: '100%' },
          responsive: { tablet: { gridColumns: 2 }, mobile_portrait: { gridColumns: 2 } },
          props: {},
          children: [
            { num: '12,000+', lbl: 'Sites Designed' },
            { num: '99.9%', lbl: 'Lighthouse Ready' },
            { num: '4.9/5', lbl: 'Designer Rating' },
            { num: '10x', lbl: 'Faster Shipping' },
          ].map((m) => ({
            id: makeNodeId('stat'),
            type: 'flex',
            name: m.lbl,
            locked: false,
            visible: true,
            styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' },
            props: {},
            children: [
              flowHeading(m.num, 36, '#89cff0', 'center', 'h3'),
              flowText(m.lbl, 14, '#cbd5e1', 'center'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'stats-light',
    category: 'statistics',
    name: 'Statistics — Light Proof Cards',
    variation: '3-Card Light',
    description: 'Minimal metric cards on a subtle light surface.',
    build: (y = 2850) =>
      sectionWrapper('Performance Metrics', y, '#eef2ff', [
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Stats 3 Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 20, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { num: '$4.2B', lbl: 'Customer Pipeline Supported' },
            { num: '140+', lbl: 'Countries Using Craftline' },
            { num: '28ms', lbl: 'Median Paint Target' },
          ].map((m) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: m.lbl }),
            children: [
              flowHeading(m.num, 34, '#433bff', 'center', 'h3'),
              flowText(m.lbl, 14, '#475569', 'center'),
            ],
          })),
        },
      ]),
  },

  // 9. Team (2 variations)
  {
    id: 'team-grid-3',
    category: 'team',
    name: 'Team — Leadership Trio',
    variation: 'Portrait Cards',
    description: 'Three team member cards with circular/rounded avatars and titles.',
    build: (y = 3200) =>
      sectionWrapper('Team Section', y, '#ffffff', [
        flowHeading('Meet the builders behind the studio', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Team Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 20, width: '100%' },
          responsive: { tablet: { gridColumns: 2 }, mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { name: 'Aria Montgomery', role: 'Co-Founder & Design Director' },
            { name: 'Liam OConnor', role: 'Principal Frontend Architect' },
            { name: 'Sora Takahashi', role: 'Head of Product Systems' },
          ].map((person, i) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: person.name }),
            children: [
              {
                ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true, name: `${person.name} Portrait` }),
                styles: { positionMode: 'relative', width: '100%', height: '200px', borderRadius: 12, objectFit: 'cover' },
                props: { src: createPlaceholderImageSvg(person.name, i === 1 ? '#0ea5e9' : '#433bff'), alt: person.name },
              },
              flowHeading(person.name, 19, '#050315', 'left', 'h3'),
              flowText(person.role, 14, '#64748b'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'team-founders',
    category: 'team',
    name: 'Team — Two Co-Founders',
    variation: 'Compact Duo',
    description: 'Clean 2-column founder bio cards.',
    build: (y = 3200) =>
      sectionWrapper('Founders', y, '#f8fafc', [
        flowHeading('Leadership', 30, '#050315', 'left', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Founders Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 24, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { name: 'Elena Rostova · CEO', bio: 'Previously led design engineering for global enterprise SaaS teams.' },
            { name: 'Noah Bennett · CTO', bio: 'Architect of real-time collaborative canvas and design token engines.' },
          ].map((f) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: f.name }),
            children: [
              flowHeading(f.name, 20, '#050315', 'left', 'h3'),
              flowText(f.bio, 15, '#475569'),
            ],
          })),
        },
      ]),
  },

  // 10. Portfolio (2 variations)
  {
    id: 'portfolio-showcase',
    category: 'portfolio',
    name: 'Portfolio — Selected Case Studies',
    variation: '2x2 Project Grid',
    description: 'Curated case study cards with preview frames and tags.',
    build: (y = 3650) =>
      sectionWrapper('Portfolio Showcase', y, '#ffffff', [
        flowHeading('Selected Work & Case Studies', 32, '#050315', 'left', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Case Study Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 24, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { title: 'Fintech Rebrand & Web App', tag: 'Product Design · 2026' },
            { title: 'AI Analytics Flagship Site', tag: 'Brand + Marketing · 2026' },
          ].map((proj, idx) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: proj.title }),
            children: [
              {
                ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true }),
                styles: { positionMode: 'relative', width: '100%', height: '220px', borderRadius: 12, objectFit: 'cover' },
                props: { src: createPlaceholderImageSvg(proj.title, idx === 0 ? '#433bff' : '#0284c7'), alt: proj.title },
              },
              flowHeading(proj.title, 20, '#050315', 'left', 'h3'),
              flowText(proj.tag, 13, '#433bff'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'portfolio-3col',
    category: 'portfolio',
    name: 'Portfolio — 3-Column Visual Reels',
    variation: 'Minimal 3-Col',
    description: 'Compact 3-column showcase ideal for agencies and creatives.',
    build: (y = 3650) =>
      sectionWrapper('Creative Reel', y, '#050315', [
        flowHeading('Recent Launches', 30, '#ffffff', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Reel Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 3, gap: 18, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: ['Kinetix UI', 'Atelier Goods', 'Horizon Labs'].map((item, i) => ({
            ...createElementNode('image', { x: 0, y: 0 }, { inFlowParent: true, name: item }),
            styles: { positionMode: 'relative', width: '100%', height: '210px', borderRadius: 12, objectFit: 'cover' },
            props: { src: createPlaceholderImageSvg(item, i === 1 ? '#16a36a' : '#433bff'), alt: item },
          })),
        },
      ]),
  },

  // 11. Image Galleries (2 variations)
  {
    id: 'gallery-3col',
    category: 'galleries',
    name: 'Gallery — 3-Column Mosaic',
    variation: 'Captioned Grid',
    description: 'Responsive 3-column photo gallery with captions.',
    build: (y = 4100) =>
      sectionWrapper('Gallery Section', y, '#ffffff', [
        flowHeading('Visual Gallery', 30, '#050315', 'center', 'h2'),
        createElementNode('gallery', { x: 0, y: 0 }, { inFlowParent: true, name: 'Studio Gallery' }),
      ]),
  },
  {
    id: 'gallery-2col',
    category: 'galleries',
    name: 'Gallery — 2-Column Editorial Lookbook',
    variation: '2-Column Wide',
    description: 'Two-column lookbook showcase for portfolios and storefronts.',
    build: (y = 4100) =>
      sectionWrapper('Lookbook Gallery', y, '#f8fafc', [
        flowHeading('Editorial Lookbook', 28, '#050315', 'left', 'h2'),
        {
          ...createElementNode('gallery', { x: 0, y: 0 }, { inFlowParent: true, name: 'Lookbook Grid' }),
          styles: { positionMode: 'relative', width: '100%', gap: 20, gridColumns: 2 },
          props: {
            galleryItems: [
              { id: 'lb1', src: createPlaceholderImageSvg('Lookbook 01', '#433bff'), alt: 'Lookbook 01', caption: 'Clean Editorial Frame' },
              { id: 'lb2', src: createPlaceholderImageSvg('Lookbook 02', '#d97706'), alt: 'Lookbook 02', caption: 'Studio Lighting Detail' },
            ],
          },
        },
      ]),
  },

  // 12. FAQ (2 variations)
  {
    id: 'faq-list',
    category: 'faq',
    name: 'FAQ — Q&A Cards Stack',
    variation: 'Clean Stack',
    description: 'Four structured question and answer blocks.',
    build: (y = 4500) =>
      sectionWrapper('Frequently Asked Questions', y, '#ffffff', [
        flowHeading('Frequently Asked Questions', 32, '#050315', 'center', 'h2'),
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'FAQ Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 18, width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            { q: 'Can I customize desktop and mobile layouts independently?', a: 'Yes. Select any viewport in the top bar to apply breakpoint-specific overrides.' },
            { q: 'What is included in the exported project ZIP?', a: 'Multi-page semantic HTML5 files, responsive CSS stylesheets, vanilla JS animations, and bundled assets.' },
            { q: 'Do I need to write any CSS or JavaScript?', a: 'No. Visual typography, spacing, gradient, shadow, and animation controls handle everything cleanly.' },
            { q: 'Can I reuse custom headers and buttons across pages?', a: 'Save any selection into Components to drag and sync across every page.' },
          ].map((item, idx) => ({
            ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: `FAQ ${idx + 1}` }),
            children: [
              flowHeading(item.q, 17, '#050315', 'left', 'h3'),
              flowText(item.a, 14, '#475569'),
            ],
          })),
        },
      ]),
  },
  {
    id: 'faq-single-col',
    category: 'faq',
    name: 'FAQ — Compact Vertical Accordion Stack',
    variation: 'Single Column',
    description: 'Focused single-column FAQ block.',
    build: (y = 4500) =>
      sectionWrapper('FAQ Stack', y, '#f8fafc', [
        flowHeading('Questions & Answers', 30, '#050315', 'left', 'h2'),
        {
          ...createElementNode('card', { x: 0, y: 0 }, { inFlowParent: true, name: 'Q1' }),
          children: [
            flowHeading('How fast can I export and use my site elsewhere?', 18, '#050315', 'left', 'h3'),
            flowText('Click Export Project anytime to download clean HTML, CSS, JS, and assets with zero Craftline lock-in.', 15, '#475569'),
          ],
        },
      ]),
  },

  // 13. Contact (2 variations)
  {
    id: 'contact-split',
    category: 'contact',
    name: 'Contact — Split Info + Form',
    variation: 'Split 2-Col',
    description: 'Contact heading & direct details alongside an interactive lead form.',
    build: (y = 4900) =>
      sectionWrapper('Contact Section', y, '#ffffff', [
        {
          id: makeNodeId('grid'),
          type: 'grid',
          name: 'Contact Grid',
          locked: false,
          visible: true,
          styles: { positionMode: 'relative', layoutMode: 'grid', display: 'grid', gridColumns: 2, gap: 36, alignItems: 'flex-start', width: '100%' },
          responsive: { mobile_portrait: { gridColumns: 1 } },
          props: {},
          children: [
            {
              id: makeNodeId('flex'),
              type: 'flex',
              name: 'Contact Info',
              locked: false,
              visible: true,
              styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'column', gap: 14, width: '100%' },
              props: {},
              children: [
                flowHeading('Let’s build something remarkable together', 32, '#050315', 'left', 'h2'),
                flowText('Share your goals and our team will respond within one business day.', 16, '#475569'),
                flowText('hello@craftline.site · San Francisco & Remote', 15, '#2f27ce'),
                createElementNode('social', { x: 0, y: 0 }, { inFlowParent: true }),
              ],
            },
            createElementNode('form', { x: 0, y: 0 }, { inFlowParent: true, name: 'Lead Contact Form' }),
          ],
        },
      ]),
  },
  {
    id: 'contact-centered',
    category: 'contact',
    name: 'Contact — Centered Form Card',
    variation: 'Centered Minimal',
    description: 'Clean centered contact form section.',
    build: (y = 4900) =>
      sectionWrapper('Get In Touch', y, '#eef2ff', [
        flowHeading('Send us a message', 32, '#050315', 'center', 'h2'),
        { ...createElementNode('form', { x: 0, y: 0 }, { inFlowParent: true }), styles: { positionMode: 'relative', width: '540px', maxWidth: '100%', layoutMode: 'flex', display: 'flex', flexDirection: 'column', gap: 14, backgroundColor: '#ffffff', borderRadius: 16, paddingTop: 28, paddingRight: 28, paddingBottom: 28, paddingLeft: 28 } },
      ]),
  },

  // 14. Newsletter (2 variations)
  {
    id: 'newsletter-banner',
    category: 'newsletter',
    name: 'Newsletter — Inline Signup Bar',
    variation: 'Gradient Card',
    description: 'Email capture strip with input and subscribe CTA.',
    build: (y = 5400) =>
      sectionWrapper(
        'Newsletter Signup',
        y,
        '#433bff',
        [
          flowHeading('Stay ahead of modern product design', 28, '#ffffff', 'center', 'h2'),
          flowText('Monthly design engineering notes and WebStudio release highlights.', 15, '#e0e7ff', 'center'),
          {
            id: makeNodeId('form'),
            type: 'form',
            name: 'Newsletter Form',
            locked: false,
            visible: true,
            styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, width: '100%', maxWidth: '540px', backgroundColor: '#ffffff', borderRadius: 14, paddingTop: 14, paddingRight: 14, paddingBottom: 14, paddingLeft: 14 },
            props: { submitLabel: 'Subscribe', successMessage: 'Subscribed cleanly!' },
            children: [
              {
                ...createElementNode('input', { x: 0, y: 0 }, { inFlowParent: true, name: 'Subscriber Email' }),
                props: { label: '', placeholder: 'Enter your work email…', inputType: 'email', inputName: 'newsletterEmail', required: true },
              },
            ],
          },
        ],
        { backgroundGradient: 'linear-gradient(135deg, #2f27ce 0%, #433bff 100%)' }
      ),
  },
  {
    id: 'newsletter-light',
    category: 'newsletter',
    name: 'Newsletter — Clean Light Box',
    variation: 'Minimal White',
    description: 'Compact white subscription box.',
    build: (y = 5400) =>
      sectionWrapper('Newsletter Light', y, '#f8fafc', [
        flowHeading('Join 8,500+ readers weekly', 26, '#050315', 'center', 'h2'),
        {
          ...createElementNode('form', { x: 0, y: 0 }, { inFlowParent: true }),
          styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: '460px', backgroundColor: '#ffffff', borderWidth: 1, borderStyle: 'solid', borderColor: '#e2e8f0', borderRadius: 14, paddingTop: 20, paddingRight: 20, paddingBottom: 20, paddingLeft: 20 },
          props: { submitLabel: 'Join Newsletter', successMessage: 'Welcome aboard!' },
          children: [
            { ...createElementNode('input', { x: 0, y: 0 }, { inFlowParent: true }), props: { label: 'Email address', placeholder: 'name@company.com', inputType: 'email', inputName: 'email', required: true } },
          ],
        },
      ]),
  },

  // 15. CTA Sections (2 variations)
  {
    id: 'cta-banner-gradient',
    category: 'cta',
    name: 'CTA — High-Impact Gradient Banner',
    variation: 'Indigo Banner',
    description: 'Final conversion call-to-action with dual action buttons.',
    build: (y = 5800) =>
      sectionWrapper(
        'CTA Banner',
        y,
        '#433bff',
        [
          flowHeading('Ready to design your next flagship website?', 36, '#ffffff', 'center', 'h2'),
          flowText('Start visually in Craftline WebStudio and export clean multi-page code whenever ready.', 17, '#e0e7ff', 'center'),
          flowButton('Start Designing Now', '#contact', '#ffffff', '#2f27ce'),
        ],
        { backgroundGradient: 'linear-gradient(135deg, #433bff 0%, #38bdf8 100%)' }
      ),
  },
  {
    id: 'cta-minimal',
    category: 'cta',
    name: 'CTA — Crisp White Border Card',
    variation: 'Minimal Strip',
    description: 'Understated horizontal CTA strip.',
    build: (y = 5800) =>
      sectionWrapper(
        'CTA Strip',
        y,
        '#ffffff',
        [
          {
            id: makeNodeId('flex'),
            type: 'flex',
            name: 'CTA Row',
            locked: false,
            visible: true,
            styles: { positionMode: 'relative', layoutMode: 'flex', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 20, width: '100%' },
            props: {},
            children: [
              flowHeading('Let’s turn your concept into a responsive website.', 24, '#050315', 'left', 'h2'),
              flowButton('Talk To Us', '#contact', '#433bff', '#ffffff'),
            ],
          },
        ],
        { borderWidth: 1, borderStyle: 'solid', borderColor: '#e2e8f0' }
      ),
  },

  // 16. Footers (2 variations)
  {
    id: 'footer-dark',
    category: 'footer',
    name: 'Footer — Midnight Studio Columns',
    variation: 'Dark Footer',
    description: 'High-contrast dark footer with brand bio and navigation links.',
    build: (y = 6150) => ({
      ...createElementNode('footer', { x: 40, y }, { name: 'Dark Footer' }),
      styles: {
        positionMode: 'absolute',
        x: 40,
        y,
        width: '1200px',
        height: 'auto',
        minHeight: '180px',
        backgroundColor: '#050315',
        color: '#e2e8f0',
        borderRadius: 18,
        paddingTop: 40,
        paddingRight: 40,
        paddingBottom: 40,
        paddingLeft: 40,
      },
      responsive: {
        laptop: { width: '960px', x: 32 },
        tablet: { width: '704px', x: 32 },
        mobile_portrait: { width: '358px', x: 16 },
      },
    }),
  },
  {
    id: 'footer-light',
    category: 'footer',
    name: 'Footer — Clean Light Minimal',
    variation: 'Light Footer',
    description: 'Bordered light footer matching minimalist brand pages.',
    build: (y = 6150) => ({
      ...createElementNode('footer', { x: 40, y }, { name: 'Light Footer' }),
      styles: {
        positionMode: 'absolute',
        x: 40,
        y,
        width: '1200px',
        height: 'auto',
        minHeight: '160px',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#e2e8f0',
        borderRadius: 18,
        paddingTop: 36,
        paddingRight: 36,
        paddingBottom: 36,
        paddingLeft: 36,
      },
      responsive: {
        laptop: { width: '960px', x: 32 },
        tablet: { width: '704px', x: 32 },
        mobile_portrait: { width: '358px', x: 16 },
      },
    }),
  },
];
