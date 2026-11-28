/**
 * From Uiverse.io by Thomas-Cabrit - https://uiverse.io/Thomas-Cabrit/helpless-penguin-80
 * MIT License, Copyright (c) Thomas-Cabrit (Thomas)
 */
'use client';

import './layered-number-card.css';

interface LayeredNumberCardProps {
  value?: string | number;
  className?: string;
}

export function LayeredNumberCard({
  value = '6',
  className = '',
}: LayeredNumberCardProps) {
  return (
    <div className={`cl-card-6 ${className}`} aria-hidden="true">
      <div className="cl-card-6__holo">
        <div className="cl-card-6__layer cl-card-6__layer--back">{value}</div>
        <div className="cl-card-6__layer cl-card-6__layer--mid">{value}</div>
        <div className="cl-card-6__layer cl-card-6__layer--front">{value}</div>
      </div>
    </div>
  );
}
