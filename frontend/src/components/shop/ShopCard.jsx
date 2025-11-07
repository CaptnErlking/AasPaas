import { Link } from 'react-router-dom'
import { MapPin, Star, Heart } from 'lucide-react'
import { cn } from '../../utils/cn'

const ShopCard = ({ shop, distanceKm, onClick, compact = false }) => {
  if (!shop) return null

  const mainImage = shop.images?.[0]?.url || '/placeholder-shop.jpg'
  const rating = shop.ratings?.avg || 0
  const reviewCount = shop.ratings?.count || 0

  return (
    <Link
      to={`/shop/${shop._id}`}
      onClick={onClick}
      className={cn(
        'card group hover:shadow-xl transition-all duration-200 hover:-translate-y-1',
        compact && 'p-4'
      )}
    >
      {/* Image */}
      <div className="relative aspect-[4/3] rounded-lg overflow-hidden mb-4 bg-gray-200">
        <img
          src={mainImage}
          alt={shop.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          loading="lazy"
          onError={(e) => {
            // Fallback to placeholder if image fails to load
            e.target.src = 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800&h=600&fit=crop'
          }}
        />
        {distanceKm !== undefined && (
          <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-lg text-xs font-medium flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {distanceKm.toFixed(1)} km
          </div>
        )}
      </div>

      {/* Content */}
      <div>
        <div className="flex items-start justify-between mb-2">
          <h3 className="text-lg font-semibold line-clamp-1">{shop.name}</h3>
          <button
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              // Handle favorite toggle
            }}
            className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
            aria-label="Add to favorites"
          >
            <Heart className="w-5 h-5 text-gray-400 hover:text-red-500" />
          </button>
        </div>

        <div className="flex items-center gap-2 mb-2">
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
            <span className="text-sm font-medium">{rating.toFixed(1)}</span>
          </div>
          <span className="text-sm text-gray-500">({reviewCount} reviews)</span>
          {shop.category && (
            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
              {shop.category}
            </span>
          )}
        </div>

        {shop.address?.city && (
          <p className="text-sm text-gray-600 flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            {shop.address.city}
          </p>
        )}
      </div>
    </Link>
  )
}

export default ShopCard

