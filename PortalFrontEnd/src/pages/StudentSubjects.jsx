import React, { useEffect, useState } from 'react'
import { getSubjects } from '../api/subjects'

export default function StudentSubjects() {
  const [subjects, setSubjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    getSubjects()
      .then(data => setSubjects(data.subjects || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div>Loading subjects...</div>
  if (error) return <div>Error: {error}</div>

  return (
    <div>
      <h1>My Subjects</h1>
      {subjects.length === 0 ? (
        <div>No subjects found.</div>
      ) : (
        <ul>
          {subjects.map((subj, idx) => (
            <li key={idx}>{subj.name || subj}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
