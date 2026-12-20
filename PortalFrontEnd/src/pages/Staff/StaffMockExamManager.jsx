import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  LineChart,
  Users
} from 'lucide-react';
import { PageHeader, Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui';
import { fadeSlideUp, pageTransition } from '../../motion/presets';
import MockSessions from '../Admin/MockSessions';
import MockAnalytics from '../Admin/MockAnalytics';
import MockStudentProgress from '../Admin/MockStudentProgress';

export default function StaffMockExamManager() {
  const [activeTab, setActiveTab] = useState('sessions');

  return (
    <motion.div
      {...pageTransition}
      className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
    >
      <PageHeader
        title="Mock Examination Dashboard"
        description="Analyze performance patterns and track student readiness within your department and assigned classes."
        icon={BarChart3}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="sessions" className="gap-2">
            <BookOpen size={16} />
            <span>Mock Sessions</span>
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2">
            <LineChart size={16} />
            <span>Performance Insights</span>
          </TabsTrigger>
          <TabsTrigger value="student-progress" className="gap-2">
            <Users size={16} />
            <span>Student Progress</span>
          </TabsTrigger>
        </TabsList>

        <motion.div key={activeTab} {...fadeSlideUp} className="mt-4">
          <TabsContent value="sessions" className="mt-0">
            <MockSessions readOnly={true} />
          </TabsContent>
          <TabsContent value="analytics" className="mt-0">
            <MockAnalytics />
          </TabsContent>
          <TabsContent value="student-progress" className="mt-0">
            <MockStudentProgress />
          </TabsContent>
        </motion.div>
      </Tabs>
    </motion.div>
  );
}
