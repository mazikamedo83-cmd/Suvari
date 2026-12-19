import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle = 'SUVARI',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  const isSafeDataImage = Boolean(
    src && /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(src)
  );
  const safeSrc =
    src &&
    (src.startsWith('https://') ||
      src.startsWith('/src/assets/images/') ||
      isSafeDataImage)
      ? src
      : '';

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#17171C] via-[#111114] to-[#0A0A0C] text-[#C9A45C]/80 ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-10 h-10 border border-[#C9A45C]/30 rotate-45 flex items-center justify-center mb-3">
          <Sparkles className="w-4 h-4 -rotate-45" strokeWidth={1.5} />
        </div>
        <span className="text-xs tracking-[0.22em] text-[#C8C1B3] font-display px-4 text-center truncate max-w-full">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
