'use client';

import { useState } from 'react';
import { getInitials } from '@/lib/utils/format';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeStyles = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-8 w-8 text-sm',
  lg: 'h-10 w-10 text-base',
};

export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (src && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className={`rounded-full object-cover ${sizeStyles[size]} ${className}`}
      />
    );
  }

  return (
    <div
      className={`rounded-full bg-cl-primary-10 text-cl-primary-deep font-medium flex items-center justify-center shrink-0 ${sizeStyles[size]} ${className}`}
      title={name}
      role="img"
      aria-label={name}
    >
      {getInitials(name || '?')}
    </div>
  );
}
