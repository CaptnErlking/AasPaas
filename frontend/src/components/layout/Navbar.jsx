import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Menu, X, Search, User, LogOut, Store, MapPin } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useDispatch } from 'react-redux'
import { logout } from '../../store/slices/authSlice'
import Button from '../ui/Button'
import { cn } from '../../utils/cn'

const Navbar = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const { isAuthenticated, user, role } = useAuth()
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const handleLogout = () => {
    dispatch(logout())
    navigate('/')
    setIsProfileMenuOpen(false)
  }

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-200">
      <nav className="container-custom">
        <div className="flex items-center justify-between h-16 md:h-18">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#0F766E] rounded-lg flex items-center justify-center">
              <MapPin className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-[#0F766E]">Aas Paas</span>
          </Link>

          {/* Desktop Search - Center */}
          <div className="hidden lg:flex flex-1 max-w-md mx-8">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by location..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent/30"
                onFocus={() => navigate('/search')}
              />
            </div>
          </div>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-4">
            {!isAuthenticated ? (
              <>
                <Link to="/login/customer">
                  <Button variant="ghost">Customer Login</Button>
                </Link>
                <Link to="/login/vendor">
                  <Button variant="secondary">Vendor Login</Button>
                </Link>
                <Link to="/signup/vendor">
                  <Button variant="primary">List Your Shop</Button>
                </Link>
              </>
            ) : (
              <div className="relative">
                <button
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <User className="w-5 h-5" />
                  <span className="font-medium">{user?.name}</span>
                </button>

                {isProfileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-2">
                    {role === 'customer' && (
                      <>
                        <Link
                          to="/customer"
                          className="block px-4 py-2 hover:bg-gray-50 transition-colors"
                          onClick={() => setIsProfileMenuOpen(false)}
                        >
                          My Feed
                        </Link>
                        <Link
                          to="/customer/favorites"
                          className="block px-4 py-2 hover:bg-gray-50 transition-colors"
                          onClick={() => setIsProfileMenuOpen(false)}
                        >
                          Favorites
                        </Link>
                      </>
                    )}
                    {role === 'vendor' && (
                      <>
                        <Link
                          to="/vendor"
                          className="block px-4 py-2 hover:bg-gray-50 transition-colors"
                          onClick={() => setIsProfileMenuOpen(false)}
                        >
                          Dashboard
                        </Link>
                        <Link
                          to="/vendor/my-shop"
                          className="block px-4 py-2 hover:bg-gray-50 transition-colors"
                          onClick={() => setIsProfileMenuOpen(false)}
                        >
                          My Shop
                        </Link>
                      </>
                    )}
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2 hover:bg-gray-50 transition-colors flex items-center gap-2 text-red-600"
                    >
                      <LogOut className="w-4 h-4" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2"
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-gray-200">
            <div className="space-y-2">
              {!isAuthenticated ? (
                <>
                  <Link to="/login/customer" className="block py-2">
                    <Button variant="ghost" className="w-full">Customer Login</Button>
                  </Link>
                  <Link to="/login/vendor" className="block py-2">
                    <Button variant="secondary" className="w-full">Vendor Login</Button>
                  </Link>
                  <Link to="/signup/vendor" className="block py-2">
                    <Button variant="primary" className="w-full">List Your Shop</Button>
                  </Link>
                </>
              ) : (
                <>
                  {role === 'customer' && (
                    <>
                      <Link to="/customer" className="block py-2 px-4 hover:bg-gray-50 rounded-lg">
                        My Feed
                      </Link>
                      <Link to="/customer/favorites" className="block py-2 px-4 hover:bg-gray-50 rounded-lg">
                        Favorites
                      </Link>
                    </>
                  )}
                  {role === 'vendor' && (
                    <>
                      <Link to="/vendor" className="block py-2 px-4 hover:bg-gray-50 rounded-lg">
                        Dashboard
                      </Link>
                      <Link to="/vendor/my-shop" className="block py-2 px-4 hover:bg-gray-50 rounded-lg">
                        My Shop
                      </Link>
                    </>
                  )}
                  <button
                    onClick={handleLogout}
                    className="w-full text-left py-2 px-4 hover:bg-gray-50 rounded-lg text-red-600"
                  >
                    Logout
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  )
}

export default Navbar

