"use client";

import React, { useState } from "react";

interface TechIconImageProps {
  src: string;
  alt: string;
  className?: string;
}

const FALLBACK_SRC = "/tech.svg";

export function TechIconImage({
  src,
  alt,
  className = "size-5",
}: TechIconImageProps) {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_SRC);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imgSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => {
        if (imgSrc !== FALLBACK_SRC) {
          setImgSrc(FALLBACK_SRC);
        }
      }}
    />
  );
}

export default TechIconImage;
