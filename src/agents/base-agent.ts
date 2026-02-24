/**
 * Base Agent - Clase base para todos los agentes de ProfitPilot
 */
import type { AgentResult, AgentRole, QuorumPipelineOptions } from '../types.js';
import { LMStudioClient } from '../llm-client.js';

export abstract class BaseAgent {
  protected client: LMStudioClient;
  protected role: AgentRole;
  protected systemPrompt: string;

  constructor(client: LMStudioClient, role: AgentRole, systemPrompt: string) {
    this.client = client;
    this.role = role;
    this.systemPrompt = systemPrompt;
  }

  /**
   * Ejecuta el agente con una tarea específica
   */
  async execute(task: string, options?: QuorumPipelineOptions): Promise<AgentResult> {
    const prompt = `${this.systemPrompt}

Tarea: ${task}

Responde de forma concisa, estructurada y técnicamente precisa.
Máximo 300 palabras.`;

    const output = await this.client.chatWithPrompt(prompt, {
      model: options?.model,
      temperature: options?.temperature,
      maxTokens: options?.maxTokens,
    });

    return {
      role: this.role,
      output,
      subtask: task,
    };
  }

  /**
   * Método abstracto que debe implementar cada agente
   */
  abstract analyze(data: unknown): Promise<string>;
}
