import type { CommandMessage, RobotStateDTO } from '../types/simulator';

export type WsConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'ERROR';

export interface WsErrorPayload {
  code?: string;
  message: string;
}

export interface SimulatorWebSocketCallbacks {
  onStatusChange?: (status: WsConnectionStatus) => void;
  onState?: (dto: RobotStateDTO) => void;
  onErrorMessage?: (error: WsErrorPayload) => void;
}

const DEFAULT_WS_URL = 'ws://localhost:8080/ws';
const RECONNECT_DELAY_MS = 2000;

function resolveWsUrl(overrideUrl?: string): string {
  if (overrideUrl && overrideUrl.trim().length > 0) {
    return overrideUrl.trim();
  }
  if (
    typeof process !== 'undefined' &&
    process.env?.NEXT_PUBLIC_WS_URL &&
    process.env.NEXT_PUBLIC_WS_URL.trim().length > 0
  ) {
    return process.env.NEXT_PUBLIC_WS_URL.trim();
  }
  return DEFAULT_WS_URL;
}

export class SimulatorWebSocketService {
  private readonly url: string;
  private readonly callbacks: SimulatorWebSocketCallbacks;
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manualDisconnect = false;
  private status: WsConnectionStatus = 'DISCONNECTED';

  constructor(url?: string, callbacks: SimulatorWebSocketCallbacks = {}) {
    this.url = resolveWsUrl(url);
    this.callbacks = callbacks;
  }

  private setStatus(next: WsConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect) return;
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, RECONNECT_DELAY_MS);
  }

  public getStatus(): WsConnectionStatus {
    return this.status;
  }

  public isConnected(): boolean {
    return (
      this.socket !== null && this.socket.readyState === WebSocket.OPEN
    );
  }

  public connect(): void {
    this.manualDisconnect = false;
    this.clearReconnectTimer();

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.setStatus('CONNECTING');

    try {
      const ws = new WebSocket(this.url);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.setStatus('CONNECTED');
        this.sendCommand({ type: 'GET_STATE' });
      };

      ws.onmessage = (event: MessageEvent) => {
        if (this.socket !== ws) return;
        this.handleIncomingMessage(event.data);
      };

      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.setStatus('ERROR');
        this.callbacks.onErrorMessage?.({
          message: `WEBSOCKET CONNECTION ERROR (${this.url}).`,
        });
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.socket = null;
        if (this.manualDisconnect) {
          this.setStatus('DISCONNECTED');
          return;
        }
        this.setStatus('DISCONNECTED');
        this.scheduleReconnect();
      };
    } catch {
      this.setStatus('ERROR');
      this.callbacks.onErrorMessage?.({
        message: `FAILED TO OPEN WEBSOCKET (${this.url}).`,
      });
      this.scheduleReconnect();
    }
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnectTimer();

    if (this.socket) {
      const current = this.socket;
      this.socket = null;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      if (
        current.readyState === WebSocket.OPEN ||
        current.readyState === WebSocket.CONNECTING
      ) {
        current.close();
      }
    }

    this.setStatus('DISCONNECTED');
  }

  public sendCommand(cmd: CommandMessage): boolean {
    if (!this.isConnected() || !this.socket) {
      return false;
    }

    try {
      this.socket.send(JSON.stringify(cmd));
      return true;
    } catch {
      this.callbacks.onErrorMessage?.({
        message: `FAILED TO SEND COMMAND ${cmd.type}.`,
      });
      return false;
    }
  }

  private handleIncomingMessage(rawData: unknown): void {
    if (typeof rawData !== 'string') return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      this.callbacks.onErrorMessage?.({
        message: 'RECEIVED MALFORMED JSON FROM WEBSOCKET.',
      });
      return;
    }

    if (!parsed || typeof parsed !== 'object') return;

    const record = parsed as Record<string, unknown>;

    // Explicit error envelope from server
    if (
      record.type === 'ERROR' ||
      (typeof record.error === 'string' && record.error.length > 0)
    ) {
      const msg =
        typeof record.message === 'string'
          ? record.message
          : typeof record.error === 'string'
          ? record.error
          : 'UNKNOWN SERVER ERROR.';
      this.callbacks.onErrorMessage?.({
        code: typeof record.code === 'string' ? record.code : undefined,
        message: msg,
      });
      return;
    }

    // Wrapped state message ({ type: 'STATE', payload/data/state: dto }) or direct RobotStateDTO
    const candidate =
      record.payload && typeof record.payload === 'object'
        ? record.payload
        : record.data && typeof record.data === 'object'
        ? record.data
        : record.state && typeof record.state === 'object'
        ? record.state
        : record;

    if (this.isRobotStateDTO(candidate)) {
      this.callbacks.onState?.(candidate);
    }
  }

  private isRobotStateDTO(value: unknown): value is RobotStateDTO {
    if (!value || typeof value !== 'object') return false;
    const dto = value as Record<string, unknown>;
    return (
      typeof dto.theta1 === 'number' &&
      typeof dto.theta2 === 'number' &&
      typeof dto.endEffectorX === 'number' &&
      typeof dto.endEffectorY === 'number' &&
      typeof dto.l1 === 'number' &&
      typeof dto.l2 === 'number'
    );
  }
}