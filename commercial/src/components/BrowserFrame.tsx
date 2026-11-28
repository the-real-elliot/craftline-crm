import React from 'react';
import { CL, FONTS } from '../theme';

interface BrowserFrameProps {
  title: string;
  url?: string;
  width?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  title,
  url = 'app.craftline.io',
  width = 1480,
  children,
  style,
}) => {
  return (
    <div
      style={{
        width,
        borderRadius: 20,
        background: CL.surface,
        border: `1px solid ${CL.borderStrong}`,
        boxShadow: CL.glassShadow,
        overflow: 'hidden',
        ...style,
      }}
    >
      {/* Window Chrome */}
      <div
        style={{
          height: 44,
          padding: '0 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(251, 251, 254, 0.92)',
          borderBottom: `1px solid ${CL.border}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#E2E6F0' }} />
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#E2E6F0' }} />
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#E2E6F0' }} />
        </div>
        <div
          style={{
            padding: '4px 16px',
            borderRadius: 8,
            backgroundColor: 'rgba(47, 39, 206, 0.045)',
            border: `1px solid ${CL.border}`,
            fontFamily: FONTS.mono,
            fontSize: 13,
            color: CL.textSecondary,
          }}
        >
          {url}
        </div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 13,
            fontWeight: 500,
            color: CL.textSecondary,
          }}
        >
          {title}
        </div>
      </div>
      {children}
    </div>
  );
};
