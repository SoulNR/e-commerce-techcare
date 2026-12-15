import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';
import { triggerHaptic } from '../utils/haptics';

const CartContext = createContext();

const API_MODE = (import.meta.env.VITE_API_MODE || 'demo').toLowerCase();
const API_URL = import.meta.env.VITE_API_URL || '/api';
const STORAGE_PREFIX = 'techcare_cart_v3_';

function getCartKey(userId) {
  return `${STORAGE_PREFIX}${userId ? `user_${userId}` : 'guest'}`;
}

function readLocalCart(userId) {
  try {
    const saved = localStorage.getItem(getCartKey(userId));
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mergeCartLists(baseList, extraList) {
  const map = new Map();
  for (const item of baseList || []) {
    if (item?.variantKey) map.set(item.variantKey, { ...item });
  }
  for (const item of extraList || []) {
    if (!item?.variantKey) continue;
    const existing = map.get(item.variantKey);
    if (existing) {
      const maxStock = Number.isFinite(Number(existing.stok)) ? Math.max(1, Number(existing.stok)) : 99;
      existing.jumlah = Math.min(maxStock, Number(existing.jumlah || 1) + Number(item.jumlah || 1));
    } else {
      map.set(item.variantKey, { ...item });
    }
  }
  return Array.from(map.values());
}

function buildVariantKey(itemId, warna, specLabel = '') {
  return `${itemId}__${warna || 'Standard'}__${specLabel || 'Default'}`;
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id || null;

  const [items, setItems] = useState(() => readLocalCart(userId));

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [cartBadgeBounce, setCartBadgeBounce] = useState(false);
  const prevCount = useRef(items.reduce((acc, i) => acc + i.jumlah, 0));
  const skipNextSyncRef = useRef(true);

  useEffect(() => {
    let cancelled = false;
    skipNextSyncRef.current = true;

    const guestItems = userId ? readLocalCart(null) : [];
    const localAccountItems = readLocalCart(userId);
    const mergedLocal = userId ? mergeCartLists(localAccountItems, guestItems) : localAccountItems;

    if (userId && guestItems.length > 0) {
      try {
        localStorage.removeItem(getCartKey(null));
      } catch {
        // ignore
      }
    }
    setItems(mergedLocal);

    if (userId && API_MODE === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
      if (token) {
        fetch(`${API_URL}/auth/sync`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (cancelled || !data?.success || !Array.isArray(data.cart)) return;
            const combined = mergeCartLists(data.cart, guestItems);
            skipNextSyncRef.current = true;
            setItems(combined);
            try {
              localStorage.setItem(getCartKey(userId), JSON.stringify(combined));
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
                body: JSON.stringify({ cart: combined })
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
      localStorage.setItem(getCartKey(userId), JSON.stringify(items));
    } catch (e) {
      console.error(e);
    }

    const currentCount = items.reduce((acc, i) => acc + i.jumlah, 0);
    const shouldBounce = currentCount > prevCount.current;
    prevCount.current = currentCount;

    let bounceTimer;
    if (shouldBounce) {
      setCartBadgeBounce(true);
      bounceTimer = setTimeout(() => setCartBadgeBounce(false), 600);
    }

    let syncTimer;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
    } else if (userId && API_MODE === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
      if (token) {
        syncTimer = setTimeout(() => {
          fetch(`${API_URL}/auth/sync`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ cart: items })
          }).catch(() => {});
        }, 300);
      }
    }

    return () => {
      if (bounceTimer) clearTimeout(bounceTimer);
      if (syncTimer) clearTimeout(syncTimer);
    };
  }, [items, userId]);

  // Tambah item ke keranjang dengan dukungan warna, konfigurasi spec (RAM/SSD), dan pembatasan stok agregat per produk
  const addToCart = (product, jumlah = 1, warna = null, options = {}) => {
    if (user?.role === 'admin') {
      triggerHaptic('error');
      setToast({
        id: Date.now(),
        message: 'Akun Administrator tidak dapat melakukan pembelian.'
      });
      return;
    }
    const availableStock = Number.isFinite(Number(product.stok)) ? Math.max(0, Number(product.stok)) : 0;
    const requestedQty = Math.max(1, parseInt(jumlah, 10) || 1);

    if (availableStock <= 0) {
      triggerHaptic('error');
      setToast({
        id: Date.now(),
        message: `Stok "${product.nama}" sedang habis`
      });
      return;
    }
    triggerHaptic('tap');

    const selectedColor = warna || (product.varianWarna && product.varianWarna[0]?.nama) || 'Standard';

    // Default spec jika ditambahkan langsung dari kartu katalog
    const defaultRam = product.specOptions?.ram?.[0]?.label || null;
    const defaultSsd = product.specOptions?.ssd?.[0]?.label || null;
    const defaultTier = product.specOptions?.tier?.[0]?.label || null;

    const selectedRam = options.ram !== undefined ? options.ram : defaultRam;
    const selectedSsd = options.ssd !== undefined ? options.ssd : defaultSsd;
    const selectedTier = options.tier !== undefined ? options.tier : defaultTier;

    const specParts = [selectedRam, selectedSsd, selectedTier].filter(Boolean);
    const specLabel = options.specLabel || specParts.join(' • ');
    const unitPrice = options.harga !== undefined ? Number(options.harga) : Number(product.harga);
    const variantKey = buildVariantKey(product.id, selectedColor, specLabel);

    let addedQty = 0;

    setItems((prev) => {
      const currentProductTotal = prev
        .filter((i) => String(i.id) === String(product.id))
        .reduce((sum, i) => sum + i.jumlah, 0);
      const remainingStock = Math.max(0, availableStock - currentProductTotal);
      if (remainingStock <= 0) return prev;

      addedQty = Math.min(requestedQty, remainingStock);
      const existingIdx = prev.findIndex((i) => i.variantKey === variantKey);

      if (existingIdx > -1) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          stokTersedia: availableStock,
          jumlah: copy[existingIdx].jumlah + addedQty
        };
        return copy;
      }

      return [
        ...prev,
        {
          variantKey,
          id: product.id,
          brand: product.brand || 'TECHCARE',
          nama: product.nama,
          slug: product.slug,
          harga: unitPrice,
          beratGram: Number(product.beratGram) || 1000,
          stokTersedia: availableStock,
          gambar: product.gambar ? product.gambar[0] : '/assets/products/thinkpad-x1-carbon-front.png',
          warna: selectedColor,
          specLabel,
          kondisi: product.kondisi || 'Second Grade A',
          jumlah: addedQty
        }
      ];
    });

    setToast({
      id: Date.now(),
      message:
        addedQty > 0
          ? `"${product.nama}"${specLabel ? ` (${specLabel})` : ''} masuk keranjang`
          : `Jumlah "${product.nama}" di keranjang sudah mencapai batas stok (${availableStock} unit)`,
      variantKey,
      product,
      jumlah: addedQty,
      warna: selectedColor,
      specLabel
    });
  };

  const undoAddToCart = (toastItem) => {
    if (!toastItem) return;
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.variantKey === toastItem.variantKey);
      if (idx > -1) {
        const copy = [...prev];
        if (copy[idx].jumlah > toastItem.jumlah) {
          copy[idx] = { ...copy[idx], jumlah: copy[idx].jumlah - toastItem.jumlah };
        } else {
          copy.splice(idx, 1);
        }
        return copy;
      }
      return prev;
    });
    setToast(null);
  };

  const updateQuantity = (variantKey, newQty) => {
    if (newQty <= 0) {
      removeFromCart(variantKey);
      return;
    }
    setItems((prev) => {
      const target = prev.find((i) => i.variantKey === variantKey);
      if (!target) return prev;
      const otherVariantsQty = prev
        .filter((i) => String(i.id) === String(target.id) && i.variantKey !== variantKey)
        .reduce((sum, i) => sum + i.jumlah, 0);
      const maxForItem = Math.max(
        1,
        (Number.isFinite(Number(target.stokTersedia)) ? Number(target.stokTersedia) : 1) - otherVariantsQty
      );
      const clampedQty = Math.min(Math.max(1, parseInt(newQty, 10) || 1), maxForItem);
      return prev.map((i) => (i.variantKey === variantKey ? { ...i, jumlah: clampedQty } : i));
    });
  };

  const removeFromCart = (variantKey) => {
    setItems((prev) => prev.filter((i) => i.variantKey !== variantKey));
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalItems = items.reduce((acc, item) => acc + item.jumlah, 0);
  const subtotal = items.reduce((acc, item) => acc + item.harga * item.jumlah, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        undoAddToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        totalItems,
        subtotal,
        isCartOpen,
        setIsCartOpen,
        toast,
        setToast,
        cartBadgeBounce
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
