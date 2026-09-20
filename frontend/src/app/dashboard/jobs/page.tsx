'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { jobApi, Job } from '@/lib/api';
import { Briefcase, Plus, Users, Search, Activity, ChevronRight, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

export default function JobsDashboard() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const response = await jobApi.getAll();
        setJobs(response.data.data.jobs);
      } catch (error) {
        console.error('Failed to fetch jobs', error);
      } finally {
        setLoading(false);
      }
    };
    fetchJobs();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PUBLISHED': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'DRAFT': return 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20';
      case 'PAUSED': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'CLOSED': return 'bg-red-500/10 text-red-500 border-red-500/20';
      default: return 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20';
    }
  };

  return (
    <div className="min-h-screen bg-black text-white p-8 space-y-8 font-sans selection:bg-indigo-500/30">
      <div className="max-w-7xl mx-auto">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-12">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">
              Active Roles
            </h1>
            <p className="text-zinc-400 mt-2 text-lg">Manage your organization&apos;s job postings and applications.</p>
          </div>
          
          <Link href="/dashboard/jobs/new">
            <motion.button 
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-full font-medium text-white shadow-lg shadow-indigo-500/25 border border-indigo-500/50 hover:shadow-indigo-500/40 transition-all"
            >
              <Plus className="w-5 h-5" />
              <span>Create New Role</span>
            </motion.button>
          </Link>
        </div>

        {/* Stats/Filters Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400">
                <Briefcase className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-zinc-400">Total Active Roles</p>
                <p className="text-3xl font-bold text-white mt-1">{jobs.filter(j => j.status === 'PUBLISHED').length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Jobs List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-6 h-64 animate-pulse"></div>
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-24 bg-zinc-900/20 border border-zinc-800/50 rounded-3xl border-dashed">
            <Briefcase className="w-16 h-16 text-zinc-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">No roles posted yet</h3>
            <p className="text-zinc-400 mb-6 max-w-md mx-auto">Create your first job posting to start matching with verified candidates in the Confido network.</p>
            <Link href="/dashboard/jobs/new">
              <button className="px-6 py-3 bg-white text-black rounded-full font-medium hover:bg-zinc-200 transition-colors">
                Create First Role
              </button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs.map((job, index) => (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                key={job._id}
                onClick={() => router.push(`/dashboard/jobs/${job._id}`)}
                className="group relative bg-zinc-900/60 border border-zinc-800 rounded-3xl p-6 hover:bg-zinc-800/80 hover:border-zinc-700 transition-all cursor-pointer overflow-hidden backdrop-blur-md"
              >
                {/* Decorative glow */}
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl group-hover:bg-indigo-500/20 transition-all duration-500"></div>

                <div className="flex justify-between items-start mb-6 relative z-10">
                  <div className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(job.status)}`}>
                    {job.status}
                  </div>
                  <button className="p-2 text-zinc-500 hover:text-white transition-colors rounded-full hover:bg-zinc-700/50">
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                <h3 className="text-xl font-bold text-white mb-2 relative z-10 group-hover:text-indigo-300 transition-colors">
                  {job.title}
                </h3>
                
                <div className="flex flex-wrap gap-2 mb-6 relative z-10">
                  {job.requirements.slice(0, 3).map((req, i) => (
                    <span key={i} className="text-xs px-2.5 py-1 bg-zinc-800 text-zinc-300 rounded-md border border-zinc-700">
                      {req.skill}
                    </span>
                  ))}
                  {job.requirements.length > 3 && (
                    <span className="text-xs px-2.5 py-1 bg-zinc-800/50 text-zinc-500 rounded-md border border-zinc-700/50">
                      +{job.requirements.length - 3} more
                    </span>
                  )}
                </div>

                <div className="pt-6 border-t border-zinc-800/80 flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-2 text-sm text-zinc-400">
                    <Users className="w-4 h-4 text-zinc-500" />
                    <span>View Applications</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{new Date(job.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
