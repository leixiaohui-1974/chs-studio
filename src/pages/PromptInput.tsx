import React, { useState, useRef, useEffect } from 'react';
import { Card, Input, Button, Typography, Space, Alert, Spin, Progress, Divider } from 'antd';
import { SendOutlined, ClearOutlined, HistoryOutlined, DownloadOutlined } from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { tomorrow } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { usePromptStore } from '@stores/promptStore';
import { useWebSocket } from '@hooks/useWebSocket';
import { promptAPI } from '@services/promptAPI';
import '@styles/PromptInput.css';

const { TextArea } = Input;
const { Title, Text } = Typography;

interface TaskStatus {
  task_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress?: number;
  message?: string;
  error_message?: string;
}

interface PromptResult {
  task_id: string;
  prompt: string;
  result_type: string;
  content: string;
  metadata: Record<string, any>;
}

const PromptInput: React.FC = () => {
  const [prompt, setPrompt] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [currentTask, setCurrentTask] = useState<TaskStatus | null>(null);
  const [result, setResult] = useState<PromptResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const textAreaRef = useRef<any>(null);
  
  const { history, addToHistory } = usePromptStore();
  const { isConnected, lastMessage } = useWebSocket('/ws/prompt');

  // 处理WebSocket消息
  useEffect(() => {
    if (lastMessage) {
      try {
        const message = JSON.parse(lastMessage.data);
        if (message.type === 'task_status') {
          setCurrentTask(message.data);
        } else if (message.type === 'task_result') {
          setResult(message.data);
          setCurrentTask(null);
          setIsSubmitting(false);
        } else if (message.type === 'task_error') {
          setError(message.data.error);
          setCurrentTask(null);
          setIsSubmitting(false);
        }
      } catch (err) {
        console.error('解析WebSocket消息失败:', err);
      }
    }
  }, [lastMessage]);

  // 提交提示词
  const handleSubmit = async () => {
    if (!prompt.trim()) {
      setError('请输入提示词内容');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setResult(null);
    setCurrentTask(null);

    try {
      const response = await promptAPI.submitPrompt({
        prompt: prompt.trim(),
        user_id: 'current_user', // 从认证系统获取
        session_id: Date.now().toString()
      });

      setCurrentTask({
        task_id: response.task_id,
        status: 'pending',
        message: '任务已提交，等待处理...'
      });

      // 添加到历史记录
      addToHistory({
        id: response.task_id,
        prompt: prompt.trim(),
        timestamp: new Date(),
        status: 'pending'
      });

    } catch (err: any) {
      setError(err.message || '提交失败，请重试');
      setIsSubmitting(false);
    }
  };

  // 清空输入
  const handleClear = () => {
    setPrompt('');
    setError(null);
    setResult(null);
    setCurrentTask(null);
    textAreaRef.current?.focus();
  };

  // 从历史记录加载
  const handleLoadFromHistory = (historyItem: any) => {
    setPrompt(historyItem.prompt);
    textAreaRef.current?.focus();
  };

  // 下载结果
  const handleDownload = () => {
    if (!result) return;
    
    const blob = new Blob([result.content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analysis_report_${result.task_id}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 自定义Markdown渲染组件
  const MarkdownComponents = {
    code({ node, inline, className, children, ...props }: any) {
      const match = /language-(\w+)/.exec(className || '');
      return !inline && match ? (
        <SyntaxHighlighter
          style={tomorrow}
          language={match[1]}
          PreTag="div"
          {...props}
        >
          {String(children).replace(/\n$/, '')}
        </SyntaxHighlighter>
      ) : (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
  };

  return (
    <div className="prompt-input-container">
      <div className="prompt-input-header">
        <Title level={2}>Claude风格提示词输入系统</Title>
        <Text type="secondary">
          输入自然语言描述，系统将自动识别意图并生成相应的水网建模分析报告
        </Text>
      </div>

      <div className="prompt-input-content">
        {/* 输入区域 */}
        <Card className="input-card">
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            <div className="input-header">
              <Text strong>请输入您的需求描述：</Text>
              {!isConnected && (
                <Alert
                  message="WebSocket连接断开，实时状态更新不可用"
                  type="warning"
                  showIcon
                  closable
                />
              )}
            </div>
            
            <TextArea
              ref={textAreaRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="例如：请分析一个包含水库和闸门的水利系统，水库容量为2100万立方米，初始水位14米，目标水位12米，闸门采用PID控制策略..."
              autoSize={{ minRows: 6, maxRows: 12 }}
              disabled={isSubmitting}
              className="prompt-textarea"
            />
            
            <div className="input-actions">
              <Space>
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  onClick={handleSubmit}
                  loading={isSubmitting}
                  disabled={!prompt.trim()}
                  size="large"
                >
                  {isSubmitting ? '处理中...' : '提交分析'}
                </Button>
                
                <Button
                  icon={<ClearOutlined />}
                  onClick={handleClear}
                  disabled={isSubmitting}
                >
                  清空
                </Button>
                
                <Button
                  icon={<HistoryOutlined />}
                  onClick={() => {/* 显示历史记录弹窗 */}}
                  disabled={history.length === 0}
                >
                  历史记录 ({history.length})
                </Button>
              </Space>
            </div>
          </Space>
        </Card>

        {/* 状态指示器 */}
        {currentTask && (
          <Card className="status-card">
            <Space direction="vertical" style={{ width: '100%' }}>
              <div className="status-header">
                <Spin spinning={currentTask.status === 'processing'}>
                  <Text strong>任务状态: {currentTask.task_id}</Text>
                </Spin>
              </div>
              
              {currentTask.progress !== undefined && (
                <Progress
                  percent={currentTask.progress}
                  status={currentTask.status === 'failed' ? 'exception' : 'active'}
                  showInfo
                />
              )}
              
              {currentTask.message && (
                <Text type="secondary">{currentTask.message}</Text>
              )}
              
              {currentTask.error_message && (
                <Alert
                  message="处理错误"
                  description={currentTask.error_message}
                  type="error"
                  showIcon
                />
              )}
            </Space>
          </Card>
        )}

        {/* 错误显示 */}
        {error && (
          <Alert
            message="处理失败"
            description={error}
            type="error"
            showIcon
            closable
            onClose={() => setError(null)}
          />
        )}

        {/* 结果显示区域 */}
        {result && (
          <Card 
            className="result-card"
            title={
              <div className="result-header">
                <Text strong>分析报告</Text>
                <Space>
                  <Text type="secondary">类型: {result.result_type}</Text>
                  <Button
                    icon={<DownloadOutlined />}
                    onClick={handleDownload}
                    size="small"
                  >
                    下载报告
                  </Button>
                </Space>
              </div>
            }
          >
            <div className="result-content">
              <ReactMarkdown components={MarkdownComponents}>
                {result.content}
              </ReactMarkdown>
            </div>
            
            {result.metadata && Object.keys(result.metadata).length > 0 && (
              <>
                <Divider />
                <div className="result-metadata">
                  <Text strong>元数据信息：</Text>
                  <pre>{JSON.stringify(result.metadata, null, 2)}</pre>
                </div>
              </>
            )}
          </Card>
        )}
      </div>
    </div>
  );
};

export default PromptInput;