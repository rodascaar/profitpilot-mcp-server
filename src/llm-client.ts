/**
 * ProfitPilot MCP Server - LLM Client (Generic)
 * Cliente genérico para comunicarse con cualquier API compatible con OpenAI
 * Compatible con: LM Studio, Ollama, OpenAI, y cualquier servidor que siga el estándar OpenAI API
 */
import type { LLMRequest, LLMResponse, QuorumConfig } from './types.js';

export class LLMClient {
  private config: QuorumConfig['llm'];

  constructor(config: QuorumConfig['llm']) {
    this.config = config;
  }

  /**
   * Realiza una llamada de chat al modelo LLM
   */
  async chat(request: LLMRequest): Promise<LLMResponse> {
    const url = `${this.config.baseUrl}/v1/chat/completions`;
    
    const payload: LLMRequest = {
      model: request.model || this.config.defaultModel || '',
      messages: request.messages,
      temperature: request.temperature ?? 0.7,
      max_tokens: request.max_tokens,
      stream: request.stream ?? false,
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    // Agregar API key si está configurada
    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
        
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`LLM API error: ${response.status} - ${errorText}`);
        }

        const data = await response.json() as LLMResponse;
        return data;
      } catch (error) {
        lastError = error as Error;
        
        // Si no es un error de timeout o red, no reintentar
        if (!(error instanceof TypeError) && !(error instanceof Error)) {
          break;
        }
        
        // Esperar antes de reintentar (exponential backoff)
        await new Promise<void>(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
      }
    }

    throw new Error(`Failed to get response from LLM after ${this.config.maxRetries} attempts: ${lastError?.message}`);
  }

  /**
   * Método conveniente para hacer una llamada simple con un prompt
   */
  async chatWithPrompt(
    prompt: string,
    options?: {
      model?: string;
      temperature?: number;
      maxTokens?: number;
    }
  ): Promise<string> {
    const response = await this.chat({
      model: options?.model,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: options?.temperature,
      max_tokens: options?.maxTokens,
    });

    return response.choices[0]?.message?.content || '';
  }

  /**
   * Verifica la conexión con el servidor LLM
   */
  async checkConnection(): Promise<boolean> {
    try {
      const url = `${this.config.baseUrl}/v1/models`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      
      const headers: Record<string, string> = {};
      if (this.config.apiKey) {
        headers['Authorization'] = `Bearer ${this.config.apiKey}`;
      }
      
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Obtiene la lista de modelos disponibles
   */
  async getAvailableModels(): Promise<string[]> {
    try {
      const url = `${this.config.baseUrl}/v1/models`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
      
      const headers: Record<string, string> = {};
      if (this.config.apiKey) {
        headers['Authorization'] = `Bearer ${this.config.apiKey}`;
      }
      
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Failed to get models: ${response.status}`);
      }

      const data = await response.json() as { data: Array<{ id: string }> };
      return data.data.map(model => model.id);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Error getting available models:', error);
      return [];
    }
  }
}

/**
 * LMStudioClient - Compatibilidad hacia atrás
 * @deprecated Use LLMClient instead
 */
export class LMStudioClient extends LLMClient {
  constructor(config: QuorumConfig['lmStudio']) {
    // Convertir configuración antigua a nueva
    if (!config) {
      throw new Error('LM Studio configuration is required');
    }
    super({
      baseUrl: config.baseUrl,
      defaultModel: config.defaultModel,
      timeout: config.timeout,
      maxRetries: config.maxRetries,
    });
  }
}
