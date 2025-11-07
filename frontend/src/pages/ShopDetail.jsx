import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { fetchShopById } from '../store/slices/shopsSlice'
import { shopAPI } from '../services/api'
import { MapPin, Star, Clock, Phone, Heart } from 'lucide-react'

const ShopDetail = () => {
  const { shopId } = useParams()
  const dispatch = useDispatch()
  const { selectedShop, loading } = useSelector((state) => state.shops)

  useEffect(() => {
    if (shopId) {
      dispatch(fetchShopById({ shopId }))
      // Track view
      shopAPI.trackView(shopId).catch(console.error)
    }
  }, [shopId, dispatch])

  if (loading) {
    return (
      <div className="container-custom py-12">
        <div className="animate-pulse">
          <div className="bg-gray-200 rounded-xl h-96 mb-6"></div>
          <div className="bg-gray-200 rounded h-8 w-1/2 mb-4"></div>
        </div>
      </div>
    )
  }

  if (!selectedShop) {
    return (
      <div className="container-custom py-12">
        <p className="text-center text-gray-600">Shop not found</p>
      </div>
    )
  }

  const rating = selectedShop.ratings?.avg || 0
  const reviewCount = selectedShop.ratings?.count || 0

  return (
    <div className="container-custom py-6">
      {/* Hero Section */}
      <div className="mb-8">
        {selectedShop.images?.[0] && (
          <div className="aspect-video rounded-xl overflow-hidden mb-6 bg-gray-200">
            <img
              src={selectedShop.images[0].url}
              alt={selectedShop.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold mb-2">{selectedShop.name}</h1>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1">
                <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold">{rating.toFixed(1)}</span>
                <span className="text-gray-600">({reviewCount} reviews)</span>
              </div>
              {selectedShop.distance !== undefined && (
                <span className="text-gray-600 flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {selectedShop.distance.toFixed(1)} km away
                </span>
              )}
            </div>
          </div>
          <button className="p-2 hover:bg-gray-100 rounded-lg">
            <Heart className="w-6 h-6 text-gray-400" />
          </button>
        </div>
      </div>

      {/* Info Section */}
      <div className="grid md:grid-cols-2 gap-8 mb-8">
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Details</h2>
          <div className="space-y-3">
            {selectedShop.address && (
              <div className="flex items-start gap-2">
                <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="font-medium">Address</p>
                  <p className="text-gray-600">{selectedShop.address.raw}</p>
                </div>
              </div>
            )}
            {selectedShop.phone && (
              <div className="flex items-center gap-2">
                <Phone className="w-5 h-5 text-gray-400" />
                <a href={`tel:${selectedShop.phone}`} className="text-[#0F766E] hover:underline">
                  {selectedShop.phone}
                </a>
              </div>
            )}
            {selectedShop.hours && selectedShop.hours.length > 0 && (
              <div className="flex items-start gap-2">
                <Clock className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="font-medium">Hours</p>
                  <div className="text-gray-600">
                    {selectedShop.hours.map((hour, idx) => (
                      <p key={idx}>
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][hour.dayOfWeek]}: {hour.openTime} - {hour.closeTime}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Description</h2>
          <p className="text-gray-600">{selectedShop.description || 'No description available.'}</p>
        </div>
      </div>

      {/* Reviews Section */}
      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Reviews</h2>
        <p className="text-gray-600">Reviews feature coming soon...</p>
      </div>
    </div>
  )
}

export default ShopDetail

