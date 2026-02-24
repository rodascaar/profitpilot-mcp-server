/**
 * ProfitPilot MCP Server - Chain of Thought Framework
 * Framework de razonamiento guiado que genera prompts para el cliente MCP
 * Compatible con cualquier cliente MCP (Claude Desktop, Cursor, etc.)
 */
import type {
  AgentConfig,
  AgentResult,
  AgentRole,
  BusinessRole,
  ComplexityLevel,
  ProfitPilotConfig,
  QuorumPipelineOptions,
  VerificationResult,
} from './types.js';
import { ChainOfThoughtClient, type ReasoningPrompt, type ReasoningResult } from './chain-of-thought-client.js';

/**
 * Resultado de un paso del pipeline de razonamiento
 */
export interface ChainOfThoughtStepResult {
  step: string;
  prompt: ReasoningPrompt;
  requiresExecution: boolean;
  nextAction?: 'continue' | 'await_response' | 'complete';
}

/**
 * Estado del pipeline de razonamiento
 */
export interface ChainOfThoughtState {
  currentStep: string;
  completedSteps: string[];
  pendingPrompts: ReasoningPrompt[];
  collectedResponses: Array<{ step: string; response: string }>;
  isComplete: boolean;
}

/**
 * ChainOfThoughtFramework - Framework de razonamiento guiado
 * 
 * Este framework NO ejecuta LLMs directamente.
 * En su lugar, genera prompts estructurados que el cliente MCP debe ejecutar.
 */
export class ChainOfThoughtFramework {
  protected client: ChainOfThoughtClient;
  protected config: ProfitPilotConfig;
  protected state: ChainOfThoughtState;

  constructor(config: ProfitPilotConfig) {
    this.client = new ChainOfThoughtClient();
    this.config = config;
    this.state = {
      currentStep: 'idle',
      completedSteps: [],
      pendingPrompts: [],
      collectedResponses: [],
      isComplete: false,
    };
  }

  /**
   * Inicia el pipeline de análisis
   */
  async startAnalysis(
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    this.client.clearReasoningHistory();
    this.state = {
      currentStep: 'complexity',
      completedSteps: [],
      pendingPrompts: [],
      collectedResponses: [],
      isComplete: false,
    };

    // Paso 1: Estimar complejidad
    const complexityPrompt = this.client.generateComplexityPrompt(problem);
    
    return {
      step: 'complexity',
      prompt: complexityPrompt,
      requiresExecution: true,
      nextAction: 'await_response',
    };
  }

  /**
   * Procesa la respuesta del cliente y genera el siguiente paso
   */
  async processResponse(
    step: string,
    response: string,
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    // Guardar la respuesta
    this.state.collectedResponses.push({ step, response });
    this.state.completedSteps.push(step);

    // Procesar según el paso actual
    switch (step) {
      case 'complexity':
        return this.handleComplexityResponse(response, problem, options);
      
      case 'decomposition':
        return this.handleDecompositionResponse(response, problem, options);
      
      case 'agent':
        return this.handleAgentResponse(response, problem, options);
      
      case 'verification':
        return this.handleVerificationResponse(response, problem, options);
      
      default:
        throw new Error(`Paso desconocido: ${step}`);
    }
  }

  /**
   * Maneja la respuesta de clasificación de complejidad
   */
  private async handleComplexityResponse(
    response: string,
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    // Analizar la respuesta para obtener el nivel de complejidad
    const upperResponse = response.toUpperCase();
    let complexity: ComplexityLevel = 'operational';
    
    if (upperResponse.includes('ESTRATÉGICA')) {
      complexity = 'strategic';
    } else if (upperResponse.includes('TÁCTICA')) {
      complexity = 'tactical';
    }

    this.state.currentStep = 'decomposition';
    const effortConfig = this.getEffortConfig(complexity);
    
    // Guardar la complejidad en el contexto
    this.client.saveReasoningResult(response, { complexity });

    // Paso 2: Descomponer el problema
    const decompositionPrompt = this.client.generateDecompositionPrompt(
      problem,
      effortConfig.subtasks
    );

    return {
      step: 'decomposition',
      prompt: decompositionPrompt,
      requiresExecution: true,
      nextAction: 'await_response',
    };
  }

  /**
   * Maneja la respuesta de descomposición
   */
  private async handleDecompositionResponse(
    response: string,
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    // Extraer subtareas de la respuesta
    const subtasks = this.parseSubtasks(response);
    
    // Guardar las subtareas
    this.client.saveReasoningResult(response, { subtasks });

    // Obtener el rol de negocio
    const businessRole = options?.businessRole || 'cmo';
    const agentRoles = this.config.profitpilot.businessRoles[businessRole];
    const effortConfig = this.getEffortConfigForRole(businessRole);

    // Generar prompts para cada agente
    this.state.pendingPrompts = [];
    for (let i = 0; i < Math.min(subtasks.length, agentRoles.length); i++) {
      const role = agentRoles[i];
      const roleInstruction = this.config.quorum.agentRoles[role];
      const agentPrompt = this.client.generateAgentPrompt(
        role,
        roleInstruction,
        subtasks[i]
      );
      this.state.pendingPrompts.push(agentPrompt);
    }

    // Devolver el primer prompt de agente
    if (this.state.pendingPrompts.length > 0) {
      const firstPrompt = this.state.pendingPrompts.shift()!;
      this.state.currentStep = 'agent';
      
      return {
        step: 'agent',
        prompt: firstPrompt,
        requiresExecution: true,
        nextAction: 'await_response',
      };
    }

    // Si no hay agentes, ir directamente a síntesis
    return this.generateSynthesis(problem, options);
  }

  /**
   * Maneja la respuesta de un agente
   */
  private async handleAgentResponse(
    response: string,
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    // Guardar la respuesta del agente
    this.client.saveReasoningResult(response);

    // Verificar si hay más agentes pendientes
    if (this.state.pendingPrompts.length > 0) {
      const nextPrompt = this.state.pendingPrompts.shift()!;
      
      return {
        step: 'agent',
        prompt: nextPrompt,
        requiresExecution: true,
        nextAction: 'await_response',
      };
    }

    // Todos los agentes completados, ir a verificación
    this.state.currentStep = 'verification';
    
    // Obtener las respuestas de los agentes
    const agentResponses = this.state.collectedResponses
      .filter(r => r.step === 'agent')
      .map(r => ({
        role: r.response.split('AGENTE')[0]?.trim() || 'unknown',
        output: r.response,
      }));

    const verificationPrompt = this.client.generateVerificationPrompt(
      problem,
      agentResponses,
      this.config.quorum.verification.dimensions
    );

    return {
      step: 'verification',
      prompt: verificationPrompt,
      requiresExecution: true,
      nextAction: 'await_response',
    };
  }

  /**
   * Maneja la respuesta de verificación
   */
  private async handleVerificationResponse(
    response: string,
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    // Analizar si la verificación pasó
    const upperResponse = response.toUpperCase();
    const approved = upperResponse.includes('APROBADO: SÍ') || 
                     upperResponse.includes('APROBADO:SI') ||
                     !upperResponse.includes('APROBADO: NO');

    this.client.saveReasoningResult(response, { approved });

    if (approved) {
      // Verificación aprobada, generar síntesis
      return this.generateSynthesis(problem, options);
    }

    // Verificación falló, generar reflexión
    if (options?.verbose) {
      const previousThoughts = this.state.collectedResponses
        .filter(r => r.step === 'agent')
        .map(r => r.response);

      const reflectionPrompt = this.client.generateReflectionPrompt(
        previousThoughts,
        response
      );

      this.state.currentStep = 'reflection';

      return {
        step: 'reflection',
        prompt: reflectionPrompt,
        requiresExecution: true,
        nextAction: 'await_response',
      };
    }

    // Sin verbose, generar síntesis de todos modos
    return this.generateSynthesis(problem, options);
  }

  /**
   * Genera la síntesis final
   */
  private async generateSynthesis(
    problem: string,
    options?: QuorumPipelineOptions
  ): Promise<ChainOfThoughtStepResult> {
    this.state.currentStep = 'synthesis';
    this.state.isComplete = true;

    // Obtener las respuestas de los agentes
    const agentResponses = this.state.collectedResponses
      .filter(r => r.step === 'agent')
      .map(r => ({
        role: r.response.split('AGENTE')[0]?.trim() || 'unknown',
        output: r.response,
      }));

    const businessRole = options?.businessRole || 'cmo';
    const synthesisPrompt = this.client.generateSynthesisPrompt(
      problem,
      agentResponses,
      businessRole
    );

    return {
      step: 'synthesis',
      prompt: synthesisPrompt,
      requiresExecution: true,
      nextAction: 'complete',
    };
  }

  /**
   * Obtiene la configuración de esfuerzo según el nivel de complejidad
   */
  private getEffortConfig(level: ComplexityLevel): AgentConfig {
    return this.config.quorum.effortRouter[level];
  }

  /**
   * Obtiene la configuración de esfuerzo según el rol de negocio
   */
  private getEffortConfigForRole(businessRole: BusinessRole): AgentConfig {
    // Mapear roles de negocio a niveles de complejidad
    const roleToComplexity: Record<BusinessRole, ComplexityLevel> = {
      ceo: 'strategic',
      cmo: 'operational',
      ecommerce: 'operational',
      operations: 'operational',
      growth: 'operational',
      cfo: 'strategic',
    };

    return this.getEffortConfig(roleToComplexity[businessRole]);
  }

  /**
   * Extrae subtareas de la respuesta
   */
  private parseSubtasks(response: string): string[] {
    const lines = response
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    return lines.filter(
      l => l[0]?.match(/\d/) || l[0] === '•' || l[0] === '-'
    );
  }

  /**
   * Obtiene el estado actual del pipeline
   */
  getState(): ChainOfThoughtState {
    return { ...this.state };
  }

  /**
   * Obtiene el historial de razonamiento
   */
  getReasoningHistory(): ReasoningResult[] {
    return this.client.getReasoningHistory();
  }

  /**
   * Reinicia el estado del framework
   */
  reset(): void {
    this.client.clearReasoningHistory();
    this.state = {
      currentStep: 'idle',
      completedSteps: [],
      pendingPrompts: [],
      collectedResponses: [],
      isComplete: false,
    };
  }
}
