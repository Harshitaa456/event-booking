import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { eventsApi } from '../lib/api'
import { Search, Calendar, MapPin, DollarSign, Users } from 'lucide-react'

interface Event {
  id: number
  eventCode: string
  name: string
  venue: string
  category: string
  dateTime: string
  ticketPrice: number
  seatsAvailable: number
}

export default function Events() {
  const { isAuthenticated } = useAuth()
  const [events, setEvents] = useState<Event[]>([])
  const [filtered, setFiltered] = useState<Event[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [booking, setBooking] = useState<{ [key: number]: number }>({})
  const [bookingLoading, setBookingLoading] = useState<{ [key: number]: boolean }>({})

  // Filters
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')

  useEffect(() => {
    loadEvents()
  }, [])

  useEffect(() => {
    let result = events

    if (search) {
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(search.toLowerCase()) ||
          e.venue.toLowerCase().includes(search.toLowerCase())
      )
    }

    if (category) {
      result = result.filter((e) => e.category === category)
    }

    if (minPrice) {
      result = result.filter((e) => e.ticketPrice >= Number(minPrice))
    }

    if (maxPrice) {
      result = result.filter((e) => e.ticketPrice <= Number(maxPrice))
    }

    setFiltered(result)
  }, [search, category, minPrice, maxPrice, events])

  const loadEvents = async () => {
    try {
      const res = await eventsApi.list()
      const eventsData = Array.isArray(res.data) ? res.data : []
      setEvents(eventsData)
      setFiltered(eventsData)
    } catch (err: any) {
      console.error('Failed to load events', err)
      setError(err.response?.data?.error || 'Failed to load events. Make sure backend is running.')
    } finally {
      setLoading(false)
    }
  }

  const handleBook = async (eventId: number) => {
    const tickets = booking[eventId]
    if (!tickets || tickets < 1) return

    setBookingLoading((prev) => ({ ...prev, [eventId]: true }))

    try {
      await eventsApi.book(eventId, tickets)
      alert('Booking successful!')
      loadEvents()
      setBooking((prev) => ({ ...prev, [eventId]: 0 }))
    } catch (err: any) {
      alert(err.response?.data?.error || 'Booking failed')
    } finally {
      setBookingLoading((prev) => ({ ...prev, [eventId]: false }))
    }
  }

  const isPastEvent = (dateTime: string) => new Date(dateTime) <= new Date()

  if (loading) {
    return <div className="text-center py-12">Loading events...</div>
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded inline-block">
          {error}
        </div>
        <p className="mt-4 text-gray-600">Make sure the backend server is running on http://localhost:4000</p>
      </div>
    )
  }

  const categories = [...new Set(Array.isArray(events) ? events.map((e) => e.category) : [])]

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Upcoming Events</h1>

      {/* Filters */}
      <div className="bg-white p-6 rounded-lg shadow-sm mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search events or venues..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Min price"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          />
          <input
            type="number"
            placeholder="Max price"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Events Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((event) => (
          <div key={event.id} className="bg-white rounded-lg shadow-sm overflow-hidden">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                  {event.category}
                </span>
                <span className="text-sm text-gray-500">#{event.eventCode}</span>
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">{event.name}</h3>
              <div className="space-y-2 text-sm text-gray-600">
                <div className="flex items-center">
                  <MapPin className="h-4 w-4 mr-2" />
                  {event.venue}
                </div>
                <div className="flex items-center">
                  <Calendar className="h-4 w-4 mr-2" />
                  {new Date(event.dateTime).toLocaleString()}
                </div>
                <div className="flex items-center">
                  <DollarSign className="h-4 w-4 mr-2" />
                  ${event.ticketPrice} per ticket
                </div>
                <div className="flex items-center">
                  <Users className="h-4 w-4 mr-2" />
                  {event.seatsAvailable} seats available
                </div>
              </div>

              {isAuthenticated && !isPastEvent(event.dateTime) && (
                <div className="mt-4 pt-4 border-t">
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min="1"
                      max={event.seatsAvailable}
                      value={booking[event.id] || ''}
                      onChange={(e) =>
                        setBooking((prev) => ({
                          ...prev,
                          [event.id]: Math.min(Number(e.target.value), event.seatsAvailable),
                        }))
                      }
                      placeholder="Tickets"
                      className="w-24 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                    />
                    <button
                      onClick={() => handleBook(event.id)}
                      disabled={
                        !booking[event.id] ||
                        booking[event.id] < 1 ||
                        event.seatsAvailable === 0 ||
                        bookingLoading[event.id]
                      }
                      className="flex-1 bg-indigo-600 text-white py-2 px-4 rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {bookingLoading[event.id] ? 'Booking...' : 'Book'}
                    </button>
                  </div>
                </div>
              )}

              {isPastEvent(event.dateTime) && (
                <div className="mt-4 pt-4 border-t">
                  <span className="text-sm text-red-600 font-medium">Event has ended</span>
                </div>
              )}

              {!isAuthenticated && (
                <div className="mt-4 pt-4 border-t">
                  <span className="text-sm text-gray-500">Login to book tickets</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 text-gray-500">No events found matching your criteria</div>
      )}
    </div>
  )
}
