/**
 * ProfitPilot MCP Server - Multi-Agent Business Intelligence Architecture
 * Tipos principales para el sistema
 */

// ═════════════════════════════════════════════════════════════
// QUORUM FRAMEWORK TYPES
// ═══════════════════════════════════════════════════════════

export type ComplexityLevel = 'tactical' | 'operational' | 'strategic';

export type AgentRole = 
  | 'data-intelligence'
  | 'revenue'
  | 'financial'
  | 'competitor'
  | 'customer'
  | 'operations'
  | 'scenario'
  | 'execution'
  | 'global-constraint';

export type BusinessRole = 'ceo' | 'cmo' | 'ecommerce' | 'operations' | 'growth' | 'cfo';

export interface AgentConfig {
  maxRetries: number;
  agents: AgentRole[];
  subtasks: number;
}

export interface EffortConfig {
  tactical: AgentConfig;
  operational: AgentConfig;
  strategic: AgentConfig;
}

export interface AgentResult {
  role: AgentRole;
  output: string;
  subtask: string;
  metadata?: Record<string, unknown>;
}

export interface VerificationResult {
  approved: boolean;
  feedback: string;
  response: string;
  scores?: {
    financialImpact: number;
    operationalViability: number;
    riskMitigation: number;
    strategicConsistency: number;
    average: number;
  };
}

export interface QuorumConfig {
  llm: {
    baseUrl: string;
    defaultModel: string;
    timeout: number;
    maxRetries: number;
    apiKey?: string; // Opcional para APIs que requieren autenticación
  };
  // Compatibilidad hacia atrás (deprecated)
  lmStudio?: QuorumConfig['llm'];
  quorum: {
    effortRouter: EffortConfig;
    agentRoles: Record<AgentRole, string>;
    verification: {
      threshold: number;
      dimensions: string[];
    };
    deepReasoning: DeepReasoningConfig;
    reasoningModes: ReasoningConfig;
  };
}

export interface LLMRequest {
  model: string | undefined;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

export interface LLMResponse {
  choices: Array<{
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// Mantener compatibilidad con código existente (deprecated)
export interface LMStudioRequest extends LLMRequest {}
export interface LMStudioResponse extends LLMResponse {}

export interface QuorumPipelineOptions {
  verbose?: boolean;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  businessRole?: BusinessRole;
  enableDeepReasoning?: boolean;
  deepReasoningConfig?: Partial<DeepReasoningConfig>;
}

// ═══════════════════════════════════════════════════════════════
// DEEP REASONING / AUTO-REFLECTION TYPES
// ═══════════════════════════════════════════════════════════════

export type ReflectionState = 'sufficient' | 'stuck' | 'progressing';

export interface ThoughtIteration {
  iteration: number;
  thought: string;
  question?: string;
  answer?: string;
  reflectionState: ReflectionState;
  timestamp: Date;
  metadata?: {
    approach?: string;
    confidence?: number;
    missingInfo?: string[];
  };
}

export interface DeepReasoningConfig {
  maxIterations: number;
  minConfidence: number;
  enableSelfCritique: boolean;
  enableApproachChange: boolean;
  verbose: boolean;
}

export interface DeepReasoningResult {
  finalAnswer: string;
  thoughtProcess: ThoughtIteration[];
  iterations: number;
  finalConfidence: number;
  approachChanges: number;
  summary: {
    originalProblem: string;
    keyInsights: string[];
    informationGaps: string[];
    approachUsed: string;
  };
}

// ═══════════════════════════════════════════════════════════════
// REASONING MODES TYPES
// ═══════════════════════════════════════════════════════════════

export type ReasoningMode = 'retry' | 'programmatic' | 'hybrid' | 'embedded';

export interface ReasoningConfig {
  mode: ReasoningMode;
  retryConfig?: {
    maxRetries: number;
    enableDeepReasoning: boolean;
    deepReasoningConfig?: DeepReasoningConfig;
  };
  programmaticConfig?: {
    enableKeywordAnalysis: boolean;
    enablePatternMatching: boolean;
    enableHeuristicRules: boolean;
  };
  hybridConfig?: {
    llmThreshold: number; // Usar LLM si confianza programática < threshold
    programmaticFirst: boolean; // Intentar programático primero
  };
  embeddedConfig?: {
    modelPath?: string; // Ruta al modelo embebido
    useWebGPU: boolean; // Usar WebGPU si está disponible
    modelType: 'transformersjs' | 'onnx' | 'webllm';
  };
}

export interface ProgrammaticAnalysis {
  complexity: ComplexityLevel;
  keywords: string[];
  patterns: string[];
  heuristicScore: number;
  suggestedAgents: AgentRole[];
  canResolveWithoutLLM: boolean;
  programmaticResponse?: string;
}

export interface HybridReasoningResult {
  programmaticAnalysis: ProgrammaticAnalysis;
  usedLLM: boolean;
  response: string;
  reasoning: string;
}

// ═══════════════════════════════════════════════════════════════
// PROFITPILOT SPECIFIC TYPES
// ═══════════════════════════════════════════════════════════

export interface ProfitPilotConfig extends QuorumConfig {
  profitpilot: {
    businessRoles: Record<BusinessRole, AgentRole[]>;
    connectors: Record<string, { enabled: boolean; apiKey?: string }>;
  };
}

export interface BusinessMetrics {
  revenue: number;
  margin: number;
  ltv: number;
  cac: number;
  roas: number;
  churnRate: number;
  conversionRate: number;
}

export interface ChannelMetrics {
  channel: string;
  metrics: BusinessMetrics;
  trend: 'up' | 'down' | 'stable';
  confidence: number;
}

export interface InventoryData {
  productId: string;
  productName: string;
  stockLevel: number;
  reorderPoint: number;
  leadTime: number;
  deadStockDays: number;
}

export interface ScenarioParameters {
  type: 'cpa_change' | 'price_change' | 'stock_delay' | 'competitor_action' | 'custom';
  parameters: Record<string, number>;
}

export interface ScenarioResult {
  scenario: string;
  impact: {
    revenue: number;
    margin: number;
    cashFlow: number;
  };
  risk: 'low' | 'medium' | 'high';
  recommendations: string[];
}

export interface ConstraintAnalysis {
  bottleneck: string;
  impact: string;
  priority: number;
  actionRequired: string;
}

export interface ExecutionAction {
  type: 'adjust_bid' | 'reorder_inventory' | 'pause_campaign' | 'change_price' | 'custom';
  platform: string;
  parameters: Record<string, unknown>;
  estimatedImpact: string;
}

export interface CompetitorData {
  competitor: string;
  price: number;
  promotion: string;
  marketPosition: string;
  lastUpdated: Date;
}

export interface CustomerSegment {
  segment: string;
  size: number;
  ltv: number;
  churnRisk: number;
  recommendations: string[];
}

// ═════════════════════════════════════════════════════════════════
// CONNECTOR TYPES
// ═════════════════════════════════════════════════════════════════

export interface ConnectorConfig {
  enabled: boolean;
  apiKey?: string;
  baseUrl?: string;
  platform?: string;
  additionalConfig?: Record<string, unknown>;
}

export interface ConnectorResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface EcommerceData {
  orders: number;
  revenue: number;
  visitors: number;
  conversionRate: number;
  averageOrderValue: number;
}

export interface AdsData {
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  revenue: number;
  roas: number;
}

export interface AnalyticsData {
  sessions: number;
  users: number;
  bounceRate: number;
  avgSessionDuration: number;
  pageViews: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT TYPES
// ═══════════════════════════════════════════════════════════════════════════════════════════

export interface SystemPrompt {
  role: AgentRole;
  prompt: string;
  constraints: string[];
  outputFormat: string;
}

export interface RolePrompt {
  businessRole: BusinessRole;
  prompt: string;
  focusAreas: string[];
  preferredMetrics: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// CHAIN OF THOUGHT CLIENT TYPES
// ═══════════════════════════════════════════════════════════════════════════════════════════

export type ReasoningPromptType = 'reasoning' | 'agent' | 'verification' | 'synthesis';

export interface ReasoningPrompt {
  type: ReasoningPromptType;
  step: number;
  totalSteps: number;
  systemPrompt: string;
  userPrompt: string;
  context?: Record<string, unknown>;
  metadata?: {
    role?: string;
    temperature?: number;
    maxTokens?: number;
  };
}

export interface ReasoningResult {
  step: number;
  output: string;
  metadata?: Record<string, unknown>;
}

export interface ChainOfThoughtConfig {
  enableReflection: boolean;
  maxReflectionIterations: number;
  enableVerboseOutput: boolean;
}
