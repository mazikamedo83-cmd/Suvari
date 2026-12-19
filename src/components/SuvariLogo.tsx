import React from 'react';

interface SuvariLogoProps {
  logoUrl?: string;
  brandName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

function isRenderableLogoUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('/src/assets/images/') ||
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)
  );
}

/**
 * Official SUVARI brand mark. Renders uploaded brand logo when configured in Admin Settings;
 * otherwise displays the crisp geometric monogram emblem paired with the dynamic brand wordmark.
 */
export const SuvariLogo: React.FC<SuvariLogoProps> = ({
  logoUrl,
  brandName = 'SUVARI',
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const displayBrand = (brandName || 'SUVARI').trim() || 'SUVARI';
  const iconDim = size === 'sm' ? 24 : size === 'lg' ? 48 : 30;
  const textSize =
    size === 'sm'
      ? 'text-base tracking-[0.26em]'
      : size === 'lg'
        ? 'text-3xl tracking-[0.34em]'
        : 'text-lg tracking-[0.28em]';

  if (isRenderableLogoUrl(logoUrl)) {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        <img
          src={logoUrl}
          alt={displayBrand}
          referrerPolicy="no-referrer"
          className={size === 'lg' ? 'h-12 w-auto object-contain' : 'h-8 w-auto object-contain'}
        />
        {showWordmark && displayBrand !== 'SUVARI' && (
          <span className={`font-display font-semibold text-[#F5F1E8] ${textSize}`}>
            {displayBrand}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap select-none ${className}`} dir="ltr">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer architectural diamond frame */}
        <path
          d="M24 3L45 24L24 45L3 24L24 3Z"
          stroke="var(--suvari-gold, #C9A45C)"
          strokeWidth="1.75"
        />
        <path
          d="M24 9L39 24L24 39L9 24L24 9Z"
          stroke="var(--suvari-gold, #C9A45C)"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        {/* Sculpted architectural monogram initial */}
        <path
          d="M29.5 18.2C28.4 16.5 26.4 15.6 24 15.6C20.5 15.6 18.4 17.3 18.4 19.6C18.4 22.1 21 23.1 24.4 23.9C27.9 24.7 30.2 25.9 30.2 28.8C30.2 31.4 27.6 33.2 23.9 33.2C21.1 33.2 18.8 32 17.6 30.1"
          stroke="var(--suvari-text, #F5F1E8)"
          strokeWidth="2.1"
          strokeLinecap="square"
        />
        <circle cx="24" cy="24" r="1.2" fill="var(--suvari-gold, #C9A45C)" opacity="0.85" />
      </svg>
      {showWordmark && (
        <span
          className={`font-display font-semibold text-[#F5F1E8] ${textSize}`}
          style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
        >
          {displayBrand}
        </span>
      )}
    </span>
  );
};
