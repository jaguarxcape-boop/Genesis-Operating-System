import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, RefreshCw, Search, ShieldAlert, UserPlus } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import RegistrationModal from '../../components/Admin/RegistrationModal';
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer';
import Pagination from '../../components/Common/Pagination';
import { getPendingUsers, approveUser, getStudents, getStaff } from '../../api/staff/vpAdmissions';
import { getDepartments, getForms } from '../../api/admin/academics';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { fadeSlideUp } from '../../motion/presets';

export default function AdmissionsManagement() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'approvals');
  const { notify } = usePremiumNotification();
  const { user } = useAuthStore();

  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;

  const availableTabs = useMemo(() => {
    const permissions = user?.permissions || [];
    const hasPerm = (key) => isSuperOrAdmin || permissions.includes(key);
    const tabs = [];
    if (hasPerm('students.manage_student_records') || isSuperOrAdmin) {
      tabs.push({ id: 'approvals', label: 'Pending Approvals' });
      tabs.push({ id: 'students', label: 'Registered Students' });
    }
    if (hasPerm('staff.manage_staff_records') || isSuperOrAdmin) {
      tabs.push({ id: 'staff', label: 'Staff Roster' });
    }
    return tabs;
  }, [user?.permissions, isSuperOrAdmin]);

  const effectiveTab = availableTabs.some((t) => t.id === activeTab)
    ? activeTab
    : availableTabs[0]?.id || 'approvals';

  const [pendingUsers, setPendingUsers] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [forms, setForms] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [formFilter, setFormFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regInitialRole, setRegInitialRole] = useState('STUDENT');
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [selectedPersonType, setSelectedPersonType] = useState('STUDENT');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const toList = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.results)) return res.results;
    return [];
  };

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [deptData, formData] = await Promise.all([
          getDepartments().catch(() => []),
          getForms().catch(() => []),
        ]);
        setDepartments(toList(deptData));
        setForms(toList(formData));

        if (effectiveTab === 'approvals') {
          const pending = await getPendingUsers().catch(() => []);
          setPendingUsers(toList(pending));
        } else if (effectiveTab === 'students') {
          const studRes = await getStudents().catch(() => []);
          setStudents(toList(studRes));
        } else if (effectiveTab === 'staff') {
          const staffRes = await getStaff().catch(() => []);
          setStaff(toList(staffRes));
        }
      } catch (err) {
        notify(err.message || 'Failed to load admissions data', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [effectiveTab, notify]
  );

  useEffect(() => {
    loadData();
    setCurrentPage(1);
  }, [loadData]);

  const handleApprove = async (id, role) => {
    try {
      await approveUser(id);
      notify(`User successfully approved as active ${role}`, 'success');
      loadData(true);
    } catch (err) {
      notify(err.message || 'Approval failed', 'error');
    }
  };

  const handleOpenRegistration = (role) => {
    setRegInitialRole(role);
    setRegModalOpen(true);
  };

  const filteredData = useMemo(() => {
    let list = [];
    if (effectiveTab === 'approvals') list = pendingUsers;
    else if (effectiveTab === 'students') list = students;
    else if (effectiveTab === 'staff') list = staff;

    if (!Array.isArray(list)) return [];

    return list.filter((item) => {
      const q = searchQuery.toLowerCase().trim();
      const name = `${item.first_name || item.user_first_name || ''} ${
        item.last_name || item.user_last_name || ''
      }`.toLowerCase();
      const email = (item.email || item.user_email || '').toLowerCase();
      const idStr = (
        item.admission_number ||
        item.employee_id ||
        item.username ||
        ''
      ).toLowerCase();

      const matchesSearch = !q || name.includes(q) || email.includes(q) || idStr.includes(q);
      const matchesRole = roleFilter === 'ALL' || item.role === roleFilter;
      const matchesForm =
        formFilter === 'ALL' || item.current_form === formFilter || String(item.form) === formFilter;
      const matchesDept =
        deptFilter === 'ALL' ||
        item.department_name === deptFilter ||
        String(item.department) === deptFilter;

      return matchesSearch && matchesRole && matchesForm && matchesDept;
    });
  }, [effectiveTab, pendingUsers, students, staff, searchQuery, roleFilter, formFilter, deptFilter]);

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, currentPage]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const permissions = user?.permissions || [];
  const canManageStudents =
    isSuperOrAdmin || permissions.includes('students.manage_student_records');
  const canManageStaff = isSuperOrAdmin || permissions.includes('staff.manage_staff_records');

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Admissions & Onboarding"
        title="Student & Staff Admissions Hub"
        description="Manage enrollment pipelines, approve account requests, and register personnel."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>

            {canManageStudents && (
              <Button size="sm" onClick={() => handleOpenRegistration('STUDENT')}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Admit Student</span>
              </Button>
            )}

            {canManageStaff && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleOpenRegistration('STAFF')}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Onboard Staff</span>
              </Button>
            )}
          </div>
        }
      />

      {availableTabs.length > 0 && (
        <Tabs value={effectiveTab} onValueChange={setActiveTab}>
          <TabsList>
            {availableTabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                <span>{tab.label}</span>
                {tab.id === 'approvals' && pendingUsers.length > 0 && (
                  <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px]">
                    {pendingUsers.length}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search by name, ID, or email..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Search admissions records"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {effectiveTab === 'approvals' && (
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                >
                  <option value="ALL">All Roles</option>
                  <option value="STUDENT">Students</option>
                  <option value="STAFF">Staff</option>
                </select>
              )}

              {effectiveTab === 'students' && (
                <select
                  aria-label="Filter by form"
                  value={formFilter}
                  onChange={(e) => setFormFilter(e.target.value)}
                  className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                >
                  <option value="ALL">All Forms/Classes</option>
                  {forms.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}

              {effectiveTab === 'staff' && (
                <select
                  aria-label="Filter by department"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : filteredData.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No Records Found"
              description="No matching personnel found in this view."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Identifier</TableHead>
                    <TableHead>Role / Designation</TableHead>
                    <TableHead>Form / Dept</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedData.map((item) => {
                    const fullName =
                      `${item.first_name || item.user_first_name || ''} ${
                        item.last_name || item.user_last_name || ''
                      }`.trim() || item.username;
                    const identifier = item.admission_number || item.employee_id || item.username;
                    const role =
                      item.role || (effectiveTab === 'students' ? 'STUDENT' : 'STAFF');
                    const subLabel = item.current_form || item.department_name || 'N/A';

                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-semibold text-fg-primary">{fullName}</TableCell>
                        <TableCell className="font-mono text-xs text-fg-primary">
                          {identifier}
                        </TableCell>
                        <TableCell>
                          <Badge variant="default">{role}</Badge>
                        </TableCell>
                        <TableCell>{subLabel}</TableCell>
                        <TableCell>
                          <Badge variant={item.is_active ? 'success' : 'warning'}>
                            {item.is_active ? 'Active' : 'Pending Approval'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {effectiveTab === 'approvals' ? (
                            <Button size="sm" onClick={() => handleApprove(item.id, role)}>
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedPerson(item);
                                setSelectedPersonType(
                                  effectiveTab === 'students' ? 'STUDENT' : 'STAFF'
                                );
                              }}
                            >
                              View Detail
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {totalPages > 1 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={(p) => setCurrentPage(p)}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {regModalOpen && (
        <RegistrationModal
          isOpen={regModalOpen}
          onClose={() => setRegModalOpen(false)}
          onSuccess={() => loadData(true)}
          isVP={true}
          initialRole={regInitialRole}
        />
      )}

      {selectedPerson && (
        <PersonDetailDrawer
          isOpen={Boolean(selectedPerson)}
          onClose={() => setSelectedPerson(null)}
          person={selectedPerson}
          type={selectedPersonType}
        />
      )}
    </motion.div>
  );
}
