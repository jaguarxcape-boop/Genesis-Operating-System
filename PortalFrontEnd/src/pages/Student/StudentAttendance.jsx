import React, { useEffect, useState } from 'react'
import { studentGetAttendance } from '../../api/student/student'

export default function StudentAttendance() {
  const [attendance, setAttendance] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    studentGetAttendance()
      .then(data => setAttendance(data.attendance || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div>Loading attendance...</div>
  if (error) return <div>Error: {error}</div>

  return (
    <div>
      <h1>My Attendance</h1>
      {attendance.length === 0 ? (
        <div>No attendance records found.</div>
      ) : (
        <ul>
          {attendance.map((rec, idx) => (
            <li key={idx}>{JSON.stringify(rec)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

