import axios, { AxiosResponse } from 'axios';
import { message } from 'antd';

// API基础配置
const API_BASE_URL = process.env.NODE_ENV === 'development' 
  ? 'http://localhost:8000/api'
  : '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
apiClient.interceptors.request.use(
  (config) => {
    // 添加认证token（如果有）
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response) {
      // 服务器响应错误
      const { status, data } = error.response;
      
      switch (status) {
        case 401:
          message.error('认证失败，请重新登录');
          // 清除token并跳转到登录页
          localStorage.removeItem('auth_token');
          window.location.href = '/login';
          break;
          
        case 403:
          message.error('权限不足');
          break;
          
        case 404:
          message.error('请求的资源不存在');
          break;
          
        case 429:
          message.error('请求过于频繁，请稍后再试');
          break;
          
        case 500:
          message.error('服务器内部错误');
          break;
          
        default:
          message.error(data?.detail || data?.message || '请求失败');
      }
    } else if (error.request) {
      // 网络错误
      message.error('网络连接失败，请检查网络设置');
    } else {
      // 其他错误
      message.error('请求配置错误');
    }
    
    return Promise.reject(error);
  }
);

// 数据类型定义
export interface PromptRequest {
  prompt: string;
  user_id?: string;
  session_id?: string;
}

export interface PromptSubmitResponse {
  task_id: string;
  status: string;
  message: string;
}

export interface TaskStatus {
  task_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
  started_at?: string;
  completed_at?: string;
  error_message?: string;
  progress?: number;
  message?: string;
}

export interface PromptResult {
  task_id: string;
  prompt: string;
  result_type: string;
  content: string;
  metadata: Record<string, any>;
}

export interface SystemStatus {
  llm_service_status: 'online' | 'offline' | 'error';
  task_queue_size: number;
  active_tasks: number;
  system_load: number;
  last_updated: string;
}

// API服务类
class PromptAPIService {
  /**
   * 提交提示词处理请求
   */
  async submitPrompt(request: PromptRequest): Promise<PromptSubmitResponse> {
    try {
      const response: AxiosResponse<PromptSubmitResponse> = await apiClient.post(
        '/prompt/submit',
        request
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '提交提示词失败');
    }
  }

  /**
   * 查询任务状态
   */
  async getTaskStatus(taskId: string): Promise<TaskStatus> {
    try {
      const response: AxiosResponse<TaskStatus> = await apiClient.get(
        `/prompt/status/${taskId}`
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '查询任务状态失败');
    }
  }

  /**
   * 获取任务结果
   */
  async getTaskResult(taskId: string): Promise<PromptResult> {
    try {
      const response: AxiosResponse<PromptResult> = await apiClient.get(
        `/prompt/result/${taskId}`
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取任务结果失败');
    }
  }

  /**
   * 取消任务
   */
  async cancelTask(taskId: string): Promise<{ success: boolean; message: string }> {
    try {
      const response: AxiosResponse<{ success: boolean; message: string }> = await apiClient.post(
        `/prompt/cancel/${taskId}`
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '取消任务失败');
    }
  }

  /**
   * 获取用户任务历史
   */
  async getTaskHistory(params?: {
    page?: number;
    size?: number;
    status?: string;
    start_date?: string;
    end_date?: string;
  }): Promise<{
    tasks: TaskStatus[];
    total: number;
    page: number;
    size: number;
  }> {
    try {
      const response = await apiClient.get('/prompt/history', { params });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取任务历史失败');
    }
  }

  /**
   * 删除任务记录
   */
  async deleteTask(taskId: string): Promise<{ success: boolean; message: string }> {
    try {
      const response: AxiosResponse<{ success: boolean; message: string }> = await apiClient.delete(
        `/prompt/task/${taskId}`
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '删除任务失败');
    }
  }

  /**
   * 获取系统状态
   */
  async getSystemStatus(): Promise<SystemStatus> {
    try {
      const response: AxiosResponse<SystemStatus> = await apiClient.get(
        '/prompt/system/status'
      );
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取系统状态失败');
    }
  }

  /**
   * 获取支持的意图类型
   */
  async getSupportedIntents(): Promise<{
    intents: Array<{
      type: string;
      name: string;
      description: string;
      examples: string[];
    }>;
  }> {
    try {
      const response = await apiClient.get('/prompt/intents');
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取支持的意图类型失败');
    }
  }

  /**
   * 获取提示词模板
   */
  async getPromptTemplates(): Promise<{
    templates: Array<{
      id: string;
      name: string;
      description: string;
      template: string;
      category: string;
      variables: string[];
    }>;
  }> {
    try {
      const response = await apiClient.get('/prompt/templates');
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取提示词模板失败');
    }
  }

  /**
   * 验证提示词
   */
  async validatePrompt(prompt: string): Promise<{
    is_valid: boolean;
    confidence: number;
    detected_intent?: string;
    suggestions?: string[];
    warnings?: string[];
  }> {
    try {
      const response = await apiClient.post('/prompt/validate', { prompt });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '验证提示词失败');
    }
  }

  /**
   * 获取使用统计
   */
  async getUsageStats(period: 'day' | 'week' | 'month' = 'week'): Promise<{
    total_requests: number;
    successful_requests: number;
    failed_requests: number;
    average_processing_time: number;
    intent_distribution: Record<string, number>;
    daily_stats: Array<{
      date: string;
      requests: number;
      success_rate: number;
    }>;
  }> {
    try {
      const response = await apiClient.get(`/prompt/stats?period=${period}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || '获取使用统计失败');
    }
  }
}

// 导出API服务实例
export const promptAPI = new PromptAPIService();

// 导出工具函数
export const formatTaskDuration = (startTime: string, endTime?: string): string => {
  const start = new Date(startTime);
  const end = endTime ? new Date(endTime) : new Date();
  const duration = end.getTime() - start.getTime();
  
  if (duration < 1000) {
    return `${duration}ms`;
  } else if (duration < 60000) {
    return `${Math.round(duration / 1000)}s`;
  } else {
    return `${Math.round(duration / 60000)}m ${Math.round((duration % 60000) / 1000)}s`;
  }
};

export const getStatusColor = (status: string): string => {
  switch (status) {
    case 'completed':
      return '#52c41a';
    case 'failed':
      return '#ff4d4f';
    case 'processing':
      return '#1890ff';
    case 'pending':
      return '#faad14';
    default:
      return '#d9d9d9';
  }
};

export const getStatusText = (status: string): string => {
  switch (status) {
    case 'pending':
      return '等待处理';
    case 'processing':
      return '处理中';
    case 'completed':
      return '已完成';
    case 'failed':
      return '处理失败';
    default:
      return '未知状态';
  }
};