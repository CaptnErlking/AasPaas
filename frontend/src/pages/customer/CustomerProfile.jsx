import { useAuth } from '../../hooks/useAuth'

const CustomerProfile = () => {
  const { user } = useAuth()

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Profile</h1>
      <div className="card max-w-2xl">
        <div className="space-y-4">
          <div>
            <label className="input-label">Name</label>
            <p className="text-gray-900">{user?.name}</p>
          </div>
          <div>
            <label className="input-label">Email</label>
            <p className="text-gray-900">{user?.email}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CustomerProfile

