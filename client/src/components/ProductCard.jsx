import React, { useState } from 'react';
import { Heart, Check } from 'lucide-react';
import { formatIDR } from '../utils/format';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';

/**
 * Clean Apple-Style Product Card (v2):
 * - #F5F5F7 background, 28px radius, ZERO border and ZERO shadow
 * - Centered transparent PNG with uniform height (scales 1.04 on hover)
 * - Small heart icon in corner WITHOUT a big white circle
 * - Only: optional small blue "Hemat X%", optional soft red #B64400 "Sisa N" (only if <= 3),
 *   title (600, 17px), 1-line grey spec, bold price + small grey strikethrough beside it,
 *   and blue pill "Beli" button.
 */
export default function ProductCard({ product, onSelect }) {
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { isAdmin } = useAuth();

  const [isAdded, setIsAdded] = useState(false);

  const wishlisted = isWishlisted(product.id);
  const stockNum = Number(product.stok) || 0;
  const outOfStock = stockNum <= 0;
  const lowStock = !outOfStock && stockNum <= 3;

  const images =
    Array.isArray(product.gambar) && product.gambar.length > 0
      ? product.gambar
      : typeof product.gambar === 'string' && product.gambar
      ? [product.gambar]
      : ['/assets/products/thinkpad-x1-carbon-front.png'];

  const handleAdd = (e) => {
    e.stopPropagation();
    if (outOfStock) return;
    addToCart(product, 1);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 950);
  };

  const handleToggleHeart = (e) => {
    e.stopPropagation();
    toggleWishlist(product);
  };

  return (
    <article
      onClick={() => onSelect(product)}
      className="relative bg-[#F5F5F7] rounded-[20px] sm:rounded-[26px] p-3.5 sm:p-6 flex flex-col justify-between group cursor-pointer h-full transition-colors duration-300"
    >
      {/* Heart Icon in Top-Right Corner (>= 44x44px Apple HIG tap target) */}
      {!isAdmin && (
        <button
          type="button"
          onClick={handleToggleHeart}
          aria-label={wishlisted ? 'Hapus dari favorit' : 'Simpan ke favorit'}
          className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 z-10 w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
        >
          <Heart
            size={16}
            strokeWidth={1.7}
            className={wishlisted ? 'fill-[#FF3B30] text-[#FF3B30]' : ''}
          />
        </button>
      )}

      {/* Uniform-Height Transparent PNG Product Stage (clear of top-right Heart icon) */}
      <div className="h-32 sm:h-48 w-full flex items-center justify-center px-2 pt-7 pb-2 sm:px-3 sm:pt-8 sm:pb-4 overflow-hidden">
        <img
          src={images[0]}
          alt={product.nama}
          width={480}
          height={360}
          loading="lazy"
          className="max-h-full max-w-[86%] object-contain select-none transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </div>

      {/* Ultra-Clean Apple Store Card Info: Finish dots + Title + Price & Buy Pill */}
      <div className="flex-1 flex flex-col justify-between gap-2.5 sm:gap-3.5 pt-1">
        <div className="space-y-1">
          {product.varianWarna && product.varianWarna.length > 0 && (
            <div className="flex items-center gap-1 pb-0.5" aria-label="Pilihan warna">
              {product.varianWarna.slice(0, 4).map((v) => (
                <span
                  key={v.nama}
                  title={v.nama}
                  className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: v.hex }}
                />
              ))}
            </div>
          )}

          <h3 className="text-[14px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[#1D1D1F] leading-[1.25] line-clamp-2">
            {product.nama}
          </h3>
        </div>

        {/* Price + Blue Pill "Beli" */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[13px] sm:text-[16px] font-medium sm:font-semibold text-[#1D1D1F] tabular-nums truncate">
            {formatIDR(product.harga)}
          </span>

          {!isAdmin ? (
            <button
              type="button"
              onClick={handleAdd}
              disabled={outOfStock}
              className={`shrink-0 h-[30px] sm:h-[36px] px-3 sm:px-4 rounded-[980px] text-[12px] sm:text-[13px] font-normal inline-flex items-center justify-center gap-1 transition-colors duration-300 cursor-pointer ${
                outOfStock
                  ? 'bg-[#E5E5EA] text-[#6E6E73] cursor-not-allowed'
                  : isAdded
                  ? 'bg-[#1D1D1F] text-white'
                  : 'bg-[#0071E3] text-white hover:bg-[#0077ED]'
              }`}
              aria-label={outOfStock ? `${product.nama} stok habis` : `Beli ${product.nama}`}
            >
              {isAdded ? (
                <>
                  <Check size={12} strokeWidth={2.2} />
                  <span>Masuk</span>
                </>
              ) : (
                <span>{outOfStock ? 'Habis' : 'Beli'}</span>
              )}
            </button>
          ) : (
            <span className="shrink-0 h-[30px] sm:h-[36px] px-3 rounded-[980px] text-[12px] font-medium bg-white/80 text-[#6E6E73] ring-1 ring-black/[0.06] inline-flex items-center justify-center">
              Preview
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
