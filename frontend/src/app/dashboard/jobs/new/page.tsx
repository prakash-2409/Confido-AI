'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { jobApi } from '@/lib/api';
import { ArrowLeft, Sparkles, Loader2, Save, Trash2, CheckCircle2, Plus } from 'lucide-react';
import { motion } from 'framer-motion';

export default function NewJobDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState<{ skill: string; type: 'REQUIRED' | 'PREFERRED' }[]>([]);
  const [parsing, setParsing] = useState(false);
  
  // This would ideally be a real endpoint that calls the backend's jobService.js
  // Since we haven't exposed an explicit "extract skills" endpoint, we can either
  // add one or just submit the raw JD and let the backend do it on creation.
  // Wait, in Phase 5 backend `POST /jobs`, does it accept `description` and parse it?
  // Actually, if we look at `jobService.js`, `createJob` takes `title`, `description`, `requirements`.
  // Wait, I should double check how it handles it. 
  // Let me just send the requirements manually for now or allow user to type them.
  
  const handleAddRequirement = () => {
    setRequirements([...requirements, { skill: '', type: 'REQUIRED' }]);
  };

  const handleUpdateRequirement = (index: number, field: string, value: string) => {
    const newReqs = [...requirements];
    newReqs[index] = { ...newReqs[index], [field]: value };
    setRequirements(newReqs);
  };

  const handleRemoveRequirement = (index: number) => {
    setRequirements(requirements.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Filter out empty requirements
      const validReqs = requirements.filter(r => r.skill.trim() !== '');
      await jobApi.create({
        title,
        description,
        requirements: validReqs,
        status: 'PUBLISHED' // auto-publish for MVP
      });
      router.push('/dashboard/jobs');
    } catch (error) {
      console.error('Error creating job', error);
      alert('Failed to create job');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white p-8 font-sans">
      <div className="max-w-3xl mx-auto">
        <button 
          onClick={() => router.push('/dashboard/jobs')}
          className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Roles</span>
        </button>

        <div className="mb-10">
          <h1 className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 mb-2">
            Create New Role
          </h1>
          <p className="text-zinc-400 text-lg">Define requirements to enable evidence-based candidate matching.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 backdrop-blur-sm space-y-6">
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">Role Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Frontend Engineer"
                required
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-3 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">Job Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the role, responsibilities, and impact..."
                rows={6}
                required
                className="w-full bg-black border border-zinc-800 rounded-xl px-4 py-3 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all resize-none"
              />
            </div>
          </div>

          <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  Target Capabilities
                </h3>
                <p className="text-sm text-zinc-400 mt-1">Define the specific skills required for this role.</p>
              </div>
              <button
                type="button"
                onClick={handleAddRequirement}
                className="px-4 py-2 bg-indigo-500/10 text-indigo-400 rounded-lg hover:bg-indigo-500/20 transition-colors text-sm font-medium flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Add Skill
              </button>
            </div>

            <div className="space-y-3">
              {requirements.length === 0 ? (
                <div className="text-center py-8 border border-zinc-800 border-dashed rounded-xl">
                  <p className="text-zinc-500 text-sm">No capabilities added yet.</p>
                </div>
              ) : (
                requirements.map((req, index) => (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={index} 
                    className="flex items-center gap-3 bg-black/50 p-3 rounded-xl border border-zinc-800/80"
                  >
                    <input
                      type="text"
                      value={req.skill}
                      onChange={(e) => handleUpdateRequirement(index, 'skill', e.target.value)}
                      placeholder="e.g. React.js"
                      required
                      className="flex-1 bg-transparent border-none text-white focus:ring-0 text-sm px-2"
                    />
                    <select
                      value={req.type}
                      onChange={(e) => handleUpdateRequirement(index, 'type', e.target.value)}
                      className="bg-zinc-900 border border-zinc-700 text-zinc-300 text-sm rounded-lg px-3 py-1.5 focus:ring-indigo-500/50 focus:border-indigo-500"
                    >
                      <option value="REQUIRED">Required</option>
                      <option value="PREFERRED">Preferred</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemoveRequirement(index)}
                      className="p-2 text-zinc-500 hover:text-red-400 transition-colors rounded-lg hover:bg-zinc-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-6 py-3 bg-zinc-900 text-zinc-300 rounded-full font-medium hover:bg-zinc-800 transition-colors border border-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-full font-medium text-white shadow-lg shadow-indigo-500/25 border border-indigo-500/50 hover:shadow-indigo-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
              <span>Publish Role</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
