import React, { useEffect, useState } from 'react'
import { studentGetRemarks } from '../../api/student/student'

export default function StudentRemarks() {
  const [remarks, setRemarks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    studentGetRemarks()
      .then(data => setRemarks(data.remarks || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div>Loading remarks...</div>
  if (error) return <div>Error: {error}</div>

  return (
    <div>
      <h1>My Remarks</h1>
      {remarks.length === 0 ? (
        <div>No remarks found.</div>
      ) : (
        <ul>
          {remarks.map((remark, idx) => (
            <li key={idx}>{JSON.stringify(remark)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

