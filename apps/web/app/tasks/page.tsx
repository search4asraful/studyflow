'use client';

import { StudyRoom, Task } from '@studyflow/shared';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '../../components/layout/AppShell';
import { CreateTaskModal } from '../../components/tasks/CreateTaskModal';
import { EditTaskModal } from '../../components/tasks/EditTaskModal';
import { WorkspaceKanban } from '../../components/tasks/WorkspaceKanban';
import {
  apiRequest,
  cachedApiRequest,
  mutateApiCache,
  invalidateApiCache,
  subscribeToRevalidation,
} from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';

export default function MyTasksPage() {
  const user = useAuthStore((s) => s.user);
  const [tasks, setTasks] = useState<Task[]>([]);
  const tasksRef = useRef<Task[]>([]);
  tasksRef.current = tasks;

  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'board' | 'list'>('list');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [tasksData, roomsData] = await Promise.all([
          cachedApiRequest<Task[]>('/tasks/my'),
          cachedApiRequest<StudyRoom[]>('/rooms').catch(() => []),
        ]);
        if (active) {
          setTasks(tasksData);
          tasksRef.current = tasksData;
          setRooms(roomsData);
          setLoading(false);
        }
      } catch (err: any) {
        if (active) {
          toast.error(err.message || 'Failed to load tasks');
          setLoading(false);
        }
      }
    }
    loadData();

    // SWR revalidation listeners
    const unsub1 = subscribeToRevalidation<Task[]>('/tasks/my', (data) => {
      if (active && Array.isArray(data)) {
        setTasks(data);
        tasksRef.current = data;
      }
    });
    const unsub2 = subscribeToRevalidation<StudyRoom[]>('/rooms', (data) => {
      if (active && data) setRooms(data);
    });

    return () => {
      active = false;
      unsub1();
      unsub2();
    };
  }, []);

  const handleUpdateTask = async (taskId: string, updates: Partial<Task>) => {
    const originalTask = tasksRef.current.find((t) => t.id === taskId);
    if (!originalTask) return;

    // Optimistically attach assignee details if assigning to self or unassigning
    let optimisticUpdates = { ...updates };
    if (updates.assigneeId && user && updates.assigneeId === user.id) {
      optimisticUpdates = {
        ...optimisticUpdates,
        assignee: {
          id: user.id,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl || null,
          bio: user.bio || null,
          createdAt: user.createdAt || new Date().toISOString(),
        },
      };
    } else if (updates.assigneeId === null) {
      optimisticUpdates = {
        ...optimisticUpdates,
        assignee: null,
      };
    }

    // 1. Instant optimistic update
    setTasks((prev) => {
      const next = prev.map((t) => (t.id === taskId ? { ...t, ...optimisticUpdates } : t));
      tasksRef.current = next;
      return next;
    });
    mutateApiCache<Task[]>('/tasks/my', (cached) => {
      const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
      return base.map((t) => (t.id === taskId ? { ...t, ...optimisticUpdates } : t));
    });

    // 2. Background sync with rollback
    try {
      const updated = await apiRequest<Task>(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === taskId ? updated : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
        return base.map((t) => (t.id === taskId ? updated : t));
      });
      invalidateApiCache('/analytics/summary');
    } catch (err: any) {
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === taskId ? originalTask : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
        return base.map((t) => (t.id === taskId ? originalTask : t));
      });
      toast.error(err.message || 'Failed to update task');
    }
  };

  const handleClaimTask = async (taskId: string) => {
    const originalTask = tasksRef.current.find((t) => t.id === taskId);
    if (!originalTask) return;

    if (user) {
      const optimisticTask: Task = {
        ...originalTask,
        assigneeId: user.id,
        assignee: {
          id: user.id,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl || null,
          bio: user.bio || null,
          createdAt: user.createdAt || new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === taskId ? optimisticTask : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
        return base.map((t) => (t.id === taskId ? optimisticTask : t));
      });
    }

    try {
      const updated = await apiRequest<Task>(`/tasks/${taskId}/claim`, {
        method: 'POST',
      });
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === taskId ? updated : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
        return base.map((t) => (t.id === taskId ? updated : t));
      });
      invalidateApiCache('/analytics/summary');
      toast.success('Task assigned to you! 🎉');
    } catch (err: any) {
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === taskId ? originalTask : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasksRef.current;
        return base.map((t) => (t.id === taskId ? originalTask : t));
      });
      toast.error(err.message || 'Failed to assign task');
    }
  };

  const handleCreateTask = async (taskData: any) => {
    const targetRoomId = taskData.roomId || rooms[0]?.id;
    if (!targetRoomId) {
      toast.error('Please join or create a study room first.');
      return;
    }

    const tempId = `temp_${Date.now()}`;
    const optimisticTask: Task = {
      id: tempId,
      roomId: targetRoomId,
      title: taskData.title,
      description: taskData.description || null,
      status: taskData.status || 'TODO',
      priority: taskData.priority || 'MEDIUM',
      assigneeId: null,
      assignee: null,
      createdById: user?.id || 'me',
      dueDate: taskData.dueDate || null,
      position: tasksRef.current.length,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 1. Instant optimistic add & close modal
    setTasks((prev) => {
      const next = [optimisticTask, ...prev];
      tasksRef.current = next;
      return next;
    });
    mutateApiCache<Task[]>('/tasks/my', (cached) => {
      const base = Array.isArray(cached) ? cached : tasksRef.current;
      return [optimisticTask, ...base];
    });
    setIsCreateModalOpen(false);
    toast.success('Task created! 🎉');

    // 2. Background network call
    try {
      const created = await apiRequest<Task>('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...taskData,
          roomId: targetRoomId,
        }),
      });
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === tempId ? created : t));
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) ? cached : tasksRef.current;
        return base.map((t) => (t.id === tempId ? created : t));
      });
      invalidateApiCache('/analytics/summary');
    } catch (err: any) {
      setTasks((prev) => {
        const next = prev.filter((t) => t.id !== tempId);
        tasksRef.current = next;
        return next;
      });
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) ? cached : tasksRef.current;
        return base.filter((t) => t.id !== tempId);
      });
      toast.error(err.message || 'Failed to create task');
    }
  };

  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="heading-page">My Tasks</h1>
            <p className="subheading-page">
              Collaborative action items assigned to you or created across all active study rooms.
            </p>
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 text-accent animate-spin" />
          </div>
        ) : (
          <div className="flex-1 min-h-[580px] flex flex-col">
            <WorkspaceKanban
              tasks={tasks}
              isLoading={loading}
              onUpdateTask={handleUpdateTask}
              onClaimTask={handleClaimTask}
              currentUserId={user?.id}
              onOpenCreateModal={rooms.length > 0 ? () => setIsCreateModalOpen(true) : undefined}
              showRoomLink={true}
              showDelete={false}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
          </div>
        )}

        {/* Modal for creating tasks */}
        <CreateTaskModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreateTask}
          rooms={rooms}
        />

        {/* Modal for editing tasks in list view */}
        <EditTaskModal
          isOpen={!!editingTask}
          onClose={() => setEditingTask(null)}
          onSubmit={handleUpdateTask}
          task={editingTask}
        />
      </div>
    </AppShell>
  );
}
