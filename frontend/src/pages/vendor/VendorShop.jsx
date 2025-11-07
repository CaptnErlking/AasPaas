import { useState, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { MapPin, Navigation, Loader2, CheckCircle2, AlertCircle, Upload, X, Image as ImageIcon } from 'lucide-react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import { createShop } from '../../store/slices/shopsSlice'
import { shopAPI } from '../../services/api'
import { useGeolocation } from '../../hooks/useGeolocation'

const CATEGORIES = [
  { value: 'food', label: 'Food & Restaurant' },
  { value: 'clothing', label: 'Clothing & Fashion' },
  { value: 'electronics', label: 'Electronics' },
  { value: 'services', label: 'Services' },
  { value: 'automotive', label: 'Automotive' },
  { value: 'beauty', label: 'Beauty & Salon' },
  { value: 'healthcare', label: 'Healthcare' },
  { value: 'education', label: 'Education' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'home', label: 'Home & Garden' },
  { value: 'other', label: 'Other' },
]


const VendorShop = () => {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { location: geolocation, getLocation } = useGeolocation()
  const { loading, error } = useSelector((state) => state.shops)

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    address: {
      raw: '',
      street: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'India',
    },
    location: {
      latitude: null,
      longitude: null,
    },
    phone: '',
  })

  const [locationMethod, setLocationMethod] = useState('current') // 'current', 'address', 'manual'
  const [isGeocoding, setIsGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState(null)
  const [isGettingLocation, setIsGettingLocation] = useState(false)
  const [success, setSuccess] = useState(false)
  const [createdShop, setCreatedShop] = useState(null)
  const [uploadedImages, setUploadedImages] = useState([]) // Array of { file, preview, uploadId, uploading }
  const [isUploadingImage, setIsUploadingImage] = useState(false)

  // Handle geolocation
  useEffect(() => {
    if (geolocation.coordinates && isGettingLocation) {
      const { latitude, longitude } = geolocation.coordinates
      setFormData((prev) => ({
        ...prev,
        location: { latitude, longitude },
      }))
      
      // Reverse geocode to get address
      shopAPI.reverseGeocode(latitude, longitude)
        .then((response) => {
          const loc = response.data.location
          setFormData((prev) => ({
            ...prev,
            address: {
              raw: loc.formattedAddress || prev.address.raw,
              street: loc.street || prev.address.street,
              city: loc.city || prev.address.city,
              state: loc.state || prev.address.state,
              postalCode: loc.postalCode || prev.address.postalCode,
              country: loc.country || 'India',
            },
          }))
          setIsGettingLocation(false)
        })
        .catch((err) => {
          console.error('Reverse geocode error:', err)
          setIsGettingLocation(false)
        })
    } else if (geolocation.error && isGettingLocation) {
      setIsGettingLocation(false)
      setGeocodeError(geolocation.error)
    }
  }, [geolocation, isGettingLocation])

  const handleUseCurrentLocation = (e) => {
    e.preventDefault()
    setIsGettingLocation(true)
    setGeocodeError(null)
    getLocation()
  }

  const handleGeocodeAddress = async (e) => {
    e.preventDefault()
    if (!formData.address.raw.trim()) {
      setGeocodeError('Please enter an address')
      return
    }

    setIsGeocoding(true)
    setGeocodeError(null)

    try {
      const response = await shopAPI.geocode(formData.address.raw)
      const loc = response.data.location
      
      setFormData((prev) => ({
        ...prev,
        location: {
          latitude: loc.latitude,
          longitude: loc.longitude,
        },
        address: {
          ...prev.address,
          street: loc.street || prev.address.street,
          city: loc.city || prev.address.city,
          state: loc.state || prev.address.state,
          postalCode: loc.postalCode || prev.address.postalCode,
          country: loc.country || 'India',
        },
      }))
    } catch (err) {
      console.error('Geocode error:', err)
      setGeocodeError(err.response?.data?.error || 'Failed to geocode address. Please enter coordinates manually.')
    } finally {
      setIsGeocoding(false)
    }
  }

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    // Filter to only image files
    const imageFiles = files.filter(file => file.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setGeocodeError('Please select image files only')
      return
    }

    // Limit to 5 images
    if (uploadedImages.length + imageFiles.length > 5) {
      setGeocodeError('Maximum 5 images allowed')
      return
    }

    setIsUploadingImage(true)
    setGeocodeError(null)

    try {
      // Upload each image
      const uploadPromises = imageFiles.map(async (file) => {
        // Create preview
        const preview = URL.createObjectURL(file)
        
        // Add to state with uploading status
        const tempId = `temp-${Date.now()}-${Math.random()}`
        setUploadedImages(prev => [...prev, { file, preview, uploadId: null, uploading: true, tempId }])
        
        try {
          const response = await shopAPI.uploadImage(file)
          const uploadId = response.data.uploadId
          
          // Update state with uploadId
          setUploadedImages(prev => 
            prev.map(img => 
              img.tempId === tempId 
                ? { ...img, uploadId, uploading: false, tempId: undefined }
                : img
            )
          )
          
          return uploadId
        } catch (error) {
          console.error('Image upload error:', error)
          // Remove failed upload from state
          setUploadedImages(prev => prev.filter(img => img.tempId !== tempId))
          throw error
        }
      })

      await Promise.all(uploadPromises)
    } catch (error) {
      setGeocodeError(error.response?.data?.error || 'Failed to upload images. Please try again.')
    } finally {
      setIsUploadingImage(false)
      // Reset file input
      e.target.value = ''
    }
  }

  const handleRemoveImage = (index) => {
    setUploadedImages(prev => {
      const removed = prev[index]
      // Revoke preview URL to free memory
      if (removed.preview) {
        URL.revokeObjectURL(removed.preview)
      }
      return prev.filter((_, i) => i !== index)
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setGeocodeError(null)
    setSuccess(false)

    // Validate required fields
    const errors = []
    if (!formData.name?.trim()) {
      errors.push('Shop name is required')
    }
    if (!formData.category) {
      errors.push('Category is required')
    }
    if (!formData.address?.raw?.trim()) {
      errors.push('Address is required')
    }
    if (!formData.location?.latitude || !formData.location?.longitude) {
      errors.push('Location coordinates are required. Please use "Use Current Location", "Enter Address" and click "Get Coordinates", or enter coordinates manually.')
    }
    
    if (errors.length > 0) {
      setGeocodeError(errors.join('. '))
      return
    }

    // Prepare shop data
    const shopData = {
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      category: formData.category,
      address: {
        raw: formData.address.raw.trim(),
        street: formData.address.street || '',
        city: formData.address.city || '',
        state: formData.address.state || '',
        postalCode: formData.address.postalCode || '',
        country: formData.address.country || 'India',
      },
      location: {
        coordinates: [formData.location.longitude, formData.location.latitude], // [lon, lat] for MongoDB
      },
      phone: formData.phone.trim() || undefined,
      uploadIds: uploadedImages
        .filter(img => img.uploadId && !img.uploading)
        .map(img => img.uploadId), // Only include successfully uploaded images
    }

    try {
      const result = await dispatch(createShop(shopData)).unwrap()
      setSuccess(true)
      setCreatedShop(result)
      
      // Reset form after 3 seconds
      setTimeout(() => {
        setFormData({
          name: '',
          description: '',
          category: '',
          address: {
            raw: '',
            street: '',
            city: '',
            state: '',
            postalCode: '',
            country: 'India',
          },
          location: {
            latitude: null,
            longitude: null,
          },
          phone: '',
        })
        // Clear uploaded images
        uploadedImages.forEach(img => {
          if (img.preview) {
            URL.revokeObjectURL(img.preview)
          }
        })
        setUploadedImages([])
        setSuccess(false)
        setCreatedShop(null)
      }, 3000)
    } catch (err) {
      console.error('Create shop error:', err)
      setGeocodeError(err || 'Failed to create shop')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-2xl shadow-sm p-8">
          <h1 className="text-3xl font-bold mb-2">Create Your Shop</h1>
          <p className="text-gray-600 mb-8">Add your shop to help customers find you</p>

          {success && createdShop && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3">
              <CheckCircle2 className="text-green-600" size={20} />
              <div className="flex-1">
                <p className="text-green-800 font-medium">Shop created successfully!</p>
                <p className="text-green-600 text-sm">Your shop "{createdShop.name}" is now live.</p>
              </div>
            </div>
          )}

          {(error || geocodeError) && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
              <AlertCircle className="text-red-600" size={20} />
              <p className="text-red-800">{error || geocodeError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Shop Name */}
            <Input
              label="Shop Name *"
              name="name"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Rajesh Street Food Corner"
              required
            />

            {/* Description */}
            <div className="w-full">
              <label className="input-label" htmlFor="description">
                Description
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Tell customers about your shop..."
                rows={4}
                className="input-field"
                maxLength={2000}
              />
            </div>

            {/* Category */}
            <div className="w-full">
              <label className="input-label" htmlFor="category">
                Category *
              </label>
              <select
                id="category"
                name="category"
                value={formData.category}
                onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                className="input-field"
                required
              >
                <option value="">Select a category</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Location Section */}
            <div className="border-t pt-6">
              <h2 className="text-xl font-semibold mb-4">Location</h2>

              {/* Location Method Selection */}
              <div className="mb-4 flex gap-4">
                <button
                  type="button"
                  onClick={() => setLocationMethod('current')}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    locationMethod === 'current'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-gray-300 hover:border-gray-400'
                  }`}
                >
                  <Navigation className="inline mr-2" size={16} />
                  Use Current Location
                </button>
                <button
                  type="button"
                  onClick={() => setLocationMethod('address')}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    locationMethod === 'address'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-gray-300 hover:border-gray-400'
                  }`}
                >
                  <MapPin className="inline mr-2" size={16} />
                  Enter Address
                </button>
                <button
                  type="button"
                  onClick={() => setLocationMethod('manual')}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    locationMethod === 'manual'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-gray-300 hover:border-gray-400'
                  }`}
                >
                  Manual Coordinates
                </button>
              </div>

              {/* Current Location */}
              {locationMethod === 'current' && (
                <div className="space-y-4">
                  <Button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    loading={isGettingLocation}
                    variant="secondary"
                  >
                    <Navigation className="inline mr-2" size={16} />
                    Get My Location
                  </Button>
                  {formData.location.latitude && formData.location.longitude && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
                      <p className="text-sm text-green-800">
                        Location: {formData.location.latitude.toFixed(6)}, {formData.location.longitude.toFixed(6)}
                      </p>
                      {formData.address.raw && (
                        <p className="text-sm text-green-600 mt-1">{formData.address.raw}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Address Entry */}
              {locationMethod === 'address' && (
                <div className="space-y-4">
                  <Input
                    label="Full Address *"
                    name="addressRaw"
                    value={formData.address.raw}
                    onChange={(e) => setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address, raw: e.target.value },
                    }))}
                    placeholder="e.g., 123 Main Street, Mysore, Karnataka, India"
                    required
                  />
                  <Button
                    type="button"
                    onClick={handleGeocodeAddress}
                    loading={isGeocoding}
                    variant="secondary"
                  >
                    <MapPin className="inline mr-2" size={16} />
                    Get Coordinates from Address
                  </Button>
                  {formData.location.latitude && formData.location.longitude && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
                      <p className="text-sm text-green-800">
                        Coordinates: {formData.location.latitude.toFixed(6)}, {formData.location.longitude.toFixed(6)}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Manual Coordinates */}
              {locationMethod === 'manual' && (
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Latitude *"
                    name="latitude"
                    type="number"
                    step="any"
                    value={formData.location.latitude || ''}
                    onChange={(e) => setFormData((prev) => ({
                      ...prev,
                      location: { ...prev.location, latitude: parseFloat(e.target.value) || null },
                    }))}
                    placeholder="e.g., 12.2843"
                    required
                  />
                  <Input
                    label="Longitude *"
                    name="longitude"
                    type="number"
                    step="any"
                    value={formData.location.longitude || ''}
                    onChange={(e) => setFormData((prev) => ({
                      ...prev,
                      location: { ...prev.location, longitude: parseFloat(e.target.value) || null },
                    }))}
                    placeholder="e.g., 76.6402"
                    required
                  />
                </div>
              )}

              {/* Address Details */}
              <div className="mt-4 grid grid-cols-2 gap-4">
                <Input
                  label="Street"
                  name="street"
                  value={formData.address.street}
                  onChange={(e) => setFormData((prev) => ({
                    ...prev,
                    address: { ...prev.address, street: e.target.value },
                  }))}
                  placeholder="Street address"
                />
                <Input
                  label="City"
                  name="city"
                  value={formData.address.city}
                  onChange={(e) => setFormData((prev) => ({
                    ...prev,
                    address: { ...prev.address, city: e.target.value },
                  }))}
                  placeholder="City"
                />
                <Input
                  label="State"
                  name="state"
                  value={formData.address.state}
                  onChange={(e) => setFormData((prev) => ({
                    ...prev,
                    address: { ...prev.address, state: e.target.value },
                  }))}
                  placeholder="State"
                />
                <Input
                  label="Postal Code"
                  name="postalCode"
                  value={formData.address.postalCode}
                  onChange={(e) => setFormData((prev) => ({
                    ...prev,
                    address: { ...prev.address, postalCode: e.target.value },
                  }))}
                  placeholder="Postal code"
                />
              </div>
            </div>

            {/* Phone */}
            <Input
              label="Phone Number"
              name="phone"
              value={formData.phone}
              onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
              placeholder="+91 123 456 7890"
            />

            {/* Shop Images */}
            <div className="border-t pt-6">
              <h2 className="text-xl font-semibold mb-4">Shop Images</h2>
              <p className="text-sm text-gray-600 mb-4">Upload up to 5 images of your shop</p>
              
              <div className="mb-4">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload}
                    disabled={isUploadingImage || uploadedImages.length >= 5}
                    className="hidden"
                    id="image-upload"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isUploadingImage || uploadedImages.length >= 5}
                    className="flex items-center gap-2"
                    onClick={(e) => {
                      e.preventDefault()
                      document.getElementById('image-upload')?.click()
                    }}
                  >
                    <Upload className="w-5 h-5" />
                    {isUploadingImage ? 'Uploading...' : 'Upload Images'}
                  </Button>
                </label>
                {uploadedImages.length >= 5 && (
                  <p className="text-sm text-gray-500 mt-2">Maximum 5 images reached</p>
                )}
              </div>

              {/* Image Preview Grid */}
              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {uploadedImages.map((img, index) => (
                    <div key={index} className="relative group">
                      <div className="aspect-square rounded-lg overflow-hidden border-2 border-gray-200 bg-gray-100">
                        {img.uploading ? (
                          <div className="w-full h-full flex items-center justify-center">
                            <Loader2 className="w-8 h-8 animate-spin text-accent" />
                          </div>
                        ) : (
                          <img
                            src={img.preview}
                            alt={`Shop image ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      {!img.uploading && (
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(index)}
                          className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label="Remove image"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      {img.uploadId && (
                        <div className="absolute bottom-2 left-2 bg-green-500 text-white text-xs px-2 py-1 rounded">
                          Uploaded
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {uploadedImages.length === 0 && (
                <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center">
                  <ImageIcon className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">No images uploaded yet</p>
                  <p className="text-xs text-gray-500 mt-1">Click "Upload Images" to add shop photos</p>
                </div>
              )}
            </div>

            {/* Submit Button */}
            <div className="flex gap-4 pt-6 border-t">
              <Button
                type="submit"
                loading={loading}
                className="flex-1"
              >
                Create Shop
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/vendor/dashboard')}
              >
                Cancel
              </Button>
            </div>
            
            {/* Debug info - remove this after testing */}
            {process.env.NODE_ENV === 'development' && (
              <div className="mt-4 p-4 bg-gray-100 rounded-lg text-xs">
                <p>Debug: name={formData.name ? '✓' : '✗'}, category={formData.category ? '✓' : '✗'}, address={formData.address.raw ? '✓' : '✗'}, lat={formData.location.latitude ? '✓' : '✗'}, lon={formData.location.longitude ? '✓' : '✗'}</p>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}

export default VendorShop
