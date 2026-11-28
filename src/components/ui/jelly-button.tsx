/**
 * From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/horrible-husky-70
 * MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)
 */
'use client';

import { forwardRef, type ButtonHTMLAttributes } from 'react';

type JellyButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export const JellyButton = forwardRef<HTMLButtonElement, JellyButtonProps>(
  function JellyButton({ children = 'Jelly Button', className = '', style, type = 'button', ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        style={{
          width: '126px',
          height: '34px',
          borderRadius: '32px',
          backgroundColor: '#0000ff',
          boxShadow:
            '0px 8px 8px rgb(135, 135, 255) inset, 0px 5px 10px rgba(5, 5, 5, 0.212), 0px -8px 8px rgb(0, 0, 195) inset',
          ...style,
        }}
        className={`cl-jelly-btn ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);
