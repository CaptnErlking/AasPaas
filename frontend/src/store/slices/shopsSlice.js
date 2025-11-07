import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { shopAPI } from '../../services/api'

export const fetchShops = createAsyncThunk(
  'shops/fetchShops',
  async (params = {}, { rejectWithValue }) => {
    try {
      // Clean params - remove empty strings, null, undefined
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([_, value]) => {
          return value !== null && value !== undefined && value !== ''
        })
      )
      
      const response = await shopAPI.getShops(cleanParams)
      return response.data
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Failed to fetch shops'
      const errorDetails = error.response?.data?.details
      
      // Include validation details if available
      if (errorDetails && Array.isArray(errorDetails)) {
        const detailsMsg = errorDetails.map(d => d.msg || d).join(', ')
        return rejectWithValue(`${errorMessage}: ${detailsMsg}`)
      }
      
      return rejectWithValue(errorMessage)
    }
  }
)

export const fetchShopById = createAsyncThunk(
  'shops/fetchShopById',
  async ({ shopId, params = {} }, { rejectWithValue }) => {
    try {
      const response = await shopAPI.getShopById(shopId, params)
      return response.data.shop
    } catch (error) {
      return rejectWithValue(error.response?.data?.error || 'Failed to fetch shop')
    }
  }
)

export const createShop = createAsyncThunk(
  'shops/createShop',
  async (shopData, { rejectWithValue }) => {
    try {
      const response = await shopAPI.createShop(shopData)
      return response.data.shop
    } catch (error) {
      return rejectWithValue(error.response?.data?.error || 'Failed to create shop')
    }
  }
)

const initialState = {
  shops: [],
  selectedShop: null,
  loading: false,
  error: null,
  pagination: null,
}

const shopsSlice = createSlice({
  name: 'shops',
  initialState,
  reducers: {
    clearSelectedShop: (state) => {
      state.selectedShop = null
    },
    clearError: (state) => {
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchShops.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchShops.fulfilled, (state, action) => {
        state.loading = false
        state.shops = action.payload.shops
        state.pagination = action.payload.pagination
      })
      .addCase(fetchShops.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(fetchShopById.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchShopById.fulfilled, (state, action) => {
        state.loading = false
        state.selectedShop = action.payload
      })
      .addCase(fetchShopById.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(createShop.fulfilled, (state, action) => {
        state.shops.unshift(action.payload)
      })
  },
})

export const { clearSelectedShop, clearError } = shopsSlice.actions
export default shopsSlice.reducer

