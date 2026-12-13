import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { bookingsApi } from '../lib/api'
import { Calendar, MapPin, DollarSign, X } from 'lucide-react'

interface Booking {
  id: number
  tickets: number
  totalPrice: number
  bookedAt: string
  status: 'CONFIRMED' | 'CANCELLED'
  event: {
    id: number
    name: string
    venue: string
    dateTime: string
  }
}

export default function MyBookings() {
  const { isAuthenticated } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [cancelling, setCancelling] = useState<{ [key: number]: boolean }>({})

  useEffect(() => {
    if (isAuthenticated) {
      loadBookings()
    }
  }, [isAuthenticated])

  const loadBookings = async () => {
    try {
      const res = await bookingsApi.myBookings()
      const bookingsData = Array.isArray(res.data) ? res.data : []
      setBookings(bookingsData)
    } catch (err) {
      console.error('Failed to load bookings', err)
      setBookings([])
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = async (bookingId: number) => {
    if (!confirm('Are you sure you want to cancel this booking?')) return

    setCancelling((prev) => ({ ...prev, [bookingId]: true }))

    try {
      await bookingsApi.cancel(bookingId)
      alert('Booking cancelled successfully')
      loadBookings()
    } catch (err: any) {
      alert(err.response?.data?.error || 'Cancellation failed')
    } finally {
      setCancelling((prev) => ({ ...prev, [bookingId]: false }))
    }
  }

  const canCancel = (booking: Booking) => {
    return (
      booking.status === 'CONFIRMED' &&
      new Date(booking.event.dateTime) > new Date()
    )
  }

  if (!isAuthenticated) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">Please login to view your bookings</p>
      </div>
    )
  }

  if (loading) {
    return <div className="text-center py-12">Loading bookings...</div>
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">My Bookings</h1>

      <div className="space-y-4">
        {bookings.length === 0 ? (
          <div className="text-center py-12 text-gray-500">No bookings found</div>
        ) : (
          bookings.map((booking) => (
            <div
              key={booking.id}
              className={`bg-white rounded-lg shadow-sm p-6 ${
                booking.status === 'CANCELLED' ? 'opacity-60' : ''
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {booking.event.name}
                  </h3>
                  <div className="space-y-1 text-sm text-gray-600">
                    <div className="flex items-center">
                      <MapPin className="h-4 w-4 mr-2" />
                      {booking.event.venue}
                    </div>
                    <div className="flex items-center">
                      <Calendar className="h-4 w-4 mr-2" />
                      {new Date(booking.event.dateTime).toLocaleString()}
                    </div>
                    <div className="flex items-center">
                      <DollarSign className="h-4 w-4 mr-2" />
                      ${booking.totalPrice} ({booking.tickets} ticket{booking.tickets > 1 ? 's' : ''})
                    </div>
                    <div className="text-xs text-gray-400">
                      Booked on {new Date(booking.bookedAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      booking.status === 'CONFIRMED'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {booking.status}
                  </span>
                  {canCancel(booking) && (
                    <button
                      onClick={() => handleCancel(booking.id)}
                      disabled={cancelling[booking.id]}
                      className="mt-3 flex items-center text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
                    >
                      <X className="h-4 w-4 mr-1" />
                      {cancelling[booking.id] ? 'Cancelling...' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
