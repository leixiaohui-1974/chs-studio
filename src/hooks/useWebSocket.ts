import { useEffect, useRef, useState, useCallback } from 'react';
import { message } from 'antd';

export interface WebSocketMessage {
  data: string;
  timestamp: Date;
}

export interface WebSocketOptions {
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  onOpen?: (event: Event) => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
  onMessage?: (message: WebSocketMessage) => void;
}

export const useWebSocket = (url: string, options: WebSocketOptions = {}) => {
  const {
    reconnectInterval = 3000,
    maxReconnectAttempts = 5,
    onOpen,
    onClose,
    onError,
    onMessage
  } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  const [reconnectCount, setReconnectCount] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const shouldReconnectRef = useRef(true);

  // 获取WebSocket URL
  const getWebSocketUrl = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = process.env.NODE_ENV === 'development' 
      ? 'localhost:8000' 
      : window.location.host;
    return `${protocol}//${host}${url}`;
  }, [url]);

  // 连接WebSocket
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    try {
      setConnectionStatus('connecting');
      const wsUrl = getWebSocketUrl();
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = (event) => {
        setIsConnected(true);
        setConnectionStatus('connected');
        setReconnectCount(0);
        onOpen?.(event);
        
        if (reconnectCount > 0) {
          message.success('WebSocket连接已恢复');
        }
      };

      wsRef.current.onclose = (event) => {
        setIsConnected(false);
        setConnectionStatus('disconnected');
        onClose?.(event);

        // 自动重连
        if (shouldReconnectRef.current && reconnectCount < maxReconnectAttempts) {
          reconnectTimeoutRef.current = setTimeout(() => {
            setReconnectCount(prev => prev + 1);
            connect();
          }, reconnectInterval);
        } else if (reconnectCount >= maxReconnectAttempts) {
          message.error('WebSocket连接失败，已达到最大重连次数');
          setConnectionStatus('error');
        }
      };

      wsRef.current.onerror = (event) => {
        setConnectionStatus('error');
        onError?.(event);
        console.error('WebSocket错误:', event);
      };

      wsRef.current.onmessage = (event) => {
        const message: WebSocketMessage = {
          data: event.data,
          timestamp: new Date()
        };
        setLastMessage(message);
        onMessage?.(message);
      };

    } catch (error) {
      console.error('WebSocket连接失败:', error);
      setConnectionStatus('error');
    }
  }, [getWebSocketUrl, onOpen, onClose, onError, onMessage, reconnectInterval, maxReconnectAttempts, reconnectCount]);

  // 断开连接
  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;
    
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsConnected(false);
    setConnectionStatus('disconnected');
  }, []);

  // 发送消息
  const sendMessage = useCallback((data: string | object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      const message = typeof data === 'string' ? data : JSON.stringify(data);
      wsRef.current.send(message);
      return true;
    } else {
      console.warn('WebSocket未连接，无法发送消息');
      message.warning('连接已断开，无法发送消息');
      return false;
    }
  }, []);

  // 手动重连
  const reconnect = useCallback(() => {
    shouldReconnectRef.current = true;
    setReconnectCount(0);
    disconnect();
    setTimeout(connect, 100);
  }, [connect, disconnect]);

  // 组件挂载时连接
  useEffect(() => {
    shouldReconnectRef.current = true;
    connect();

    return () => {
      shouldReconnectRef.current = false;
      disconnect();
    };
  }, [connect, disconnect]);

  // 页面可见性变化时处理连接
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isConnected) {
        reconnect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isConnected, reconnect]);

  return {
    isConnected,
    connectionStatus,
    lastMessage,
    reconnectCount,
    sendMessage,
    reconnect,
    disconnect
  };
};

// WebSocket消息类型定义
export interface PromptWebSocketMessage {
  type: 'task_status' | 'task_result' | 'task_error' | 'system_status';
  data: any;
  timestamp: string;
}

// 提示词专用WebSocket hook
export const usePromptWebSocket = () => {
  const [taskUpdates, setTaskUpdates] = useState<Record<string, any>>({});
  const [systemStatus, setSystemStatus] = useState<any>(null);

  const { isConnected, connectionStatus, sendMessage, reconnect } = useWebSocket('/ws/prompt', {
    onMessage: (message) => {
      try {
        const data: PromptWebSocketMessage = JSON.parse(message.data);
        
        switch (data.type) {
          case 'task_status':
          case 'task_result':
          case 'task_error':
            setTaskUpdates(prev => ({
              ...prev,
              [data.data.task_id]: {
                ...data.data,
                type: data.type,
                timestamp: data.timestamp
              }
            }));
            break;
            
          case 'system_status':
            setSystemStatus(data.data);
            break;
            
          default:
            console.warn('未知的WebSocket消息类型:', data.type);
        }
      } catch (error) {
        console.error('解析WebSocket消息失败:', error);
      }
    },
    
    onError: (event) => {
      console.error('提示词WebSocket错误:', event);
    }
  });

  // 订阅任务更新
  const subscribeToTask = useCallback((taskId: string) => {
    return sendMessage({
      type: 'subscribe',
      task_id: taskId
    });
  }, [sendMessage]);

  // 取消订阅任务更新
  const unsubscribeFromTask = useCallback((taskId: string) => {
    return sendMessage({
      type: 'unsubscribe',
      task_id: taskId
    });
  }, [sendMessage]);

  // 获取任务更新
  const getTaskUpdate = useCallback((taskId: string) => {
    return taskUpdates[taskId] || null;
  }, [taskUpdates]);

  // 清除任务更新
  const clearTaskUpdate = useCallback((taskId: string) => {
    setTaskUpdates(prev => {
      const newUpdates = { ...prev };
      delete newUpdates[taskId];
      return newUpdates;
    });
  }, []);

  return {
    isConnected,
    connectionStatus,
    systemStatus,
    taskUpdates,
    subscribeToTask,
    unsubscribeFromTask,
    getTaskUpdate,
    clearTaskUpdate,
    reconnect
  };
};