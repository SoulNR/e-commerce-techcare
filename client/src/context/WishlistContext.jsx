import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';
import { triggerHaptic } from '../utils/haptics';

const WishlistContext = createContext();

const API_MODE = (import.meta.env.VITE_API_MODE || 'demo').toLowerCase();
const API_URL = import.meta.env.VITE_API_URL || '/api';
const STORAGE_PREFIX = 'techcare_wishlist_v2_';

function getWishlistKey(userId) {
  return `${STORAGE_PREFIX}${userId ? `user_${userId}` : 'guest'}`;
}

function readLocalWishlist(userId) {
  try {
    const saved = localStorage.getItem(getWishlistKey(userId));
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id || null;

  const [wishlistIds, setWishlistIds] = useState(() => readLocalWishlist(userId));
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [wishlistToast, setWishlistToast] = useState(null);
  const hydratedUserRef = useRef(userId);
  const skipNextSyncRef = useRef(true);

  useEffect(() => {
    let cancelled = false;
    skipNextSyncRef.current = true;
    hydratedUserRef.current = userId;

    const guestItems = userId ? readLocalWishlist(null) : [];
    const localAccountItems = readLocalWishlist(userId);
    const mergedLocal = userId
      ? Array.from(new Set([...guestItems, ...localAccountItems].map(String)))
      : localAccountItems;
    if (userId && guestItems.length > 0) {
      try {
        localStorage.removeItem(getWishlistKey(null));
      } catch {
        // ignore
      }
    }
    setWishlistIds(mergedLocal);

    if (userId && API_MODE === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
      if (token) {
        fetch(`${API_URL}/auth/sync`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (cancelled || !data?.success || !Array.isArray(data.wishlist)) return;
            const serverIds = data.wishlist.map(String);
            const combined = Array.from(new Set([...guestItems.map(String), ...serverIds]));
            skipNextSyncRef.current = true;
            setWishlistIds(combined);
            try {
              localStorage.setItem(getWishlistKey(userId), JSON.stringify(combined));
            } catch {
              // ignore
            }
            if (guestItems.length > 0) {
              fetch(`${API_URL}/auth/sync`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ wishlist: combined })
              }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    }

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(getWishlistKey(userId), JSON.stringify(wishlistIds));
    } catch (e) {
      console.error('Error saving wishlist:', e);
    }

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    if (userId && API_MODE === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
      if (!token) return;
      const t = setTimeout(() => {
        fetch(`${API_URL}/auth/sync`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ wishlist: wishlistIds })
        }).catch(() => {});
      }, 300);
      return () => clearTimeout(t);
    }
  }, [wishlistIds, userId]);

  const isWishlisted = (productId) => {
    return wishlistIds.some((id) => String(id) === String(productId));
  };

  const toggleWishlist = (product) => {
    if (!product) return;
    triggerHaptic('tap');
    const exists = isWishlisted(product.id);

    setWishlistIds((prev) =>
      exists
        ? prev.filter((id) => String(id) !== String(product.id))
        : [product.id, ...prev]
    );

    setWishlistToast({
      id: Date.now(),
      added: !exists,
      message: !exists
        ? `"${product.nama}" disimpan ke Favorit`
        : `"${product.nama}" dihapus dari Favorit`
    });
  };

  const removeFromWishlist = (productId) => {
    setWishlistIds((prev) => prev.filter((id) => String(id) !== String(productId)));
  };

  const clearWishlist = () => setWishlistIds([]);

  return (
    <WishlistContext.Provider
      value={{
        wishlistIds,
        wishlistCount: wishlistIds.length,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
        clearWishlist,
        isWishlistOpen,
        setIsWishlistOpen,
        wishlistToast,
        setWishlistToast
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
