import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PromptHistoryItem {
  id: string;
  prompt: string;
  timestamp: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result_type?: string;
  result_summary?: string;
}

export interface TaskInfo {
  task_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  error_message?: string;
  progress?: number;
}

interface PromptStore {
  // 历史记录
  history: PromptHistoryItem[];
  addToHistory: (item: PromptHistoryItem) => void;
  updateHistoryItem: (id: string, updates: Partial<PromptHistoryItem>) => void;
  clearHistory: () => void;
  removeFromHistory: (id: string) => void;
  
  // 当前任务
  currentTasks: Record<string, TaskInfo>;
  addTask: (task: TaskInfo) => void;
  updateTask: (taskId: string, updates: Partial<TaskInfo>) => void;
  removeTask: (taskId: string) => void;
  clearCompletedTasks: () => void;
  
  // UI状态
  isHistoryVisible: boolean;
  setHistoryVisible: (visible: boolean) => void;
  
  // 搜索和过滤
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  statusFilter: 'all' | 'completed' | 'failed' | 'pending';
  setStatusFilter: (filter: 'all' | 'completed' | 'failed' | 'pending') => void;
}

export const usePromptStore = create<PromptStore>()(n  persist(
    (set, get) => ({
      // 历史记录
      history: [],
      
      addToHistory: (item) => {
        set((state) => ({
          history: [item, ...state.history].slice(0, 100) // 最多保存100条记录
        }));
      },
      
      updateHistoryItem: (id, updates) => {
        set((state) => ({
          history: state.history.map(item => 
            item.id === id ? { ...item, ...updates } : item
          )
        }));
      },
      
      clearHistory: () => {
        set({ history: [] });
      },
      
      removeFromHistory: (id) => {
        set((state) => ({
          history: state.history.filter(item => item.id !== id)
        }));
      },
      
      // 当前任务
      currentTasks: {},
      
      addTask: (task) => {
        set((state) => ({
          currentTasks: {
            ...state.currentTasks,
            [task.task_id]: task
          }
        }));
      },
      
      updateTask: (taskId, updates) => {
        set((state) => ({
          currentTasks: {
            ...state.currentTasks,
            [taskId]: {
              ...state.currentTasks[taskId],
              ...updates
            }
          }
        }));
      },
      
      removeTask: (taskId) => {
        set((state) => {
          const newTasks = { ...state.currentTasks };
          delete newTasks[taskId];
          return { currentTasks: newTasks };
        });
      },
      
      clearCompletedTasks: () => {
        set((state) => {
          const activeTasks: Record<string, TaskInfo> = {};
          Object.entries(state.currentTasks).forEach(([id, task]) => {
            if (task.status === 'pending' || task.status === 'processing') {
              activeTasks[id] = task;
            }
          });
          return { currentTasks: activeTasks };
        });
      },
      
      // UI状态
      isHistoryVisible: false,
      setHistoryVisible: (visible) => set({ isHistoryVisible: visible }),
      
      // 搜索和过滤
      searchQuery: '',
      setSearchQuery: (query) => set({ searchQuery: query }),
      
      statusFilter: 'all',
      setStatusFilter: (filter) => set({ statusFilter: filter }),
    }),
    {
      name: 'prompt-store',
      partialize: (state) => ({
        history: state.history,
        searchQuery: state.searchQuery,
        statusFilter: state.statusFilter
      })
    }
  )
);

// 选择器函数
export const useFilteredHistory = () => {
  const { history, searchQuery, statusFilter } = usePromptStore();
  
  return history.filter(item => {
    // 状态过滤
    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }
    
    // 搜索过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        item.prompt.toLowerCase().includes(query) ||
        item.result_type?.toLowerCase().includes(query) ||
        item.result_summary?.toLowerCase().includes(query)
      );
    }
    
    return true;
  });
};

// 获取活跃任务
export const useActiveTasks = () => {
  const { currentTasks } = usePromptStore();
  
  return Object.values(currentTasks).filter(
    task => task.status === 'pending' || task.status === 'processing'
  );
};

// 获取任务统计
export const useTaskStats = () => {
  const { currentTasks, history } = usePromptStore();
  
  const activeTasks = Object.values(currentTasks);
  const pendingCount = activeTasks.filter(t => t.status === 'pending').length;
  const processingCount = activeTasks.filter(t => t.status === 'processing').length;
  const completedCount = history.filter(h => h.status === 'completed').length;
  const failedCount = history.filter(h => h.status === 'failed').length;
  
  return {
    pending: pendingCount,
    processing: processingCount,
    completed: completedCount,
    failed: failedCount,
    total: history.length
  };
};