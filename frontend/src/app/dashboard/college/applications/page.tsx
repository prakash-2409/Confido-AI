'use client';

import React, { useEffect, useState } from 'react';
import { collegeApi, Application } from '@/lib/api';
import { Briefcase, Building2, Search, Filter } from 'lucide-react';
import { motion } from 'framer-motion';

export default function CollegeApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchApplications = async () => {
      try {
        const response = await collegeApi.getApplications();
        setApplications(response.data.data.applications);
      } catch (error) {
        console.error('Failed to fetch applications', error);
      } finally {
        setLoading(false);
      }
    };
    fetchApplications();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'HIRED': return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      case 'OFFER': return 'bg-teal-500/10 text-teal-400 border border-teal-500/20';
      case 'REJECTED': return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
      case 'APPLIED': return 'bg-zinc-800 text-zinc-300 border border-zinc-700';
      case 'INTERVIEW': return 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
      default: return 'bg-zinc-800 text-zinc-400 border border-zinc-700';
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Applications</h1>
          <p className="text-zinc-400 mt-2">Track student applications and placement outcomes.</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-sm font-medium text-zinc-400">
                  <th className="p-4">Student</th>
                  <th className="p-4">Company</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Drive</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Applied</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-zinc-800/50">
                {applications.map((app, idx) => (
                  <motion.tr 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    key={app._id} 
                    className="hover:bg-zinc-800/50 transition-colors"
                  >
                    <td className="p-4">
                      <div className="font-medium text-zinc-200">{typeof app.candidate === 'object' ? app.candidate?.name : 'Unknown'}</div>
                      <div className="text-xs text-zinc-500">{typeof app.candidate === 'object' ? app.candidate?.email : ''}</div>
                    </td>
                    <td className="p-4 text-zinc-300">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-zinc-500" />
                        {typeof app.organization === 'object' ? (app.organization as any)?.name : '-'}
                      </div>
                    </td>
                    <td className="p-4 text-zinc-300">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-zinc-500" />
                        {typeof app.job === 'object' ? (app.job as any)?.title : '-'}
                      </div>
                    </td>
                    <td className="p-4 text-zinc-400">
                      {typeof app.drive === 'object' && (app.drive as any)?.name ? (
                        <span className="bg-zinc-800 px-2 py-1 rounded text-xs">{(app.drive as any).name}</span>
                      ) : (
                        <span className="text-zinc-600 italic">Direct</span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="p-4 text-zinc-400">
                      {new Date(app.appliedAt).toLocaleDateString()}
                    </td>
                  </motion.tr>
                ))}
                
                {applications.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-zinc-500">
                      No applications found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
