import Image from 'next/image';

export function BrandLogo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <Image
      src="/images/craftline-logo.png"
      alt=""
      width={size}
      height={size}
      priority
      className={`object-contain shrink-0 ${className}`}
    />
  );
}
