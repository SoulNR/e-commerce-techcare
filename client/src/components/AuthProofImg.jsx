import React, { useEffect, useState } from 'react';
import { getAuthHeaders } from '../services/api';

/**
 * Renders payment proof images safely, fetching protected `/api/...` proof URLs with JWT Authorization headers.
 */
export default function AuthProofImg({ src, alt = 'Bukti pembayaran', className = '' }) {
  const [resolvedSrc, setResolvedSrc] = useState(() => (src && !src.startsWith('/api/') ? src : ''));

  useEffect(() => {
    if (!src) {
      setResolvedSrc('');
      return undefined;
    }
    if (!src.startsWith('/api/')) {
      setResolvedSrc(src);
      return undefined;
    }
    let active = true;
    let objUrl = '';
    fetch(src, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setResolvedSrc(objUrl);
      })
      .catch(() => {
        if (active) setResolvedSrc('');
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [src]);

  if (!resolvedSrc) {
    return <div className={`bg-[#F5F5F7] animate-pulse ${className}`} aria-label={alt} />;
  }
  return <img src={resolvedSrc} alt={alt} className={className} />;
}
