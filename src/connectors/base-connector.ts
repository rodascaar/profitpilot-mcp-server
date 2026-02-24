/**
 * Base Connector - Clase base para todos los conectores de plataformas
 */
import type { ConnectorConfig, ConnectorResponse } from '../types.js';

export abstract class BaseConnector {
  protected config: ConnectorConfig;
  protected enabled: boolean;

  constructor(config: ConnectorConfig) {
    this.config = config;
    this.enabled = config.enabled;
  }

  /**
   * Verifica la conexión con la plataforma
   */
  abstract checkConnection(): Promise<boolean>;

  /**
   * Obtiene datos de la plataforma
   */
  abstract fetchData(params?: Record<string, unknown>): Promise<ConnectorResponse>;

  /**
   * Ejecuta una acción en la plataforma
   */
  abstract executeAction(action: string, params: Record<string, unknown>): Promise<ConnectorResponse>;

  /**
   * Método auxiliar para crear una respuesta exitosa
   */
  protected success<T>(data: T): ConnectorResponse<T> {
    return {
      success: true,
      data,
    };
  }

  /**
   * Método auxiliar para crear una respuesta de error
   */
  protected error(error: string): ConnectorResponse<unknown> {
    return {
      success: false,
      error,
    };
  }
}
