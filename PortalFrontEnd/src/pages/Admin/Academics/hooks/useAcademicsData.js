import { useState, useCallback } from 'react';
import {
  getYears, getTerms, getDepartments, getForms, getSubjects
} from '../../../../api/admin/academics';
import { getEnrollments, getSubjectAssignments, getStaff } from '../../../../api/admin/people';

export function useAcademicsData() {
  const [data, setData] = useState({
    years: [],
    terms: [],
    depts: [],
    forms: [],
    subjects: [],
    enrollments: [],
    assignments: [],
    staff: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        getYears(), getTerms(), getDepartments(), getForms(), getSubjects(),
        getEnrollments(), getSubjectAssignments(), getStaff()
      ]);
      const getValue = (res) => (res.status === 'fulfilled' ? res.value : []);
      const [y, t, d, f, s, e, a, staff] = results.map(getValue);

      setData({
        years: y?.results || (Array.isArray(y) ? y : []),
        terms: t?.results || (Array.isArray(t) ? t : []),
        depts: d?.results || (Array.isArray(d) ? d : []),
        forms: f?.results || (Array.isArray(f) ? f : []),
        subjects: s?.results || (Array.isArray(s) ? s : []),
        enrollments: e?.results || (Array.isArray(e) ? e : []),
        assignments: a?.results || (Array.isArray(a) ? a : []),
        staff: staff?.results || (Array.isArray(staff) ? staff : [])
      });
    } catch (err) {
      console.error('Error fetching academics data:', err);
      setError(err.message || 'Failed to load governance data');
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, setData, loading, error, setError, fetchAll };
}

export default useAcademicsData;
