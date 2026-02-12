'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { FiPhone, FiPhoneOff, FiMic, FiMicOff, FiDownload, FiUpload, FiSettings, FiClock, FiUser, FiFileText, FiActivity, FiCheckCircle, FiAlertCircle } from 'react-icons/fi'
import { uploadAndTrainDocument, getDocuments, deleteDocuments, type RAGDocument } from '@/lib/ragKnowledgeBase'

const AGENT_ID = '698d978325b27d3bfba133b0'
const RAG_ID = '698d97671c6ae5113485c9e2'

// Theme variables
const THEME_VARS = {
  '--background': '35 29% 95%',
  '--foreground': '30 22% 14%',
  '--card': '35 29% 92%',
  '--card-foreground': '30 22% 14%',
  '--popover': '35 29% 90%',
  '--popover-foreground': '30 22% 14%',
  '--primary': '27 61% 26%',
  '--primary-foreground': '35 29% 98%',
  '--secondary': '35 20% 88%',
  '--secondary-foreground': '30 22% 18%',
  '--accent': '43 75% 38%',
  '--accent-foreground': '35 29% 98%',
  '--destructive': '0 84% 60%',
  '--destructive-foreground': '0 0% 98%',
  '--muted': '35 15% 85%',
  '--muted-foreground': '30 20% 45%',
  '--border': '27 61% 26%',
  '--input': '35 15% 75%',
  '--ring': '27 61% 26%',
  '--sidebar-background': '35 25% 90%',
  '--sidebar-foreground': '30 22% 14%',
  '--sidebar-border': '35 20% 85%',
  '--sidebar-primary': '27 61% 26%',
  '--sidebar-primary-foreground': '35 29% 98%',
  '--sidebar-accent': '35 20% 85%',
  '--sidebar-accent-foreground': '30 22% 14%',
} as React.CSSProperties

interface CallLog {
  id: string
  timestamp: string
  callerNumber: string
  callerName: string
  duration: number
  reason: string
  status: 'answered' | 'captured' | 'transferred'
  transcript: string
  questionsAsked: string[]
  answersProvided: string[]
  summary: string
  nextSteps: string
}

interface CallMetrics {
  callsAnswered: number
  averageDuration: number
  informationCaptured: number
}

interface VoiceSession {
  wsUrl: string
  sessionId: string
  sampleRate: number
}

interface TranscriptMessage {
  role: 'user' | 'assistant'
  text: string
  timestamp: string
}

export default function Home() {
  // Sample data toggle
  const [useSampleData, setUseSampleData] = useState(false)

  // Voice session state
  const [isReceptionistActive, setIsReceptionistActive] = useState(false)
  const [isCallActive, setIsCallActive] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected')
  const [currentTranscript, setCurrentTranscript] = useState<TranscriptMessage[]>([])
  const [isThinking, setIsThinking] = useState(false)

  // WebSocket and audio refs
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const nextPlayTimeRef = useRef(0)
  const isMutedRef = useRef(false)
  const sessionRef = useRef<VoiceSession | null>(null)

  // Call logs and metrics
  const [callLogs, setCallLogs] = useState<CallLog[]>([])
  const [metrics, setMetrics] = useState<CallMetrics>({ callsAnswered: 0, averageDuration: 0, informationCaptured: 0 })
  const [selectedCall, setSelectedCall] = useState<CallLog | null>(null)
  const [transcriptModalOpen, setTranscriptModalOpen] = useState(false)

  // Configuration state
  const [greetingMessage, setGreetingMessage] = useState('Hello! Thank you for calling. How may I assist you today?')
  const [businessHoursStart, setBusinessHoursStart] = useState('09:00')
  const [businessHoursEnd, setBusinessHoursEnd] = useState('17:00')
  const [captureFields, setCaptureFields] = useState({
    name: true,
    phone: true,
    email: false,
    reason: true,
  })

  // Knowledge base state
  const [kbDocuments, setKbDocuments] = useState<RAGDocument[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Sync isMuted with ref
  useEffect(() => {
    isMutedRef.current = isMuted
  }, [isMuted])

  // Load sample data
  useEffect(() => {
    if (useSampleData) {
      const sampleLogs: CallLog[] = [
        {
          id: '1',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          callerNumber: '+1 (555) 123-4567',
          callerName: 'John Smith',
          duration: 180,
          reason: 'Inquiry about services',
          status: 'answered',
          transcript: 'User: Hi, I\'d like to know more about your services.\nAssistant: Hello! I\'d be happy to help you learn about our services. We offer comprehensive solutions for businesses of all sizes...',
          questionsAsked: ['What services do you offer?', 'What are your pricing plans?'],
          answersProvided: ['We offer enterprise solutions, consulting, and support services.', 'Our pricing starts at $99/month with custom enterprise plans available.'],
          summary: 'Caller inquired about services and pricing. Provided overview of offerings.',
          nextSteps: 'Follow-up email sent with detailed pricing brochure.',
        },
        {
          id: '2',
          timestamp: new Date(Date.now() - 7200000).toISOString(),
          callerNumber: '+1 (555) 987-6543',
          callerName: 'Sarah Johnson',
          duration: 240,
          reason: 'Technical support request',
          status: 'captured',
          transcript: 'User: I\'m having trouble with my account login.\nAssistant: I understand you\'re experiencing login issues. Let me help you with that...',
          questionsAsked: ['How do I reset my password?', 'Is there a support ticket system?'],
          answersProvided: ['You can reset your password by clicking "Forgot Password" on the login page.', 'Yes, you can submit support tickets through our customer portal.'],
          summary: 'Technical support inquiry regarding account access issues.',
          nextSteps: 'Password reset link sent. Support ticket created.',
        },
        {
          id: '3',
          timestamp: new Date(Date.now() - 10800000).toISOString(),
          callerNumber: '+1 (555) 456-7890',
          callerName: 'Michael Chen',
          duration: 120,
          reason: 'Appointment scheduling',
          status: 'transferred',
          transcript: 'User: I need to schedule a consultation.\nAssistant: I can help you schedule a consultation. Let me transfer you to our scheduling team...',
          questionsAsked: ['What times are available?', 'Can I do a virtual meeting?'],
          answersProvided: ['We have availability throughout the week.', 'Yes, virtual consultations are available via video call.'],
          summary: 'Caller requested consultation appointment. Transferred to scheduling.',
          nextSteps: 'Transferred to scheduling team for appointment booking.',
        },
      ]
      setCallLogs(sampleLogs)
      setMetrics({
        callsAnswered: 3,
        averageDuration: 180,
        informationCaptured: 3,
      })
    } else {
      setCallLogs([])
      setMetrics({ callsAnswered: 0, averageDuration: 0, informationCaptured: 0 })
    }
  }, [useSampleData])

  // Load knowledge base documents
  const loadKBDocuments = async () => {
    setKbLoading(true)
    try {
      const result = await getDocuments(RAG_ID)
      if (result.success && result.documents) {
        setKbDocuments(result.documents)
      }
    } catch (error) {
      console.error('Failed to load KB documents:', error)
    } finally {
      setKbLoading(false)
    }
  }

  useEffect(() => {
    loadKBDocuments()
  }, [])

  // Start voice session
  const startVoiceSession = async () => {
    try {
      setConnectionStatus('connecting')
      setActiveAgentId(AGENT_ID)

      // Step 1: Start session
      const response = await fetch('https://voice-sip.studio.lyzr.ai/session/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ agentId: AGENT_ID }),
      })

      if (!response.ok) {
        throw new Error('Failed to start voice session')
      }

      const data = await response.json()
      sessionRef.current = {
        wsUrl: data.wsUrl,
        sessionId: data.sessionId || '',
        sampleRate: data.audioConfig?.sampleRate || 24000,
      }

      // Step 2: Connect WebSocket
      const ws = new WebSocket(data.wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        setConnectionStatus('connected')
        setIsCallActive(true)
        setCurrentTranscript([])
        nextPlayTimeRef.current = 0
      }

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data)

          if (msg.type === 'audio' && msg.audio) {
            // Decode and play audio
            const audioData = Uint8Array.from(atob(msg.audio), (c) => c.charCodeAt(0))
            const audioContext = audioContextRef.current
            if (!audioContext) return

            const audioBuffer = audioContext.createBuffer(1, audioData.length / 2, sessionRef.current?.sampleRate || 24000)
            const channelData = audioBuffer.getChannelData(0)
            const dataView = new DataView(audioData.buffer)
            for (let i = 0; i < channelData.length; i++) {
              channelData[i] = dataView.getInt16(i * 2, true) / 32768
            }

            const sourceNode = audioContext.createBufferSource()
            sourceNode.buffer = audioBuffer
            sourceNode.connect(audioContext.destination)

            const now = audioContext.currentTime
            const startTime = Math.max(now, nextPlayTimeRef.current)
            sourceNode.start(startTime)
            nextPlayTimeRef.current = startTime + audioBuffer.duration
          } else if (msg.type === 'transcript') {
            if (msg.role && msg.text) {
              setCurrentTranscript((prev) => [
                ...prev,
                { role: msg.role, text: msg.text, timestamp: new Date().toISOString() },
              ])
            }
          } else if (msg.type === 'thinking') {
            setIsThinking(true)
          } else if (msg.type === 'clear') {
            setIsThinking(false)
          } else if (msg.type === 'error') {
            console.error('WebSocket error:', msg.message)
            setConnectionStatus('error')
          }
        } catch (error) {
          console.error('Failed to process message:', error)
        }
      }

      ws.onerror = () => {
        setConnectionStatus('error')
        setIsCallActive(false)
      }

      ws.onclose = () => {
        setConnectionStatus('disconnected')
        setIsCallActive(false)
        setActiveAgentId(null)
        nextPlayTimeRef.current = 0
      }

      // Step 3: Start audio capture
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const audioContext = new AudioContext({ sampleRate: sessionRef.current.sampleRate })
      audioContextRef.current = audioContext

      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || isMutedRef.current) return

        const inputData = e.inputBuffer.getChannelData(0)
        const pcmData = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          pcmData[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768))
        }

        const base64Audio = btoa(String.fromCharCode(...new Uint8Array(pcmData.buffer)))
        wsRef.current.send(
          JSON.stringify({
            type: 'audio',
            audio: base64Audio,
            sampleRate: sessionRef.current?.sampleRate || 24000,
          })
        )
      }

      // Connect processor through silent gain node (prevents mic echo)
      const silentGain = audioContext.createGain()
      silentGain.gain.value = 0
      silentGain.connect(audioContext.destination)

      source.connect(processor)
      processor.connect(silentGain)

      setIsReceptionistActive(true)
    } catch (error) {
      console.error('Failed to start voice session:', error)
      setConnectionStatus('error')
      setIsCallActive(false)
      setActiveAgentId(null)
    }
  }

  // End voice session
  const endVoiceSession = () => {
    // Stop audio processing
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }

    // Stop media stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }

    // Close audio context
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }

    // Save call log if transcript exists
    if (currentTranscript.length > 0) {
      const userMessages = currentTranscript.filter((m) => m.role === 'user')
      const assistantMessages = currentTranscript.filter((m) => m.role === 'assistant')

      const newLog: CallLog = {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        callerNumber: '+1 (555) XXX-XXXX',
        callerName: userMessages[0]?.text.includes('name') ? 'Caller' : 'Unknown',
        duration: Math.floor((Date.now() - new Date(currentTranscript[0].timestamp).getTime()) / 1000),
        reason: userMessages[0]?.text || 'General inquiry',
        status: 'answered',
        transcript: currentTranscript.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n'),
        questionsAsked: userMessages.map((m) => m.text),
        answersProvided: assistantMessages.map((m) => m.text),
        summary: `Call completed with ${currentTranscript.length} exchanges`,
        nextSteps: 'Call ended normally',
      }

      setCallLogs((prev) => [newLog, ...prev])
      setMetrics((prev) => ({
        callsAnswered: prev.callsAnswered + 1,
        averageDuration: Math.floor((prev.averageDuration * prev.callsAnswered + newLog.duration) / (prev.callsAnswered + 1)),
        informationCaptured: prev.informationCaptured + (userMessages.length > 0 ? 1 : 0),
      }))
    }

    setIsCallActive(false)
    setIsReceptionistActive(false)
    setConnectionStatus('disconnected')
    setCurrentTranscript([])
    setIsThinking(false)
    setActiveAgentId(null)
    nextPlayTimeRef.current = 0

    sessionRef.current = null
  }

  // Toggle mute
  const toggleMute = () => {
    setIsMuted((prev) => !prev)
  }

  // Handle file upload
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setUploadingFile(true)
    try {
      const result = await uploadAndTrainDocument(RAG_ID, file)
      if (result.success) {
        await loadKBDocuments()
      }
    } catch (error) {
      console.error('Upload failed:', error)
    } finally {
      setUploadingFile(false)
    }
  }

  // Export call logs
  const exportCallLogs = () => {
    const csvContent = [
      ['Timestamp', 'Caller', 'Number', 'Duration', 'Reason', 'Status', 'Summary'].join(','),
      ...callLogs.map((log) =>
        [
          new Date(log.timestamp).toLocaleString(),
          log.callerName,
          log.callerNumber,
          `${log.duration}s`,
          log.reason,
          log.status,
          log.summary.replace(/,/g, ';'),
        ].join(',')
      ),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `call-logs-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Format duration
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background font-serif">
      <div className="flex h-screen overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 bg-sidebar-background border-r border-sidebar-border flex flex-col">
          <div className="p-6 border-b border-sidebar-border">
            <h1 className="text-2xl font-bold text-sidebar-foreground flex items-center gap-2">
              <FiPhone className="text-primary" />
              Voice Receptionist
            </h1>
            <p className="text-sm text-muted-foreground mt-1">AI-Powered Call Management</p>
          </div>

          <ScrollArea className="flex-1 px-4 py-4">
            <div className="space-y-6">
              {/* Configuration Section */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
                  <FiSettings className="w-3 h-3" />
                  Configuration
                </h3>

                <div className="space-y-4">
                  {/* Greeting Message */}
                  <div>
                    <Label htmlFor="greeting" className="text-xs font-medium mb-2 block">
                      Greeting Message
                    </Label>
                    <Textarea
                      id="greeting"
                      value={greetingMessage}
                      onChange={(e) => setGreetingMessage(e.target.value)}
                      className="min-h-[80px] text-sm bg-card"
                      placeholder="Enter greeting message..."
                    />
                  </div>

                  {/* Business Hours */}
                  <div>
                    <Label className="text-xs font-medium mb-2 block flex items-center gap-2">
                      <FiClock className="w-3 h-3" />
                      Business Hours
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label htmlFor="start" className="text-xs text-muted-foreground mb-1 block">
                          Start
                        </Label>
                        <Input
                          id="start"
                          type="time"
                          value={businessHoursStart}
                          onChange={(e) => setBusinessHoursStart(e.target.value)}
                          className="text-sm bg-card"
                        />
                      </div>
                      <div>
                        <Label htmlFor="end" className="text-xs text-muted-foreground mb-1 block">
                          End
                        </Label>
                        <Input
                          id="end"
                          type="time"
                          value={businessHoursEnd}
                          onChange={(e) => setBusinessHoursEnd(e.target.value)}
                          className="text-sm bg-card"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Capture Fields */}
                  <div>
                    <Label className="text-xs font-medium mb-2 block">Capture Fields</Label>
                    <div className="space-y-2">
                      {Object.entries(captureFields).map(([field, enabled]) => (
                        <div key={field} className="flex items-center justify-between">
                          <Label htmlFor={field} className="text-sm capitalize cursor-pointer">
                            {field}
                          </Label>
                          <Switch
                            id={field}
                            checked={enabled}
                            onCheckedChange={(checked) =>
                              setCaptureFields((prev) => ({ ...prev, [field]: checked }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Knowledge Base Section */}
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
                  <FiFileText className="w-3 h-3" />
                  Knowledge Base
                </h3>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Documents</span>
                    <Badge variant="secondary">{kbDocuments.length}</Badge>
                  </div>

                  <div>
                    <input
                      type="file"
                      id="kb-upload"
                      className="hidden"
                      accept=".pdf,.docx,.txt"
                      onChange={handleFileUpload}
                      disabled={uploadingFile}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => document.getElementById('kb-upload')?.click()}
                      disabled={uploadingFile}
                    >
                      <FiUpload className="w-3 h-3 mr-2" />
                      {uploadingFile ? 'Uploading...' : 'Upload Document'}
                    </Button>
                  </div>

                  {kbDocuments.length > 0 && (
                    <ScrollArea className="h-32 bg-card rounded-md border border-border p-2">
                      <div className="space-y-1">
                        {kbDocuments.map((doc) => (
                          <div
                            key={doc.id || doc.fileName}
                            className="text-xs p-2 rounded bg-background hover:bg-muted transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <span className="truncate flex-1">{doc.fileName}</span>
                              <Badge variant="outline" className="ml-2 text-xs">
                                {doc.fileType}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </div>
            </div>
          </ScrollArea>

          {/* Agent Status */}
          <div className="p-4 border-t border-sidebar-border bg-sidebar-background">
            <div className="text-xs text-muted-foreground mb-2">Active Agent</div>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-muted'}`} />
              <span className="text-sm font-medium">Voice Receptionist</span>
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {activeAgentId ? 'Active' : 'Idle'}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <header className="bg-card border-b border-border px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-foreground">Reception Dashboard</h2>
                  <p className="text-sm text-muted-foreground">Monitor and manage incoming calls</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {/* Sample Data Toggle */}
                <div className="flex items-center gap-2 px-3 py-2 bg-background rounded-lg border border-border">
                  <Label htmlFor="sample-data" className="text-sm cursor-pointer">
                    Sample Data
                  </Label>
                  <Switch id="sample-data" checked={useSampleData} onCheckedChange={setUseSampleData} />
                </div>

                {/* Status Indicator */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      connectionStatus === 'connected'
                        ? 'bg-green-500 animate-pulse'
                        : connectionStatus === 'connecting'
                        ? 'bg-yellow-500 animate-pulse'
                        : connectionStatus === 'error'
                        ? 'bg-red-500'
                        : 'bg-muted'
                    }`}
                  />
                  <span className="text-sm font-medium capitalize">{connectionStatus}</span>
                </div>

                {/* Receptionist Toggle */}
                <div className="flex items-center gap-2">
                  <Label htmlFor="receptionist-active" className="text-sm font-medium">
                    Receptionist
                  </Label>
                  <Switch
                    id="receptionist-active"
                    checked={isReceptionistActive}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        startVoiceSession()
                      } else {
                        endVoiceSession()
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          </header>

          <div className="flex-1 overflow-hidden p-6">
            <Tabs defaultValue="dashboard" className="h-full flex flex-col">
              <TabsList className="bg-muted">
                <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                <TabsTrigger value="live-call">Live Call</TabsTrigger>
                <TabsTrigger value="call-logs">Call Logs</TabsTrigger>
              </TabsList>

              {/* Dashboard Tab */}
              <TabsContent value="dashboard" className="flex-1 overflow-auto mt-4">
                <div className="space-y-6">
                  {/* Metrics Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader className="pb-3">
                        <CardDescription className="flex items-center gap-2">
                          <FiCheckCircle className="w-4 h-4 text-green-600" />
                          Calls Answered
                        </CardDescription>
                        <CardTitle className="text-3xl font-bold">{metrics.callsAnswered}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-xs text-muted-foreground">Today</p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-3">
                        <CardDescription className="flex items-center gap-2">
                          <FiClock className="w-4 h-4 text-blue-600" />
                          Average Duration
                        </CardDescription>
                        <CardTitle className="text-3xl font-bold">{formatDuration(metrics.averageDuration)}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-xs text-muted-foreground">Per call</p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-3">
                        <CardDescription className="flex items-center gap-2">
                          <FiUser className="w-4 h-4 text-purple-600" />
                          Information Captured
                        </CardDescription>
                        <CardTitle className="text-3xl font-bold">{metrics.informationCaptured}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-xs text-muted-foreground">Callers</p>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Recent Activity */}
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle className="flex items-center gap-2">
                            <FiActivity className="w-5 h-5" />
                            Recent Activity
                          </CardTitle>
                          <CardDescription>Latest calls and interactions</CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={exportCallLogs}>
                          <FiDownload className="w-4 h-4 mr-2" />
                          Export Logs
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {callLogs.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <FiPhone className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <p className="text-lg font-medium mb-2">No calls yet</p>
                          <p className="text-sm">
                            {useSampleData
                              ? 'Sample data will appear here'
                              : 'Toggle "Sample Data" to see examples or activate receptionist to receive calls'}
                          </p>
                        </div>
                      ) : (
                        <ScrollArea className="h-96">
                          <div className="space-y-3">
                            {callLogs.map((log) => (
                              <div
                                key={log.id}
                                className="border border-border rounded-lg p-4 hover:bg-accent/5 transition-colors cursor-pointer"
                                onClick={() => {
                                  setSelectedCall(log)
                                  setTranscriptModalOpen(true)
                                }}
                              >
                                <div className="flex items-start justify-between mb-2">
                                  <div>
                                    <div className="font-semibold text-foreground">{log.callerName}</div>
                                    <div className="text-sm text-muted-foreground">{log.callerNumber}</div>
                                  </div>
                                  <Badge
                                    variant={
                                      log.status === 'answered'
                                        ? 'default'
                                        : log.status === 'captured'
                                        ? 'secondary'
                                        : 'outline'
                                    }
                                  >
                                    {log.status}
                                  </Badge>
                                </div>
                                <div className="text-sm text-foreground mb-2">{log.reason}</div>
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                  <span>{new Date(log.timestamp).toLocaleString()}</span>
                                  <span>{formatDuration(log.duration)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              {/* Live Call Tab */}
              <TabsContent value="live-call" className="flex-1 overflow-auto mt-4">
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FiPhone className="w-5 h-5" />
                      Live Call Interface
                    </CardTitle>
                    <CardDescription>Real-time voice interaction with callers</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col h-[calc(100%-120px)]">
                    {!isCallActive ? (
                      <div className="flex-1 flex items-center justify-center">
                        <div className="text-center">
                          <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                            <FiPhone className="w-12 h-12 text-primary" />
                          </div>
                          <h3 className="text-xl font-bold mb-2">No Active Call</h3>
                          <p className="text-muted-foreground mb-6">
                            Activate the receptionist to start receiving calls
                          </p>
                          <Button size="lg" onClick={startVoiceSession} disabled={isReceptionistActive}>
                            <FiPhone className="w-4 h-4 mr-2" />
                            Start Receptionist
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col">
                        {/* Call Controls */}
                        <div className="flex items-center justify-center gap-4 mb-6">
                          <Button
                            variant={isMuted ? 'default' : 'outline'}
                            size="lg"
                            onClick={toggleMute}
                            className="rounded-full w-16 h-16"
                          >
                            {isMuted ? <FiMicOff className="w-6 h-6" /> : <FiMic className="w-6 h-6" />}
                          </Button>
                          <Button
                            variant="destructive"
                            size="lg"
                            onClick={endVoiceSession}
                            className="rounded-full w-16 h-16"
                          >
                            <FiPhoneOff className="w-6 h-6" />
                          </Button>
                        </div>

                        {/* Status Indicator */}
                        {isThinking && (
                          <div className="flex items-center justify-center gap-2 mb-4 text-muted-foreground">
                            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-sm">AI is thinking...</span>
                          </div>
                        )}

                        {/* Transcript Display */}
                        <ScrollArea className="flex-1 bg-muted/30 rounded-lg p-4 border border-border">
                          <div className="space-y-4">
                            {currentTranscript.length === 0 ? (
                              <div className="text-center text-muted-foreground py-8">
                                <p>Conversation will appear here...</p>
                              </div>
                            ) : (
                              currentTranscript.map((msg, idx) => (
                                <div
                                  key={idx}
                                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                  <div
                                    className={`max-w-[80%] rounded-lg px-4 py-2 ${
                                      msg.role === 'user'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'bg-card border border-border'
                                    }`}
                                  >
                                    <div className="text-xs opacity-70 mb-1">
                                      {msg.role === 'user' ? 'Caller' : 'Receptionist'}
                                    </div>
                                    <div className="text-sm">{msg.text}</div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Call Logs Tab */}
              <TabsContent value="call-logs" className="flex-1 overflow-auto mt-4">
                <Card className="h-full">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Call History</CardTitle>
                        <CardDescription>Complete log of all interactions</CardDescription>
                      </div>
                      <Button variant="outline" onClick={exportCallLogs} disabled={callLogs.length === 0}>
                        <FiDownload className="w-4 h-4 mr-2" />
                        Export
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {callLogs.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <FiFileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <p className="text-lg font-medium mb-2">No call logs available</p>
                        <p className="text-sm">Call history will appear here after interactions</p>
                      </div>
                    ) : (
                      <div className="border border-border rounded-lg overflow-hidden">
                        <table className="w-full">
                          <thead className="bg-muted">
                            <tr>
                              <th className="text-left p-3 text-sm font-semibold">Time</th>
                              <th className="text-left p-3 text-sm font-semibold">Caller</th>
                              <th className="text-left p-3 text-sm font-semibold">Number</th>
                              <th className="text-left p-3 text-sm font-semibold">Duration</th>
                              <th className="text-left p-3 text-sm font-semibold">Reason</th>
                              <th className="text-left p-3 text-sm font-semibold">Status</th>
                              <th className="text-left p-3 text-sm font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {callLogs.map((log) => (
                              <tr key={log.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                                <td className="p-3 text-sm">{new Date(log.timestamp).toLocaleString()}</td>
                                <td className="p-3 text-sm font-medium">{log.callerName}</td>
                                <td className="p-3 text-sm text-muted-foreground">{log.callerNumber}</td>
                                <td className="p-3 text-sm">{formatDuration(log.duration)}</td>
                                <td className="p-3 text-sm">{log.reason}</td>
                                <td className="p-3">
                                  <Badge
                                    variant={
                                      log.status === 'answered'
                                        ? 'default'
                                        : log.status === 'captured'
                                        ? 'secondary'
                                        : 'outline'
                                    }
                                  >
                                    {log.status}
                                  </Badge>
                                </td>
                                <td className="p-3">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedCall(log)
                                      setTranscriptModalOpen(true)
                                    }}
                                  >
                                    View Transcript
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>

      {/* Transcript Modal */}
      <Dialog open={transcriptModalOpen} onOpenChange={setTranscriptModalOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FiFileText className="w-5 h-5" />
              Call Transcript
            </DialogTitle>
            <DialogDescription>
              {selectedCall ? `${selectedCall.callerName} - ${new Date(selectedCall.timestamp).toLocaleString()}` : ''}
            </DialogDescription>
          </DialogHeader>

          {selectedCall && (
            <ScrollArea className="max-h-[60vh]">
              <div className="space-y-6">
                {/* Call Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Caller</div>
                    <div className="font-semibold">{selectedCall.callerName}</div>
                    <div className="text-sm text-muted-foreground">{selectedCall.callerNumber}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Duration</div>
                    <div className="font-semibold">{formatDuration(selectedCall.duration)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Reason</div>
                    <div className="font-semibold">{selectedCall.reason}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Status</div>
                    <Badge
                      variant={
                        selectedCall.status === 'answered'
                          ? 'default'
                          : selectedCall.status === 'captured'
                          ? 'secondary'
                          : 'outline'
                      }
                    >
                      {selectedCall.status}
                    </Badge>
                  </div>
                </div>

                <Separator />

                {/* Transcript */}
                <div>
                  <h4 className="font-semibold mb-3">Conversation</h4>
                  <div className="bg-muted/30 rounded-lg p-4 space-y-3">
                    {selectedCall.transcript.split('\n').map((line, idx) => {
                      const isUser = line.startsWith('User:')
                      const text = line.replace(/^(User|Assistant):\s*/, '')
                      return (
                        <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[80%] rounded-lg px-4 py-2 ${
                              isUser
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-card border border-border'
                            }`}
                          >
                            <div className="text-xs opacity-70 mb-1">{isUser ? 'Caller' : 'Receptionist'}</div>
                            <div className="text-sm">{text}</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Summary */}
                <div>
                  <h4 className="font-semibold mb-2">Call Summary</h4>
                  <p className="text-sm text-muted-foreground">{selectedCall.summary}</p>
                </div>

                {/* Questions & Answers */}
                {selectedCall.questionsAsked.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2">Questions Asked</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      {selectedCall.questionsAsked.map((q, idx) => (
                        <li key={idx} className="text-muted-foreground">{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedCall.answersProvided.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2">Answers Provided</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      {selectedCall.answersProvided.map((a, idx) => (
                        <li key={idx} className="text-muted-foreground">{a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Next Steps */}
                <div>
                  <h4 className="font-semibold mb-2">Next Steps</h4>
                  <p className="text-sm text-muted-foreground">{selectedCall.nextSteps}</p>
                </div>
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
