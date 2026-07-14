import React, { useEffect, useState } from 'react';
import { getStats, getActivity, mergeAndAutoAllocate } from '../../api/admin.api';
import { runAllocation } from '../../api/allocations.api';
import Navbar from '../../components/common/Navbar';
import StatsCard from '../../components/admin/StatsCard';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';

const AdminDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const statsRes = await getStats();
      if (statsRes.success) {
        setStats(statsRes.data);
      }
      const activityRes = await getActivity();
      if (activityRes.success) {
        setActivities(activityRes.data || []);
      }
    } catch (err) {
      console.error('Error loading admin dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunAllocation = async () => {
    setError('');
    setMessage('');
    
    if (!window.confirm('This will allocate rooms to all eligible groups. Continue?')) {
      return;
    }

    setRunning(true);
    try {
      const res = await runAllocation();
      if (res.success) {
        setMessage(`Allocation run complete. Allocated: ${res.data.allocatedCount} groups, Waiting: ${res.data.waitingCount} groups.`);
        await loadData();
      } else {
        setError(res.error?.message || 'Failed to run allocation.');
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Error running room allocation.');
    } finally {
      setRunning(false);
    }
  };

  const handleMergeAndAutoAllocate = async () => {
    setError('');
    setMessage('');

    if (!window.confirm('This will disband all incomplete groups (< 4 members) and group all remaining students into sets of 4, allocating them randomly to remaining rooms. Continue?')) {
      return;
    }

    setRunning(true);
    try {
      const res = await mergeAndAutoAllocate();
      if (res.success) {
        setMessage(`Merge completed successfully! Formed: ${res.data.FormedGroupsCount} groups. Allocated: ${res.data.allocatedCount} groups, Waiting: ${res.data.waitingCount} groups.`);
        await loadData();
      } else {
        setError(res.error?.message || 'Failed to merge and auto-allocate.');
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Error running merge & auto-allocation.');
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 font-sans">
        <Navbar />
        <div className="max-w-7xl mx-auto px-4 py-8 text-center text-gray-500">
          Loading admin dashboard...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-800">Admin Dashboard</h1>
            <p className="text-xs text-gray-500 mt-1">Monitor hostel statuses and run room allocation.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handleMergeAndAutoAllocate} disabled={running}>
              {running ? 'Processing...' : 'Merge & Auto-allocate'}
            </Button>
            <Button variant="primary" onClick={handleRunAllocation} disabled={running}>
              {running ? 'Running...' : 'Run Allocation'}
            </Button>
          </div>
        </div>

        {message && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-2 rounded mb-6 text-xs font-semibold">
            {message}
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded mb-6 text-xs font-semibold">
            {error}
          </div>
        )}

        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-5 gap-4 mb-6">
            <StatsCard label="Total Students" value={stats.totalStudents} />
            <StatsCard label="Total Groups" value={stats.totalGroups} />
            <StatsCard label="Total Rooms" value={stats.totalRooms} />
            <StatsCard label="Allocated Groups" value={stats.allocatedGroups} />
            <StatsCard label="Waiting Groups" value={stats.waitingGroups} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-6">
          <Card>
            <h2 className="text-sm font-bold text-gray-800 mb-4">Recent System Activity</h2>
            {activities.length === 0 ? (
              <p className="text-xs text-gray-400 italic">No system activities logged yet.</p>
            ) : (
              <ul className="space-y-2 text-xs text-gray-700">
                {activities.map((act) => (
                  <li key={act.id} className="border-b border-gray-100 pb-2 last:border-0 last:pb-0">
                    <span className="text-[10px] text-gray-400 font-semibold mr-2">
                      {new Date(act.createdAt).toLocaleString()}
                    </span>
                    <span className="font-bold text-slate-800 uppercase mr-2 bg-slate-100 px-1 py-0.5 rounded text-[9px]">
                      {act.eventType}
                    </span>
                    <span>• {act.description}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
